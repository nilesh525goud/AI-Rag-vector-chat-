import OpenAI from 'openai';

const GEMINI_OPENAI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/openai/';
const DEFAULT_EMBEDDING_DIMENSIONS = 768;
const MAX_EMBEDDING_BATCH_SIZE = 100;

let cachedClient = null;

/**
 * Returns a lazily initialized OpenAI-compatible Gemini client.
 * Lazy initialization keeps pure utility modules testable without an API key.
 */
export function getAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'your_gemini_api_key_here') {
    const err = new Error('GEMINI_API_KEY is not configured in backend/.env.');
    err.statusCode = 500;
    throw err;
  }

  if (!cachedClient) {
    cachedClient = new OpenAI({
      apiKey,
      baseURL: GEMINI_OPENAI_BASE_URL,
    });
  }

  return cachedClient;
}

/**
 * L2-normalizes a numeric vector to unit length.
 * Required by Google AI docs when truncating gemini-embedding-001 via MRL (e.g., 768 dims).
 */
export function l2Normalize(vector) {
  if (!Array.isArray(vector) || vector.length === 0) {
    throw new Error('Embedding vector must be a non-empty array.');
  }

  let sumSquares = 0;
  for (let i = 0; i < vector.length; i += 1) {
    const value = vector[i];
    sumSquares += value * value;
  }

  const norm = Math.sqrt(sumSquares);
  if (norm === 0) {
    return vector.map(() => 0);
  }

  return vector.map((value) => value / norm);
}

/**
 * Generates batched, L2-normalized embeddings for an array of strings.
 */
export async function embedTexts(
  texts,
  { dimensions = DEFAULT_EMBEDDING_DIMENSIONS, batchSize = MAX_EMBEDDING_BATCH_SIZE } = {}
) {
  if (!Array.isArray(texts) || texts.length === 0) {
    return [];
  }

  const client = getAiClient();
  const model = process.env.EMBEDDING_MODEL || 'gemini-embedding-001';
  const safeBatchSize = Math.max(1, Math.min(batchSize, MAX_EMBEDDING_BATCH_SIZE));
  const embeddings = [];

  for (let i = 0; i < texts.length; i += safeBatchSize) {
    const batch = texts.slice(i, i + safeBatchSize);
    const response = await client.embeddings.create({
      model,
      input: batch,
      dimensions,
    });

    const sorted = [...response.data].sort((a, b) => a.index - b.index);
    for (const item of sorted) {
      const normalized = l2Normalize(item.embedding);
      if (normalized.length !== dimensions) {
        throw new Error(
          `Expected ${dimensions}-dim embedding from ${model}, received ${normalized.length}.`
        );
      }
      embeddings.push(normalized);
    }
  }

  return embeddings;
}
