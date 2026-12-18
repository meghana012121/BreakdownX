// Loaded only by the isolated browser test process. No conversation leaves the test.
const original = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  if (url === "https://api.resend.com/emails") {
    const { from, to, text } = JSON.parse(options.body);
    if (
      options.headers.Authorization !== "Bearer test-only" ||
      from !== "demo@roadfix.test" ||
      to.join(",") !==
        "atthapurammeghana@gmail.com,vishalkumar.reach@gmail.com" ||
      !text.includes("12.935200,77.624500") ||
      !text.includes("Accident") ||
      !text.includes("Demo Driver")
    )
      throw Error("Invalid SOS");
    return Response.json({ id: "test-only" });
  }
  if (!String(url).startsWith("https://generativelanguage.googleapis.com/"))
    return original(url, options);
  if (
    !String(url).endsWith(":generateContent") ||
    options.headers["x-goog-api-key"] !== "test-only"
  )
    throw Error("Unexpected Gemini request");
  const payload = JSON.parse(options.body);
  const prompt = payload.systemInstruction.parts[0].text;
  const latest = payload.contents.at(-1).parts[0].text;
  const input = prompt.startsWith("Help")
    ? { text: latest }
    : JSON.parse(latest);
  let text;
  if (prompt.startsWith("Translate")) {
    const dictionary = {
      Telugu: { "Need help": "సహాయం కావాలి", "On my way": "దారిలో ఉన్నాను" },
      English: { "నా కారు ఆగిపోయింది": "My car stopped" },
    };
    text = JSON.stringify(
      input.texts.map((t) => dictionary[input.language][t] || t),
    );
  }
  if (prompt.startsWith("Help") && input.text.includes("flat tyre"))
    text = "Test follow-up question";
  if (
    latest === "Rear wheel on my motorbike" &&
    payload.contents.length === 3 &&
    payload.contents[0].parts[0].text === "I have a flat tyre." &&
    payload.contents[1].role === "model" &&
    payload.contents[1].parts[0].text === "Test follow-up question"
  )
    text = "Thanks for clarifying.";
  if (prompt.includes("INR") && input.text.includes("Need help"))
    text = "Test preliminary estimate";
  if (!text) throw Error("Unexpected prompt");
  if (prompt.startsWith("Help")) {
    if (
      !payload.generationConfig.responseSchema.properties.service.enum.includes(
        "Tyre repair",
      )
    )
      throw Error("Missing service");
    text = JSON.stringify({
      answer: text,
      service: "Tyre repair",
      vehicle: latest.includes("motorbike") ? "Bike" : "Unknown",
    });
  }
  return Response.json({ candidates: [{ content: { parts: [{ text }] } }] });
};
