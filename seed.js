import { services, vehicles, places } from "./src/data.js";
const examples = [
  [
    "Speedy Auto Care",
    "80 Feet Road, 4th Block",
    0.004,
    0.006,
    4.9,
    128,
    [0, 1, 2],
    [0, 1],
  ],
  [
    "Prime Motors",
    "Hosur Road, Adugodi",
    0.006,
    -0.009,
    4.8,
    96,
    [5, 4, 3],
    [0, 2],
  ],
  [
    "GearUp Garage",
    "1st Block, Koramangala",
    -0.009,
    0.011,
    4.7,
    84,
    [7, 1, 6],
    [0, 1],
  ],
  [
    "Rapid Roadside Rescue",
    "Silk Board Junction",
    -0.015,
    -0.004,
    4.9,
    57,
    [3, 2, 1],
    [0, 1, 2],
  ],
  [
    "Metro Auto Works",
    "Ejipura Main Road",
    0.013,
    0.01,
    4.6,
    116,
    [0, 6, 5],
    [0],
  ],
  ["Pit Stop Tyres", "BTM Layout", -0.009, -0.016, 4.5, 45, [1, 2], [0, 2]],
  ["Apex Car Service", "Dairy Circle", 0.013, -0.019, 4.8, 64, [0, 4], [0]],
  [
    "City Bike Point",
    "Agara Main Road",
    -0.003,
    0.023,
    4.6,
    48,
    [7, 4, 2],
    [1],
  ],
  ["Torque Auto", "HSR Layout", -0.019, 0.018, 4.7, 76, [3, 1, 5], [0, 2]],
  ["Eastside Motors", "Domlur", 0.022, 0.004, 4.8, 32, [0, 3, 2], [0, 1]],
];
export async function seed(query, owner) {
  for (const [
    i,
    [name, address, x, y, rating, reviews, s, v],
  ] of examples.entries()) {
    const info = {
      name,
      address,
      lat: places[0][1] + x,
      lng: places[0][2] + y,
      rating,
      reviews,
      services: s.map((j) => services[j]),
      vehicles: v.map((j) => vehicles[j]),
      open: i !== 4 && i !== 7,
      hours: i % 3 === 0 ? "24 hours" : "7 AM – 11 PM",
      phone: "+91000000000" + i,
      logo: i,
      demo: true,
    };
    await query(
      "INSERT INTO shops(owner,info,status) VALUES ($1,$2,'approved')",
      [owner, JSON.stringify(info)],
    );
  }
}
