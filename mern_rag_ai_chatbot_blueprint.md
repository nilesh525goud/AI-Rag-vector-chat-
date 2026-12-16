# Production-Grade MERN + RAG AI Chatbot: Architecture & Learning Blueprint

> **Goal:** Ek scalable full-stack MERN AI Chatbot banana jo **multi-format documents** (`.pdf`, `.docx`, `.txt`, `.md`, `.csv`, `.json`) ko read kare, unhe normalized **768-dim Vector Embeddings** mein convert karke **MongoDB (Docker Atlas Local ya Atlas Cloud)** mein store kare, `ChatSession` history save kare, aur user ke sawalon ka real-time **Streaming (SSE)** ke saath grounded & cited jawab de.

---

## 1. System Architecture & Data Flow

Bade projects mein hum system ko do independent pipelines mein todte hain taaki file processing aur real-time chat ek dusre ko slow na karein:

### Pipeline A: Knowledge Ingestion (Documents ko AI-Ready Banana)
```text
[React Upload UI] ──(PDF/DOCX/TXT/MD/CSV/JSON)──► [Express + Multer (Memory Buffer, 15MB limit)]
                                                             │
                                                             ▼
                                      [Document Extractor (pdf-parse v2 / mammoth / UTF-8)]
                                                             │
                                                             ▼
                                      [Boundary-Aware Overlapping Chunker (800 chars + 150 overlap)]
                                                             │
                                                             ▼
                                      [Gemini Embedding API (gemini-embedding-001 -> 768 dims, batched <=100)]
                                                             │
                                                             ▼
                                      [L2 Vector Normalization -> MongoDB (rag_chatbot.chunks + vector_index)]
```

### Pipeline B: RAG Query, Persistence & Streaming Chat (Sawal-Jawab Flow)
```text
[React Chat UI] ──(sessionId?, message, tenantId)──► [Express Chat Controller]
                                                               │
                        ┌──────────────────────────────────────┴──────────────────────────────────────┐
                        ▼                                                                             ▼
           [1. Query Embedding]                                                         [2. ChatSession Fetch/Create]
    (Question -> 768-dim L2 vector)                                                  (Load last 10 sanitized messages)
                        │                                                                             │
                        ▼                                                                             │
      [3. Dual-Mode Vector Search]                                                                    │
(Atlas/Docker $vectorSearch OR Local Cosine)                                                          │
       (Top 4 chunks, score > 0.65)                                                                   │
                        │                                                                             │
                        └──────────────────────────────────────┬──────────────────────────────────────┘
                                                               ▼
                                          [4. Grounded Prompt Assembly + Role Guard]
                                                               │
                                                               ▼
                                          [5. Gemini 2.5 Flash (temperature: 0.3, stream: true)]
                                                               │
                                                               ▼
                                          [6. Structured SSE Stream -> Save ChatSession -> React UI]
```

---

## 2. Folder Structure (Clean Separation: `backend/` & `frontend/`)

Frontend aur backend completely separate packages aur directories hain:

