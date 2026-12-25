# NexaMind AI (LangChain + Gemini + Pinecone)

Notes upload karo, unse sawal pucho (RAG) aur quiz banao.

## Flow
Upload: file -> text (OCR agar zaroorat ho) -> chunks -> Gemini embeddings -> Pinecone
Chat: sawal -> query rewrite -> Pinecone search -> Gemini jawab

## Zaroorat
- Node.js 20 ya naya (latest LTS best)
- MongoDB Atlas connection string
- Gemini API key: https://aistudio.google.com/apikey
- Pinecone API key: https://app.pinecone.io

## 1. Pinecone index (ek baar)
Name `nexamind`, type Dense, dimension `768`, metric `cosine`, Serverless.
Custom/manual configuration chuno (integrated embedding model nahi).

## 2. Env file
    cd server
    cp .env.example .env        # Windows: copy .env.example .env
`.env` me MONGO_URI, JWT_SECRET, GEMINI_API_KEY, PINECONE_API_KEY bharo.

## 3. Backend (terminal 1)
    cd server
    npm install
    npm run check    # Gemini + Pinecone setup verify
    npm run dev      # http://localhost:5000

## 4. Frontend (terminal 2)
    cd client
    npm install
    npm run dev      # http://localhost:3000

## Extra
- `npm test` nahi, offline test: `node tests/rag.mock.test.js` (server folder)
- Purane MongoDB documents Pinecone me daalne ke liye: `npm run reindex` (sirf ek baar)
- Scanned PDF OCR ke liye GraphicsMagick aur Ghostscript install hone chahiye

## Deploy (Railway, single service)
GitHub par push karo, Railway me repo connect karo, `server/.env` wale variables add karo
(NODE_ENV=production). Build/start `railway.toml` se chalega.
Frontend alag host karo to `VITE_API_URL` = backend URL set karo, backend me `CLIENT_URL` = frontend URL.
