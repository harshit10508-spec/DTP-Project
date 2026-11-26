import { MemoryModel, validationError } from './memoryModel.js';

export default class DeviceCommand extends MemoryModel {
  static defaults = {
    payload: {},
    status: 'pending',
    issuedBy: 'farmer',
    acknowledgedAt: null,
  };

  static validate(values) {
    const errors = {};
    if (!values.userId || !values.fieldId) errors.references = 'Farmer and field are required';
    if (!values.deviceId) errors.deviceId = 'Device ID is required';
    if (!['PUMP_ON', 'PUMP_OFF', 'ALARM_ON', 'ALARM_OFF', 'SYNC_THRESHOLDS'].includes(values.commandType)) {
      errors.commandType = 'Invalid device command';
    }
    if (!['pending', 'acknowledged', 'executed', 'expired'].includes(values.status)) errors.status = 'Invalid command status';
    if (Object.keys(errors).length) throw validationError(errors);
  }
}
