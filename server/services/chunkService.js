// Documents ko chhote chunks me todna (LangChain RecursiveCharacterTextSplitter).
// Pehle paragraph, phir line, phir word par todta hai, taki sentence beech me na kate.
// chunkOverlap: agle chunk me pichle ka thoda hissa repeat hota hai, taaki context na toote.
const { RecursiveCharacterTextSplitter } = require("@langchain/textsplitters");

const CHUNK_SIZE = Number(process.env.CHUNK_SIZE) || 1000;
const CHUNK_OVERLAP = Number(process.env.CHUNK_OVERLAP) || 200;

const splitter = new RecursiveCharacterTextSplitter({
  chunkSize: CHUNK_SIZE,
  chunkOverlap: CHUNK_OVERLAP,
});

// Input: LangChain Document[] (pageContent + metadata). Output: chhote Document[].
const chunkDocuments = async (docs) => {
  const chunks = await splitter.splitDocuments(docs);
  const cleaned = chunks.filter((c) => c.pageContent && c.pageContent.trim().length > 20);
  console.log(`Chunked ${docs.length} page(s) into ${cleaned.length} chunks`);
  return cleaned;
};

module.exports = chunkDocuments;
