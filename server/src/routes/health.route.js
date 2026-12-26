import { Router } from 'express';
import mongoose from 'mongoose';
import { redis } from '../config/redis.js';

const router = Router();

router.get('/health', (req, res) => res.json({ ok: true }));

router.get('/ready', async (req, res) => {
  const check = (promise) =>
    Promise.race([
      promise,
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 2000)),
    ]).then(() => true, () => false);

  const [mongo, cache] = await Promise.all([
    check(mongoose.connection.readyState === 1 ? mongoose.connection.db.admin().ping() : Promise.reject()),
    check(redis.status === 'ready' ? redis.ping() : Promise.reject()),
  ]);

  res.status(mongo && cache ? 200 : 503).json({ mongo, redis: cache });
});

export default router;