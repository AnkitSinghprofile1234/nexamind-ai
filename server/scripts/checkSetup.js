// Setup check: `npm run check` (server folder me)
// Gemini key, embedding model, Pinecone index aur dimension sab ek saath verify karta hai.
require("dotenv").config();
const { getGenAI, CHAT_MODEL, EMBEDDING_MODEL, EMBEDDING_DIMENSION } = require("../config/gemini");
const { getPineconeClient } = require("../config/pinecone");
const { embedQuery } = require("../services/embeddingService");

const step = async (name, fn) => {
  try {
    const result = await fn();
    console.log(`✅ ${name}${result ? " - " + result : ""}`);
    return true;
  } catch (e) {
    console.log(`❌ ${name} - ${e.message}`);
    return false;
  }
};

(async () => {
  let ok = true;

  ok = (await step(`Gemini chat (${CHAT_MODEL})`, async () => {
    const r = await getGenAI().models.generateContent({
      model: CHAT_MODEL,
      contents: "Reply with the single word: pong",
    });
    return `reply: ${(r.text || "").trim().slice(0, 30)}`;
  })) && ok;

  ok = (await step(`Gemini embeddings (${EMBEDDING_MODEL})`, async () => {
    const v = await embedQuery("hello world");
    return `vector length ${v.length}`;
  })) && ok;

  ok = (await step("Pinecone index", async () => {
    const name = process.env.PINECONE_INDEX_NAME;
    const info = await getPineconeClient().describeIndex(name);
    if (info.dimension !== EMBEDDING_DIMENSION) {
      throw new Error(
        `Index dimension ${info.dimension} hai, par EMBEDDING_DIMENSION=${EMBEDDING_DIMENSION}. Dono same hone chahiye.`
      );
    }
    return `${name} (dimension ${info.dimension}, metric ${info.metric})`;
  })) && ok;

  console.log(ok ? "\n🎉 Sab theek hai!" : "\n⚠️ Upar wali problems fix karo.");
  process.exit(ok ? 0 : 1);
})();
