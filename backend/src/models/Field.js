import { MemoryModel, validationError } from './memoryModel.js';
import Farm from './Farm.js';

export default class Field extends MemoryModel {
  static defaults = {
    soilType: 'Loamy',
    plantingDate: () => new Date(),
    area: 1,
    minMoistureThreshold: 30,
    maxMoistureThreshold: 70,
    irrigationMode: 'automatic',
    pumpStatus: 'OFF',
    alarmStatus: 'OFF',
    lastIrrigationAt: null,
    currentMoisture: 48,
    pumpFlowRateLpm: 45,
  };
  static references = { farmId: { model: Farm } };

  static validate(values) {
    const errors = {};
    if (!values.userId) errors.userId = 'Farmer is required';
    if (!values.farmId) errors.farmId = 'Farm is required';
    if (!String(values.name || '').trim()) errors.name = 'Field name is required';
    if (!String(values.cropName || '').trim()) errors.cropName = 'Crop name is required';
    if (!values.zoneName) values.zoneName = values.name;
    if (Number(values.minMoistureThreshold) >= Number(values.maxMoistureThreshold)) {
      errors.minMoistureThreshold = 'Minimum moisture threshold must be less than maximum threshold';
    }
    if (!['automatic', 'manual'].includes(values.irrigationMode)) errors.irrigationMode = 'Invalid irrigation mode';
    if (!['ON', 'OFF'].includes(values.pumpStatus)) errors.pumpStatus = 'Invalid pump status';
    if (Object.keys(errors).length) throw validationError(errors);
  }
}
