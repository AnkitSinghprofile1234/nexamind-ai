// Text -> vector (embedding). Model: Gemini embedding, LangChain wrapper ke through.
//
// Do alag instances isliye:
//   documents ke liye RETRIEVAL_DOCUMENT, user sawal ke liye RETRIEVAL_QUERY.
//   Gemini in dono ko thoda alag tarah se encode karta hai, isse search better hoti hai.
const { GoogleGenerativeAIEmbeddings } = require("@langchain/google-genai");
const { EMBEDDING_MODEL, EMBEDDING_DIMENSION } = require("../config/gemini");

const BATCH_SIZE = 50;
const MAX_RETRIES = 3;

const make = (taskType) => {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY missing hai.");
  }
  return new GoogleGenerativeAIEmbeddings({
    apiKey: process.env.GEMINI_API_KEY,
    model: EMBEDDING_MODEL,
    taskType,
    outputDimensionality: EMBEDDING_DIMENSION,
  });
};

let docEmbeddings = null;
let queryEmbeddings = null;

const getDocumentEmbeddings = () => (docEmbeddings ||= make("RETRIEVAL_DOCUMENT"));
const getQueryEmbeddings = () => (queryEmbeddings ||= make("RETRIEVAL_QUERY"));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const isValid = (v) => Array.isArray(v) && v.length === EMBEDDING_DIMENSION;

// LangChain ka embedDocuments fail hone par chupchap [] return kar deta hai.
// Isliye har vector check karte hain aur galat ho to retry / error dete hain.
const embedBatchWithRetry = async (texts) => {
  let lastError = "";
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const vectors = await getDocumentEmbeddings().embedDocuments(texts);
      if (vectors.length === texts.length && vectors.every(isValid)) return vectors;
      lastError = "Gemini ne empty ya galat-size embedding di (rate limit / key / model name check karo)";
    } catch (err) {
      lastError = err.message;
    }
    if (attempt < MAX_RETRIES) await sleep(1500 * attempt);
  }
  throw new Error(`Embedding failed: ${lastError}`);
};

const embedDocuments = async (texts) => {
  const all = [];
  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    const vectors = await embedBatchWithRetry(texts.slice(i, i + BATCH_SIZE));
    all.push(...vectors);
  }
  return all;
};

const embedQuery = async (text) => {
  const vector = await getQueryEmbeddings().embedQuery(text);
  if (!isValid(vector)) {
    throw new Error("Query embedding failed (Gemini key / model name check karo)");
  }
  return vector;
};

module.exports = { embedDocuments, embedQuery, getQueryEmbeddings };
