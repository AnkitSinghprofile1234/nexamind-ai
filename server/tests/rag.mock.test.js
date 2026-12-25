// Offline test: Gemini + Pinecone ko mock karke poora RAG flow (upload -> chat -> delete -> quiz) check karta hai.
// Chalane ke liye (server folder me):  node tests/rag.mock.test.js
const path = require("path");
const fs = require("fs");
const assert = require("assert");

process.env.GEMINI_API_KEY = "fake";
process.env.PINECONE_API_KEY = "fake";
process.env.PINECONE_INDEX_NAME = "fake-index";
process.env.EMBEDDING_DIMENSION = "768";

const DIM = 768;

// ---------- Fakes ----------
const fakeEmbed = (text) => {
  const v = new Array(DIM).fill(0);
  for (const w of text.toLowerCase().match(/[a-z0-9]+/g) || []) {
    let h = 0;
    for (const ch of w) h = (h * 31 + ch.charCodeAt(0)) % DIM;
    v[h] += 1;
  }
  const n = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
  return v.map((x) => x / n);
};
let failEmbeddings = false;

class FakeEmbeddings {
  constructor(opts) { this.opts = opts; FakeEmbeddings.created.push(opts); }
  async embedDocuments(texts) { return texts.map((t) => (failEmbeddings ? [] : fakeEmbed(t))); }
  async embedQuery(t) { return failEmbeddings ? [] : fakeEmbed(t); }
}
FakeEmbeddings.created = [];

const store = new Map(); // namespace -> Map(id -> record)
const cos = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
class FakePinecone {
  constructor() {}
  Index() {
    return {
      namespace: (ns) => {
        if (!store.has(ns)) store.set(ns, new Map());
        const m = store.get(ns);
        return {
          upsert: async (recs) => recs.forEach((r) => m.set(r.id, r)),
          query: async ({ vector, topK }) => ({
            matches: [...m.values()]
              .map((r) => ({ id: r.id, score: cos(vector, r.values), metadata: r.metadata }))
              .sort((a, b) => b.score - a.score)
              .slice(0, topK),
          }),
          deleteMany: async (ids) => ids.forEach((id) => m.delete(id)),
          deleteAll: async () => m.clear(),
        };
      },
    };
  }
}

const geminiCalls = [];
class FakeGenAI {
  constructor() {
    this.models = {
      generateContent: async (req) => {
        geminiCalls.push(req);
        const sys = req.config.systemInstruction || "";
        if (sys.includes("query rewriting")) return { text: "What is the time complexity of binary search?" };
        if (req.config.responseMimeType === "application/json")
          return { text: JSON.stringify([{ question: "Q?", options: ["a", "b", "c", "d"], correct: 2, explanation: "e", topic: "t" }]) };
        const src = [...sys.matchAll(/\[Source: ([^\]]+)\]\n/g)].map((m) => m[1])[0] || "NONE";
        return { text: `ANSWER (first source: ${src})` };
      },
    };
  }
}

const inject = (name, exports) => {
  const resolved = require.resolve(name);
  require.cache[resolved] = { id: resolved, filename: resolved, loaded: true, exports };
};
inject("@langchain/google-genai", { GoogleGenerativeAIEmbeddings: FakeEmbeddings });
inject("@pinecone-database/pinecone", { Pinecone: FakePinecone });
inject("@google/genai", { GoogleGenAI: FakeGenAI });

// ---------- Mongo model ko stub karo ----------
const Document = require("../models/Document");
const docs = new Map();
let seq = 0;
const oid = () => (++seq).toString(16).padStart(24, "0");
Document.create = async (data) => {
  const d = { _id: oid(), ...data, chunkCount: 0 };
  d.save = async () => docs.set(d._id, d);
  d.toObject = () => { const { save, toObject, deleteOne, ...rest } = d; return rest; };
  d.deleteOne = async () => docs.delete(d._id);
  docs.set(d._id, d);
  return d;
};
Document.countDocuments = async ({ userId }) => [...docs.values()].filter((d) => d.userId === userId).length;
Document.findOne = async ({ _id, userId }) => { const d = docs.get(_id); return d && d.userId === userId ? d : null; };
Document.findByIdAndDelete = async (id) => docs.delete(id);

