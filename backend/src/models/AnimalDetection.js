import { MemoryModel, validationError } from './memoryModel.js';
import Farm from './Farm.js';
import Field from './Field.js';

export default class AnimalDetection extends MemoryModel {
  static defaults = {
    detectionStatus: 'Detected',
    alarmStatus: 'ON',
    notificationDeliveryStatus: 'Delivered',
    acknowledged: false,
    acknowledgedAt: null,
    notes: 'Motion/beam interruption detected by perimeter sensor (species cannot be determined by PIR/IR hardware).',
    dataSource: 'demo',
    detectedAt: () => new Date(),
  };
  static uniqueFields = ['eventId'];
  static references = {
    farmId: { model: Farm },
    fieldId: { model: Field },
  };

  static validate(values) {
    const errors = {};
    if (!values.userId || !values.farmId || !values.fieldId) errors.references = 'Farmer, farm and field are required';
    if (!values.eventId) errors.eventId = 'Event ID is required';
    if (!values.sensorId) errors.sensorId = 'Sensor ID is required';
    if (!['PIR', 'IR', 'Laser'].includes(values.sensorType)) errors.sensorType = 'Invalid sensor type';
    if (!values.farmZone) errors.farmZone = 'Farm zone is required';
    if (Object.keys(errors).length) throw validationError(errors);
  }
}
