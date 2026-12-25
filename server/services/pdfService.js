// PDF se text nikalna (LangChain PDFLoader). Har page ek Document banta hai,
// metadata.loc.pageNumber me page number hota hai (citations ke kaam aata hai).
// Scanned PDF me text nahi milta, to documentController me OCR fallback chalta hai.
const { PDFLoader } = require("@langchain/community/document_loaders/fs/pdf");

const loadPdfDocuments = async (filePath) => {
  const loader = new PDFLoader(filePath);
  return loader.load();
};

module.exports = loadPdfDocuments;
