import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { ZodError } from 'zod';
import { requireAuth } from './middleware/auth.js';
import { HttpError } from './utils/http.js';
import { currentPeriod, todayDate } from './utils/periods.js';
import roomsRouter from './routes/rooms.js';
import tenantsRouter from './routes/tenants.js';
import paymentsRouter from './routes/payments.js';
import reportsRouter from './routes/reports.js';

/**
 * Builds the Express app. Everything it needs from the outside world is passed
 * in (the database, the token checker, the clock), which is what lets the
 * tests run against a fake database with no Firebase account.
 */
export function createApp({
  db,
  verifyToken,
  adminEmails,
  clientOrigin = 'http://localhost:5173',
  timeZone = 'Asia/Manila',
  clock = () => new Date(),
}) {
  const ctx = {
    db,
    nowPeriod: () => currentPeriod(clock(), timeZone),
    today: () => todayDate(clock(), timeZone),
  };

  const app = express();
  app.use(helmet());
  app.use(cors({ origin: clientOrigin.split(',').map((s) => s.trim()) }));
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (req, res) => res.json({ ok: true }));

  app.use('/api', requireAuth({ verifyToken, adminEmails }));
  app.use('/api/rooms', roomsRouter(ctx));
  app.use('/api/tenants', tenantsRouter(ctx));
  app.use('/api/payments', paymentsRouter(ctx));
  app.use('/api/reports', reportsRouter(ctx));

  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err instanceof ZodError) {
      const message = err.issues
        .map((i) => (i.path.length ? `${i.path.join('.')}: ${i.message}` : i.message))
        .join('; ');
      return res.status(400).json({ error: message });
    }
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
    console.error(err);
    return res.status(500).json({ error: 'Something went wrong on the server' });
  });

  return app;
}
