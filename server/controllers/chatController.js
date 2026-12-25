const Document = require("../models/Document");
const { askAI, rewriteQuery } = require("../services/aiService");
const { searchSimilar } = require("../services/vectorStoreService");

const TOP_K = Number(process.env.RAG_TOP_K) || 6;

// Chhote greeting / "tum kaun ho" type sawal: RAG ya Gemini call ki zaroorat nahi.
const GENERAL_PATTERN =
  /\b(who are you|what are you|what can you do|your purpose|tumhara kaam|kya kar sakte|nexamind)\b/i;
const isGeneralQuestion = (message) => message.length < 60 && GENERAL_PATTERN.test(message);

const GENERAL_REPLY = `## Main NexaMind AI Study Assistant hoon! 🎓

**Mera kaam:**
- Aapke uploaded notes se questions ka jawab dena
- PDF, DOCX, TXT files se padhai mein help karna
- Hindi aur English dono mein samjhana

**Kaise use karein:**
1. Documents section mein apne notes upload karein
2. Yahan koi bhi question puchein
3. Main sirf aapke notes se jawab dunga 📚`;

const formatContext = (matches) =>
  matches
    .map((m) => `[Source: ${m.filename}${m.page ? `, page ${m.page}` : ""}]\n${m.text}`)
    .join("\n\n---\n\n");

const chatWithDocuments = async (req, res) => {
  try {
    const message = req.body.message || req.body.question;

    if (!message || typeof message !== "string" || !message.trim()) {
      return res.status(400).json({ success: false, message: "Message required" });
    }

    if (isGeneralQuestion(message)) {
      return res.json({ success: true, reply: GENERAL_REPLY, sources: [] });
    }

    const userId = req.user.id;

    const docCount = await Document.countDocuments({ userId });
    if (docCount === 0) {
      return res.json({
        success: true,
        reply: "Aapne abhi tak koi notes upload nahi kiye. Documents section mein PDF ya TXT upload karein! 📂",
        sources: [],
      });
    }

    const history = Array.isArray(req.body.history) ? req.body.history : [];

    // 1) Query rewriting: follow-up sawal ko standalone banao
    const standaloneQuestion = await rewriteQuery(message.trim(), history);
    console.log("QUESTION:", message, "->", standaloneQuestion);

    // 2) Retrieval: Pinecone me embedding se milte-julte chunks dhundo
    const matches = await searchSimilar({ userId, query: standaloneQuestion, topK: TOP_K });
    console.log("RETRIEVED CHUNKS:", matches.length, matches.map((m) => m.score.toFixed(2)).join(", "));

    if (matches.length === 0) {
      return res.json({
        success: true,
        reply: "Is sawal ka jawab aapke notes mein nahi mila. Pehle related notes upload karein.",
        sources: [],
      });
    }

    // 3) Augmentation + 4) Generation: context + history + sawal -> Gemini
    const reply = await askAI(standaloneQuestion, formatContext(matches), history);

    const sources = [...new Set(matches.map((m) => m.filename))];
    const citations = matches.map((m) => ({
      filename: m.filename,
      page: m.page || null,
      score: Number(m.score.toFixed(3)),
    }));

    return res.json({
      success: true,
      reply,
      sources,
      citations,
      documentsUsed: sources.length,
    });
  } catch (error) {
    console.error("CHAT ERROR:", error.message);
    return res.status(500).json({
      success: false,
      message: "Chat failed: " + error.message,
      reply: error.message,
    });
  }
};

module.exports = { chatWithDocuments };
