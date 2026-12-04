import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const cacheDir = path.resolve(__dirname, '../../.cache/mongodb-binaries');
const cachedBinary = path.join(cacheDir, 'mongod-win32-x64-4.4.29.exe');

process.env.NODE_ENV = 'test';
process.env.BCRYPT_ROUNDS = '4';
process.env.EXPOSE_DEMO_OTP = 'true';
process.env.ADMIN_BOOTSTRAP_TOKEN = 'test-first-admin-setup-token-32-characters';
process.env.MONGODB_TRANSACTIONS = 'false';
process.env.MONGOMS_DOWNLOAD_DIR = cacheDir;

let mongod = null;

export async function setupTestDb() {
  const { connectDatabase } = await import('../../src/config/database.js');
  const { seedPilotDatabase } = await import('../../src/jobs/seed.js');
  const binaryOpts = fs.existsSync(cachedBinary)
    ? { systemBinary: cachedBinary }
    : { downloadDir: cacheDir, version: '4.4.29' };

  mongod = await MongoMemoryServer.create({ binary: binaryOpts });
  await connectDatabase(mongod.getUri());
  await seedPilotDatabase({ defaultPassword: 'TestPassword123!' });
  const { createApp } = await import('../../src/app.js');
  return createApp();
}

export async function clearTestCollections() {
  const collections = mongoose.connection.collections;
  for (const col of Object.values(collections)) {
    await col.deleteMany({});
  }
}

export async function teardownTestDb() {
  const { disconnectDatabase } = await import('../../src/config/database.js');
  await disconnectDatabase();
  if (mongod) {
    await mongod.stop();
    mongod = null;
  }
}
