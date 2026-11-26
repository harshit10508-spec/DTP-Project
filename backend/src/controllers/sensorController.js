import Sensor from '../models/Sensor.js';
import Farm from '../models/Farm.js';
import Field from '../models/Field.js';
import { createNotification } from '../services/notificationService.js';
import { AppError } from '../middleware/errorMiddleware.js';

export async function getSensors(req, res, next) {
  try {
    const { deviceType, status, farmId, fieldId } = req.query;
    const filter = { userId: req.user._id };
    if (deviceType) filter.deviceType = deviceType;
    if (status && ['online', 'offline'].includes(status)) filter.status = status;
    if (farmId) filter.farmId = farmId;
    if (fieldId) filter.fieldId = fieldId;

    const sensors = await Sensor.find(filter)
      .populate('farmId', 'name')
      .populate('fieldId', 'name zoneName cropName')
      .sort({ createdAt: -1 })
      .lean();

    res.json({
      success: true,
      data: sensors,
    });
  } catch (err) {
    next(err);
  }
}

export async function registerSensor(req, res, next) {
  try {
    const { farmId, fieldId, deviceId, name, deviceType, zone, dataSource } =
      req.body;

    const farm = await Farm.findOne({ _id: farmId, userId: req.user._id });
    if (!farm) throw new AppError('Farm not found.', 404);

    const field = await Field.findOne({
      _id: fieldId,
      farmId: farm._id,
      userId: req.user._id,
    });
    if (!field) throw new AppError('Field not found for this farm.', 404);

    const { raw, hash, prefix } = Sensor.generateApiKey();

    const sensor = await Sensor.create({
      userId: req.user._id,
      farmId: farm._id,
      fieldId: field._id,
      deviceId: deviceId.trim().toUpperCase(),
      name,
      deviceType,
      zone: zone || field.zoneName || field.name,
      status: 'online',
      dataSource: dataSource || (req.user.demoModeEnabled ? 'demo' : 'hardware'),
      apiKeyHash: hash,
      apiKeyPrefix: prefix,
      lastCommunicationAt: new Date(),
    });

    res.status(201).json({
      success: true,
      message: 'Device registered. Save the API key now; it will not be shown again.',
      data: sensor,
      deviceApiKey: raw,
    });
  } catch (err) {
    next(err);
  }
}

export async function toggleSensorStatus(req, res, next) {
  try {
    const sensor = await Sensor.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (!sensor) throw new AppError('Device/sensor not found.', 404);

    const nextStatus =
      req.body.status && ['online', 'offline'].includes(req.body.status)
        ? req.body.status
        : sensor.status === 'online'
        ? 'offline'
        : 'online';

    sensor.status = nextStatus;
    if (nextStatus === 'online') {
      sensor.lastCommunicationAt = new Date();
    }
    await sensor.save();

    if (nextStatus === 'offline') {
      await createNotification({
        userId: req.user._id,
        farmId: sensor.farmId,
        fieldId: sensor.fieldId,
        type: 'sensor_disconnected',
        title: `Sensor Disconnected – ${sensor.deviceId}`,
        message: `${sensor.name} (${sensor.deviceId}) in ${sensor.zone} went offline.`,
        severity: 'warning',
        dataSource: sensor.dataSource,
      });
    }

    res.json({
      success: true,
      message: `Device ${sensor.deviceId} is now ${nextStatus}.`,
      data: sensor,
    });
  } catch (err) {
    next(err);
  }
}

export async function rotateSensorKey(req, res, next) {
  try {
    const sensor = await Sensor.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (!sensor) throw new AppError('Device/sensor not found.', 404);

    const { raw, hash, prefix } = Sensor.generateApiKey();
    sensor.apiKeyHash = hash;
    sensor.apiKeyPrefix = prefix;
    await sensor.save();

    res.json({
      success: true,
      message: 'New hardware API key generated.',
      deviceApiKey: raw,
      apiKeyPrefix: prefix,
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteSensor(req, res, next) {
  try {
    const sensor = await Sensor.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (!sensor) throw new AppError('Device/sensor not found.', 404);

    res.json({
      success: true,
      message: `Device ${sensor.deviceId} deleted.`,
    });
  } catch (err) {
    next(err);
  }
}

