import env from '../config/env.js';
import User from '../models/User.js';
import Field from '../models/Field.js';
import Sensor from '../models/Sensor.js';
import { recordMoistureReading } from './irrigationService.js';
import { recordAnimalDetection } from './intrusionService.js';

class SimulatorManager {
  constructor() {
    this.timerId = null;
    this.isTickRunning = false;
  }

  start() {
    if (!env.demoSimulatorEnabled) {
      console.log('[Simulator] Disabled via DEMO_SIMULATOR_ENABLED=false.');
      return;
    }
    if (this.timerId) {
      return;
    }

    console.log(
      `[Simulator] Demo sensor simulator started (interval: ${env.demoSimulatorIntervalMs}ms).`
    );

    this.timerId = setInterval(() => {
      this.runTick().catch((err) => {
        console.error('[Simulator] Tick error:', err.message);
      });
    }, env.demoSimulatorIntervalMs);
  }

  stop() {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
      console.log('[Simulator] Demo sensor simulator stopped.');
    }
  }

  async runTick() {
    if (this.isTickRunning) return;
    this.isTickRunning = true;

    try {
      const demoUsers = await User.find({ demoModeEnabled: true })
        .select('_id')
        .lean();
      if (demoUsers.length === 0) return;

      const userIds = demoUsers.map((u) => u._id);
      const fields = await Field.find({ userId: { $in: userIds } });

      for (const field of fields) {
        const moistureSensor = await Sensor.findOne({
          fieldId: field._id,
          deviceType: 'soil_moisture',
          dataSource: 'demo',
          status: 'online',
        });

        if (!moistureSensor) continue;

        // Realistic moisture physics: pump ON increases moisture (+3 to +6%), pump OFF slowly dries (-0.8 to -2.2%)
        const delta =
          field.pumpStatus === 'ON'
            ? 3.2 + Math.random() * 2.8
            : -(0.8 + Math.random() * 1.4);

        const nextMoisture = Math.max(
          8,
          Math.min(95, (field.currentMoisture ?? 45) + delta)
        );

        moistureSensor.lastCommunicationAt = new Date();
        await moistureSensor.save();

        await recordMoistureReading({
          userId: field.userId,
          farmId: field.farmId,
          field,
          sensorId: moistureSensor.deviceId,
          moisturePercentage: nextMoisture,
          dataSource: 'demo',
          timestamp: new Date(),
          autoControl: true,
        });

        // Occasional simulated animal intrusion on perimeter sensors
        if (Math.random() < env.demoIntrusionProbability / Math.max(1, fields.length)) {
          const perimeterSensors = await Sensor.find({
            fieldId: field._id,
            deviceType: { $in: ['pir', 'ir_laser'] },
            dataSource: 'demo',
            status: 'online',
          });

          if (perimeterSensors.length > 0) {
            const chosen =
              perimeterSensors[Math.floor(Math.random() * perimeterSensors.length)];
            chosen.lastCommunicationAt = new Date();
            await chosen.save();

            const sensorType =
              chosen.deviceType === 'pir'
                ? 'PIR'
                : Math.random() > 0.5
                ? 'Laser'
                : 'IR';

            await recordAnimalDetection({
              userId: field.userId,
              farmId: field.farmId,
              field,
              sensorId: chosen.deviceId,
              sensorType,
              farmZone: chosen.zone || field.zoneName || field.name,
              activateAlarm: true,
              dataSource: 'demo',
            });
          }
        }
      }
    } finally {
      this.isTickRunning = false;
    }
  }
}

const simulatorManager = new SimulatorManager();
export default simulatorManager;