```text
mern-rag-chatbot/
├── docker-compose.atlas-local.yml   # Local MongoDB Atlas (mongod + mongot) on port 27018
├── mern_rag_ai_chatbot_blueprint.md # Architecture & learning reference
│
├── backend/
│   ├── config/
│   │   ├── db.js                    # Mongoose connection (explicit rag_chatbot DB)
│   │   └── aiClient.js              # Gemini OpenAI-compat client + batched L2-normalized embeddings
│   ├── models/
│   │   ├── Chunk.js                 # Document chunks + 768-dim vector + tenantId + documentId
│   │   └── ChatSession.js           # Persistent chat history + citations per session
│   ├── middleware/
│   │   └── upload.js                # Multer memoryStorage (PDF/DOCX/TXT/MD/CSV/JSON, 15MB limit)
│   ├── utils/
│   │   ├── documentExtractor.js     # Unified extractor (pdf-parse v2, mammoth, UTF-8 text)
│   │   ├── chunker.js               # Boundary-aware overlapping text splitter
│   │   ├── vectorSearch.js          # Atlas/Docker $vectorSearch + local MongoDB cosine fallback
│   │   └── ragHelpers.js            # Tenant validation, role sanitization, prompt builder, citations
│   ├── routes/
│   │   ├── ingestRoutes.js          # POST /api/ingest
│   │   ├── documentRoutes.js        # GET /api/documents, DELETE /api/documents/:documentId
│   │   ├── sessionRoutes.js         # GET/POST/DELETE /api/sessions
│   │   └── chatRoutes.js            # POST /api/chat (Vector Search -> SSE -> Save ChatSession)
│   ├── scripts/
│   │   └── initVectorIndex.js       # Programmatic vector_index setup for Docker Atlas Local
│   ├── tests/
│   │   └── rag.test.js              # Offline unit tests via node --test
│   ├── .env.example
│   ├── package.json                 # ES Modules ("type": "module")
│   └── server.js                    # Express 5 app entrypoint + global error handler
│
└── frontend/
    ├── src/
    │   ├── api/
    │   │   └── ragApi.js            # XHR upload progress, REST docs/sessions, fetch SSE stream
    │   ├── components/
    │   │   ├── Sidebar.jsx          # Tenant workspace switcher, FileUpload, Docs list, Sessions
    │   │   ├── FileUpload.jsx       # Multi-format drag-and-drop uploader + progress & chunk badge
    │   │   ├── ChatWindow.jsx       # Streaming chat area, stop button, starter prompts, composer
    │   │   └── MessageBubble.jsx    # Markdown + GFM + code copy + expandable citation badges
    │   ├── utils/
    │   │   ├── tenant.js            # Auto-generated workspace tenantId in localStorage
    │   │   ├── sseParser.js         # Chunk-safe stateful SSE decoder
    │   │   └── sseParser.test.js    # Unit tests for split network frames
    │   ├── App.jsx
    │   ├── index.css                # Tailwind CSS v4 + @tailwindcss/typography
    │   └── main.jsx
    ├── index.html
    ├── package.json
    └── vite.config.js               # Vite + Tailwind v4 + /api proxy -> localhost:5000
```

---

## 3. Core Concepts: Kya Kiya aur Kyun Kiya? (Deep Learning Guide)

### Concept 1: `multer.memoryStorage()` vs Disk Storage + Upload Limits
* **Kya kiya:** Uploaded files ko disk folder (`uploads/`) mein save karne ke bajay `multer.memoryStorage()` use kiya with **15 MB file size limit** aur extension + magic-byte validation (`%PDF-`).
* **Kyun kiya (Learning):** Cloud platforms par disk temporary hota hai; memory buffer (`req.file.buffer`) se text extract hote hi RAM garbage-collect ho jati hai. Size limit lagane se koi user 500 MB file bhej kar Node process crash (OOM) nahi kar sakta.

### Concept 2: `pdf-parse` v2 (`2.4.5`) + Multi-Format Extraction
* **Kya kiya:** `pdf-parse` v2 mein legacy `pdfParse(buffer)` function hata diya gaya hai. Hum ESM-native `PDFParse` class (`new PDFParse({ data: new Uint8Array(buffer) })` → `await parser.getText()` → `await parser.destroy()` in `finally`) use karte hain. Saath hi `.docx` ke liye `mammoth` aur `.txt`/`.md`/`.csv`/`.json` ke liye UTF-8 reader lagaya.
* **Kyun kiya (Learning):** `pdf-parse` v1 syntax latest version par `TypeError: pdfParse is not a function` crash deta hai, aur `destroy()` na chalane par PDF worker memory leak hoti hai. Also, scanned image-only PDFs empty text return karti hain—unhe `422` status ke saath cleanly reject karna zaroori hai.

### Concept 3: Boundary-Aware Overlapping Chunking (`800` chars + `150` overlap)
* **Kya kiya:** Extracted text ko ~800 character chunks mein toda with 150-char overlap, aur sentence/word boundary par snap kiya taaki shabd beech se na katein.
* **Kyun kiya (Learning):** Bade document ko ek single vector banane se semantic meaning dilute hota hai. Bina overlap kaatne par sentence do tukdon mein bat kar context kho deta hai. `800` chars (~150–250 tokens) `gemini-embedding-001` ke **2,048-token limit** ke andar comfortably rehta hai.

