// Usage:  npm run seed
// Adds demo rooms, tenants and payments to an EMPTY database.
import 'dotenv/config';
import { initFirebase } from '../src/firebase.js';
import { seedDemoData } from '../src/seedData.js';
import { currentPeriod, todayDate } from '../src/utils/periods.js';

const timeZone = process.env.APP_TIMEZONE || 'Asia/Manila';

try {
  const { db } = initFirebase();
  const result = await seedDemoData(db, {
    nowPeriod: currentPeriod(new Date(), timeZone),
    today: () => todayDate(new Date(), timeZone),
  });
  console.log(`Done. Added ${result.rooms} rooms and ${result.tenants} tenants with payment history.`);
} catch (err) {
  console.error(`Seed failed: ${err.message}`);
  process.exit(1);
}
