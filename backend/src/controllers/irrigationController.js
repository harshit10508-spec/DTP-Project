import Field from '../models/Field.js';
import PumpLog from '../models/PumpLog.js';
import Sensor from '../models/Sensor.js';
import { isValidId } from '../models/memoryModel.js';
import {
  startPumpForField,
  stopPumpForField,
} from '../services/irrigationService.js';
import { parseDateRangeQuery } from '../utils/helpers.js';
import { AppError } from '../middleware/errorMiddleware.js';

export async function getIrrigationOverview(req, res, next) {
  try {
    const userId = req.user._id;
    const { fieldId, dataSource, startDate, endDate, page = 1, limit = 20 } =
      req.query;

    const fields = await Field.find({ userId })
      .populate('farmId', 'name location')
      .lean();

    const logFilter = { userId };
    if (fieldId && isValidId(fieldId)) logFilter.fieldId = fieldId;
    if (dataSource && ['demo', 'hardware'].includes(dataSource)) {
      logFilter.dataSource = dataSource;
    }
    const dateRange = parseDateRangeQuery({ startDate, endDate });
    if (dateRange) logFilter.startTime = dateRange;

    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(100, Math.max(1, Number(limit) || 20));

    const now = new Date();
    const startOfDay = new Date(now);
    startOfDay.setHours(0, 0, 0, 0);
    const startOfWeek = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const startOfMonth = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const [logs, total, allPeriodLogs] = await Promise.all([
      PumpLog.find(logFilter)
        .sort({ startTime: -1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .populate('fieldId', 'name cropName')
        .populate('farmId', 'name')
        .lean(),
      PumpLog.countDocuments(logFilter),
      PumpLog.find({ userId, startTime: { $gte: startOfMonth } }).lean(),
    ]);

    const summarize = (since) => {
      const subset = allPeriodLogs.filter(
        (l) => new Date(l.startTime) >= since
      );
      const totalSeconds = subset.reduce(
        (acc, l) => acc + (l.durationSeconds || 0),
        0
      );
      const totalWaterLiters = subset.reduce(
        (acc, l) => acc + (l.estimatedWaterLiters || 0),
        0
      );
      return {
        cycles: subset.length,
        runningMinutes: Number((totalSeconds / 60).toFixed(1)),
        waterLiters: Number(totalWaterLiters.toFixed(1)),
      };
    };

    res.json({
      success: true,
      fields,
      summary: {
        daily: summarize(startOfDay),
        weekly: summarize(startOfWeek),
        monthly: summarize(startOfMonth),
      },
      logs,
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

export async function controlPump(req, res, next) {
  try {
    const { fieldId, action, confirmed } = req.body;
    if (!['ON', 'OFF'].includes(action)) {
      throw new AppError('Action must be ON or OFF.', 400);
    }

    if (action === 'ON' && confirmed !== true) {
      throw new AppError(
        'Safety confirmation is required before manually activating the pump.',
        400
      );
    }

    const field = await Field.findOne({ _id: fieldId, userId: req.user._id });
    if (!field) {
      throw new AppError('Field not found.', 404);
    }

    const pumpDevice = await Sensor.findOne({
      fieldId: field._id,
      deviceType: 'pump_controller',
    });

    const dataSource = req.user.demoModeEnabled ? 'demo' : 'hardware';
    const queueDeviceCommand = !req.user.demoModeEnabled;

    if (action === 'ON') {
      const result = await startPumpForField({
        field,
        activationReason: 'manual',
        dataSource,
        deviceId: pumpDevice?.deviceId || 'PUMP-01',
        queueDeviceCommand,
      });

      return res.json({
        success: true,
        message: req.user.demoModeEnabled
          ? `Pump turned ON for ${field.name} (Demo simulation).`
          : `Pump ON command queued securely for hardware controller (${pumpDevice?.deviceId || 'PUMP-01'}).`,
        data: result,
      });
    }

    const result = await stopPumpForField({
      field,
      stopReason: 'manual_stop',
      dataSource,
      deviceId: pumpDevice?.deviceId || 'PUMP-01',
      queueDeviceCommand,
    });

    return res.json({
      success: true,
      message: req.user.demoModeEnabled
        ? `Pump turned OFF for ${field.name} (Demo simulation).`
        : `Pump OFF command queued securely for hardware controller.`,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateFieldIrrigationConfig(req, res, next) {
  try {
    const { fieldId } = req.params;
    const {
      irrigationMode,
      minMoistureThreshold,
      maxMoistureThreshold,
      pumpFlowRateLpm,
    } = req.body;

    const field = await Field.findOne({ _id: fieldId, userId: req.user._id });
    if (!field) {
      throw new AppError('Field not found.', 404);
    }

    const nextMin =
      minMoistureThreshold !== undefined
        ? Number(minMoistureThreshold)
        : field.minMoistureThreshold;
    const nextMax =
      maxMoistureThreshold !== undefined
        ? Number(maxMoistureThreshold)
        : field.maxMoistureThreshold;

    if (nextMin >= nextMax) {
      throw new AppError(
        'Minimum moisture threshold must be lower than maximum threshold.',
        400
      );
    }

    if (irrigationMode && ['automatic', 'manual'].includes(irrigationMode)) {
      field.irrigationMode = irrigationMode;
    }
    field.minMoistureThreshold = nextMin;
    field.maxMoistureThreshold = nextMax;
    if (pumpFlowRateLpm !== undefined) {
      field.pumpFlowRateLpm = Number(pumpFlowRateLpm);
    }

    await field.save();

    res.json({
      success: true,
      message: `Irrigation configuration updated for ${field.name}.`,
      data: field,
    });
  } catch (err) {
    next(err);
  }
}

