// Purane documents ko Pinecone me daalne ke liye (migration): `npm run reindex`
// Mongo me jo documents already hain (unka text `content` me saved hai), unhe dobara
// chunk -> embed -> Pinecone me store karta hai. Dobara upload karne ki zaroorat nahi.
require("dotenv").config();
const mongoose = require("mongoose");
const { Document: LCDocument } = require("@langchain/core/documents");
const Document = require("../models/Document");
const chunkDocuments = require("../services/chunkService");
const { indexChunks } = require("../services/vectorStoreService");

(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  const docs = await Document.find({ content: { $exists: true, $ne: "" } });
  console.log(`${docs.length} document(s) mile\n`);

  let done = 0;
  for (const doc of docs) {
    if (!doc.userId) {
      console.log(`⏭️  ${doc.filename || doc._id}: userId nahi hai, skip`);
      continue;
    }
    try {
      const chunks = await chunkDocuments([new LCDocument({ pageContent: doc.content, metadata: {} })]);
      const count = await indexChunks({
        userId: doc.userId,
        documentId: doc._id,
        filename: doc.filename || doc.title || "Notes",
        chunks,
      });
      doc.chunkCount = count;
      await doc.save();
      done++;
      console.log(`✅ ${doc.filename || doc._id}: ${count} chunks`);
    } catch (e) {
      console.log(`❌ ${doc.filename || doc._id}: ${e.message}`);
    }
  }

  console.log(`\nDone: ${done}/${docs.length}`);
  await mongoose.disconnect();
})();
