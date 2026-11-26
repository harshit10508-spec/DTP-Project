import mongoose from 'mongoose';
import AnimalDetection from '../models/AnimalDetection.js';
import Field from '../models/Field.js';
import Sensor from '../models/Sensor.js';
import { recordAnimalDetection } from '../services/intrusionService.js';
import { createNotification } from '../services/notificationService.js';
import { parseDateRangeQuery } from '../utils/helpers.js';
import { AppError } from '../middleware/errorMiddleware.js';

export async function getDetections(req, res, next) {
  try {
    const userId = req.user._id;
    const {
      farmZone,
      sensorType,
      detectionStatus,
      dataSource,
      startDate,
      endDate,
      page = 1,
      limit = 20,
    } = req.query;

    const filter = { userId };
    if (farmZone) filter.farmZone = farmZone;
    if (sensorType && ['PIR', 'IR', 'Laser'].includes(sensorType)) {
      filter.sensorType = sensorType;
    }
    if (
      detectionStatus &&
      ['Detected', 'Cleared', 'Acknowledged'].includes(detectionStatus)
    ) {
      filter.detectionStatus = detectionStatus;
    }
    if (dataSource && ['demo', 'hardware'].includes(dataSource)) {
      filter.dataSource = dataSource;
    }

    const dateRange = parseDateRangeQuery({ startDate, endDate });
    if (dateRange) filter.detectedAt = dateRange;

    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(100, Math.max(1, Number(limit) || 20));

    const now = new Date();
    const startOfDay = new Date(now);
    startOfDay.setHours(0, 0, 0, 0);
    const startOfWeek = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const startOfMonth = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const userObjectId = new mongoose.Types.ObjectId(userId);

    const [
      detections,
      total,
      totalAllTime,
      dailyCount,
      weeklyCount,
      monthlyCount,
      zoneAgg,
      fields,
      alarmHistory,
    ] = await Promise.all([
      AnimalDetection.find(filter)
        .sort({ detectedAt: -1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .populate('fieldId', 'name zoneName alarmStatus')
        .populate('farmId', 'name')
        .lean(),
      AnimalDetection.countDocuments(filter),
      AnimalDetection.countDocuments({ userId }),
      AnimalDetection.countDocuments({ userId, detectedAt: { $gte: startOfDay } }),
      AnimalDetection.countDocuments({ userId, detectedAt: { $gte: startOfWeek } }),
      AnimalDetection.countDocuments({ userId, detectedAt: { $gte: startOfMonth } }),
      AnimalDetection.aggregate([
        { $match: { userId: userObjectId } },
        {
          $group: {
            _id: '$farmZone',
            count: { $sum: 1 },
            lastDetectedAt: { $max: '$detectedAt' },
          },
        },
        { $sort: { count: -1 } },
      ]),
      Field.find({ userId })
        .select('name zoneName alarmStatus farmId cropName')
        .populate('farmId', 'name')
        .lean(),
      AnimalDetection.find({ userId, alarmStatus: 'ON' })
        .sort({ detectedAt: -1 })
        .limit(10)
        .select('eventId farmZone sensorType alarmStatus detectedAt acknowledged')
        .lean(),
    ]);

    const mostActiveZone = zoneAgg[0]
      ? { zone: zoneAgg[0]._id, count: zoneAgg[0].count }
      : { zone: 'None', count: 0 };

    res.json({
      success: true,
      data: detections,
      stats: {
        totalDetections: totalAllTime,
        dailyCount,
        weeklyCount,
        monthlyCount,
        mostActiveZone,
        zoneBreakdown: zoneAgg.map((z) => ({
          zone: z._id,
          count: z.count,
          lastDetectedAt: z.lastDetectedAt,
        })),
      },
      zones: fields,
      alarmHistory,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum) || 1,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function acknowledgeDetection(req, res, next) {
  try {
    const detection = await AnimalDetection.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!detection) {
      throw new AppError('Detection event not found.', 404);
    }

    detection.acknowledged = true;
    detection.acknowledgedAt = new Date();
    detection.detectionStatus = 'Acknowledged';
    await detection.save();

    // If no remaining unacknowledged ON alarms exist for this field, clear field alarm
    const remainingActive = await AnimalDetection.countDocuments({
      fieldId: detection.fieldId,
      acknowledged: false,
      alarmStatus: 'ON',
    });

    if (remainingActive === 0) {
      await Field.findByIdAndUpdate(detection.fieldId, { alarmStatus: 'OFF' });
    }

    res.json({
      success: true,
      message: `Detection event ${detection.eventId} acknowledged.`,
      data: detection,
    });
  } catch (err) {
    next(err);
  }
}

export async function toggleZoneAlarm(req, res, next) {
  try {
    const { fieldId } = req.params;
    const { alarmStatus } = req.body;

    if (!['ON', 'OFF'].includes(alarmStatus)) {
      throw new AppError('alarmStatus must be ON or OFF.', 400);
    }

    const field = await Field.findOne({ _id: fieldId, userId: req.user._id });
    if (!field) {
      throw new AppError('Farm zone/field not found.', 404);
    }

    field.alarmStatus = alarmStatus;
    await field.save();

    await createNotification({
      userId: req.user._id,
      farmId: field.farmId,
      fieldId: field._id,
      type: 'alarm_activated',
      title: `Zone Alarm Turned ${alarmStatus} – ${field.zoneName || field.name}`,
      message: `Farmer manually switched security deterrent alarm ${alarmStatus} for ${
        field.zoneName || field.name
      }.`,
      severity: alarmStatus === 'ON' ? 'warning' : 'info',
      dataSource: req.user.demoModeEnabled ? 'demo' : 'hardware',
    });

    res.json({
      success: true,
      message: `Alarm for ${field.zoneName || field.name} turned ${alarmStatus}.`,
      data: field,
    });
  } catch (err) {
    next(err);
  }
}

export async function triggerSampleIntrusion(req, res, next) {
  try {
    const { fieldId, sensorType = 'PIR', activateAlarm = true } = req.body;

    const field = fieldId
      ? await Field.findOne({ _id: fieldId, userId: req.user._id })
      : await Field.findOne({ userId: req.user._id });

    if (!field) {
      throw new AppError('No field found. Create a farm and field first.', 404);
    }

    const deviceTypeFilter =
      sensorType === 'PIR' ? 'pir' : 'ir_laser';
    const sensor =
      (await Sensor.findOne({
        fieldId: field._id,
        deviceType: deviceTypeFilter,
      })) ||
      (await Sensor.findOne({
        fieldId: field._id,
        deviceType: { $in: ['pir', 'ir_laser'] },
      }));

    const detection = await recordAnimalDetection({
      userId: req.user._id,
      farmId: field.farmId,
      field,
      sensorId: sensor?.deviceId || `${sensorType.toUpperCase()}-DEMO-01`,
      sensorType: ['PIR', 'IR', 'Laser'].includes(sensorType) ? sensorType : 'PIR',
      farmZone: sensor?.zone || field.zoneName || field.name,
      activateAlarm: Boolean(activateAlarm),
      dataSource: 'demo',
    });

    res.status(201).json({
      success: true,
      message: `Sample ${detection.sensorType} intrusion event (${detection.eventId}) created.`,
      data: detection,
    });
  } catch (err) {
    next(err);
  }
}

