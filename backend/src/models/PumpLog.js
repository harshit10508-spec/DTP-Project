import { MemoryModel, validationError } from './memoryModel.js';
import Farm from './Farm.js';
import Field from './Field.js';

export default class PumpLog extends MemoryModel {
  static defaults = {
    deviceId: 'PUMP-01',
    status: 'running',
    startTime: () => new Date(),
    stopTime: null,
    durationSeconds: 0,
    stopReason: '',
    estimatedWaterLiters: 0,
    dataSource: 'demo',
    events: [],
  };
  static references = {
    farmId: { model: Farm },
    fieldId: { model: Field },
  };

  static validate(values) {
    const errors = {};
    if (!values.userId || !values.farmId || !values.fieldId) errors.references = 'Farmer, farm and field are required';
    if (!['running', 'completed'].includes(values.status)) errors.status = 'Invalid pump status';
    if (!['automatic', 'manual', 'hardware_auto', 'safety_cutoff'].includes(values.activationReason)) {
      errors.activationReason = 'Invalid pump activation reason';
    }
    if (!['demo', 'hardware'].includes(values.dataSource)) errors.dataSource = 'Invalid data source';
    if (Object.keys(errors).length) throw validationError(errors);
  }
}
