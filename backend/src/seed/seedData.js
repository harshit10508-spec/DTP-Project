import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../config/db.js';
import User from '../models/User.js';
import Farm from '../models/Farm.js';
import Field from '../models/Field.js';
import Sensor from '../models/Sensor.js';
import MoistureReading from '../models/MoistureReading.js';
import PumpLog from '../models/PumpLog.js';
import AnimalDetection from '../models/AnimalDetection.js';
import Notification from '../models/Notification.js';
import { classifyMoistureStatus } from '../utils/helpers.js';
import { generateEventId } from '../services/intrusionService.js';

export async function seedSampleForUser(user) {
  const existingFarms = await Farm.countDocuments({ userId: user._id });
  if (existingFarms > 0) {
    return { skipped: true };
  }

  const farm1 = await Farm.create({
    userId: user._id,
    name: 'Green Valley Farm',
    location: 'Baramati Road, Pune, Maharashtra',
    landArea: 12.5,
    areaUnit: 'acres',
    description: 'Primary irrigated grain and vegetable cultivation farm.',
  });

  const farm2 = await Farm.create({
    userId: user._id,
    name: 'Riverbend Orchard',
    location: 'Dindori Sector, Nashik, Maharashtra',
    landArea: 8.0,
    areaUnit: 'acres',
    description: 'Drip-irrigated fruit orchard with perimeter security.',
  });

  const now = new Date();
  const daysAgo = (d, h = 8) => {
    const dt = new Date(now.getTime() - d * 24 * 60 * 60 * 1000);
    dt.setHours(h, 15, 0, 0);
    return dt;
  };

  const fields = await Field.insertMany([
    {
      userId: user._id,
      farmId: farm1._id,
      name: 'North Wheat Plot',
      zoneName: 'Zone A - North Perimeter',
      cropName: 'Wheat',
      soilType: 'Loamy',
      plantingDate: daysAgo(45),
      area: 5.5,
      minMoistureThreshold: 30,
      maxMoistureThreshold: 70,
      irrigationMode: 'automatic',
      pumpStatus: 'OFF',
      alarmStatus: 'OFF',
      currentMoisture: 46.5,
      pumpFlowRateLpm: 50,
      lastIrrigationAt: daysAgo(0, 6),
    },
    {
      userId: user._id,
      farmId: farm1._id,
      name: 'South Tomato Block',
      zoneName: 'Zone B - South Fence',
      cropName: 'Tomato',
      soilType: 'Red Laterite',
      plantingDate: daysAgo(28),
      area: 3.5,
      minMoistureThreshold: 35,
      maxMoistureThreshold: 75,
      irrigationMode: 'automatic',
      pumpStatus: 'OFF',
      alarmStatus: 'OFF',
      currentMoisture: 41.2,
      pumpFlowRateLpm: 40,
      lastIrrigationAt: daysAgo(1, 17),
    },
    {
      userId: user._id,
      farmId: farm2._id,
      name: 'East Orchard Plot',
      zoneName: 'Zone C - East Gate',
      cropName: 'Pomegranate',
      soilType: 'Black Cotton',
      plantingDate: daysAgo(120),
      area: 6.0,
      minMoistureThreshold: 28,
      maxMoistureThreshold: 65,
      irrigationMode: 'manual',
      pumpStatus: 'OFF',
      alarmStatus: 'OFF',
      currentMoisture: 54.8,
      pumpFlowRateLpm: 60,
      lastIrrigationAt: daysAgo(2, 7),
    },
  ]);

  const sensorSpecs = [
    {
      farmId: farm1._id,
      fieldId: fields[0]._id,
      deviceId: `SM-${user._id.toString().slice(-4).toUpperCase()}-01`,
      name: 'Soil Moisture Sensor A1',
      deviceType: 'soil_moisture',
      zone: fields[0].zoneName,
      status: 'online',
    },
    {
      farmId: farm1._id,
      fieldId: fields[0]._id,
      deviceId: `PIR-${user._id.toString().slice(-4).toUpperCase()}-01`,
      name: 'North Perimeter PIR Sensor',
      deviceType: 'pir',
      zone: fields[0].zoneName,
      status: 'online',
    },
    {
      farmId: farm1._id,
      fieldId: fields[0]._id,
      deviceId: `PUMP-${user._id.toString().slice(-4).toUpperCase()}-01`,
      name: 'North Submersible Pump Relay',
      deviceType: 'pump_controller',
      zone: fields[0].zoneName,
      status: 'online',
    },
    {
      farmId: farm1._id,
      fieldId: fields[0]._id,
      deviceId: `ESP-${user._id.toString().slice(-4).toUpperCase()}-01`,
      name: 'North ESP8266 NodeMCU Hub',
      deviceType: 'arduino_esp8266',
      zone: fields[0].zoneName,
      status: 'online',
    },
    {
      farmId: farm1._id,
      fieldId: fields[1]._id,
      deviceId: `SM-${user._id.toString().slice(-4).toUpperCase()}-02`,
      name: 'Soil Moisture Sensor B1',
      deviceType: 'soil_moisture',
      zone: fields[1].zoneName,
      status: 'online',
    },
    {
      farmId: farm1._id,
      fieldId: fields[1]._id,
      deviceId: `IR-${user._id.toString().slice(-4).toUpperCase()}-02`,
      name: 'South Fence Laser/IR Beam',
      deviceType: 'ir_laser',
      zone: fields[1].zoneName,
      status: 'online',
    },
    {
      farmId: farm2._id,
      fieldId: fields[2]._id,
      deviceId: `SM-${user._id.toString().slice(-4).toUpperCase()}-03`,
      name: 'Soil Moisture Sensor C1',
      deviceType: 'soil_moisture',
      zone: fields[2].zoneName,
      status: 'online',
    },
    {
      farmId: farm2._id,
      fieldId: fields[2]._id,
      deviceId: `PIR-${user._id.toString().slice(-4).toUpperCase()}-03`,
      name: 'East Gate PIR Motion Detector',
      deviceType: 'pir',
      zone: fields[2].zoneName,
      status: 'offline',
    },
  ];

  const sensors = await Sensor.insertMany(
    sensorSpecs.map((spec) => {
      const { hash, prefix } = Sensor.generateApiKey();
      return {
        ...spec,
        userId: user._id,
        dataSource: 'demo',
        apiKeyHash: hash,
        apiKeyPrefix: prefix,
        lastCommunicationAt:
          spec.status === 'online' ? now : daysAgo(1, 14),
      };
    })
  );

  // Generate 14 days of realistic moisture readings every 4 hours
  const readings = [];
  const smSensors = [sensors[0], sensors[4], sensors[6]];
  fields.forEach((field, idx) => {
    let val = 48 + idx * 4;
    for (let d = 14; d >= 0; d--) {
      for (const hr of [2, 6, 10, 14, 18, 22]) {
        const ts = new Date(now.getTime() - d * 24 * 60 * 60 * 1000);
        ts.setHours(hr, 0, 0, 0);
        if (ts > now) continue;

        if (hr === 6 && d % 2 === 0) {
          val = Math.min(72, val + 22);
        } else {
          val = Math.max(22, val - (2.5 + (idx % 2) * 1.1));
        }

        const pct = Number((val + (Math.random() * 2 - 1)).toFixed(1));
        readings.push({
          userId: user._id,
          farmId: field.farmId,
          fieldId: field._id,
          sensorId: smSensors[idx].deviceId,
          moisturePercentage: pct,
          status: classifyMoistureStatus(
            pct,
            field.minMoistureThreshold,
            field.maxMoistureThreshold
          ),
          dataSource: 'demo',
          timestamp: ts,
        });
      }
    }
  });
  await MoistureReading.insertMany(readings);

  // Historical pump logs
  const pumpLogs = [];
  for (let d = 12; d >= 0; d -= 2) {
    const field = fields[d % 2];
    const start = daysAgo(d, 6);
    const durationSeconds = 1200 + (d % 3) * 420;
    const stop = new Date(start.getTime() + durationSeconds * 1000);
    const flow = field.pumpFlowRateLpm || 45;
    const liters = Number(((durationSeconds / 60) * flow).toFixed(1));

    pumpLogs.push({
      userId: user._id,
      farmId: field.farmId,
      fieldId: field._id,
      deviceId: sensors[2].deviceId,
      status: 'completed',
      startTime: start,
      stopTime: stop,
      durationSeconds,
      activationReason: d % 4 === 0 ? 'manual' : 'automatic',
      stopReason: 'target_moisture_reached',
      triggerMoisture: 28.4,
      endMoisture: 68.5,
      estimatedWaterLiters: liters,
      dataSource: 'demo',
      events: [
        {
          eventType: 'START',
          timestamp: start,
          reason: 'Moisture below lower threshold',
          dataSource: 'demo',
        },
        {
          eventType: 'STOP',
          timestamp: stop,
          reason: 'Target moisture threshold reached',
          dataSource: 'demo',
        },
      ],
    });
  }
  await PumpLog.insertMany(pumpLogs);

  // Historical animal detection events (PIR, IR, Laser - no species claimed)
  const detectionTemplates = [
    { d: 0, h: 4, fieldIdx: 0, type: 'PIR', sensorIdx: 1, ack: false },
    { d: 1, h: 23, fieldIdx: 1, type: 'Laser', sensorIdx: 5, ack: true },
    { d: 3, h: 2, fieldIdx: 1, type: 'IR', sensorIdx: 5, ack: true },
    { d: 5, h: 21, fieldIdx: 0, type: 'PIR', sensorIdx: 1, ack: true },
    { d: 8, h: 1, fieldIdx: 2, type: 'PIR', sensorIdx: 7, ack: true },
    { d: 11, h: 3, fieldIdx: 1, type: 'Laser', sensorIdx: 5, ack: true },
  ];

  const detections = detectionTemplates.map((t) => {
    const f = fields[t.fieldIdx];
    const detectedAt = daysAgo(t.d, t.h);
    return {
      userId: user._id,
      farmId: f.farmId,
      fieldId: f._id,
      eventId: generateEventId(),
      sensorId: sensors[t.sensorIdx].deviceId,
      sensorType: t.type,
      farmZone: f.zoneName,
      detectionStatus: t.ack ? 'Acknowledged' : 'Detected',
      alarmStatus: t.ack ? 'OFF' : 'ON',
      notificationDeliveryStatus: 'Delivered',
      acknowledged: t.ack,
      acknowledgedAt: t.ack ? new Date(detectedAt.getTime() + 600000) : null,
      dataSource: 'demo',
      detectedAt,
      notes: `${t.type} perimeter sensor triggered in ${f.zoneName}. Motion/beam break detected; species cannot be identified by hardware.`,
    };
  });
  await AnimalDetection.insertMany(detections);

  // Initial notifications
  await Notification.insertMany([
    {
      userId: user._id,
      farmId: farm1._id,
      fieldId: fields[0]._id,
      type: 'animal_intrusion',
      title: 'Intrusion Detected – Zone A - North Perimeter',
      message: `PIR sensor (${sensors[1].deviceId}) detected perimeter motion at 04:15.`,
      severity: 'critical',
      read: false,
      dataSource: 'demo',
      createdAt: daysAgo(0, 4),
    },
    {
      userId: user._id,
      farmId: farm1._id,
      fieldId: fields[0]._id,
      type: 'pump_stopped',
      title: 'Pump Stopped – North Wheat Plot',
      message: 'Automatic irrigation cycle completed. Estimated water used: 1,000 L.',
      severity: 'info',
      read: false,
      dataSource: 'demo',
      createdAt: daysAgo(0, 6),
    },
    {
      userId: user._id,
      farmId: farm1._id,
      fieldId: fields[1]._id,
      type: 'low_moisture',
      title: 'Low Soil Moisture – South Tomato Block',
      message: 'Soil moisture dropped below 35% threshold before scheduled irrigation.',
      severity: 'warning',
      read: true,
      dataSource: 'demo',
      createdAt: daysAgo(1, 16),
    },
    {
      userId: user._id,
      farmId: farm2._id,
      fieldId: fields[2]._id,
      type: 'sensor_disconnected',
      title: `Sensor Disconnected – ${sensors[7].deviceId}`,
      message: 'East Gate PIR Motion Detector has not reported a heartbeat.',
      severity: 'warning',
      read: true,
      dataSource: 'demo',
      createdAt: daysAgo(1, 14),
    },
  ]);

  return { skipped: false, farms: 2, fields: fields.length, sensors: sensors.length };
}

