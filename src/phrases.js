// Phrases share an index across languages so either participant can translate a starter offline.
export const phrases = {
  English: [
    "My vehicle won’t start. Can you help?",
    "Can you come to my location?",
    "How soon can you reach me?",
    "Could you send a repair estimate?",
    "Which vehicle and model do you have?",
    "Can you describe the symptoms?",
    "Please share a nearby landmark.",
    "I’m on my way.",
  ],
  Hindi: [
    "मेरी गाड़ी स्टार्ट नहीं हो रही है। क्या आप मदद कर सकते हैं?",
    "क्या आप मेरी लोकेशन पर आ सकते हैं?",
    "आप कितनी देर में पहुँच सकते हैं?",
    "क्या आप मरम्मत के खर्च का अनुमान भेज सकते हैं?",
    "आपकी गाड़ी कौन सी है और उसका मॉडल क्या है?",
    "गाड़ी में क्या दिक्कत आ रही है?",
    "कृपया पास की किसी पहचान वाली जगह का नाम बताएं।",
    "मैं रास्ते में हूँ।",
  ],
  Kannada: [
    "ನನ್ನ ವಾಹನ ಸ್ಟಾರ್ಟ್ ಆಗುತ್ತಿಲ್ಲ. ಸಹಾಯ ಮಾಡಬಹುದೇ?",
    "ನಾನು ಇರುವ ಸ್ಥಳಕ್ಕೆ ಬರಬಹುದೇ?",
    "ನೀವು ಎಷ್ಟು ಹೊತ್ತಿನಲ್ಲಿ ಬರಬಹುದು?",
    "ದುರಸ್ತಿಯ ಅಂದಾಜು ವೆಚ್ಚವನ್ನು ಕಳುಹಿಸಬಹುದೇ?",
    "ನಿಮ್ಮ ವಾಹನ ಯಾವುದು ಮತ್ತು ಅದರ ಮಾದರಿ ಯಾವುದು?",
    "ವಾಹನದಲ್ಲಿ ಏನು ಸಮಸ್ಯೆ ಆಗುತ್ತಿದೆ?",
    "ಹತ್ತಿರದ ಯಾವುದಾದರೂ ಪರಿಚಿತ ಸ್ಥಳದ ಹೆಸರು ತಿಳಿಸಿ.",
    "ನಾನು ದಾರಿಯಲ್ಲಿದ್ದೇನೆ.",
  ],
  Tamil: [
    "என் வாகனம் ஸ்டார்ட் ஆகவில்லை. உதவ முடியுமா?",
    "நான் இருக்கும் இடத்திற்கு வர முடியுமா?",
    "எவ்வளவு நேரத்தில் வர முடியும்?",
    "பழுது பார்க்க ஆகும் செலவின் மதிப்பீட்டை அனுப்ப முடியுமா?",
    "உங்கள் வாகனம் என்ன? அதன் மாடல் என்ன?",
    "வாகனத்தில் என்ன பிரச்சினை என்று சொல்ல முடியுமா?",
    "அருகில் உள்ள ஒரு அடையாளத்தைச் சொல்லுங்கள்.",
    "நான் வந்து கொண்டிருக்கிறேன்.",
  ],
  Telugu: [
    "నా వాహనం స్టార్ట్ కావడం లేదు. సహాయం చేయగలరా?",
    "నేను ఉన్న చోటుకు రాగలరా?",
    "మీరు ఎంతసేపట్లో రాగలరు?",
    "మరమ్మతు ఖర్చు అంచనా పంపగలరా?",
    "మీ వాహనం ఏది? దాని మోడల్ ఏమిటి?",
    "వాహనంలో సమస్య ఏమిటో చెప్పగలరా?",
    "దగ్గరలో ఉన్న గుర్తు చెప్పండి.",
    "నేను దారిలో ఉన్నాను.",
  ],
  Marathi: [
    "माझी गाडी सुरू होत नाही. मदत करू शकाल का?",
    "मी जिथे आहे तिथे येऊ शकाल का?",
    "तुम्ही किती वेळात पोहोचू शकाल?",
    "दुरुस्तीच्या खर्चाचा अंदाज पाठवू शकाल का?",
    "तुमची गाडी कोणती आहे आणि तिचे मॉडेल काय आहे?",
    "गाडीत काय अडचण येत आहे ते सांगू शकाल का?",
    "कृपया जवळची एखादी ओळखीची खूण सांगा.",
    "मी वाटेत आहे.",
  ],
  Spanish: [
    "Mi vehículo no arranca. ¿Puede ayudarme?",
    "¿Puede venir hasta donde estoy?",
    "¿Cuánto tardará en llegar?",
    "¿Puede enviarme un presupuesto de reparación?",
    "¿Qué vehículo y modelo tiene?",
    "¿Puede describir el problema?",
    "Indíqueme un punto de referencia cercano.",
    "Estoy en camino.",
  ],
};
export function starterTranslation(text, language) {
  for (const source of Object.values(phrases)) {
    const i = source.indexOf(text);
    if (i >= 0) return phrases[language]?.[i];
  }
}
