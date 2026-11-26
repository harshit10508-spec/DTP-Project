import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { seedIfEmpty } from '../src/seed/seedData.js';
import simulatorManager from '../src/services/simulatorService.js';
import { clearAllMemoryStores } from '../src/models/memoryModel.js';

let authToken;
let farmId;
let fieldId;
let deviceId;
let deviceApiKey;

beforeAll(async () => {
  clearAllMemoryStores();
  await seedIfEmpty();
});

describe('SmartFarm Full-Stack API Integration Tests', () => {
  it('GET /api/health returns healthy status', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it('serves the seeded demo dashboard publicly without exposing the protected dashboard route', async () => {
    const publicDashboard = await request(app).get('/api/dashboard/public');
    expect(publicDashboard.status).toBe(200);
    expect(publicDashboard.body.data.overview.totalFarms).toBe(2);
    expect(publicDashboard.body.data.overview.totalFields).toBe(3);

    const protectedDashboard = await request(app).get('/api/dashboard');
    expect(protectedDashboard.status).toBe(401);
  });

  it('initializes demo data and accepts the demo farmer credentials', async () => {
    const login = await request(app).post('/api/auth/login').send({
      email: 'demo@smartfarm.io',
      password: 'SmartFarm123!',
    });
    expect(login.status).toBe(200);
    expect(login.body.user.email).toBe('demo@smartfarm.io');
    expect(login.body.user.password).toBeUndefined();

    const dashboard = await request(app)
      .get('/api/dashboard')
      .set('Authorization', `Bearer ${login.body.token}`);
    expect(dashboard.status).toBe(200);
    expect(dashboard.body.data.overview.totalFarms).toBe(2);
    expect(dashboard.body.data.overview.totalFields).toBe(3);
  });

  it('registers, logs in, and fetches farmer profile with JWT protection', async () => {
    const unauth = await request(app).get('/api/dashboard');
    expect(unauth.status).toBe(401);

    const reg = await request(app).post('/api/auth/register').send({
      name: 'Test Farmer',
      email: 'testfarmer@smartfarm.io',
      password: 'Password123',
      phone: '+91 90000 00001',
    });
    expect(reg.status).toBe(201);
    expect(reg.body.token).toBeTruthy();

    const login = await request(app).post('/api/auth/login').send({
      email: 'testfarmer@smartfarm.io',
      password: 'Password123',
    });
    expect(login.status).toBe(200);
    authToken = login.body.token;

    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${authToken}`);
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe('testfarmer@smartfarm.io');
  });

  it('creates farm, field, and registers a hardware-ready sensor with API key', async () => {
    const farmRes = await request(app)
      .post('/api/farms')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        name: 'Test Valley Farm',
        location: 'Nashik, IN',
        landArea: 5.5,
      });
    expect(farmRes.status).toBe(201);
    farmId = farmRes.body.data._id;

    const fieldRes = await request(app)
      .post('/api/farms/fields')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        farmId,
        name: 'Plot Alpha',
        zoneName: 'Zone Alpha',
        cropName: 'Onion',
        soilType: 'Loamy',
        minMoistureThreshold: 30,
        maxMoistureThreshold: 70,
        irrigationMode: 'automatic',
      });
    expect(fieldRes.status).toBe(201);
    fieldId = fieldRes.body.data._id;

    deviceId = 'ESP-TEST-01';
    const sensorRes = await request(app)
      .post('/api/sensors')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        farmId,
        fieldId,
        deviceId,
        name: 'Field Alpha Soil Sensor',
        deviceType: 'soil_moisture',
        zone: 'Zone Alpha',
        dataSource: 'hardware',
      });
    expect(sensorRes.status).toBe(201);
    expect(sensorRes.body.data.apiKeyHash).toBeUndefined();
    deviceApiKey = sensorRes.body.deviceApiKey;
    expect(deviceApiKey).toMatch(/^sf_dev_/);
  });

  it('retains moisture readings in memory, triggers auto irrigation, and checks manual pump safety', async () => {
    // Reading below 30% should trigger automatic pump start
    const r1 = await request(app)
      .post('/api/moisture/sample')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ fieldId, moisturePercentage: 22.5 });
    expect(r1.status).toBe(201);
    expect(r1.body.data.status).toBe('Dry');

    // Reading above 70% should trigger automatic pump stop
    const r2 = await request(app)
      .post('/api/moisture/sample')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ fieldId, moisturePercentage: 74.0 });
    expect(r2.status).toBe(201);
    expect(r2.body.data.status).toBe('Wet');

    // Historical records retained (both readings exist)
    const hist = await request(app)
      .get('/api/moisture')
      .set('Authorization', `Bearer ${authToken}`);
    expect(hist.status).toBe(200);
    expect(hist.body.data.length).toBe(2);
    expect(hist.body.stats.min).toBe(22.5);
    expect(hist.body.stats.max).toBe(74);

    // Manual pump ON without confirmation fails
    const unsafe = await request(app)
      .post('/api/irrigation/pump')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ fieldId, action: 'ON', confirmed: false });
    expect(unsafe.status).toBe(400);

    // Manual pump ON with confirmation succeeds, then OFF succeeds
    const manualOn = await request(app)
      .post('/api/irrigation/pump')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ fieldId, action: 'ON', confirmed: true });
    expect(manualOn.status).toBe(200);

    const manualOff = await request(app)
      .post('/api/irrigation/pump')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ fieldId, action: 'OFF' });
    expect(manualOff.status).toBe(200);

    const irrOverview = await request(app)
      .get('/api/irrigation')
      .set('Authorization', `Bearer ${authToken}`);
    expect(irrOverview.status).toBe(200);
    expect(irrOverview.body.logs.length).toBeGreaterThanOrEqual(2);
  });

  it('triggers and acknowledges animal detection events without species claims', async () => {
    const trig = await request(app)
      .post('/api/intrusions/sample')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ fieldId, sensorType: 'Laser', activateAlarm: true });
    expect(trig.status).toBe(201);
    expect(trig.body.data.eventId).toMatch(/^DET-/);
    const detId = trig.body.data._id;

    const ack = await request(app)
      .put(`/api/intrusions/${detId}/acknowledge`)
      .set('Authorization', `Bearer ${authToken}`);
    expect(ack.status).toBe(200);
    expect(ack.body.data.acknowledged).toBe(true);
  });

  it('supports weather, notifications, analytics, CSV export, and hardware device ingestion', async () => {
    const weatherRes = await request(app)
      .get('/api/weather')
      .set('Authorization', `Bearer ${authToken}`);
    expect(weatherRes.status).toBe(200);
    expect(weatherRes.body.data.forecast.length).toBe(7);

    const notifRes = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${authToken}`);
    expect(notifRes.status).toBe(200);
    expect(notifRes.body.data.length).toBeGreaterThan(0);

    const analyticsRes = await request(app)
      .get('/api/analytics?period=daily')
      .set('Authorization', `Bearer ${authToken}`);
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.summary.totalReadings).toBe(2);

    const csvRes = await request(app)
      .get('/api/moisture/export/csv')
      .set('Authorization', `Bearer ${authToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.text).toContain('Moisture (%)');

    // Hardware device endpoint test (ESP8266/Arduino layer)
    const hwMoisture = await request(app)
      .post('/api/device/moisture')
      .set('x-device-id', deviceId)
      .set('x-device-key', deviceApiKey)
      .send({
        moisturePercentage: 51.2,
        timestamp: new Date().toISOString(),
      });
    expect(hwMoisture.status).toBe(201);
    expect(hwMoisture.body.data.dataSource).toBe('hardware');

    // Reject stale timestamp
    const stale = await request(app)
      .post('/api/device/moisture')
      .set('x-device-id', deviceId)
      .set('x-device-key', deviceApiKey)
      .send({
        moisturePercentage: 50,
        timestamp: new Date(Date.now() - 3600 * 1000).toISOString(),
      });
    expect(stale.status).toBe(400);
  });

  it('runs demo simulator tick and dashboard aggregation cleanly', async () => {
    await simulatorManager.runTick();

    const dash = await request(app)
      .get('/api/dashboard')
      .set('Authorization', `Bearer ${authToken}`);
    expect(dash.status).toBe(200);
    expect(dash.body.data.overview.totalFarms).toBe(1);
    expect(dash.body.data.overview.totalFields).toBe(1);

    // Also verify seedSampleForUser via /api/farms/sample-setup on a fresh user
    const reg2 = await request(app).post('/api/auth/register').send({
      name: 'Seeded Farmer',
      email: 'seeded@smartfarm.io',
      password: 'Password123',
    });
    expect(reg2.status).toBe(201);

    const sampleRes = await request(app)
      .post('/api/farms/sample-setup')
      .set('Authorization', `Bearer ${reg2.body.token}`);
    expect(sampleRes.status).toBe(201);
    expect(sampleRes.body.data.farms).toBe(2);
    expect(sampleRes.body.data.fields).toBe(3);

    const dash2 = await request(app)
      .get('/api/dashboard')
      .set('Authorization', `Bearer ${reg2.body.token}`);
    expect(dash2.status).toBe(200);
    expect(dash2.body.data.overview.totalFarms).toBe(2);
    expect(dash2.body.data.overview.totalFields).toBe(3);
  });
});
