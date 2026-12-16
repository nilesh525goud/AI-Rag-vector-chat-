import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { Chunk } from '../models/Chunk.js';

const INDEX_NAME = 'vector_index';

const INDEX_DEFINITION = {
  fields: [
    {
      type: 'vector',
      path: 'embedding',
      numDimensions: 768,
      similarity: 'cosine',
    },
    {
      type: 'filter',
      path: 'tenantId',
    },
  ],
};

async function ensureVectorIndex() {
  await connectDB();

  // Ensure collection exists before creating an Atlas Search / Vector Search index
  const collections = await mongoose.connection.db
    .listCollections({ name: Chunk.collection.name })
    .toArray();

  if (collections.length === 0) {
    await Chunk.createCollection();
    console.log(`Created collection "${Chunk.collection.name}".`);
  }

  const existing = await Chunk.collection.listSearchIndexes(INDEX_NAME).toArray();
  if (existing.length > 0) {
    console.log(
      `Search index "${INDEX_NAME}" already exists (status: ${existing[0].status || 'UNKNOWN'}).`
    );
    return;
  }

  await Chunk.collection.createSearchIndex({
    name: INDEX_NAME,
    type: 'vectorSearch',
    definition: INDEX_DEFINITION,
  });

  console.log(
    `Created vector search index "${INDEX_NAME}" on ${Chunk.collection.name}. It may take a few seconds to reach READY status.`
  );
}

ensureVectorIndex()
  .catch((err) => {
    console.error('Failed to initialize vector_index:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
