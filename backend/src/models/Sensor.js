import crypto from 'node:crypto';
import { MemoryModel, validationError } from './memoryModel.js';
import Farm from './Farm.js';
import Field from './Field.js';

export default class Sensor extends MemoryModel {
  static defaults = {
    zone: 'Zone A',
    status: 'online',
    dataSource: 'demo',
    firmwareVersion: '1.0.0-sim',
    apiKeyPrefix: '',
    lastCommunicationAt: () => new Date(),
    metadata: {},
  };
  static hiddenFields = ['apiKeyHash'];
  static uniqueFields = ['deviceId'];
  static references = {
    farmId: { model: Farm },
    fieldId: { model: Field },
  };

  static async prepare(values) {
    values.deviceId = String(values.deviceId || '').trim().toUpperCase();
  }

  static validate(values) {
    const errors = {};
    if (!values.userId || !values.farmId || !values.fieldId) errors.references = 'Farmer, farm and field are required';
    if (!String(values.deviceId || '').trim()) errors.deviceId = 'Device ID is required';
    if (!String(values.name || '').trim()) errors.name = 'Device name is required';
    if (!['soil_moisture', 'pir', 'ir_laser', 'arduino_esp8266', 'pump_controller'].includes(values.deviceType)) {
      errors.deviceType = 'Invalid device type';
    }
    if (!['online', 'offline'].includes(values.status)) errors.status = 'Invalid device status';
    if (!['demo', 'hardware'].includes(values.dataSource)) errors.dataSource = 'Invalid data source';
    if (Object.keys(errors).length) throw validationError(errors);
  }

  static hashApiKey(rawKey) {
    return crypto.createHash('sha256').update(rawKey).digest('hex');
  }

  static generateApiKey() {
    const raw = `sf_dev_${crypto.randomBytes(20).toString('hex')}`;
    return { raw, hash: this.hashApiKey(raw), prefix: raw.slice(0, 14) };
  }
}
