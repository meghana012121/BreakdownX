export const recipients = [
  "atthapurammeghana@gmail.com",
  "vishalkumar.reach@gmail.com",
];
export const incidents = [
  "Accident",
  "Medical emergency",
  "Breakdown",
  "Unsafe situation",
];
export const injuries = ["Yes", "No", "Unsure"];

export function sosMail({ incident, injury, landmark, position }, user) {
  if (
    !incidents.includes(incident) ||
    !injuries.includes(injury) ||
    typeof landmark !== "string" ||
    landmark.length > 120 ||
    (!position && !landmark.trim())
  )
    throw Error("Check the SOS details");
  let location = "";
  if (position) {
    const { lat, lng, accuracy, time } = position;
    if (
      ![lat, lng, accuracy, time].every(Number.isFinite) ||
      Math.abs(lat) > 90 ||
      Math.abs(lng) > 180 ||
      accuracy < 0 ||
      time > Date.now() + 60000 ||
      time < Date.now() - 300000
    )
      throw Error("Refresh your location");
    location =
      "Location (within about " +
      Math.ceil(accuracy) +
      " m) at " +
      new Date(time).toISOString() +
      "\nhttps://www.google.com/maps?q=" +
      lat.toFixed(6) +
      "," +
      lng.toFixed(6);
  }
  return {
    subject: "RoadFix SOS — " + incident,
    text: [
      "I need help. Please contact me urgently.",
      user && "From: " + user.name + " (" + user.email + ")",
      "Incident: " + incident,
      "Anyone injured? " + injury,
      landmark.trim() && "Location details: " + landmark.trim(),
      location || "GPS unavailable. Location entered manually.",
      "Emergency services have not been notified by this email.",
    ]
      .filter(Boolean)
      .join("\n"),
  };
}
