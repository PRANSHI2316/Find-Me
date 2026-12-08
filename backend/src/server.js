import express from 'express';
import http from 'http';
import cors from 'cors';
import helmet from 'helmet';
import { Server as SocketServer } from 'socket.io';
import { env } from './config/env.js';
import { query } from './config/db.js';
import { authenticateToken } from './middleware/auth.js';
import { getActiveSubscription } from './services/subscriptionService.js';
import { uploadsRoot } from './middleware/upload.js';
import { setSocketIo } from './utils/notify.js';
import { seedDatabase } from './db/seed.js';

import authRoutes from './routes/auth.js';
import publicRoutes from './routes/public.js';
import companionRoutes from './routes/companions.js';
import bookingRoutes from './routes/bookings.js';
import paymentRoutes, { razorpayWebhookHandler } from './routes/payments.js';
import socialRoutes from './routes/social.js';
import adminRoutes from './routes/admin.js';
import kycRoutes from './routes/kyc.js';

const app = express();
const server = http.createServer(app);

const allowedOrigins = Array.from(
  new Set([...(env.frontendUrls || [env.frontendUrl]), 'http://localhost:5173', 'http://127.0.0.1:5173'])
);

const io = new SocketServer(server, {
  cors: {
    origin: allowedOrigins,
    credentials: true,
  },
});
setSocketIo(io);

io.use(async (socket, next) => {
  const token = socket.handshake.auth?.token;
  if (!token) return next(new Error('Unauthorized'));
  try {
    const { user, supabaseUser } = await authenticateToken(token);
    if (!user || user.is_suspended) {
      return next(new Error('Unauthorized'));
    }
    socket.user = user;
    socket.supabaseUser = supabaseUser;
    next();
  } catch {
    next(new Error('Invalid or expired Supabase token'));
  }
});

io.on('connection', (socket) => {
  socket.join(`user:${socket.user.id}`);

  socket.on('chat:join', async (bookingId) => {
    try {
      const { rows } = await query(
        `SELECT b.customer_id, cp.user_id AS companion_user_id
         FROM bookings b JOIN companion_profiles cp ON cp.id = b.companion_id
         WHERE b.id = $1 AND b.status IN ('accepted', 'completed')`,
        [Number(bookingId)]
      );
      if (!rows.length) return;
      const b = rows[0];
      if (b.customer_id === socket.user.id || b.companion_user_id === socket.user.id) {
        if (b.customer_id === socket.user.id && socket.user.role !== 'admin') {
          const sub = await getActiveSubscription(socket.user.id);
          if (!sub) return;
        }
        socket.join(`booking:${bookingId}`);
      }
    } catch {
      // Ignore invalid join
    }
  });
});

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  })
);
// Raw body needed for Razorpay webhook HMAC verification before express.json()
app.post('/api/payments/webhook', express.raw({ type: 'application/json' }), razorpayWebhookHandler);
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

app.use('/uploads', express.static(uploadsRoot));

app.get('/api/health', async (_req, res) => {
  try {
    await query('SELECT 1');
    res.json({ status: 'ok', database: 'connected', platform: 'Find Me' });
  } catch (err) {
    res.status(500).json({ status: 'error', database: 'disconnected' });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/companions', companionRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/kyc', kycRoutes);
app.use('/api/social', socialRoutes);
app.use('/api/admin', adminRoutes);

app.use((err, _req, res, _next) => {
  console.error('Unhandled API error:', err);
  const status = err.name === 'MulterError' ? 400 : err.status || 500;
  res.status(status).json({ error: err.message || 'Internal server error' });
});

async function start() {
  try {
    await seedDatabase();
    server.listen(env.port, () => {
      console.log(`Find Me API + Socket.IO server listening on http://localhost:${env.port}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

start();
