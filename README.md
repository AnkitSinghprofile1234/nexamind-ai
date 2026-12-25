# NexaMind AI – Intelligent EdTech Platform

An AI-powered learning platform that transforms documents and learning resources into interactive knowledge experiences using Retrieval-Augmented Generation (RAG), Google Gemini, and Pinecone.

NexaMind AI enables users to upload learning materials, ask context-aware questions, generate quizzes, and explore information through an intelligent interface.

## Key Features

- **AI-Powered Document Q&A:** Ask questions and receive context-aware answers based on uploaded documents.
- **Retrieval-Augmented Generation (RAG):** Process documents into chunks, generate embeddings, and retrieve relevant context using Pinecone.
- **Intelligent Chat:** Interact with an AI assistant for document-based learning and information retrieval.
- **Automated Quiz Generation:** Generate quizzes to support learning and knowledge assessment.
- **Document Management:** Upload, manage, and organize learning documents.
- **Knowledge Graph:** Explore relationships between information through graph-based visualization.
- **User Authentication:** Secure user registration, login, and protected application routes.
- **Learning Dashboard:** Access learning activities and platform insights through a centralized interface.

## Technology Stack

| Category | Technologies |
|---|---|
| Frontend | React.js, Vite, JavaScript |
| UI | Material UI, Tailwind CSS |
| Backend | Node.js, Express.js |
| Database | MongoDB Atlas |
| AI Integration | Google Gemini |
| RAG Framework | LangChain |
| Vector Database | Pinecone |
| Authentication | JWT, bcryptjs |
| Document Processing | PDF parsing, Mammoth, Tesseract.js |
| Deployment | Railway, Vercel |

## System Architecture

### Document Processing Pipeline

1. User uploads a document.
2. Backend extracts text from the uploaded content.
3. Extracted text is divided into smaller chunks.
4. Gemini generates vector embeddings.
5. Embeddings are stored in Pinecone for semantic retrieval.

### RAG-Based Question Answering

1. User submits a question.
2. The system processes and prepares the query.
3. Relevant document chunks are retrieved from Pinecone.
4. Retrieved context is passed to Google Gemini.
5. Gemini generates a context-aware response.

## Project Structure

```text
nexamind-ai/
│
├── client/
│   ├── public/
│   └── src/
│       ├── api/
│       ├── assets/
│       ├── components/
│       ├── contexts/
│       ├── layouts/
│       ├── pages/
│       ├── App.jsx
│       └── main.jsx
│
├── server/
│   ├── config/
│   ├── controllers/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── scripts/
│   ├── services/
│   ├── tests/
│   └── server.js
│
├── .gitignore
├── package.json
└── README.md
```

## Getting Started

### Prerequisites

- Node.js 20 or later
- MongoDB Atlas account
- Google Gemini API key
- Pinecone account and API key

### 1. Clone the Repository

```bash
git clone https://github.com/AnkitSinghprofile1234/nexamind-ai.git

cd nexamind-ai
```

### 2. Configure Backend Environment

```bash
cd server

npm install

cp .env.example .env
```

Configure the following environment variables in `server/.env`:

```env
PORT=5000
NODE_ENV=development

MONGO_URI=your_mongodb_connection_string

JWT_SECRET=your_secure_jwt_secret

GEMINI_API_KEY=your_gemini_api_key

GEMINI_CHAT_MODEL=gemini-3.6-flash
GEMINI_EMBEDDING_MODEL=gemini-embedding-001

EMBEDDING_DIMENSION=768

PINECONE_API_KEY=your_pinecone_api_key
PINECONE_INDEX_NAME=nexamind
```

Create a Dense Pinecone index with:
- Dimension: 768
- Metric: cosine
- Deployment: Serverless

Ensure the embedding model and index dimensions match.

### 3. Start the Backend

```bash
npm run check
npm run dev
```

Backend runs at:

`http://localhost:5000`

### 4. Configure and Start Frontend

Open another terminal:

```bash
cd client

npm install

npm run dev
```

Frontend runs at:

`http://localhost:3000`

## Testing

Run the offline RAG mock test from the server directory:

```bash
node tests/rag.mock.test.js
```

## Deployment

The project includes Railway configuration for backend deployment.

For deployment:

1. Connect the GitHub repository to Railway.
2. Configure the required backend environment variables.
3. Set `NODE_ENV=production`.
4. Use the provided Railway configuration.
5. If hosting the frontend separately, configure `VITE_API_URL` and backend `CLIENT_URL`.

## Environment & Security

- Never commit API keys, database credentials, or JWT secrets.
- Keep environment variables in local `.env` files.
- Use `.env.example` as a configuration reference.

## Author

**Ankit Singh**

GitHub: [AnkitSinghprofile1234](https://github.com/AnkitSinghprofile1234)

---

*Building intelligent and scalable learning experiences with Generative AI and modern web technologies.*