### Concept 4: `gemini-embedding-001` (`dimensions: 768`), Batching & L2 Normalization
* **Kya kiya:** `dimensions: 768` pass kiya, chunks ko `<= 100` ke sub-batches mein embed kiya, aur har vector par **manual L2 normalization** (`v / ||v||`) lagaya.
* **Kyun kiya (Learning):** Google documentation ke mutabik `gemini-embedding-001` jab `3072` se `768` dimensions par truncate hota hai (Matryoshka Representation Learning), to **vectors automatically normalize nahi hote**. Manual L2 normalization se har vector ki length `1.0` hoti hai, jisse cosine similarity aur dot product accurate rehte hain aur Atlas storage `4x` kam lagti hai.

### Concept 5: MongoDB Atlas `$vectorSearch` Score Math & Dual-Mode Search
* **Kya kiya:** Atlas/Docker Atlas Local mein `similarity: "cosine"` use hota hai, aur `VECTOR_SEARCH_MODE=auto` default rakha gaya hai (jo standard local `mongod` par Node.js cosine fallback chalata hai).
* **Kyun kiya (Learning):** Raw mathematical cosine `[-1, 1]` ke beech hota hai; MongoDB Atlas usse `[0, 1]` par map karta hai formula `(1 + cos(θ)) / 2` se. Iska matlab `vectorSearchScore > 0.65` ka raw cosine `0.30` hota hai (moderate-to-good filter). Agar strict fact-matching chahiye ho to `.env` mein `VECTOR_SCORE_THRESHOLD=0.72` set kar sakte hain. Note: `score` filtering `$vectorSearch` ke **baad** pipeline/JS mein hoti hai.

### Concept 6: SSE Security & Protocol Best Practices
* **Kya kiya:**
  1. **Role Allowlist (Anti-Prompt Injection):** Server client ke bheje kisi bhi `system` role ko strip karke sirf `user`/`assistant` allow karta hai; grounded system prompt hamesha server par banta hai.
  2. **Structured SSE JSON Frames:** Har event `{ type: "session" | "citations" | "delta" | "done" | "error", ... }` format mein bheja jata hai.
  3. **Post-Header Error Handling:** Headers (`Content-Type: text/event-stream`) send hone ke baad error aaye to `res.status(500)` ki jagah SSE `error` event emit hota hai taaki `ERR_HTTP_HEADERS_SENT` crash na ho.
  4. **Disconnect Cleanup:** `req.on('close')` par `AbortController` upstream Gemini stream cancel karta hai taaki API tokens waste na hon.
  5. **Chunk-Safe Client Parser:** Network packets `data: {...}\n\n` ko beech se tod sakte hain, isliye `sseParser.js` buffer accumulate karke JSON parse karta hai.

---

## 4. Package-by-Package Learning Reference

### Backend (`backend/package.json`)
| Package | Role in Project | Kyun Use Kiya? |
| :--- | :--- | :--- |
| **`express` (5.x)** | Web API & SSE HTTP server | Routes (`/api/ingest`, `/api/chat`, `/api/sessions`, `/api/documents`) aur Express 5 built-in async error handling. |
| **`mongoose` (9.x)** | MongoDB ODM (Schemas & Queries) | `Chunk` aur `ChatSession` schemas validate karne, DB `rag_chatbot` explicitly bind karne, aur `$vectorSearch` aggregation chalane ke liye. |
| **`openai` (7.x)** | Official OpenAI Node SDK | Gemini ke OpenAI-compatible endpoint (`baseURL`) ke zariye `gemini-embedding-001` aur `gemini-2.5-flash` streaming call karne ke liye. |
| **`multer` (2.x)** | Multipart form-data file upload middleware | Browser se aaye uploaded files ko disk ke bajay `req.file.buffer` (RAM) mein securely lene ke liye with 15MB limit. |
| **`pdf-parse` (2.4+)** | PDF text extractor (`PDFParse` class) | Native ESM support aur page-wise text extraction (`getText()` + `destroy()`). |
| **`mammoth`** | `.docx` Word document extractor | Microsoft Word `.docx` XML files se clean plain text (`extractRawText`) nikalne ke liye. |
| **`cors`** | Cross-Origin Resource Sharing middleware | React frontend (`localhost:5173`) aur backend (`localhost:5000`) ke beech browser requests allow karne ke liye. |
| **`dotenv`** | Environment variable loader | `.env` file se `GEMINI_API_KEY`, `MONGO_URI`, aur thresholds `process.env` mein load karne ke liye. |

