import { Router } from 'express';
import { z } from 'zod';
import { HttpError } from '../utils/http.js';
import { getOrFail, listAll } from '../utils/store.js';

const roomSchema = z.object({
  name: z.string().trim().min(1, 'Room name is required').max(50),
  capacity: z.number().int().min(1, 'At least 1 bed').max(50),
  monthlyRate: z.number().min(0).max(10_000_000),
  notes: z.string().trim().max(500).optional(),
});

const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true });

export default function roomsRouter({ db }) {
  const router = Router();

  // List rooms with how many beds are taken and who lives there.
  router.get('/', async (req, res) => {
    const [rooms, tenants] = await Promise.all([listAll(db, 'rooms'), listAll(db, 'tenants')]);
    const active = tenants.filter((t) => t.status === 'active');
    const result = rooms
      .map((room) => {
        const living = active.filter((t) => t.roomId === room.id);
        return {
          ...room,
          occupied: living.length,
          tenants: living.map((t) => ({ id: t.id, fullName: t.fullName })),
        };
      })
      .sort(byName);
    res.json(result);
  });

  router.post('/', async (req, res) => {
    const data = roomSchema.parse(req.body);
    const rooms = await listAll(db, 'rooms');
    if (rooms.some((r) => r.name.toLowerCase() === data.name.toLowerCase())) {
      throw new HttpError(409, `A room named "${data.name}" already exists`);
    }
    const room = { ...data, notes: data.notes ?? '', createdAt: new Date().toISOString() };
    const ref = await db.collection('rooms').add(room);
    res.status(201).json({ id: ref.id, ...room });
  });

  router.put('/:id', async (req, res) => {
    const room = await getOrFail(db, 'rooms', req.params.id, 'Room');
    const data = roomSchema.partial().parse(req.body);

    if (data.name) {
      const rooms = await listAll(db, 'rooms');
      if (rooms.some((r) => r.id !== room.id && r.name.toLowerCase() === data.name.toLowerCase())) {
        throw new HttpError(409, `A room named "${data.name}" already exists`);
      }
    }

    const tenantSnap = await db.collection('tenants').where('roomId', '==', room.id).get();
    const occupied = tenantSnap.docs.filter((d) => d.data().status === 'active').length;
    if (data.capacity !== undefined && data.capacity < occupied) {
      throw new HttpError(409, `${occupied} tenant(s) live in ${room.name} now, so capacity can't be lower than that`);
    }

    await db.collection('rooms').doc(room.id).update(data);

    // Tenants keep a copy of the room name; keep it in sync after a rename.
    if (data.name && data.name !== room.name) {
      for (let i = 0; i < tenantSnap.docs.length; i += 400) {
        const batch = db.batch();
        tenantSnap.docs.slice(i, i + 400).forEach((d) => batch.update(d.ref, { roomName: data.name }));
        await batch.commit();
      }
    }
    res.json({ ...room, ...data });
  });

  router.delete('/:id', async (req, res) => {
    const room = await getOrFail(db, 'rooms', req.params.id, 'Room');
    const tenantSnap = await db.collection('tenants').where('roomId', '==', room.id).get();
    const occupied = tenantSnap.docs.filter((d) => d.data().status === 'active').length;
    if (occupied > 0) {
      throw new HttpError(409, `${room.name} still has ${occupied} tenant(s). Move them out or to another room first`);
    }
    await db.collection('rooms').doc(room.id).delete();
    res.json({ ok: true });
  });

  return router;
}
