import { MemoryModel, validationError } from './memoryModel.js';
import Farm from './Farm.js';
import Field from './Field.js';

export default class MoistureReading extends MemoryModel {
  static defaults = { dataSource: 'demo', timestamp: () => new Date() };
  static timestamps = 'created';
  static references = {
    farmId: { model: Farm },
    fieldId: { model: Field },
  };

  static validate(values) {
    const errors = {};
    if (!values.userId || !values.farmId || !values.fieldId) errors.references = 'Farmer, farm and field are required';
    if (!String(values.sensorId || '').trim()) errors.sensorId = 'Sensor ID is required';
    if (!Number.isFinite(Number(values.moisturePercentage)) || values.moisturePercentage < 0 || values.moisturePercentage > 100) {
      errors.moisturePercentage = 'Moisture must be between 0 and 100';
    }
    if (!['Dry', 'Normal', 'Wet'].includes(values.status)) errors.status = 'Invalid moisture status';
    if (!['demo', 'hardware'].includes(values.dataSource)) errors.dataSource = 'Invalid data source';
    if (Object.keys(errors).length) throw validationError(errors);
  }
}
