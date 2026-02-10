import { LANGUAGES } from "../constants";

export async function translateText(text: string, fromLangName: string, toLangName: string): Promise<string> {
  try {
    // Find ISO codes
    const sourceLang = LANGUAGES.find(l => l.name === fromLangName)?.iso || 'auto';
    const targetLang = LANGUAGES.find(l => l.name === toLangName)?.iso || 'en';

    // Use the free Google Translate 'gtx' endpoint
    // This endpoint returns a nested array structure
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sourceLang}&tl=${targetLang}&dt=t&q=${encodeURIComponent(text)}`;

    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`Translation API Error: ${response.statusText}`);
    }
    
    const data = await response.json();
    
    // The structure is roughly: [[["translated_text", "source_text", ...], ...], ...]
    if (data && Array.isArray(data[0])) {
       // Join segments if the translation is split across multiple chunks
       return data[0].map((segment: any) => segment[0]).join('');
    }

    return "Translation unavailable";

  } catch (error) {
    console.error("Translation failed", error);
    return "Translation failed";
  }
}