import mongoose from 'mongoose';

const animalDetectionSchema = new mongoose.Schema(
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
    eventId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    sensorId: {
      type: String,
      required: true,
      trim: true,
    },
    sensorType: {
      type: String,
      enum: ['PIR', 'IR', 'Laser'],
      required: true,
      index: true,
    },
    farmZone: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    detectionStatus: {
      type: String,
      enum: ['Detected', 'Cleared', 'Acknowledged'],
      default: 'Detected',
      index: true,
    },
    alarmStatus: {
      type: String,
      enum: ['ON', 'OFF'],
      default: 'ON',
    },
    notificationDeliveryStatus: {
      type: String,
      enum: ['Delivered', 'Pending', 'Failed'],
      default: 'Delivered',
    },
    acknowledged: {
      type: Boolean,
      default: false,
      index: true,
    },
    acknowledgedAt: {
      type: Date,
      default: null,
    },
    notes: {
      type: String,
      trim: true,
      default:
        'Motion/beam interruption detected by perimeter sensor (species cannot be determined by PIR/IR hardware).',
    },
    dataSource: {
      type: String,
      enum: ['demo', 'hardware'],
      default: 'demo',
      index: true,
    },
    detectedAt: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },
  },
  { timestamps: true }
);

animalDetectionSchema.index({ userId: 1, detectedAt: -1 });
animalDetectionSchema.index({ userId: 1, farmZone: 1, detectedAt: -1 });

export default mongoose.model('AnimalDetection', animalDetectionSchema);

