const fs = require("fs");
const path = require("path");
const { Document: LCDocument } = require("@langchain/core/documents");
const Document = require("../models/Document");
const loadPdfDocuments = require("../services/pdfService");
const chunkDocuments = require("../services/chunkService");
const { indexChunks, deleteDocumentVectors } = require("../services/vectorStoreService");

let Tesseract, fromPath;
try {
  Tesseract = require("tesseract.js");
  console.log("Tesseract loaded");
} catch (e) {
  console.log("Tesseract not available:", e.message);
}
try {
  fromPath = require("pdf2pic").fromPath;
  console.log("pdf2pic loaded");
} catch (e) {
  console.log("pdf2pic not available:", e.message);
}

const OCR_MAX_PAGES = 3; // scanned PDF ke sirf pehle 3 page OCR hote hain (OCR slow hai)
const IMAGE_EXTENSIONS = [".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tiff"];

const extractTextFromImage = async (imagePath) => {
  if (!Tesseract) throw new Error("Tesseract not installed");

  console.log("Running OCR on:", imagePath);
  const result = await Tesseract.recognize(imagePath, "eng+hin", {
    logger: (m) => {
      if (m.status === "recognizing text") {
        console.log(`OCR Progress: ${Math.round(m.progress * 100)}%`);
      }
    },
  });
  return result.data.text || "";
};

// Text ko LangChain Document me lapetna (page number metadata ke saath)
const toDoc = (text, pageNumber = 0) =>
  new LCDocument({ pageContent: text, metadata: { loc: { pageNumber } } });

const countChars = (docs) => docs.reduce((n, d) => n + d.pageContent.replace(/\s/g, "").length, 0);

// Scanned PDF: har page ko image banao, phir Tesseract se OCR
const ocrPdfPages = async (filePath) => {
  if (!fromPath) return [];

  const tempDir = path.join(__dirname, "../uploads/temp");
  if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

  const convert = fromPath(filePath, {
    density: 300,
    saveFilename: `ocr_${Date.now()}`,
    savePath: tempDir,
    format: "png",
    width: 2480,
    height: 3508,
  });

  const docs = [];
  for (let pageNum = 1; pageNum <= OCR_MAX_PAGES; pageNum++) {
    try {
      const page = await convert(pageNum);
      if (page && page.path) {
        const pageText = await extractTextFromImage(page.path);
        if (pageText.trim()) docs.push(toDoc(pageText, pageNum));
        if (fs.existsSync(page.path)) fs.unlinkSync(page.path);
      }
    } catch (pageErr) {
      console.log(`Page ${pageNum} OCR error:`, pageErr.message);
      break;
    }
  }
  return docs;
};

// File type dekh ke text nikalo -> LangChain Document[] return karta hai
const extractDocuments = async (filePath, ext, originalName) => {
  if (ext === ".pdf") {
    let docs = [];
    let method = "langchain-pdfloader";

    try {
      docs = await loadPdfDocuments(filePath);
    } catch (pdfError) {
      console.log("PDF ERROR:", pdfError.message);
    }

    if (countChars(docs) < 100) {
      console.log("PDF has little text, trying OCR...");
      const ocrDocs = await ocrPdfPages(filePath);
      if (countChars(ocrDocs) > countChars(docs)) {
        docs = ocrDocs;
        method = "tesseract-ocr-from-pdf";
      }
    }
    return { docs, method };
  }

  if (IMAGE_EXTENSIONS.includes(ext)) {
    try {
      const text = await extractTextFromImage(filePath);
      return { docs: text.trim() ? [toDoc(text)] : [], method: "tesseract-image" };
    } catch (imgError) {
      console.log("IMAGE OCR ERROR:", imgError.message);
      return { docs: [], method: "tesseract-image" };
    }
  }

  if ([".docx", ".doc"].includes(ext)) {
    try {
      const mammoth = require("mammoth");
      const result = await mammoth.extractRawText({ path: filePath });
      return { docs: result.value?.trim() ? [toDoc(result.value)] : [], method: "mammoth" };
    } catch (docErr) {
      console.log("DOCX ERROR:", docErr.message);
      return { docs: [], method: "mammoth" };
    }
  }

  if (ext === ".txt" || ext === ".csv") {
    const text = fs.readFileSync(filePath, "utf8");
    return { docs: text.trim() ? [toDoc(text)] : [], method: "direct-read" };
  }

  return { docs: [], method: "unsupported" };
};

