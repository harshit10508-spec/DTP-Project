import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import env from './config/env.js';

import authRoutes from './routes/authRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import moistureRoutes from './routes/moistureRoutes.js';
import irrigationRoutes from './routes/irrigationRoutes.js';
import intrusionRoutes from './routes/intrusionRoutes.js';
import weatherRoutes from './routes/weatherRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import analyticsRoutes from './routes/analyticsRoutes.js';
import farmRoutes from './routes/farmRoutes.js';
import sensorRoutes from './routes/sensorRoutes.js';
import deviceRoutes from './routes/deviceRoutes.js';
import { notFoundHandler, errorHandler } from './middleware/errorMiddleware.js';

const app = express();
const configuredClientOrigins = [
  env.clientUrl,
  ...env.clientUrls,
  ...(env.vercelUrl ? [`https://${env.vercelUrl.replace(/^https?:\/\//, '')}`] : []),
].filter(Boolean);
const allowedClientOrigins = [];

for (const origin of configuredClientOrigins) {
  try {
    const configured = new URL(origin);
    if (!allowedClientOrigins.includes(configured.origin)) {
      allowedClientOrigins.push(configured.origin);
    }
    if (configured.hostname === 'localhost' || configured.hostname === '127.0.0.1') {
      const alias = new URL(configured);
      alias.hostname = configured.hostname === 'localhost' ? '127.0.0.1' : 'localhost';
      if (!allowedClientOrigins.includes(alias.origin)) allowedClientOrigins.push(alias.origin);
    }
  } catch {
    throw new Error(`Invalid frontend origin configured for CORS: ${origin}`);
  }
}

app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedClientOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Origin is not allowed by CORS.'));
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));
if (env.nodeEnv !== 'test') {
  app.use(morgan('dev'));
}

app.get('/api/health', (_req, res) => {
  res.json({
    success: true,
    service: 'SmartFarm API',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/moisture', moistureRoutes);
app.use('/api/irrigation', irrigationRoutes);
app.use('/api/intrusions', intrusionRoutes);
app.use('/api/weather', weatherRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/farms', farmRoutes);
app.use('/api/sensors', sensorRoutes);
app.use('/api/device', deviceRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
