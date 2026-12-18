import React, { useEffect, useRef, useState } from "react";

import { Fuel, Zap } from "lucide-react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Plus, Minus, LocateFixed, Search, Maximize } from "lucide-react";

const marker = L.divIcon({
  className: "pin",
  iconSize: [38, 38],
  iconAnchor: [19, 43],
  html: '<svg viewBox="0 0 24 24"><path fill="white" d="M21 5.5a7 7 0 0 1-8.5 8.7L5.7 21a2.5 2.5 0 0 1-3.5-3.5L9 10.7a7 7 0 0 1 8.6-8.5l-4.5 4.5 1 3 3 1z"/></svg>',
});
export default function ShopMap({ center, shops, select, change, hover }) {
  const [fuel, toggleFuel] = useState(false),
    [ev, toggleEv] = useState(false),
    [places, load] = useState([]),
    [hint, notify] = useState("");
  const enabled = ev || fuel;
  const node = useRef(),
    map = useRef(),
    pins = useRef({}),
    [moved, setMoved] = useState(false),
    [failed, setFailed] = useState(false);
  useEffect(() => {
    const m = (map.current = L.map(node.current, {
      zoomControl: false,
      attributionControl: false,
    }));
    L.control.attribution({ prefix: false }).addTo(m);
    const layer = L.tileLayer(
      "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      {
        maxZoom: 19,
        attribution:
          '© <a href="https://openstreetmap.org/copyright">OpenStreetMap</a>',
      },
    ).addTo(m);
    let loaded = false;
    layer
      .on("tileload", () => {
        loaded = true;
        setFailed(false);
      })
      .on("load", () => setFailed(!loaded));
    m.on("dragend", () => setMoved(true));
    const observer = new ResizeObserver(() => m.invalidateSize());
    observer.observe(node.current);
    return () => {
      observer.disconnect();
      m.remove();
    };
  }, []);
  useEffect(() => {
    const m = map.current,
      position = center.slice(1);
    m.setView(position, node.current.clientWidth < 500 ? 13 : 14, {
      animate: false,
    });
    const dot = L.marker(position, {
      icon: L.divIcon({ className: "position", iconSize: [20, 20] }),
      title: center[0],
      interactive: false,
      keyboard: false,
      zIndexOffset: -1000,
    }).addTo(m);
    setMoved(false);
    return () => dot.remove();
  }, [center]);
  useEffect(() => {
    const g = L.layerGroup().addTo(map.current);
    pins.current = {};
    for (const s of shops)
      pins.current[s.id] = L.marker([s.lat, s.lng], {
        icon: marker,
        title: s.name,
        riseOnHover: true,
      })
        .addTo(g)
        .on("click", () => select(s));
    return () => g.remove();
  }, [shops, select]);
  useEffect(() => {
    const p = pins.current[hover];
    if (!p) return;
    const el = p.getElement();
    el.classList.add("focus");
    return () => el.classList.remove("focus");
  }, [hover, shops]);
  useEffect(() => {
    if (!enabled) {
      notify("");
      load([]);
      return;
    }
    const controller = new AbortController();
    load([]);
    notify("Looking for stations…");
    fetch(
      "/api/stations?" +
        new URLSearchParams({
          lat: center[1].toFixed(3),
          lng: center[2].toFixed(3),
        }),
      { signal: controller.signal },
    )
      .then(async (r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((rows) => {
        if (controller.signal.aborted) return;
        const list = rows
          .map((p) => ({
            ...p,
            km: map.current.distance(center.slice(1), [p.lat, p.lng]) / 1000,
          }))
          .filter((p) => p.km <= 2);
        load(list);
        notify("");
      })
      .catch(() => {
        if (!controller.signal.aborted) notify("Station data unavailable");
      });
    return () => controller.abort();
  }, [enabled, center]);
  const visible = places.filter((p) => (p.ev ? ev : fuel));
  useEffect(() => {
    const m = map.current,
      g = L.layerGroup().addTo(m);
    if (!enabled) return () => g.remove();
    const selected = places.filter((p) => (p.ev ? ev : fuel));
    for (const p of selected) {
      const marker = L.marker([p.lat, p.lng], {
        title: p.name,
        icon: L.divIcon({
          className: "station " + (p.ev ? "electric" : "petrol"),
          iconSize: [30, 30],
          html: p.ev
            ? '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M14 1L3 14h8l-1 9 11-13h-8z"/></svg>'
            : '<svg viewBox="0 0 24 24" stroke="currentColor" fill="none"><path d="M3 21h13M5 21V4h9v17M5 10h9m0 3h2q2 0 2 2v2a2 2 0 0 0 4 0V8l-4-4"/></svg>',
        }),
      }).addTo(g);
      const popup = document.createElement("div");
      const heading = document.createElement("b");
      heading.textContent = p.name;
      const info = document.createElement("p");
      info.textContent = [
        p.ev ? "EV charging" : "Petrol pump",
        p.km.toFixed(1) + " km",
        p.address,
        p.hours,
      ]
        .filter(Boolean)
        .join(" · ");
      const link = document.createElement("a");
      link.href =
        "https://www.google.com/maps/dir/?api=1&destination=" +
        p.lat +
        "," +
        p.lng;
      link.textContent = "Get directions ↗";
      link.target = "_blank";
      link.rel = "noreferrer";
      popup.append(heading, info, link);
      marker.bindPopup(popup);
    }
    if (selected.length)
      m.fitBounds([center.slice(1), ...selected.map((p) => [p.lat, p.lng])], {
        paddingTopLeft: [30, 70],
        paddingBottomRight: [64, 45],
        maxZoom: 15,
      });
    return () => g.remove();
  }, [places, fuel, ev, center]);
  return (
    <section className="map">
      <div className="layers">
        <button aria-pressed={fuel} onClick={() => toggleFuel(!fuel)}>
          <Fuel />
          Petrol
        </button>
        <button aria-pressed={ev} onClick={() => toggleEv(!ev)}>
          <Zap />
          EV charging
        </button>
      </div>
      {enabled && !moved && (
        <div className="stationInfo">
          <a href="https://openfreemap.org/" target="_blank" rel="noreferrer">
            OpenFreeMap
          </a>
          <a href="https://openmaptiles.org/" target="_blank" rel="noreferrer">
            © OpenMapTiles
          </a>
          {hint ||
            (visible.length
              ? visible.length + " stations within 2 km"
              : "No stations mapped within 2 km")}
          {!visible.length && !hint.startsWith("Looking") && (
            <>
              {[fuel && "Petrol pumps", ev && "EV charging"]
                .filter(Boolean)
                .map((term) => (
                  <a
                    key={term}
                    target="_blank"
                    rel="noreferrer"
                    href={
                      "https://www.google.com/maps/search/?api=1&query=" +
                      encodeURIComponent(
                        term + " near " + center.slice(1).join(","),
                      )
                    }
                  >
                    {term} ↗
                  </a>
                ))}
            </>
          )}
        </div>
      )}
      <div ref={node} className="canvas" />
      {failed && <span className="float">Map unavailable · Use list view</span>}
      {moved && !failed && (
        <button
          className="float"
          onClick={() => {
            const { lat, lng } = map.current.getCenter();
            change(["Map location", lat, lng]);
          }}
        >
          <Search />
          Search this area
        </button>
      )}
      <div className="controls">
        <button
          title="Show all results"
          onClick={() => {
            map.current.fitBounds(
              [
                center.slice(1),
                ...[...shops, ...visible].map((s) => [s.lat, s.lng]),
              ],
              {
                paddingTopLeft: [35, 55],
                paddingBottomRight: [72, 28],
                maxZoom: 16,
              },
            );
            setMoved(true);
          }}
        >
          <Maximize />
        </button>
        <button
          title="Recenter"
          onClick={() => {
            map.current.setView(
              center.slice(1),
              node.current.clientWidth < 500 ? 13 : 14,
            );
            setMoved(false);
          }}
        >
          <LocateFixed />
        </button>
        <div>
          <button title="Zoom in" onClick={() => map.current.zoomIn()}>
            <Plus />
          </button>
          <button title="Zoom out" onClick={() => map.current.zoomOut()}>
            <Minus />
          </button>
        </div>
      </div>
    </section>
  );
}