const uploadDocument = async (req, res) => {
  let filePath = null;
  let document = null;
  let chunkTotal = 0;

  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: "No file uploaded" });
    }

    filePath = req.file.path;
    const ext = path.extname(req.file.originalname).toLowerCase();
    const originalName = req.file.originalname;

    console.log(`\nProcessing: ${originalName} (${ext})`);

    // 1) Load: file -> text (Documents)
    const { docs, method } = await extractDocuments(filePath, ext, originalName);
    const extractedText = docs.map((d) => d.pageContent).join("\n\n");

    if (extractedText.trim().length < 10) {
      return res.status(422).json({
        success: false,
        message: `"${originalName}" se text nahi nikal paya. PDF, DOCX, TXT ya saaf image upload karo.`,
      });
    }
    console.log(`Extraction complete: ${method}, ${extractedText.length} chars`);

    // 2) Chunk
    const chunks = await chunkDocuments(docs);
    if (!chunks.length) {
      return res.status(422).json({ success: false, message: "Document me kaam ka text nahi mila." });
    }

    chunkTotal = chunks.length;

    // 3) Mongo me metadata + poora text
    document = await Document.create({
      userId: req.user.id,
      title: originalName,
      filename: originalName,
      originalName,
      content: extractedText,
      type: ext,
      size: req.file.size,
      status: "Ready",
      extractionMethod: method,
    });

    // 4) Embed + Pinecone me store
    const chunksCreated = await indexChunks({
      userId: req.user.id,
      documentId: document._id,
      filename: originalName,
      chunks,
    });

    document.chunkCount = chunksCreated;
    await document.save();

    const { content, ...documentSafe } = document.toObject();

    return res.status(201).json({
      success: true,
      message: `✅ "${originalName}" uploaded! Extracted ${extractedText.length} characters, stored ${chunksCreated} searchable chunks in Pinecone. Method: ${method}`,
      document: documentSafe,
      stats: { characters: extractedText.length, chunks: chunksCreated, method },
    });
  } catch (error) {
    console.log("UPLOAD ERROR:", error.message);

    // Adhura document mat chhodo: Mongo record + partial vectors hatao
    if (document) {
      await Document.findByIdAndDelete(document._id).catch(() => {});
      await deleteDocumentVectors({
        userId: req.user.id,
        documentId: document._id,
        chunkCount: chunkTotal,
      }).catch(() => {});
    }

    return res.status(500).json({ success: false, message: "Upload failed: " + error.message });
  } finally {
    // Text Mongo me + vectors Pinecone me hain, disk par file ki zaroorat nahi.
    if (filePath && fs.existsSync(filePath)) fs.unlink(filePath, () => {});
  }
};

const getDocuments = async (req, res) => {
  try {
    const documents = await Document.find({ userId: req.user.id })
      .select("-content")
      .sort({ createdAt: -1 });

    return res.status(200).json({ success: true, documents });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to fetch documents" });
  }
};

const deleteDocument = async (req, res) => {
  try {
    const { id } = req.params;

    // Sirf apna document delete ho sakta hai
    const document = await Document.findOne({ _id: id, userId: req.user.id });
    if (!document) {
      return res.status(404).json({ success: false, message: "Document not found" });
    }

    await deleteDocumentVectors({
      userId: req.user.id,
      documentId: document._id,
      chunkCount: document.chunkCount,
    });
    await document.deleteOne();

    return res.status(200).json({ success: true, message: "Document deleted" });
  } catch (error) {
    console.log("DELETE ERROR:", error.message);
    return res.status(500).json({ success: false, message: "Delete failed" });
  }
};

module.exports = { uploadDocument, getDocuments, deleteDocument };
