import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { MongoClient } from 'mongodb';

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)) });

const production = process.env.NODE_ENV === 'production';
const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017';

if (production && !uri.startsWith('mongodb+srv://')) {
  throw new Error('Configura MONGODB_URI con una conexión mongodb+srv:// de MongoDB Atlas.');
}

export const client = new MongoClient(uri, {
  maxPoolSize: Number.parseInt(process.env.MONGODB_MAX_POOL_SIZE || '10', 10),
  minPoolSize: 0,
  serverSelectionTimeoutMS: 5_000,
  connectTimeoutMS: 5_000,
  ...(production ? { tls: true, tlsAllowInvalidCertificates: false } : {}),
});

export function getCollection() {
  const database = process.env.MONGODB_DB || 'catalogo';
  const collection = process.env.MONGODB_COLLECTION || 'products';
  return client.db(database).collection(collection);
}

export async function pingDatabase() {
  const collectionName = process.env.MONGODB_COLLECTION || 'products';
  return client.db(process.env.MONGODB_DB || 'catalogo')
    .collection(collectionName)
    .findOne({}, { projection: { _id: 1 }, maxTimeMS: 3_000 });
}
