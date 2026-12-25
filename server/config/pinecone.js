// Pinecone client + index. Index Pinecone dashboard me ek baar manually banana hota hai.
const { Pinecone } = require("@pinecone-database/pinecone");

let pinecone = null;

const getPineconeClient = () => {
  if (!process.env.PINECONE_API_KEY) {
    throw new Error("PINECONE_API_KEY missing hai.");
  }
  if (!pinecone) {
    pinecone = new Pinecone({ apiKey: process.env.PINECONE_API_KEY });
  }
  return pinecone;
};

const getPineconeIndex = () => {
  if (!process.env.PINECONE_INDEX_NAME) {
    throw new Error("PINECONE_INDEX_NAME missing hai.");
  }
  return getPineconeClient().Index(process.env.PINECONE_INDEX_NAME);
};

module.exports = { getPineconeClient, getPineconeIndex };