### Frontend (`frontend/package.json`)
| Package | Role in Project | Kyun Use Kiya? |
| :--- | :--- | :--- |
| **`react` & `react-dom`** | UI component library | Interactive split-screen chat dashboard, state management, aur real-time token rendering. |
| **`vite` & `@vitejs/plugin-react`** | Modern build tool & dev server | Instant HMR dev server aur `/api` proxy taaki local dev mein CORS friction na rahe. |
| **`tailwindcss`, `@tailwindcss/vite`, `@tailwindcss/typography`** | Utility CSS v4 + prose styling | Fast responsive dark UI aur AI ke Markdown output (`headings`, `lists`, `code`, `tables`) ko readable `prose` style dene ke liye. |
| **`react-markdown` & `remark-gfm`** | Safe Markdown + GitHub tables/lists renderer | AI ke streaming response ko safe React elements mein convert karne ke liye (bina raw `dangerouslySetInnerHTML` XSS risk ke). |
| **`lucide-react`** | Lightweight SVG icon pack | Upload, file badges, trash, copy code, stop streaming, aur sidebar toggle icons ke liye. |

---

## 5. MongoDB Setup Checklist (Docker Atlas Local on Port `27018` ya Atlas Cloud)

### Option A: Docker Atlas Local (`27018` — Recommended for Local Dev)
1. Project root par container start karein:
   ```powershell
   docker compose -f docker-compose.atlas-local.yml up -d
   ```
2. `backend/.env` mein `MONGO_URI` set karein (`?directConnection=true` zaroori hai!):
   ```env
   MONGO_URI=mongodb://127.0.0.1:27018/rag_chatbot?directConnection=true
   MONGO_DB_NAME=rag_chatbot
   VECTOR_SEARCH_MODE=auto
   ```
3. Vector Search Index (`vector_index`) create karein (container ready hone ke ~15–20 sec baad):
   ```powershell
   cd backend; npm run init-index
   ```

### Option B: MongoDB Atlas Cloud
1. Cluster mein **`rag_chatbot`** database aur **`chunks`** collection banayein.
2. Atlas Search → Create Vector Search Index (**`vector_index`**) mein yeh JSON paste karein:
   ```json
   {
     "fields": [
       { "type": "vector", "path": "embedding", "numDimensions": 768, "similarity": "cosine" },
       { "type": "filter", "path": "tenantId" }
     ]
   }
   ```
3. `MONGO_URI` mein `/rag_chatbot` database path zaroor shamil karein (varna Mongoose `test` DB par chala jayega).

---

## 6. Testing & Verification Checklist

1. **Automated Offline Tests:** `cd backend; npm test` aur `cd frontend; node --test src/utils/sseParser.test.js; npm run build`.
2. **Multi-Format Ingestion Test:** Ek `.pdf` aur ek `.docx` ya `.txt` upload karein; upload progress bar, chunk count confirmation, aur MongoDB `rag_chatbot.chunks` mein `embedding.length === 768` (L2 norm `~1.0`) verify karein.
3. **Grounded Answer & Citations Test:** Uploaded document ke facts par sawal puchein—live streaming aur source citation badges (`sourceFile`, page, score `%`) verify karein.
4. **ChatSession Persistence Test:** Page reload karke left sidebar mein saved session dobara kholein aur verify karein ki poori chat aur citations MongoDB `chatsessions` se load ho rahi hain.
5. **Anti-Hallucination Test:** Koi aisa sawal puchein jo docs mein nahi hai—verify karein ki AI guess karne ke bajay clearly mana kare.
6. **Streaming Network Check:** Browser DevTools → **Network Tab** → `/api/chat` click karein → **Headers** mein `Content-Type: text/event-stream` aur **Response** mein incremental JSON `data:` chunks verify karein. *(Note: Chrome ka `EventStream` tab sirf `GET EventSource` ke liye hota hai, `fetch POST` streams `Response`/live UI mein dikhte hain.)*
