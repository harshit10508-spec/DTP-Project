import { MemoryModel, validationError } from './memoryModel.js';
import Field from './Field.js';

export default class Notification extends MemoryModel {
  static defaults = {
    farmId: null,
    fieldId: null,
    severity: 'info',
    read: false,
    acknowledged: false,
    acknowledgedAt: null,
    dataSource: 'system',
    channels: { inApp: 'delivered', push: 'disabled', telegram: 'disabled', sms: 'disabled' },
    metadata: {},
  };
  static references = { fieldId: { model: Field } };

  static validate(values) {
    const errors = {};
    if (!values.userId) errors.userId = 'Farmer is required';
    if (!values.type) errors.type = 'Notification type is required';
    if (!String(values.title || '').trim()) errors.title = 'Notification title is required';
    if (!String(values.message || '').trim()) errors.message = 'Notification message is required';
    if (!['info', 'warning', 'critical'].includes(values.severity)) errors.severity = 'Invalid notification severity';
    if (Object.keys(errors).length) throw validationError(errors);
  }
}
