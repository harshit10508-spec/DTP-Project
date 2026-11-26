import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Farmer name is required'],
      trim: true,
      maxlength: 100,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address'],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [6, 'Password must be at least 6 characters'],
      select: false,
    },
    phone: {
      type: String,
      trim: true,
      default: '',
    },
    role: {
      type: String,
      enum: ['farmer', 'admin'],
      default: 'farmer',
    },
    location: {
      city: { type: String, trim: true, default: 'Pune' },
      state: { type: String, trim: true, default: 'Maharashtra' },
      country: { type: String, trim: true, default: 'IN' },
      lat: { type: Number, default: 18.5204 },
      lon: { type: Number, default: 73.8567 },
    },
    irrigationSettings: {
      defaultMinMoisture: { type: Number, default: 30, min: 5, max: 80 },
      defaultMaxMoisture: { type: Number, default: 70, min: 20, max: 95 },
      autoIrrigationEnabled: { type: Boolean, default: true },
      pumpFlowRateLpm: { type: Number, default: 45, min: 1, max: 1000 },
      maxContinuousRunMinutes: { type: Number, default: 60, min: 5, max: 360 },
    },
    notificationPreferences: {
      lowMoisture: { type: Boolean, default: true },
      pumpEvents: { type: Boolean, default: true },
      animalIntrusion: { type: Boolean, default: true },
      weatherWarnings: { type: Boolean, default: true },
      sensorDisconnected: { type: Boolean, default: true },
      pushEnabled: { type: Boolean, default: false },
      smsEnabled: { type: Boolean, default: false },
      telegramEnabled: { type: Boolean, default: false },
      telegramChatId: { type: String, trim: true, default: '' },
    },
    demoModeEnabled: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

userSchema.pre('save', async function hashPassword(next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

userSchema.methods.comparePassword = async function comparePassword(candidate) {
  return bcrypt.compare(candidate, this.password);
};

userSchema.methods.toSafeObject = function toSafeObject() {
  const obj = this.toObject();
  delete obj.password;
  return obj;
};

export default mongoose.model('User', userSchema);

