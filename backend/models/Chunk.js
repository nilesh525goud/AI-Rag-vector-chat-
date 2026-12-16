import mongoose from 'mongoose';

const chunkSchema = new mongoose.Schema(
  {
    tenantId: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    documentId: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    sourceFile: {
      type: String,
      required: true,
      trim: true,
    },
    fileType: {
      type: String,
      required: true,
      trim: true,
    },
    chunkIndex: {
      type: Number,
      required: true,
    },
    pageNumber: {
      type: Number,
      default: null,
    },
    content: {
      type: String,
      required: true,
    },
    embedding: {
      type: [Number],
      required: true,
      validate: {
        validator: (value) => Array.isArray(value) && value.length === 768,
        message: 'Embedding must contain exactly 768 dimensions.',
      },
    },
  },
  {
    timestamps: true,
    collection: 'chunks',
  }
);

chunkSchema.index({ tenantId: 1, documentId: 1, chunkIndex: 1 });

export const Chunk = mongoose.model('Chunk', chunkSchema);
