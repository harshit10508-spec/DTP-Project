import mongoose from 'mongoose';
import crypto from 'crypto';

const sensorSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    farmId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Farm',
      required: true,
      index: true,
    },
    fieldId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Field',
      required: true,
      index: true,
    },
    deviceId: {
      type: String,
      required: [true, 'Device ID is required'],
      unique: true,
      trim: true,
      uppercase: true,
    },
    name: {
      type: String,
      required: [true, 'Device name is required'],
      trim: true,
    },
    deviceType: {
      type: String,
      enum: [
        'soil_moisture',
        'pir',
        'ir_laser',
        'arduino_esp8266',
        'pump_controller',
      ],
      required: true,
    },
    zone: {
      type: String,
      trim: true,
      default: 'Zone A',
    },
    status: {
      type: String,
      enum: ['online', 'offline'],
      default: 'online',
      index: true,
    },
    dataSource: {
      type: String,
      enum: ['demo', 'hardware'],
      default: 'demo',
    },
    firmwareVersion: {
      type: String,
      default: '1.0.0-sim',
    },
    apiKeyHash: {
      type: String,
      select: false,
    },
    apiKeyPrefix: {
      type: String,
      default: '',
    },
    lastCommunicationAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  { timestamps: true }
);

sensorSchema.index({ userId: 1, deviceType: 1, status: 1 });

sensorSchema.statics.hashApiKey = function hashApiKey(rawKey) {
  return crypto.createHash('sha256').update(rawKey).digest('hex');
};

sensorSchema.statics.generateApiKey = function generateApiKey() {
  const raw = `sf_dev_${crypto.randomBytes(20).toString('hex')}`;
  const hash = this.hashApiKey(raw);
  const prefix = raw.slice(0, 14);
  return { raw, hash, prefix };
};

export default mongoose.model('Sensor', sensorSchema);

