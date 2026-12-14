const path = require('node:path');
const dotenv = require('dotenv');
const { z } = require('zod');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  CORS_ORIGIN: z
    .string()
    .default('http://localhost:5173')
    .transform((value) => value.split(',').map((origin) => origin.trim()).filter(Boolean)),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  APP_BASE_URL: z.string().url().default('http://localhost:5173'),
  SESSION_IDLE_MINUTES: z.coerce.number().int().positive().default(480),
  SESSION_ABSOLUTE_DAYS: z.coerce.number().int().positive().default(7),
  LOGIN_RATE_WINDOW_MINUTES: z.coerce.number().int().positive().default(15),
  LOGIN_RATE_MAX_ATTEMPTS: z.coerce.number().int().positive().default(20),
  LOGIN_FAILURE_MIN_MS: z.coerce.number().int().min(0).default(500),
  ACCOUNT_LOCK_THRESHOLD: z.coerce.number().int().positive().default(5),
  ACCOUNT_LOCK_MINUTES: z.coerce.number().int().positive().default(15),
  COOKIE_SECURE: z.enum(['true', 'false']).optional(),
  TRUST_PROXY: z.enum(['true', 'false']).optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:');
  for (const issue of parsed.error.issues) {
    console.error(` - ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

const isProduction = parsed.data.NODE_ENV === 'production';

const cookieSecure = parsed.data.COOKIE_SECURE ? parsed.data.COOKIE_SECURE === 'true' : isProduction;

if (isProduction && !cookieSecure) {
  console.error('Invalid environment configuration: COOKIE_SECURE must not be disabled in production.');
  process.exit(1);
}

if (isProduction && !parsed.data.APP_BASE_URL.startsWith('https://')) {
  console.error('Invalid environment configuration: APP_BASE_URL must use HTTPS in production.');
  process.exit(1);
}

// Test fault injection (src/utils/test-faults.js) is a test-only mechanism. Refuse to
// start production with it enabled instead of relying on the module gate alone.
if (isProduction && (process.env.AUTH_TEST_FAILURE_POINT || process.env.AUTH_TEST_FAILURE_RESOURCE)) {
  console.error('Invalid environment configuration: test fault injection must not be enabled in production.');
  process.exit(1);
}

module.exports = {
  ...parsed.data,
  isProduction,
  cookieSecure,
  trustProxy: parsed.data.TRUST_PROXY === 'true' ? 1 : false,
};