const { uploadDocument, deleteDocument } = require("../controllers/documentController");
const { chatWithDocuments } = require("../controllers/chatController");
const { generateQuiz } = require("../controllers/quizController");

const res = () => {
  const r = { statusCode: 200 };
  r.status = (c) => { r.statusCode = c; return r; };
  r.json = (b) => { r.body = b; return r; };
  return r;
};

const tmpFile = (name, content) => {
  const p = path.join(require("os").tmpdir(), `${Date.now()}-${Math.random()}-${name}`);
  fs.writeFileSync(p, content);
  return p;
};

const upload = async (userId, name, content) => {
  const p = tmpFile(name, content);
  const r = res();
  await uploadDocument({ user: { id: userId }, file: { path: p, originalname: name, size: fs.statSync(p).size } }, r);
  return { r, p };
};

(async () => {
  const A = "aaaaaaaaaaaaaaaaaaaaaaaa", B = "bbbbbbbbbbbbbbbbbbbbbbbb";
  const bs = "Binary search is a fast searching algorithm for sorted arrays. Binary search compares the target with the middle element and halves the search range every step. The time complexity of binary search is O(log n). ".repeat(8);
  const sql = "SQL JOIN combines rows from two tables. INNER JOIN returns matching rows, LEFT JOIN returns all rows from the left table. ".repeat(8);

  // 1) Upload (user A: 2 files, user B: 1 file)
  const a1 = await upload(A, "binary_search.txt", bs);
  const a2 = await upload(A, "sql.txt", sql);
  const b1 = await upload(B, "secret_b.txt", "Top secret recipe of user B: quantum biryani with saffron. ".repeat(10));
  assert.strictEqual(a1.r.statusCode, 201, JSON.stringify(a1.r.body));
  assert(a1.r.body.stats.chunks >= 1);
  assert(!("content" in a1.r.body.document), "content response me nahi jaana chahiye");
  assert(!fs.existsSync(a1.p), "temp file delete honi chahiye");
  console.log("✅ upload: chunks =", a1.r.body.stats.chunks, "| namespaces:", [...store.keys()].join(", "));

  // embeddings ke 2 alag task types bane
  const types = FakeEmbeddings.created.map((o) => o.taskType).sort();
  assert.deepStrictEqual(types, ["RETRIEVAL_DOCUMENT", "RETRIEVAL_QUERY"]);
  assert(FakeEmbeddings.created.every((o) => o.outputDimensionality === 768 && o.model === "gemini-embedding-001"));
  console.log("✅ embeddings: 2 instances (document/query), model + dimension sahi");

  // 2) Chat: user A ko apna binary-search content mile
  geminiCalls.length = 0;
  let r = res();
  await chatWithDocuments({ user: { id: A }, body: { message: "binary search complexity kya hai?" } }, r);
  assert.strictEqual(r.statusCode, 200);
  assert(r.body.reply.includes("binary_search.txt"), r.body.reply);
  assert.strictEqual(geminiCalls.length, 1, "pehle sawal par rewrite call nahi honi chahiye");
  assert(!JSON.stringify(r.body).includes("secret_b"), "user B ka data leak hua!");
  console.log("✅ chat: retrieval sahi, sources =", r.body.sources.join(", "), "| gemini calls =", geminiCalls.length);

  // 3) Follow-up: history ke saath rewrite hona chahiye
  geminiCalls.length = 0;
  r = res();
  await chatWithDocuments({
    user: { id: A },
    body: {
      message: "uski complexity?",
      history: [
        { role: "model", text: "Welcome!" },
        { role: "user", text: "binary search kya hai?" },
        { role: "model", text: "Binary search ek algorithm hai." },
      ],
    },
  }, r);
  assert.strictEqual(geminiCalls.length, 2, "rewrite + answer = 2 calls");
  assert(geminiCalls[0].config.systemInstruction.includes("query rewriting"));
  assert.strictEqual(geminiCalls[0].contents[0].role, "user", "history user se shuru honi chahiye");
  assert.strictEqual(geminiCalls[1].contents.at(-1).parts[0].text, "What is the time complexity of binary search?");
  console.log("✅ follow-up: query rewrite hui ->", geminiCalls[1].contents.at(-1).parts[0].text);

  // 4) User B ka sawal A ke notes nahi dekhta
  r = res();
  await chatWithDocuments({ user: { id: B }, body: { message: "binary search" } }, r);
  assert(!r.body.reply.includes("binary_search.txt") && !r.body.reply.includes("sql.txt"));
  console.log("✅ isolation: user B ko A ke notes nahi mile");

  // 5) Quiz
  r = res();
  await generateQuiz({ user: { id: A }, body: { topic: "binary search", count: 1 } }, r);
  assert.strictEqual(r.body.success, true, JSON.stringify(r.body));
  assert.strictEqual(r.body.questions[0].correct, 2);
  console.log("✅ quiz: JSON parse ho gaya, sourceDocs =", r.body.sourceDocs.join(", "));

  // 6) Delete: vectors bhi hatne chahiye, doosre ka delete nahi hona chahiye
  const docId = a1.r.body.document._id;
  const nsA = store.get(`user_${A}`);
  const before = nsA.size;
  r = res();
  await deleteDocument({ user: { id: B }, params: { id: docId } }, r);
  assert.strictEqual(r.statusCode, 404, "dusre user ka delete block hona chahiye");
  r = res();
  await deleteDocument({ user: { id: A }, params: { id: docId } }, r);
  assert.strictEqual(r.statusCode, 200);
  assert.strictEqual(nsA.size, before - a1.r.body.stats.chunks);
  console.log("✅ delete: ownership check + vectors hate:", before, "->", nsA.size);

  // 7) Embedding fail -> adhura document nahi bachna chahiye + clear error
  failEmbeddings = true;
  const docsBefore = docs.size;
  const bad = await upload(A, "will_fail.txt", "Some long enough text to be chunked and embedded. ".repeat(10));
  assert.strictEqual(bad.r.statusCode, 500);
  assert(/Embedding failed/.test(bad.r.body.message), bad.r.body.message);
  assert.strictEqual(docs.size, docsBefore, "failed upload ka Mongo record rollback hona chahiye");
  failEmbeddings = false;
  console.log("✅ failure: embedding fail par rollback + error:", bad.r.body.message.slice(0, 60));

  // 8) Khaali / unsupported file
  const empty = await upload(A, "empty.txt", "   ");
  assert.strictEqual(empty.r.statusCode, 422);
  console.log("✅ empty file: 422 ->", empty.r.body.message.slice(0, 50));

  // 9) Asli PDF (41 pages) PDFLoader se
  const pdfSrc = path.join(__dirname, "../uploads/1779733534010-23BCS13339_cc710faa8ef34004930a9546bf378978.pdf");
  if (fs.existsSync(pdfSrc)) {
    const p = tmpFile("real.pdf", fs.readFileSync(pdfSrc));
    r = res();
    await uploadDocument({ user: { id: A }, file: { path: p, originalname: "real.pdf", size: 1 } }, r);
    assert.strictEqual(r.statusCode, 201, JSON.stringify(r.body));
    const sample = [...store.get(`user_${A}`).values()].find((x) => x.metadata.filename === "real.pdf");
    assert(sample.metadata.page >= 1, "PDF chunk me page number hona chahiye");
    console.log("✅ real PDF:", r.body.stats.chunks, "chunks, method =", r.body.stats.method, "| sample page =", sample.metadata.page, "| metadata keys:", Object.keys(sample.metadata).join(","));
  }

  console.log("\n🎉 Saare tests pass");
})().catch((e) => { console.error("❌ TEST FAIL:", e); process.exit(1); });
