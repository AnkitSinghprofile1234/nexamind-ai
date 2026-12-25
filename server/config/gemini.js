// Gemini (Google AI Studio) ki saari settings ek jagah.
// Dono model names env se badle ja sakte hain, kyunki Google purane models band karta rehta hai.
const { GoogleGenAI } = require("@google/genai");

const CHAT_MODEL = process.env.GEMINI_CHAT_MODEL || "gemini-3.6-flash";
const EMBEDDING_MODEL = process.env.GEMINI_EMBEDDING_MODEL || "gemini-embedding-001";

// Pinecone index ki dimension isi number ke barabar honi chahiye.
const EMBEDDING_DIMENSION = Number(process.env.EMBEDDING_DIMENSION) || 768;

let client = null;

const getGenAI = () => {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY missing hai. .env (ya Railway Variables) me add karo.");
  }
  if (!client) {
    client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  }
  return client;
};

const initializeAI = () => {
  const missing = ["GEMINI_API_KEY", "PINECONE_API_KEY", "PINECONE_INDEX_NAME"].filter(
    (k) => !process.env[k]
  );
  if (missing.length) {
    throw new Error(`Missing env variables: ${missing.join(", ")}`);
  }
  console.log(
    `✅ AI ready | chat: ${CHAT_MODEL} | embeddings: ${EMBEDDING_MODEL} (${EMBEDDING_DIMENSION} dims) | vector DB: Pinecone`
  );
};

module.exports = { getGenAI, initializeAI, CHAT_MODEL, EMBEDDING_MODEL, EMBEDDING_DIMENSION };
