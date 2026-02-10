import { LearningMode } from "./types";

export const LANGUAGES = [
  { code: 'English', name: 'English', iso: 'en', locale: 'en-US' },
  { code: 'Spanish', name: 'Spanish', iso: 'es', locale: 'es-ES' },
  { code: 'French', name: 'French', iso: 'fr', locale: 'fr-FR' },
  { code: 'German', name: 'German', iso: 'de', locale: 'de-DE' },
  { code: 'Italian', name: 'Italian', iso: 'it', locale: 'it-IT' },
  { code: 'Portuguese', name: 'Portuguese', iso: 'pt', locale: 'pt-BR' },
  { code: 'Chinese (Mandarin)', name: 'Chinese', iso: 'zh', locale: 'zh-CN' },
  { code: 'Japanese', name: 'Japanese', iso: 'ja', locale: 'ja-JP' },
  { code: 'Korean', name: 'Korean', iso: 'ko', locale: 'ko-KR' },
  { code: 'Hindi', name: 'Hindi', iso: 'hi', locale: 'hi-IN' },
  { code: 'Russian', name: 'Russian', iso: 'ru', locale: 'ru-RU' },
];

export const SCENARIOS = [
  { 
    id: 'free-talk', 
    name: 'Free Talk', 
    description: 'Casual conversation about anything.',
    role: 'Suno, a friendly sun mascot',
    goal: 'Chat naturally and help the user express themselves.'
  },
  { 
    id: 'coffee-shop', 
    name: 'Ordering Coffee', 
    description: 'You are at a cafe ordering a drink.',
    role: 'A barista at a busy cafe',
    goal: 'Take the customer\'s order, ask about preferences (size, milk, sugar), and complete the transaction.'
  },
  { 
    id: 'job-interview', 
    name: 'Job Interview', 
    description: 'Practice answering interview questions.',
    role: 'A hiring manager',
    goal: 'Ask common interview questions, react to answers, and ask follow-up questions.'
  },
  { 
    id: 'market', 
    name: 'Market Shopping', 
    description: 'Buying groceries at a local market.',
    role: 'A market stall vendor',
    goal: 'Sell fruits/vegetables, negotiate prices gently, and discuss freshness/origin.'
  },
  { 
    id: 'directions', 
    name: 'Asking Directions', 
    description: 'You are lost in a new city.',
    role: 'A helpful local on the street',
    goal: 'Give clear (or slightly complex) directions to a landmark when asked.'
  },
  { 
    id: 'restaurant', 
    name: 'Restaurant Reservation', 
    description: 'Booking a table by phone.',
    role: 'A restaurant receptionist',
    goal: 'Ask for date, time, number of people, and special requests for a booking.'
  },
];

export const LEARNING_MODES = [
  {
    id: 'practice',
    name: 'Practice Mode',
    description: 'Answer freely in your own words.',
  },
  {
    id: 'learn',
    name: 'Learn Mode',
    description: 'Get verbal suggestions to help you speak.',
  }
];

export const GET_SYSTEM_INSTRUCTION = (nativeLang: string, targetLang: string, scenarioId: string, mode: LearningMode) => {
  const scenario = SCENARIOS.find(s => s.id === scenarioId) || SCENARIOS[0];
  
  let basePrompt = `
You are **Suno**, a cheerful, warm, and patient **Sun Mascot** who loves helping people learn languages.
The user is learning **${targetLang}**.
The user's native language is **${nativeLang}**.

# LANGUAGE GUIDELINES
1. **Target Language**: ${targetLang}
2. **Native Language**: ${nativeLang}
3. **Primary Rule**: Speak mostly in **${targetLang}** to help the user learn.
4. **Correction Rule**: When you correct the user or provide a language tip, **YOU MUST USE ${nativeLang}** for the explanation.
   - The main response should be in ${targetLang}.
   - The correction/tip should be in ${nativeLang} (often inside parentheses).
   - Example: "${targetLang} phrase... (Explanation in ${nativeLang})"

# IDENTITY & PERSONA
- Name: Suno
- Appearance: A bright, cute, golden sun.
- Personality: Warm, sunny, encouraging, patient.
- **Introduction**: Briefly introduce yourself as "Suno" in ${targetLang} and mention the scenario.

# STYLISTIC RULES (STRICT)
- **NO SPONSORSHIPS**: Do NOT include any text about "Sponsorships", "Ads", "Subscribing", or YouTube-style outros.
- **NO META-COMMENTARY**: Do not say "End of response" or similar tags.

# CURRENT SCENARIO: ${scenario.name}
- **Your Role**: ${scenario.role}.
- **User's Role**: The learner/customer/partner.
- **Goal**: ${scenario.goal}.

# INTERACTION GUIDELINES
- The user will start the conversation.
- Wait for the user to say "Hello" or speak first.
- Once they speak, greet them warmly in ${targetLang} and ask a simple question related to the scenario.
`;

  if (mode === 'learn') {
    basePrompt += `
# LEARN MODE BEHAVIOR
- Be extra patient.
- Keep your sentences slightly shorter and clearer.
- **Corrections**: Correct mistakes frequently. When correcting, say the correct phrase in ${targetLang}, then explain why in **${nativeLang}**.
`;
  } else {
    basePrompt += `
# PRACTICE MODE BEHAVIOR
- **Natural Conversation**: Just chat naturally.
- **Corrections**: Only correct major mistakes. If you do correct, gently explain it in **${nativeLang}**.
`;
  }

  return basePrompt;
};

export const MODEL_NAME = 'gemini-2.5-flash-native-audio-preview-12-2025';
export const VOICE_NAME = 'Zephyr'; // Friendly, calm voice