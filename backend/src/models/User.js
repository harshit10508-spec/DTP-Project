import bcrypt from 'bcryptjs';
import { MemoryModel, validationError } from './memoryModel.js';

const nestedDefaults = {
  location: { city: 'Pune', state: 'Maharashtra', country: 'IN', lat: 18.5204, lon: 73.8567 },
  irrigationSettings: {
    defaultMinMoisture: 30,
    defaultMaxMoisture: 70,
    autoIrrigationEnabled: true,
    pumpFlowRateLpm: 45,
    maxContinuousRunMinutes: 60,
  },
  notificationPreferences: {
    lowMoisture: true,
    pumpEvents: true,
    animalIntrusion: true,
    weatherWarnings: true,
    sensorDisconnected: true,
    pushEnabled: false,
    smsEnabled: false,
    telegramEnabled: false,
    telegramChatId: '',
  },
};

export default class User extends MemoryModel {
  static defaults = {
    phone: '',
    role: 'farmer',
    ...nestedDefaults,
    demoModeEnabled: true,
  };
  static hiddenFields = ['password'];
  static uniqueFields = ['email'];

  static async prepare(values) {
    values.email = String(values.email || '').trim().toLowerCase();
    values.name = String(values.name || '').trim();
    if (values.password && !/^\$2[aby]\$/.test(values.password)) {
      if (values.password.length < 6) {
        throw validationError({ password: 'Password must be at least 6 characters' });
      }
      values.password = await bcrypt.hash(values.password, 10);
    }
  }

  static validate(values) {
    const errors = {};
    if (!values.name) errors.name = 'Farmer name is required';
    if (!/^\S+@\S+\.\S+$/.test(values.email || '')) errors.email = 'Please provide a valid email address';
    if (!values.password) errors.password = 'Password is required';
    if (!['farmer', 'admin'].includes(values.role)) errors.role = 'Role must be farmer or admin';
    if (Object.keys(errors).length) throw validationError(errors);
  }

  static async comparePassword(user, candidate) {
    return bcrypt.compare(candidate, user.password || '');
  }
}
