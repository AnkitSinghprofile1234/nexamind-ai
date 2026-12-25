// Pinecone vector database ke saath saara kaam yahin hota hai:
// chunks store karna, similarity search, aur delete.
//
// Multi-user isolation: har user ka apna Pinecone *namespace* ("user_<id>").
// Isse ek user ka sawal kabhi doosre ke notes me search nahi hota.
const { PineconeStore } = require("@langchain/pinecone");
const { Document } = require("@langchain/core/documents");
const { getPineconeIndex } = require("../config/pinecone");
const { embedDocuments, getQueryEmbeddings } = require("./embeddingService");

const namespaceFor = (userId) => `user_${userId}`;
const vectorId = (documentId, i) => `${documentId}-${i}`;

const getStore = (userId) =>
  new PineconeStore(getQueryEmbeddings(), {
    pineconeIndex: getPineconeIndex(),
    namespace: namespaceFor(userId),
  });

// Chunks -> embeddings -> Pinecone upsert. Kitne chunks store hue wo return karta hai.
const indexChunks = async ({ userId, documentId, filename, chunks }) => {
  if (!chunks.length) return 0;

  const vectors = await embedDocuments(chunks.map((c) => c.pageContent));

  // Pinecone metadata flat hona chahiye, isliye sirf kaam ki chhoti cheezein rakhte hain.
  const docs = chunks.map(
    (c, i) =>
      new Document({
        pageContent: c.pageContent,
        metadata: {
          userId: String(userId),
          documentId: String(documentId),
          filename,
          page: c.metadata?.loc?.pageNumber ?? 0,
          chunkIndex: i,
        },
      })
  );

  // Fixed ids (<documentId>-<i>) -> baad me delete karna aasaan.
  const ids = docs.map((_, i) => vectorId(documentId, i));
  await getStore(userId).addVectors(vectors, docs, { ids });
  return docs.length;
};

// Sawal se milte-julte top K chunks.
const searchSimilar = async ({ userId, query, topK = 6 }) => {
  const results = await getStore(userId).similaritySearchWithScore(query, topK);
  return results.map(([doc, score]) => ({
    text: doc.pageContent,
    filename: doc.metadata.filename || "Notes",
    page: doc.metadata.page || 0,
    documentId: doc.metadata.documentId,
    score,
  }));
};

// Ek document ke saare vectors hatana (ids chunkCount se banti hain).
const deleteDocumentVectors = async ({ userId, documentId, chunkCount }) => {
  if (!chunkCount) return;
  const ids = Array.from({ length: chunkCount }, (_, i) => vectorId(documentId, i));
  await getStore(userId).delete({ ids });
};

module.exports = { indexChunks, searchSimilar, deleteDocumentVectors, namespaceFor };
