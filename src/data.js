import { isValidPhoneNumber } from "libphonenumber-js/min";
export const services = [
  "General repair",
  "Tyre repair",
  "Battery",
  "Towing",
  "Oil change",
  "Engine repair",
  "Electrical",
  "Bike repair",
];
export const vehicles = [
  "Car",
  "Bike",
  "Truck",
  "Scooter",
  "Auto rickshaw",
  "Van",
  "Bus",
  "Electric car",
  "Electric bike",
  "Tractor",
];
export const places = [
  ["Koramangala, Bengaluru", 12.9352, 77.6245],
  ["Indiranagar, Bengaluru", 12.9784, 77.6408],
  ["HSR Layout, Bengaluru", 12.9121, 77.6446],
  ["Jayanagar, Bengaluru", 12.925, 77.5938],
  ["Electronic City, Bengaluru", 12.845, 77.66],
];

export const conditions = [
  "Flat tyre",
  "Won't start",
  "Battery issue",
  "Overheating",
  "Brake problem",
  "Breakdown",
  "Need towing",
  "Other",
];
export function shopErrors(b) {
  const errors = {};
  for (const [key, label] of Object.entries({
    name: "shop name",
    address: "address",
    hours: "opening hours",
  })) {
    if (typeof b[key] !== "string" || !b[key].trim())
      errors[key] = "Enter the " + label + ".";
    else if (b[key].trim().length < 2 || b[key].length > 140)
      errors[key] = "Use 2 to 140 characters for the " + label + ".";
  }
  if (
    typeof b.phone !== "string" ||
    !/^\+[1-9]\d{6,14}$/.test(b.phone) ||
    !isValidPhoneNumber(b.phone) ||
    (b.phone.startsWith("+91") && b.phone.length !== 13)
  )
    errors.phone = "Enter a valid phone number for the selected country.";
  for (const [key, limit] of [
    ["lat", 90],
    ["lng", 180],
  ])
    if (!Number.isFinite(b[key]) || Math.abs(b[key]) > limit)
      errors[key] =
        "Enter " +
        (key === "lat" ? "latitude" : "longitude") +
        " between -" +
        limit +
        " and " +
        limit +
        ".";
  if (
    !Array.isArray(b.vehicles) ||
    !b.vehicles.length ||
    b.vehicles.length > 24 ||
    b.vehicles.some(
      (v) =>
        typeof v !== "string" || !v.trim() || v.length > 40 || v === "Other",
    )
  )
    errors.vehicles =
      "Choose a vehicle or enter a custom type (up to 40 characters).";
  if (
    !Array.isArray(b.services) ||
    !b.services.length ||
    b.services.some((v) => !services.includes(v))
  )
    errors.services = "Choose at least one service.";
  return errors;
}
