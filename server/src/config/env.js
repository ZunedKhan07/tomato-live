import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  PORT: z.coerce.number().default(3000),
  MONGODB_URI: z.string().min(1),
  REDIS_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32),
  ENABLE_EVAL: z.enum(['true', 'false']).default('false'),
});

// Koi value galat ho to app start hote hi band ho jaye
export const env = schema.parse(process.env);