import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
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
      default: null,
    },
    fieldId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Field',
      default: null,
    },
    type: {
      type: String,
      enum: [
        'low_moisture',
        'pump_started',
        'pump_stopped',
        'animal_intrusion',
        'alarm_activated',
        'sensor_disconnected',
        'weather_warning',
      ],
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
    },
    severity: {
      type: String,
      enum: ['info', 'warning', 'critical'],
      default: 'info',
      index: true,
    },
    read: {
      type: Boolean,
      default: false,
      index: true,
    },
    acknowledged: {
      type: Boolean,
      default: false,
    },
    acknowledgedAt: {
      type: Date,
      default: null,
    },
    dataSource: {
      type: String,
      enum: ['demo', 'hardware', 'system'],
      default: 'system',
    },
    channels: {
      inApp: { type: String, enum: ['delivered', 'failed'], default: 'delivered' },
      push: { type: String, enum: ['disabled', 'queued', 'sent'], default: 'disabled' },
      telegram: { type: String, enum: ['disabled', 'queued', 'sent'], default: 'disabled' },
      sms: { type: String, enum: ['disabled', 'queued', 'sent'], default: 'disabled' },
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  { timestamps: true }
);

notificationSchema.index({ userId: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, read: 1, createdAt: -1 });

export default mongoose.model('Notification', notificationSchema);

