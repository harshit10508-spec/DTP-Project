import { MemoryModel, validationError } from './memoryModel.js';

export default class Farm extends MemoryModel {
  static defaults = { areaUnit: 'acres', description: '' };

  static validate(values) {
    const errors = {};
    if (!values.userId) errors.userId = 'Farmer is required';
    if (!String(values.name || '').trim()) errors.name = 'Farm name is required';
    if (!String(values.location || '').trim()) errors.location = 'Farm location is required';
    if (!Number.isFinite(Number(values.landArea)) || Number(values.landArea) < 0.1) {
      errors.landArea = 'Land area must be positive';
    }
    if (!['acres', 'hectares'].includes(values.areaUnit)) errors.areaUnit = 'Area unit must be acres or hectares';
    if (Object.keys(errors).length) throw validationError(errors);
  }
}
