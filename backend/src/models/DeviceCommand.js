import mongoose from 'mongoose';

const deviceCommandSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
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
      required: true,
      trim: true,
      uppercase: true,
      index: true,
    },
    commandType: {
      type: String,
      enum: ['PUMP_ON', 'PUMP_OFF', 'ALARM_ON', 'ALARM_OFF', 'SYNC_THRESHOLDS'],
      required: true,
    },
    payload: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    status: {
      type: String,
      enum: ['pending', 'acknowledged', 'executed', 'expired'],
      default: 'pending',
      index: true,
    },
    issuedBy: {
      type: String,
      enum: ['farmer', 'system', 'demo'],
      default: 'farmer',
    },
    acknowledgedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

deviceCommandSchema.index({ deviceId: 1, status: 1, createdAt: -1 });

export default mongoose.model('DeviceCommand', deviceCommandSchema);

