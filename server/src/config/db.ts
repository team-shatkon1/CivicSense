import mongoose from 'mongoose';
import { env } from './env.js';

let memoryServer: { stop: () => Promise<boolean>; getUri: () => string } | null = null;
let connectedUri = '';
let usingInMemory = false;

export function isUsingInMemoryMongo(): boolean {
  return usingInMemory;
}

export function getConnectedDbInfo(): { mode: 'external' | 'in_memory'; readyState: number } {
  return {
    mode: usingInMemory ? 'in_memory' : 'external',
    readyState: mongoose.connection.readyState,
  };
}

export async function connectDatabase(overrideUri?: string): Promise<string> {
  if (mongoose.connection.readyState === 1 && connectedUri) {
    return connectedUri;
  }

  mongoose.set('strictQuery', true);

  if (overrideUri) {
    await mongoose.connect(overrideUri, { serverSelectionTimeoutMS: 5000 });
    connectedUri = overrideUri;
    usingInMemory = false;
    return connectedUri;
  }

  // First attempt configured MONGODB_URI (Atlas or local mongod)
  if (!env.useInMemoryMongo || process.env.FORCE_EXTERNAL_MONGO === 'true') {
    await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 6000 });
    connectedUri = env.mongodbUri;
    usingInMemory = false;
    console.log(`[db] Connected to MongoDB (${env.mongodbUri.replace(/\/\/.*@/, '//***@')})`);
    return connectedUri;
  }

  try {
    await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 2000 });
    connectedUri = env.mongodbUri;
    usingInMemory = false;
    console.log(`[db] Connected to configured MongoDB.`);
    return connectedUri;
  } catch {
    if (env.isProd) {
      throw new Error('Failed to connect to MongoDB in production.');
    }
    console.log(
      '[db] External MongoDB not reachable — starting local mongodb-memory-server (real MongoDB engine for dev/demo)...'
    );
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    const instance = await MongoMemoryServer.create({
      instance: {
        dbName: 'civicsense',
      },
    });
    memoryServer = instance;
    const uri = instance.getUri();
    await mongoose.connect(uri);
    connectedUri = uri;
    usingInMemory = true;
    console.log(`[db] Connected to ephemeral MongoDB instance (${uri})`);
    return uri;
  }
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
  connectedUri = '';
  usingInMemory = false;
}
