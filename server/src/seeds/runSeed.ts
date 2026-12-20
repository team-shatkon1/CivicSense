import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { seedDatabase } from './seedData.js';

const reset = process.argv.includes('--reset');

async function main() {
  try {
    await connectDatabase();
    await seedDatabase({ reset });
  } finally {
    await disconnectDatabase();
  }
}

main().catch((err) => {
  console.error('[seed] Failed:', err);
  process.exit(1);
});
