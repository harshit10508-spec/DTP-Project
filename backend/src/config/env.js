import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const env = {
  port: Number(process.env.PORT || 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  clientUrls: (process.env.CLIENT_URLS || '')
    .split(',')
    .map((url) => url.trim())
    .filter(Boolean),
  vercelUrl: process.env.VERCEL_URL || '',
  jwtSecret:
    process.env.JWT_SECRET ||
    (process.env.NODE_ENV === 'production'
      ? ''
      : 'smartfarm-dev-secret-change-in-production-min-32-chars'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  openWeatherApiKey: process.env.OPENWEATHER_API_KEY || '',
  demoSimulatorEnabled: process.env.DEMO_SIMULATOR_ENABLED !== 'false',
  demoSimulatorIntervalMs: Math.max(
    5000,
    Number(process.env.DEMO_SIMULATOR_INTERVAL_MS) || 15000
  ),
  demoIntrusionProbability: Math.min(
    1,
    Math.max(0, Number(process.env.DEMO_INTRUSION_PROBABILITY) || 0.12)
  ),
  deviceTimestampToleranceSeconds:
    Number(process.env.DEVICE_TIMESTAMP_TOLERANCE_SECONDS) || 300,
};

if (env.nodeEnv === 'production' && !env.jwtSecret) {
  throw new Error('JWT_SECRET environment variable must be set in production.');
}

export default env;

