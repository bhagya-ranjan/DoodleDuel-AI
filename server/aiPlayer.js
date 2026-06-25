const { GoogleGenAI } = require('@google/genai');


const MODEL = 'gemini-2.5-flash';
const AI_PLAYER_ID = '__ai_player__'; 
const AI_PLAYER_NAME = 'Sketchy (bot)';

const GUESS_INTERVAL_MS = 20000;
const MIN_CONFIDENCE = 0.55;

let client = null;
let configWarningLogged = false;

async function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function isConfigured() {
  if (client) return true;
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    if (!configWarningLogged) {
      console.warn(
        '[ai-player] GEMINI_API_KEY not set -- AI player feature disabled. ' +
          'See server/.env.example to enable it.',
      );
      configWarningLogged = true;
    }
    return false;
  }
  client = new GoogleGenAI({ apiKey });
  return true;
}

async function guessFromSnapshot(pngBase64DataUrl) {
  if (!isConfigured()) return null;

  const commaIndex = pngBase64DataUrl.indexOf(',');
  const base64Data = commaIndex >= 0 ? pngBase64DataUrl.slice(commaIndex + 1) : pngBase64DataUrl;

  const prompt = `
    You are an expert Pictionary player.

    Look at this hand-drawn sketch and guess ONE English noun that best describes it.

    Rules:
    - Return ONLY valid JSON.
    - No markdown.
    - No explanation.
    - Guess only one word.
    - If uncertain, still provide your best guess with a confidence score.

    Format:
    {
      "guess": "apple",
      "confidence": 0.82
    }
    `;
 for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await client.models.generateContent({
        model: MODEL,
        contents: [{
          role: "user",
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType: "image/png",
                data: base64Data
              }
            }
          ]
        }]
      });

      const text = response.text?.trim();
      if (!text) return null;

      const cleaned = text
        .replace(/^```json\s*|^```\s*|```$/g, "")
        .trim();

      const parsed = JSON.parse(cleaned);

      return {
        guess: parsed.guess.trim().toLowerCase(),
        confidence: Number(parsed.confidence) || 0,
      };

    } catch (err) {

      if (err.status === 503 && attempt < 3) {
        console.log(`[AI] Gemini unavailable. Retrying (${attempt}/3)...`);
        await delay(2000);
        continue;
      }

      if (err.status === 429) {
        console.log("[AI] Quota exceeded.");
        return null;
      }

      console.error(err);
      return null;
    }
  }
  console.log(err);
  console.dir(err, { depth: null });

  return null;
}

module.exports = {
  AI_PLAYER_ID,
  AI_PLAYER_NAME,
  GUESS_INTERVAL_MS,
  MIN_CONFIDENCE,
  isConfigured,
  guessFromSnapshot,
};
