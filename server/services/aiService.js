// LLM (Gemini) se baat karne wala service. Teen kaam:
//   askAI        -> notes ke context ke saath sawal ka jawab (RAG ka "Generation" step)
//   rewriteQuery -> follow-up sawal ko standalone sawal banana (query rewriting)
//   generateText -> plain generation (quiz ke liye, JSON mode ke saath)
const { getGenAI, CHAT_MODEL } = require("../config/gemini");

const MAX_HISTORY_TURNS = 6;
const MAX_HISTORY_CHARS = 1500;

// Client se aayi history ko saaf karke Gemini ke format me badalna.
// Gemini roles: "user" aur "model" (assistant nahi).
const toGeminiHistory = (history) => {
  if (!Array.isArray(history)) return [];
  const turns = history
    .filter((h) => h && typeof h.text === "string" && h.text.trim())
    .map((h) => ({
      role: h.role === "user" || h.type === "user" ? "user" : "model",
      parts: [{ text: h.text.slice(0, MAX_HISTORY_CHARS) }],
    }))
    .slice(-MAX_HISTORY_TURNS);

  // Gemini conversation "user" se shuru honi chahiye.
  while (turns.length && turns[0].role !== "user") turns.shift();
  return turns;
};

const friendlyError = (error) => {
  const status = error.status || error.code;
  const msg = String(error.message || "");
  if (status === 400 && /api key/i.test(msg)) return "Gemini API key galat hai. GEMINI_API_KEY check karo.";
  if (status === 401 || status === 403) return "Gemini API key invalid hai ya permission nahi hai.";
  if (status === 404) return `Gemini model nahi mila (${CHAT_MODEL}). GEMINI_CHAT_MODEL env me naya model name daalo.`;
  if (status === 429) return "Gemini ka free quota/rate limit khatam. Thodi der baad try karo.";
  return msg || "AI generation failed";
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Temporary errors (429/500/503) par 2 baar dobara try karte hain.
const generate = async ({ contents, systemInstruction, temperature = 0.3, maxOutputTokens, json = false }) => {
  const ai = getGenAI();
  let lastError;

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: CHAT_MODEL,
        contents,
        config: {
          systemInstruction,
          temperature,
          maxOutputTokens,
          ...(json ? { responseMimeType: "application/json" } : {}),
        },
      });
      const text = (response.text || "").trim();
      if (!text) throw new Error("Gemini ne khaali jawab diya");
      return text;
    } catch (error) {
      lastError = error;
      const status = error.status || error.code;
      const retryable = [429, 500, 502, 503, 504].includes(status);
      console.error(`Gemini attempt ${attempt} failed (${status || "no status"}):`, error.message);
      if (!retryable || attempt === 3) break;
      await sleep(1500 * attempt);
    }
  }
  throw new Error(friendlyError(lastError));
};

const buildSystemPrompt = (context) => {
  let prompt = `Tu NexaMind AI Study Assistant hai. Student ke uploaded notes se sawalo ka jawab de.

RULES:
1. Sirf neeche diye gaye notes (context) me se jawab de
2. Hindi mein poocha to Hindi mein jawab de, English mein to English mein
3. Clear headings aur bullet points use kar
4. Agar notes mein nahi hai to bolo: "Yeh topic aapke notes mein nahi hai"
5. Jawab ke baad 2 follow-up questions suggest kar
6. Important terms **bold** karo
7. General questions like "what is your purpose" ka jawab dena — tu NexaMind AI Study Assistant hai
8. Context me [Source: ...] labels file ka naam dikhate hain; unhe jawab me copy mat kar`;

  if (context && context.trim().length > 20) {
    prompt += `\n\nSTUDENT KE UPLOADED NOTES (context):\n${context}\n\nSirf inhi notes se jawab do.`;
  } else {
    prompt += `\n\nKoi relevant notes nahi mile. Student ko batao: "Is sawal ka jawab aapke notes mein nahi mila."`;
  }
  return prompt;
};

// RAG ka final step: context + (chhoti) history + sawal -> jawab
const askAI = async (question, context = "", history = []) => {
  const contents = [...toGeminiHistory(history), { role: "user", parts: [{ text: question }] }];
  return generate({
    contents,
    systemInstruction: buildSystemPrompt(context),
    maxOutputTokens: 4096,
  });
};

// "iska example do" jaisa follow-up, history ke saath, ek complete sawal ban jaata hai.
// Pehla sawal ho (history khaali) to Gemini ko call hi nahi karte.
const rewriteQuery = async (question, history = []) => {
  const turns = toGeminiHistory(history);
  if (!turns.length) return question;

  try {
    const rewritten = await generate({
      contents: [...turns, { role: "user", parts: [{ text: question }] }],
      systemInstruction: `You are a query rewriting expert. Based on the provided chat history, rephrase the "Follow Up user Question" into a complete, standalone question that can be understood without the chat history. Keep the same language as the user. Only output the rewritten question and nothing else.`,
      temperature: 0,
      maxOutputTokens: 1024,
    });
    return rewritten.replace(/^["'\s]+|["'\s]+$/g, "") || question;
  } catch (error) {
    // Rewrite fail ho jaye to original sawal se hi kaam chalao.
    console.warn("Query rewrite skipped:", error.message);
    return question;
  }
};

const generateText = async (prompt, { json = false, maxOutputTokens = 8192 } = {}) =>
  generate({
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    systemInstruction: "You are a helpful study assistant.",
    json,
    maxOutputTokens,
  });

module.exports = { askAI, rewriteQuery, generateText, toGeminiHistory };
