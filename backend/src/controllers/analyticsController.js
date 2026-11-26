import mongoose from 'mongoose';
import MoistureReading from '../models/MoistureReading.js';
import PumpLog from '../models/PumpLog.js';
import AnimalDetection from '../models/AnimalDetection.js';

export async function getAnalytics(req, res, next) {
  try {
    const userId = new mongoose.Types.ObjectId(req.user._id);
    const { period = 'daily', fieldId, dataSource } = req.query;

    const now = new Date();
    let startDate = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
    let dateFormat = '%Y-%m-%d';

    if (period === 'daily') {
      startDate = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
      dateFormat = '%Y-%m-%d';
    } else if (period === 'weekly') {
      startDate = new Date(now.getTime() - 84 * 24 * 60 * 60 * 1000);
      dateFormat = '%Y-W%V';
    } else if (period === 'monthly') {
      startDate = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
      dateFormat = '%Y-%m';
    }

    const baseMatch = { userId };
    if (fieldId && mongoose.isValidObjectId(fieldId)) {
      baseMatch.fieldId = new mongoose.Types.ObjectId(fieldId);
    }
    if (dataSource && ['demo', 'hardware'].includes(dataSource)) {
      baseMatch.dataSource = dataSource;
    }

    const [moistureSeries, moistureSummary, pumpSeries, intrusionSeries] =
      await Promise.all([
        MoistureReading.aggregate([
          { $match: { ...baseMatch, timestamp: { $gte: startDate } } },
          {
            $group: {
              _id: { $dateToString: { format: dateFormat, date: '$timestamp' } },
              avgMoisture: { $avg: '$moisturePercentage' },
              minMoisture: { $min: '$moisturePercentage' },
              maxMoisture: { $max: '$moisturePercentage' },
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
            },
          },
        ]),
        MoistureReading.aggregate([
          { $match: { ...baseMatch, timestamp: { $gte: startDate } } },
          {
            $group: {
              _id: null,
              min: { $min: '$moisturePercentage' },
              max: { $max: '$moisturePercentage' },
              avg: { $avg: '$moisturePercentage' },
              totalReadings: { $sum: 1 },
            },
          },
        ]),
        PumpLog.aggregate([
          { $match: { ...baseMatch, startTime: { $gte: startDate } } },
          {
            $group: {
              _id: { $dateToString: { format: dateFormat, date: '$startTime' } },
              waterLiters: { $sum: '$estimatedWaterLiters' },
              durationSeconds: { $sum: '$durationSeconds' },
              cycles: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
          {
            $project: {
              _id: 0,
              label: '$_id',
              waterLiters: { $round: ['$waterLiters', 1] },
              runningHours: {
                $round: [{ $divide: ['$durationSeconds', 3600] }, 2],
              },
              cycles: 1,
            },
          },
        ]),
        AnimalDetection.aggregate([
          { $match: { ...baseMatch, detectedAt: { $gte: startDate } } },
          {
            $group: {
              _id: { $dateToString: { format: dateFormat, date: '$detectedAt' } },
              detections: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
          {
            $project: {
              _id: 0,
              label: '$_id',
              detections: 1,
            },
          },
        ]),
      ]);

    const summaryStats = moistureSummary[0]
      ? {
          minMoisture: Number(moistureSummary[0].min.toFixed(1)),
          maxMoisture: Number(moistureSummary[0].max.toFixed(1)),
          avgMoisture: Number(moistureSummary[0].avg.toFixed(1)),
          totalReadings: moistureSummary[0].totalReadings,
        }
      : { minMoisture: 0, maxMoisture: 0, avgMoisture: 0, totalReadings: 0 };

    const totalWaterLiters = Number(
      pumpSeries.reduce((a, b) => a + (b.waterLiters || 0), 0).toFixed(1)
    );
    const totalRunningHours = Number(
      pumpSeries.reduce((a, b) => a + (b.runningHours || 0), 0).toFixed(2)
    );
    const totalCycles = pumpSeries.reduce((a, b) => a + (b.cycles || 0), 0);
    const totalIntrusions = intrusionSeries.reduce(
      (a, b) => a + (b.detections || 0),
      0
    );

    res.json({
      success: true,
      period,
      summary: {
        ...summaryStats,
        totalWaterLiters,
        totalRunningHours,
        totalCycles,
        totalIntrusions,
      },
      charts: {
        moistureSeries,
        pumpSeries,
        intrusionSeries,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function exportAnalyticsCsv(req, res, next) {
  try {
    const userId = new mongoose.Types.ObjectId(req.user._id);
    const { period = 'daily', fieldId } = req.query;

    const now = new Date();
    const startDate =
      period === 'monthly'
        ? new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000)
        : period === 'weekly'
        ? new Date(now.getTime() - 84 * 24 * 60 * 60 * 1000)
        : new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
    const dateFormat =
      period === 'monthly' ? '%Y-%m' : period === 'weekly' ? '%Y-W%V' : '%Y-%m-%d';

    const match = { userId };
    if (fieldId && mongoose.isValidObjectId(fieldId)) {
      match.fieldId = new mongoose.Types.ObjectId(fieldId);
    }

    const [moisture, pump, intrusions] = await Promise.all([
      MoistureReading.aggregate([
        { $match: { ...match, timestamp: { $gte: startDate } } },
        {
          $group: {
            _id: { $dateToString: { format: dateFormat, date: '$timestamp' } },
            avg: { $avg: '$moisturePercentage' },
            min: { $min: '$moisturePercentage' },
            max: { $max: '$moisturePercentage' },
          },
        },
      ]),
      PumpLog.aggregate([
        { $match: { ...match, startTime: { $gte: startDate } } },
        {
          $group: {
            _id: { $dateToString: { format: dateFormat, date: '$startTime' } },
            waterLiters: { $sum: '$estimatedWaterLiters' },
            seconds: { $sum: '$durationSeconds' },
            cycles: { $sum: 1 },
          },
        },
      ]),
      AnimalDetection.aggregate([
        { $match: { ...match, detectedAt: { $gte: startDate } } },
        {
          $group: {
            _id: { $dateToString: { format: dateFormat, date: '$detectedAt' } },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const labels = new Set([
      ...moisture.map((m) => m._id),
      ...pump.map((p) => p._id),
      ...intrusions.map((i) => i._id),
    ]);

    const mMap = Object.fromEntries(moisture.map((m) => [m._id, m]));
    const pMap = Object.fromEntries(pump.map((p) => [p._id, p]));
    const iMap = Object.fromEntries(intrusions.map((i) => [i._id, i]));

    const header = [
      'Period',
      'Min Moisture (%)',
      'Max Moisture (%)',
      'Avg Moisture (%)',
      'Irrigation Cycles',
      'Pump Running Hours',
      'Est. Water Usage (L)',
      'Animal Intrusions',
    ].join(',');

    const rows = Array.from(labels)
      .sort()
      .map((label) => {
        const m = mMap[label] || {};
        const p = pMap[label] || {};
        const i = iMap[label] || {};
        return [
          label,
          m.min !== undefined ? m.min.toFixed(1) : '0',
          m.max !== undefined ? m.max.toFixed(1) : '0',
          m.avg !== undefined ? m.avg.toFixed(1) : '0',
          p.cycles || 0,
          p.seconds ? (p.seconds / 3600).toFixed(2) : '0',
          p.waterLiters ? p.waterLiters.toFixed(1) : '0',
          i.count || 0,
        ].join(',');
      });

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="smartfarm-analytics-${period}.csv"`
    );
    res.send([header, ...rows].join('\n'));
  } catch (err) {
    next(err);
  }
}

