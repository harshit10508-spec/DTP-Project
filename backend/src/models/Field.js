import mongoose from 'mongoose';

const fieldSchema = new mongoose.Schema(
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
    name: {
      type: String,
      required: [true, 'Field name is required'],
      trim: true,
      maxlength: 120,
    },
    zoneName: {
      type: String,
      trim: true,
      default: function defaultZone() {
        return this.name;
      },
    },
    cropName: {
      type: String,
      required: [true, 'Crop name is required'],
      trim: true,
    },
    soilType: {
      type: String,
      enum: ['Loamy', 'Clay', 'Sandy', 'Silty', 'Black Cotton', 'Red Laterite', 'Other'],
      default: 'Loamy',
    },
    plantingDate: {
      type: Date,
      default: Date.now,
    },
    area: {
      type: Number,
      min: 0.05,
      default: 1,
    },
    minMoistureThreshold: {
      type: Number,
      default: 30,
      min: 5,
      max: 80,
    },
    maxMoistureThreshold: {
      type: Number,
      default: 70,
      min: 15,
      max: 95,
    },
    irrigationMode: {
      type: String,
      enum: ['automatic', 'manual'],
      default: 'automatic',
    },
    pumpStatus: {
      type: String,
      enum: ['ON', 'OFF'],
      default: 'OFF',
    },
    alarmStatus: {
      type: String,
      enum: ['ON', 'OFF'],
      default: 'OFF',
    },
    lastIrrigationAt: {
      type: Date,
      default: null,
    },
    currentMoisture: {
      type: Number,
      default: 48,
      min: 0,
      max: 100,
    },
    pumpFlowRateLpm: {
      type: Number,
      default: 45,
      min: 1,
    },
  },
  { timestamps: true }
);

fieldSchema.index({ userId: 1, farmId: 1 });

export default mongoose.model('Field', fieldSchema);

