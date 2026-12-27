import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),
  DATABASE_URL: z
    .string()
    .default('postgresql://tripsphere:tripsphere_dev_password@localhost:5432/tripsphere?schema=public'),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  PRICING_SEARCH_URL: z.string().default('http://localhost:8000'),
  JWT_ACCESS_SECRET: z.string().min(16).default('dev_access_secret_change_in_production_32chars'),
  JWT_REFRESH_SECRET: z.string().min(16).default('dev_refresh_secret_change_in_production_32chars'),
  JWT_ACCESS_TTL: z.string().default('15m'),
  JWT_REFRESH_TTL: z.string().default('7d'),
  HOLD_TTL_MINUTES: z.coerce.number().int().positive().default(15),
  PAYMENT_WEBHOOK_SECRET: z.string().default('dev_webhook_secret_change_in_production'),
  PAYMENT_SANDBOX_MODE: z.enum(['mock', 'live']).default('mock'),
  SMTP_HOST: z.string().default('localhost'),
  SMTP_PORT: z.coerce.number().default(1025),
  SMTP_FROM: z.string().default('noreply@tripsphere.local'),
  APP_URL: z.string().default('http://localhost:3000'),
});

export const env = envSchema.parse(process.env);
