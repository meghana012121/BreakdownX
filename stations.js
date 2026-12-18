import { VectorTile } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";

const cache = new Map();
async function cached(key, load) {
  const hit = cache.get(key);
  if (hit && hit.until > Date.now()) return hit.value;
  if (cache.size >= 400) cache.delete(cache.keys().next().value);
  const value = load();
  cache.set(key, { value, until: Date.now() + 3600000 });
  try {
    return await value;
  } catch (err) {
    cache.delete(key);
    throw err;
  }
}
async function template() {
  const r = await fetch("https://tiles.openfreemap.org/planet", {
    signal: AbortSignal.timeout(6000),
  });
  const url = (await r.json()).tiles[0];
  if (!url.startsWith("https://tiles.openfreemap.org/planet/"))
    throw Error("Unexpected map source");
  return url;
}
async function tile(x, y) {
  const path = await cached("template", template);
  const r = await fetch(
    path.replace("{z}", 14).replace("{x}", x).replace("{y}", y),
    { signal: AbortSignal.timeout(8000) },
  );
  if (!r.ok) throw Error("Map unavailable");
  const layer = new VectorTile(
    new PbfReader(new Uint8Array(await r.arrayBuffer())),
  ).layers.poi;
  const rows = [];
  for (let i = 0; i < layer?.length; i++) {
    const poi = layer.feature(i),
      p = poi.properties;
    const ev = p.subclass === "charging_station";
    if (!ev && p.subclass !== "fuel") continue;
    const geo = poi.toGeoJSON(x, y, 14).geometry;
    if (geo.type !== "Point") continue;
    const [lng, lat] = geo.coordinates;
    rows.push({
      lat,
      lng,
      ev,
      id: poi.id || [lat, lng, ev].join(","),
      name:
        p.name || p["name:en"] || (ev ? "EV charging point" : "Petrol pump"),
    });
  }
  return rows;
}
export async function loadStations(lat, lng) {
  const n = 2 ** 14,
    phi = (lat * Math.PI) / 180;
  const x = Math.floor(((+lng + 180) * n) / 360),
    y = Math.floor(((1 - Math.asinh(Math.tan(phi)) / Math.PI) * n) / 2);
  if (!Number.isFinite(y) || y < 0 || y >= n) throw Error("Outside map bounds");
  const jobs = [];
  for (let dx = -1; dx <= 1; dx++)
    for (let dy = -1; dy <= 1; dy++) {
      const col = (x + dx + n) % n,
        row = y + dy;
      if (row >= 0 && row < n)
        jobs.push(cached(col + "," + row, () => tile(col, row)));
    }
  const results = await Promise.allSettled(jobs);
  const good = results.filter((t) => t.status === "fulfilled");
  if (!good.length) throw Error("Station provider unavailable");
  const points = good.flatMap((t) => t.value);
  return [...new Map(points.map((p) => [p.id, p])).values()];
}
