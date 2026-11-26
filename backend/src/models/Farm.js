import mongoose from 'mongoose';

const farmSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Farm name is required'],
      trim: true,
      maxlength: 120,
    },
    location: {
      type: String,
      required: [true, 'Farm location is required'],
      trim: true,
      maxlength: 200,
    },
    landArea: {
      type: Number,
      required: [true, 'Land area is required'],
      min: [0.1, 'Land area must be positive'],
    },
    areaUnit: {
      type: String,
      enum: ['acres', 'hectares'],
      default: 'acres',
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { timestamps: true }
);

farmSchema.index({ userId: 1, name: 1 });

export default mongoose.model('Farm', farmSchema);

