# Paperchat

A small Next.js RAG application for asking questions about PDF documents. Upload a text-based PDF on **Documents**, then ask questions on **Chat**. Answers use the most relevant passages from all ready documents and link cited passages to their PDF page. Questions are currently independent: earlier chat messages are not sent as context.

## Requirements

- Node.js 22.18 or later.
- Docker Desktop with Docker Compose for the local PostgreSQL database, or an existing PostgreSQL database with `pgvector`.
- An OpenAI API key with access to embeddings and chat completions. Uploads and questions incur API costs.

## Setup

1. Install dependencies with `npm install`.
2. Start Docker Desktop, then start the local database:

   ```bash
   docker compose up -d
   docker compose ps
   ```

   Wait until the `db` service is healthy. On first startup, Docker creates the database and runs [`db/schema.sql`](db/schema.sql), which enables `vector` and creates the tables. The database is bound to `127.0.0.1:5432` and uses a persistent Docker volume.
3. Create `.env.local` in the project root:

   ```dotenv
   DATABASE_URL=postgresql://paperchat:local-dev-password@localhost:5432/paperchat
   OPENAI_API_KEY=your_openai_api_key
   # Optional; defaults to gpt-4o-mini
   OPENAI_CHAT_MODEL=gpt-4o-mini
   ```

   The database password is for local development only. Keep the OpenAI key private.
4. Run `npm run dev`, open `http://localhost:3000/documents`, and upload a PDF. When it shows **Ready**, open **Chat** and ask a question.

## Testing

- `npm test` runs the colocated Vitest unit and API tests once; `npm run test:watch` runs them in watch mode. Tests use `.test.ts` or `.test.tsx` alongside their source files.
- `npm run test:coverage` generates a coverage report for app code and server utilities in `coverage/`.
- Install Chromium once with `npx playwright install chromium`, then run `npm run test:e2e`. Playwright starts a Next.js development server on `127.0.0.1:3100`, which must be free, using a separate `.next-playwright/` build directory. The browser tests mock API responses, so they do not require a database or OpenAI key and do not test the real services.

Run `npm test`, `npm run test:e2e`, `npm run lint`, and `npm run build` to validate changes.

Stop the database with `docker compose down`; the named volume and documents remain available the next time you run `docker compose up -d`. The initialization script runs only when the volume is first created. If the schema changes later, apply the necessary migrations explicitly; to reapply the current idempotent schema, run `docker compose exec -T db psql -U paperchat -d paperchat < db/schema.sql`.

If port 5432 is already in use, change the host port in [`compose.yaml`](compose.yaml) and update `DATABASE_URL` to match. To use an existing PostgreSQL service instead, execute [`db/schema.sql`](db/schema.sql) in that database and set `DATABASE_URL` to its connection URL, including any TLS options required by the provider. URL-encode special characters in its password.

## How it works

The server extracts each page's text, splits it into overlapping passages, embeds them with OpenAI `text-embedding-3-small`, and stores the PDF and embeddings in Postgres. For a question it embeds the query, retrieves six passages using cosine distance, and asks the chat model to answer from them with numbered citations. PDF content and questions are sent to OpenAI; PDF bytes and extracted passages are stored in the database.

The MVP supports text-based PDFs up to 10 MB, 150 pages, and 300 passages. Scanned PDFs require OCR and are not supported. Processing runs during the upload request, so the server must stay running; if it is interrupted, a document may remain in the processing state and must be removed from the database before re-uploading. PDF parsing or provider failures appear as **Failed**. The app does not yet include deletion, document selection, conversation persistence, background processing, or OCR.

**Security:** This is a local, single-user prototype. It has no authentication, authorization, tenant isolation, rate limiting, or abuse protection. Anyone with access to the app can upload, query, and read every stored document and use the configured API key. Do not expose it publicly or use it for sensitive documents without adding those controls and reviewing your providers' data policies. Retrieved document text is untrusted; citations and generated answers can be incorrect and should be checked.
