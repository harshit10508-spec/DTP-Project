import mongoose from 'mongoose';

const pumpEventSchema = new mongoose.Schema(
  {
    eventType: {
      type: String,
      enum: ['START', 'STOP'],
      required: true,
    },
    timestamp: {
      type: Date,
      required: true,
      default: Date.now,
    },
    reason: {
      type: String,
      required: true,
    },
    dataSource: {
      type: String,
      enum: ['demo', 'hardware'],
      default: 'demo',
    },
  },
  { _id: false }
);

const pumpLogSchema = new mongoose.Schema(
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
      default: 'PUMP-01',
      trim: true,
    },
    status: {
      type: String,
      enum: ['running', 'completed'],
      default: 'running',
      index: true,
    },
    startTime: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },
    stopTime: {
      type: Date,
      default: null,
    },
    durationSeconds: {
      type: Number,
      default: 0,
      min: 0,
    },
    activationReason: {
      type: String,
      enum: ['automatic', 'manual', 'hardware_auto', 'safety_cutoff'],
      required: true,
    },
    stopReason: {
      type: String,
      default: '',
    },
    triggerMoisture: {
      type: Number,
      min: 0,
      max: 100,
    },
    endMoisture: {
      type: Number,
      min: 0,
      max: 100,
    },
    estimatedWaterLiters: {
      type: Number,
      default: 0,
      min: 0,
    },
    dataSource: {
      type: String,
      enum: ['demo', 'hardware'],
      default: 'demo',
      index: true,
    },
    events: {
      type: [pumpEventSchema],
      default: [],
    },
  },
  { timestamps: true }
);

pumpLogSchema.index({ userId: 1, startTime: -1 });
pumpLogSchema.index({ userId: 1, fieldId: 1, status: 1 });

export default mongoose.model('PumpLog', pumpLogSchema);

