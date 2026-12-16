const TENANT_ID_PATTERN = /^[a-zA-Z0-9._-]{2,100}$/;

/**
 * Validates and returns a clean workspace/tenant ID.
 */
export function validateTenantId(rawTenantId) {
  const tenantId = typeof rawTenantId === 'string' ? rawTenantId.trim() : '';
  if (!TENANT_ID_PATTERN.test(tenantId)) {
    const err = new Error(
      'Invalid or missing tenantId. Use 2-100 alphanumeric, dot, underscore, or hyphen characters.'
    );
    err.statusCode = 400;
    throw err;
  }
  return tenantId;
}

/**
 * Strips any untrusted roles (e.g. client-injected "system" messages) and limits history length.
 */
export function sanitizeHistoryMessages(messages, maxMessages = 10) {
  if (!Array.isArray(messages)) {
    return [];
  }

  const sanitized = [];
  for (const msg of messages) {
    if (!msg || typeof msg !== 'object') {
      continue;
    }
    if (msg.role !== 'user' && msg.role !== 'assistant') {
      continue;
    }
    const content = typeof msg.content === 'string' ? msg.content.trim() : '';
    if (!content) {
      continue;
    }
    sanitized.push({ role: msg.role, content });
  }

  return sanitized.slice(-maxMessages);
}

/**
 * Builds the strict server-side RAG system prompt from retrieved chunks.
 */
export function buildGroundedSystemPrompt(chunks) {
  if (!Array.isArray(chunks) || chunks.length === 0) {
    return [
      'You are a precise, helpful document-grounded AI assistant.',
      'Retrieved Knowledge Base Context: (NONE — no relevant excerpts matched the similarity threshold).',
      'STRICT RULES:',
      '1. You MUST NOT answer factual questions from outside knowledge or guess.',
      '2. Clearly inform the user that the uploaded documents in this workspace do not contain information to answer their question, and invite them to upload a relevant document or rephrase.',
      '3. Respond in the same language/style as the user (e.g., English or Hinglish).',
    ].join('\n');
  }

  const contextBlocks = chunks
    .map((chunk, index) => {
      const pageLabel = chunk.pageNumber ? ` | Page ${chunk.pageNumber}` : '';
      const scorePct = typeof chunk.score === 'number' ? `${Math.round(chunk.score * 100)}%` : 'N/A';
      return `[Excerpt ${index + 1} | Source: ${chunk.sourceFile}${pageLabel} | Relevance: ${scorePct}]\n${chunk.content}`;
    })
    .join('\n\n---\n\n');

  return [
    'You are a precise, helpful document-grounded AI assistant.',
    'Answer the user ONLY using the Retrieved Knowledge Base Context below.',
    'STRICT RULES:',
    '1. Do NOT invent, extrapolate, or rely on outside facts not present in the context.',
    '2. If the retrieved context only partially answers or does not contain the answer, explicitly state what is missing rather than guessing.',
    '3. Reference source filenames (and page numbers when provided) naturally when stating facts.',
    '4. Format responses cleanly with Markdown (headings, bullet points, or code blocks where helpful).',
    '',
    '### Retrieved Knowledge Base Context:',
    contextBlocks,
  ].join('\n');
}

/**
 * Deduplicates matched chunks into clean source citation badges sorted by relevance score.
 */
export function formatCitations(chunks) {
  if (!Array.isArray(chunks) || chunks.length === 0) {
    return [];
  }

  const grouped = new Map();

  for (const chunk of chunks) {
    const key = chunk.documentId || chunk.sourceFile;
    const existing = grouped.get(key);
    const snippet = String(chunk.content || '').slice(0, 220).trim();
    const score = typeof chunk.score === 'number' ? Number(chunk.score.toFixed(4)) : 0;

    if (!existing) {
      grouped.set(key, {
        documentId: chunk.documentId || null,
        sourceFile: chunk.sourceFile,
        score,
        pages: chunk.pageNumber ? [chunk.pageNumber] : [],
        excerpt: snippet.length === 220 ? `${snippet}...` : snippet,
      });
    } else {
      if (score > existing.score) {
        existing.score = score;
        existing.excerpt = snippet.length === 220 ? `${snippet}...` : snippet;
      }
      if (chunk.pageNumber && !existing.pages.includes(chunk.pageNumber)) {
        existing.pages.push(chunk.pageNumber);
        existing.pages.sort((a, b) => a - b);
      }
    }
  }

  return Array.from(grouped.values()).sort((a, b) => b.score - a.score);
}

/**
 * Generates a concise chat session title from the first user prompt.
 */
export function deriveSessionTitle(message) {
  const cleaned = String(message || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) {
    return 'New Chat';
  }
  return cleaned.length > 52 ? `${cleaned.slice(0, 52).trim()}...` : cleaned;
}
