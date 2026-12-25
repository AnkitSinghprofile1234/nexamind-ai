const mongoose = require("mongoose");

// Mongo me sirf document ki metadata + poora text rehta hai.
// Vectors (embeddings) Pinecone me rehte hain; yahan nahi.
const documentSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", index: true },
    title: String,
    filename: String,
    originalName: String,
    content: String,
    type: String,
    size: Number,
    status: { type: String, default: "Ready" },
    extractionMethod: String,
    // Pinecone me is document ke kitne vectors hain (delete ke time kaam aata hai)
    chunkCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Document", documentSchema);
