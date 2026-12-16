import mongoose from 'mongoose';

/**
 * Connects Mongoose explicitly to the configured RAG database (default: rag_chatbot)
 * so Atlas Vector Search queries never miss due to defaulting to the `test` database.
 */
export async function connectDB() {
  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) {
    throw new Error('MONGO_URI is missing in environment variables.');
  }

  const dbName = process.env.MONGO_DB_NAME || 'rag_chatbot';
  const conn = await mongoose.connect(mongoUri, { dbName });
  console.log(`MongoDB connected: ${conn.connection.host} (db: ${conn.connection.name})`);
  return conn;
}
