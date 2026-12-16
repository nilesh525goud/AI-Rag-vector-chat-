let loggedFallbackNotice = false;

/**
 * Computes MongoDB Atlas-compatible normalized cosine similarity in [0, 1]:
 * vectorSearchScore = (1 + cos(a, b)) / 2
 */
export function normalizedCosineScore(vecA, vecB) {
  if (!Array.isArray(vecA) || !Array.isArray(vecB) || vecA.length !== vecB.length || vecA.length === 0) {
    return 0;
  }

  let dot = 0;
  let normASq = 0;
  let normBSq = 0;

  for (let i = 0; i < vecA.length; i += 1) {
    const a = vecA[i];
    const b = vecB[i];
    dot += a * b;
    normASq += a * a;
    normBSq += b * b;
  }

  const denom = Math.sqrt(normASq) * Math.sqrt(normBSq);
  if (denom === 0) {
    return 0;
  }

  const rawCosine = Math.max(-1, Math.min(1, dot / denom));
  return (1 + rawCosine) / 2;
}

/**
 * Pure helper to rank candidate chunk documents by normalized cosine similarity.
 */
export function rankLocalChunks(chunks, queryVector, { limit = 4, minScore = 0.78 } = {}) {
  const scored = [];

  for (const chunk of chunks) {
    const score = normalizedCosineScore(queryVector, chunk.embedding);
    if (score > minScore) {
      scored.push({
        _id: chunk._id,
        documentId: chunk.documentId,
        sourceFile: chunk.sourceFile,
        fileType: chunk.fileType,
        pageNumber: chunk.pageNumber ?? null,
        chunkIndex: chunk.chunkIndex,
        content: chunk.content,
        score,
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}

function logNearbyMatches({ engine, candidates, minScore }) {
  console.log(`\n[vectorSearch:${engine}] Top ${candidates.length} nearby chunks (threshold > ${minScore}):`);
  if (candidates.length === 0) {
    console.log('  (no chunks found for this workspace)');
    return;
  }

  candidates.forEach((doc, idx) => {
    const rawScore = typeof doc.score === 'number' ? doc.score : 0;
    const score = Number(rawScore.toFixed(4));
    const passed = rawScore > minScore;
    const preview = String(doc.content || '').replace(/\s+/g, ' ').slice(0, 110);
    console.log(
      `  #${idx + 1} | score=${score} | passed=${passed} | ${doc.sourceFile} (p.${doc.pageNumber ?? '?'}, chunk #${doc.chunkIndex}) -> "${preview}..."`
    );
  });
}

function isVectorSearchUnsupportedError(error) {
  const message = String(error?.message || '');
  const code = error?.code;
  return (
    code === 40324 ||
    code === 31082 ||
    message.includes('$vectorSearch') ||
    message.includes('SearchNotEnabled') ||
    message.includes('mongot') ||
    message.includes('Atlas')
  );
}

async function runAtlasVectorSearch({ ChunkModel, tenantId, queryVector, limit, minScore }) {
  const numCandidates = Math.max(limit * 15, 60);

  const results = await ChunkModel.aggregate([
    {
      $vectorSearch: {
        index: 'vector_index',
        path: 'embedding',
        queryVector,
        filter: { tenantId },
        numCandidates,
        limit,
      },
    },
    {
      $project: {
        documentId: 1,
        sourceFile: 1,
        fileType: 1,
        pageNumber: 1,
        chunkIndex: 1,
        content: 1,
        score: { $meta: 'vectorSearchScore' },
      },
    },
  ]);

  logNearbyMatches({ engine: 'atlas', candidates: results, minScore });
  return results.filter((doc) => typeof doc.score === 'number' && doc.score > minScore);
}

async function runLocalVectorSearch({ ChunkModel, tenantId, queryVector, limit, minScore }) {
  const chunks = await ChunkModel.find(
    { tenantId },
    {
      documentId: 1,
      sourceFile: 1,
      fileType: 1,
      pageNumber: 1,
      chunkIndex: 1,
      content: 1,
      embedding: 1,
    }
  ).lean();

  const topNearby = rankLocalChunks(chunks, queryVector, { limit, minScore: -1 });
  logNearbyMatches({ engine: 'local', candidates: topNearby, minScore });
  return topNearby.filter((doc) => doc.score > minScore);
}

/**
 * Dual-mode vector search supporting Atlas / Docker Atlas Local ($vectorSearch)
 * and automatic local Node.js cosine fallback for plain MongoDB Community Server.
 */
export async function searchRelevantChunks({
  ChunkModel,
  tenantId,
  queryVector,
  limit = 4,
  minScore = Number(process.env.VECTOR_SCORE_THRESHOLD || 0.78),
  mode = process.env.VECTOR_SEARCH_MODE || 'auto',
}) {
  if (mode === 'local') {
    const results = await runLocalVectorSearch({ ChunkModel, tenantId, queryVector, limit, minScore });
    return { results, engine: 'local' };
  }

  try {
    const results = await runAtlasVectorSearch({ ChunkModel, tenantId, queryVector, limit, minScore });
    return { results, engine: 'atlas' };
  } catch (error) {
    if (mode === 'auto' && isVectorSearchUnsupportedError(error)) {
      if (!loggedFallbackNotice) {
        console.warn(
          '[vectorSearch] $vectorSearch is unavailable on this MongoDB instance; falling back to local cosine similarity.'
        );
        loggedFallbackNotice = true;
      }
      const results = await runLocalVectorSearch({ ChunkModel, tenantId, queryVector, limit, minScore });
      return { results, engine: 'local-fallback' };
    }
    throw error;
  }
}
