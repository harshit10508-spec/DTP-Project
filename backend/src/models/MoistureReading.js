import mongoose from 'mongoose';

const moistureReadingSchema = new mongoose.Schema(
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
    sensorId: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    moisturePercentage: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },
    status: {
      type: String,
      enum: ['Dry', 'Normal', 'Wet'],
      required: true,
    },
    dataSource: {
      type: String,
      enum: ['demo', 'hardware'],
      required: true,
      default: 'demo',
      index: true,
    },
    timestamp: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

moistureReadingSchema.index({ userId: 1, timestamp: -1 });
moistureReadingSchema.index({ userId: 1, fieldId: 1, timestamp: -1 });
moistureReadingSchema.index({ userId: 1, dataSource: 1, timestamp: -1 });

export default mongoose.model('MoistureReading', moistureReadingSchema);

