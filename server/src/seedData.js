// Demo data so you can click around a populated app before entering real tenants.
// Only runs on an empty database (see scripts/seed.js).
import { addMonths, periodOf } from './utils/periods.js';

const ROOMS = [
  { name: 'Room 101', capacity: 2, monthlyRate: 3500 },
  { name: 'Room 102', capacity: 2, monthlyRate: 3500 },
  { name: 'Room 201', capacity: 4, monthlyRate: 2500 },
  { name: 'Room 202', capacity: 4, monthlyRate: 2500 },
];

// monthsAgoIn / monthsAgoOut are counted back from the current month.
// unpaid / partial list the months (as "months ago") with no / half payment.
const TENANTS = [
  { fullName: 'Maria Santos', room: 'Room 101', phone: '0917 000 0001', monthsAgoIn: 7, rate: 3500 },
  { fullName: 'Juan Dela Cruz', room: 'Room 101', phone: '0917 000 0002', monthsAgoIn: 5, rate: 3500 },
  { fullName: 'Ana Reyes', room: 'Room 102', phone: '0917 000 0003', monthsAgoIn: 4, rate: 3500, unpaid: [1, 0] },
  { fullName: 'Paolo Garcia', room: 'Room 201', phone: '0917 000 0004', monthsAgoIn: 6, monthsAgoOut: 2, rate: 2500 },
  { fullName: 'Liza Mendoza', room: 'Room 201', phone: '0917 000 0005', monthsAgoIn: 3, rate: 2500, unpaid: [0] },
  { fullName: 'Carlo Ramos', room: 'Room 202', phone: '0917 000 0006', monthsAgoIn: 1, rate: 2500, partial: [0] },
  { fullName: 'Grace Tan', room: 'Room 202', phone: '0917 000 0007', monthsAgoIn: 0, rate: 2500 },
];

export async function seedDemoData(db, { nowPeriod, today }) {
  const existing = await db.collection('rooms').get();
  if (!existing.empty) {
    throw new Error('The database already has rooms. The seed script only runs on an empty database.');
  }

  const createdAt = new Date().toISOString();
  const roomIds = {};
  for (const room of ROOMS) {
    const ref = await db.collection('rooms').add({ ...room, notes: '', createdAt });
    roomIds[room.name] = ref.id;
  }

  const todayDay = Number(today().slice(8, 10));
  for (const t of TENANTS) {
    const inPeriod = addMonths(nowPeriod, -t.monthsAgoIn);
    const moveInDate = `${inPeriod}-01`;
    const outPeriod = t.monthsAgoOut === undefined ? null : addMonths(nowPeriod, -t.monthsAgoOut);
    const moveOutDate = outPeriod ? `${outPeriod}-28` : null;

    const tenantRef = await db.collection('tenants').add({
      fullName: t.fullName,
      phone: t.phone,
      email: '',
      emergencyContactName: '',
      emergencyContactPhone: '',
      notes: '',
      roomId: roomIds[t.room],
      roomName: t.room,
      monthlyRate: t.rate,
      rates: [{ from: periodOf(moveInDate), amount: t.rate }],
      deposit: t.rate,
      moveInDate,
      moveOutDate,
      status: moveOutDate ? 'moved_out' : 'active',
      createdAt,
    });
    const events = tenantRef.collection('events');
    await events.add({ type: 'move_in', date: moveInDate, title: `Moved into ${t.room}`, details: `Monthly rate ${t.rate}`, createdAt });
    if (moveOutDate) {
      await events.add({ type: 'move_out', date: moveOutDate, title: `Moved out of ${t.room}`, details: '', createdAt });
    }

    // One payment for every billed month, except the ones marked unpaid / partial.
    for (let ago = t.monthsAgoIn; ago >= (t.monthsAgoOut ?? 0); ago -= 1) {
      if (t.unpaid?.includes(ago)) continue;
      const period = addMonths(nowPeriod, -ago);
      const amount = t.partial?.includes(ago) ? t.rate / 2 : t.rate;
      const day = ago === 0 ? Math.min(5, todayDay) : 5;
      await db.collection('payments').add({
        tenantId: tenantRef.id,
        tenantName: t.fullName,
        period,
        amount,
        paidDate: `${period}-${String(day).padStart(2, '0')}`,
        method: ago % 2 === 0 ? 'cash' : 'e_wallet',
        reference: '',
        notes: '',
        createdAt: new Date().toISOString(),
      });
    }
  }
  return { rooms: ROOMS.length, tenants: TENANTS.length };
}
