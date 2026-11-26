import mongoose from 'mongoose';
import MoistureReading from '../models/MoistureReading.js';
import Field from '../models/Field.js';
import Sensor from '../models/Sensor.js';
import { recordMoistureReading } from '../services/irrigationService.js';
import { parseDateRangeQuery } from '../utils/helpers.js';
import { AppError } from '../middleware/errorMiddleware.js';

export async function getMoistureReadings(req, res, next) {
  try {
    const userId = req.user._id;
    const {
      fieldId,
      farmId,
      dataSource,
      status,
      startDate,
      endDate,
      page = 1,
      limit = 25,
      sort = 'desc',
    } = req.query;

    const filter = { userId };
    if (fieldId && mongoose.isValidObjectId(fieldId)) filter.fieldId = fieldId;
    if (farmId && mongoose.isValidObjectId(farmId)) filter.farmId = farmId;
    if (dataSource && ['demo', 'hardware'].includes(dataSource)) {
      filter.dataSource = dataSource;
    }
    if (status && ['Dry', 'Normal', 'Wet'].includes(status)) {
      filter.status = status;
    }

    const dateRange = parseDateRangeQuery({ startDate, endDate });
    if (dateRange) filter.timestamp = dateRange;

    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(200, Math.max(1, Number(limit) || 25));
    const sortDir = sort === 'asc' ? 1 : -1;

    const [readings, total, statsResult] = await Promise.all([
      MoistureReading.find(filter)
        .sort({ timestamp: sortDir })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .populate('fieldId', 'name cropName minMoistureThreshold maxMoistureThreshold')
        .populate('farmId', 'name')
        .lean(),
      MoistureReading.countDocuments(filter),
      MoistureReading.aggregate([
        {
          $match: {
            ...filter,
            userId: new mongoose.Types.ObjectId(userId),
            ...(filter.fieldId
              ? { fieldId: new mongoose.Types.ObjectId(filter.fieldId) }
              : {}),
            ...(filter.farmId
              ? { farmId: new mongoose.Types.ObjectId(filter.farmId) }
              : {}),
          },
        },
        {
          $group: {
            _id: null,
            minMoisture: { $min: '$moisturePercentage' },
            maxMoisture: { $max: '$moisturePercentage' },
            avgMoisture: { $avg: '$moisturePercentage' },
          },
        },
      ]),
    ]);

    const stats = statsResult[0]
      ? {
          min: Number(statsResult[0].minMoisture.toFixed(1)),
          max: Number(statsResult[0].maxMoisture.toFixed(1)),
          avg: Number(statsResult[0].avgMoisture.toFixed(1)),
        }
      : { min: 0, max: 0, avg: 0 };

    res.json({
      success: true,
      data: readings,
      stats,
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

export async function getMoistureChartData(req, res, next) {
  try {
    const userId = new mongoose.Types.ObjectId(req.user._id);
    const { period = 'daily', fieldId, dataSource, startDate, endDate } = req.query;

    const now = new Date();
    let defaultStart = new Date(now);
    let dateFormat = '%Y-%m-%d';

    if (period === 'hourly') {
      defaultStart = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      dateFormat = '%Y-%m-%d %H:00';
    } else if (period === 'daily') {
      defaultStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      dateFormat = '%Y-%m-%d';
    } else if (period === 'weekly') {
      defaultStart = new Date(now.getTime() - 56 * 24 * 60 * 60 * 1000);
      dateFormat = '%Y-W%V';
    } else if (period === 'monthly') {
      defaultStart = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
      dateFormat = '%Y-%m';
    }

    const match = {
      userId,
      timestamp: { $gte: defaultStart },
    };

    const customRange = parseDateRangeQuery({ startDate, endDate });
    if (customRange) match.timestamp = customRange;
    if (fieldId && mongoose.isValidObjectId(fieldId)) {
      match.fieldId = new mongoose.Types.ObjectId(fieldId);
    }
    if (dataSource && ['demo', 'hardware'].includes(dataSource)) {
      match.dataSource = dataSource;
    }

    const series = await MoistureReading.aggregate([
      { $match: match },
      {
        $group: {
          _id: { $dateToString: { format: dateFormat, date: '$timestamp' } },
          avgMoisture: { $avg: '$moisturePercentage' },
          minMoisture: { $min: '$moisturePercentage' },
          maxMoisture: { $max: '$moisturePercentage' },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
      {
        $project: {
          _id: 0,
          label: '$_id',
          avg: { $round: ['$avgMoisture', 1] },
          min: { $round: ['$minMoisture', 1] },
          max: { $round: ['$maxMoisture', 1] },
          count: 1,
        },
      },
    ]);

    res.json({
      success: true,
      period,
      data: series,
    });
  } catch (err) {
    next(err);
  }
}

export async function createSampleMoistureReading(req, res, next) {
  try {
    const { fieldId, moisturePercentage, sensorId } = req.body;

    const field = fieldId
      ? await Field.findOne({ _id: fieldId, userId: req.user._id })
      : await Field.findOne({ userId: req.user._id });

    if (!field) {
      throw new AppError('No field found for this farmer. Create a field first.', 404);
    }

    const sensor = await Sensor.findOne({
      fieldId: field._id,
      deviceType: 'soil_moisture',
    });

    const readingValue =
      moisturePercentage !== undefined
        ? Number(moisturePercentage)
        : Number((20 + Math.random() * 60).toFixed(1));

    const reading = await recordMoistureReading({
      userId: req.user._id,
      farmId: field.farmId,
      field,
      sensorId: sensorId || sensor?.deviceId || 'SM-DEMO-01',
      moisturePercentage: readingValue,
      dataSource: 'demo',
      timestamp: new Date(),
      autoControl: true,
    });

    res.status(201).json({
      success: true,
      message: `Sample moisture reading (${reading.moisturePercentage}%) recorded.`,
      data: reading,
    });
  } catch (err) {
    next(err);
  }
}

export async function exportMoistureCsv(req, res, next) {
  try {
    const userId = req.user._id;
    const { fieldId, dataSource, startDate, endDate } = req.query;
    const filter = { userId };

    if (fieldId && mongoose.isValidObjectId(fieldId)) filter.fieldId = fieldId;
    if (dataSource && ['demo', 'hardware'].includes(dataSource)) {
      filter.dataSource = dataSource;
    }
    const dateRange = parseDateRangeQuery({ startDate, endDate });
    if (dateRange) filter.timestamp = dateRange;

    const readings = await MoistureReading.find(filter)
      .sort({ timestamp: -1 })
      .limit(2000)
      .populate('fieldId', 'name cropName')
      .populate('farmId', 'name')
      .lean();

    const header = [
      'Timestamp',
      'Farm',
      'Field',
      'Crop',
      'Sensor ID',
      'Moisture (%)',
      'Status',
      'Data Source',
    ].join(',');

    const rows = readings.map((r) =>
      [
        new Date(r.timestamp).toISOString(),
        `"${(r.farmId?.name || 'N/A').replace(/"/g, '""')}"`,
        `"${(r.fieldId?.name || 'N/A').replace(/"/g, '""')}"`,
        `"${(r.fieldId?.cropName || 'N/A').replace(/"/g, '""')}"`,
        r.sensorId,
        r.moisturePercentage,
        r.status,
        r.dataSource,
      ].join(',')
    );

    const csv = [header, ...rows].join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="smartfarm-moisture-report.csv"'
    );
    res.send(csv);
  } catch (err) {
    next(err);
  }
}

