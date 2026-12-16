# MERN + RAG AI Chatbot

Full-stack Retrieval-Augmented Generation (RAG) AI Chatbot built with **MongoDB, Express 5, React 19, Vite, Tailwind CSS v4, and Google Gemini** (`gemini-embedding-001` + `gemini-2.5-flash`).

## Features

- **Multi-Format Document Ingestion (`POST /api/ingest`):** Upload `.pdf`, `.docx`, `.txt`, `.md`, `.csv`, and `.json` files (up to 15 MB) via `multer.memoryStorage()`.
- **Smart Chunking & Embeddings:** Boundary-aware overlapping text chunker (`800` chars, `150` overlap) + batched L2-normalized `768`-dim embeddings via `gemini-embedding-001` (OpenAI-compatible endpoint).
- **Dual-Mode Vector Search:** Native MongoDB Atlas / Docker Atlas Local `$vectorSearch` (`HNSW` index `vector_index` with `tenantId` pre-filtering) and automatic Node.js cosine similarity fallback on plain local MongoDB.
- **Grounded SSE Streaming (`POST /api/chat`):** Real-time token-by-token Server-Sent Events streaming (`gemini-2.5-flash`, `temperature: 0.3`), calibrated similarity threshold (`0.78`), server-side role sanitization, `AbortController` disconnect cleanup, and expandable source citations.
- **Persistent Workspaces & Chat History:** Multi-tenant `tenantId` isolation, document listing/deletion (`/api/documents`), and persistent MongoDB conversation history (`ChatSession` via `/api/sessions`).

## Project Structure

```text
├── docker-compose.atlas-local.yml   # Local MongoDB Atlas (mongod + mongot) on port 27018
├── mern_rag_ai_chatbot_blueprint.md # Architecture & learning guide
├── backend/                         # Express 5 + Mongoose 9 ESM API server
│   ├── config/                      # MongoDB connection & Gemini OpenAI-compat client
│   ├── middleware/                  # Multer memory upload & file validation
│   ├── models/                      # Chunk (768-dim) & ChatSession schemas
│   ├── routes/                      # ingest, documents, sessions, chat (SSE)
│   ├── scripts/                     # initVectorIndex.js for Docker Atlas Local
│   ├── tests/                       # Node native unit tests (node --test)
│   └── utils/                       # documentExtractor, chunker, vectorSearch, ragHelpers
└── frontend/                        # React 19 + Vite + Tailwind CSS v4 UI
    └── src/
        ├── api/                     # XHR upload progress + fetch ReadableStream SSE client
        ├── components/              # Sidebar, FileUpload, ChatWindow, MessageBubble
        └── utils/                   # tenant workspace helper + chunk-safe sseParser
```

## Quick Start

### 1. Start MongoDB Atlas Local (Docker on Port `27018`)
```powershell
docker compose -f docker-compose.atlas-local.yml up -d
```

### 2. Configure & Start Backend
```powershell
cd backend
npm install
Copy-Item .env.example .env
# Edit backend/.env and set GEMINI_API_KEY
npm run init-index
npm run dev
```

### 3. Configure & Start Frontend
```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

## Automated Tests

```powershell
cd backend; npm test
cd frontend; npm test; npm run build
```