export async function seedIfEmpty() {
  const count = await User.countDocuments();
  if (count > 0) return;

  const demoUser = await User.create({
    name: 'Rajesh Patil',
    email: 'demo@smartfarm.io',
    password: 'SmartFarm123!',
    phone: '+91 98765 43210',
    location: {
      city: 'Pune',
      state: 'Maharashtra',
      country: 'IN',
      lat: 18.5204,
      lon: 73.8567,
    },
    demoModeEnabled: true,
  });

  await seedSampleForUser(demoUser);
  console.log('[Seed] Created demo farmer (demo@smartfarm.io / SmartFarm123!) and sample data.');
}

// Run standalone via `npm run seed`
const isDirectExecution =
  process.argv[1] &&
  (process.argv[1].endsWith('seedData.js') || process.argv[1].endsWith('seedData.mjs'));

if (isDirectExecution) {
  (async () => {
    try {
      await connectDB();
      let user = await User.findOne({ email: 'demo@smartfarm.io' });
      if (!user) {
        user = await User.create({
          name: 'Rajesh Patil',
          email: 'demo@smartfarm.io',
          password: 'SmartFarm123!',
          phone: '+91 98765 43210',
          location: {
            city: 'Pune',
            state: 'Maharashtra',
            country: 'IN',
            lat: 18.5204,
            lon: 73.8567,
          },
          demoModeEnabled: true,
        });
      }
      const res = await seedSampleForUser(user);
      console.log('[Seed] Result:', res);
      await disconnectDB();
      process.exit(0);
    } catch (err) {
      console.error('[Seed] Failed:', err);
      await mongoose.disconnect();
      process.exit(1);
    }
  })();
}

