import Farm from '../models/Farm.js';
import Field from '../models/Field.js';
import MoistureReading from '../models/MoistureReading.js';
import PumpLog from '../models/PumpLog.js';
import AnimalDetection from '../models/AnimalDetection.js';
import Notification from '../models/Notification.js';
import Sensor from '../models/Sensor.js';
import { fetchAndStoreWeatherForUser } from '../services/weatherService.js';

export async function getDashboardSummary(req, res, next) {
  try {
    const userId = req.user._id;
    const now = new Date();
    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);

    const last24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const [
      farms,
      fields,
      latestReadings,
      hourlyTrend,
      todayPumpLogs,
      recentPumpLogs,
      todayDetections,
      unackedDetections,
      recentNotifications,
      unreadCount,
      sensors,
      weather,
    ] = await Promise.all([
      Farm.find({ userId }).lean(),
      Field.find({ userId }).populate('farmId', 'name location').lean(),
      MoistureReading.find({ userId }).sort({ timestamp: -1 }).limit(20).lean(),
      MoistureReading.find({ userId, timestamp: { $gte: last24h } })
        .sort({ timestamp: 1 })
        .limit(120)
        .lean(),
      PumpLog.find({ userId, startTime: { $gte: startOfToday } }).lean(),
      PumpLog.find({ userId })
        .sort({ startTime: -1 })
        .limit(5)
        .populate('fieldId', 'name')
        .lean(),
      AnimalDetection.countDocuments({ userId, detectedAt: { $gte: startOfToday } }),
      AnimalDetection.countDocuments({ userId, acknowledged: false }),
      Notification.find({ userId }).sort({ createdAt: -1 }).limit(8).lean(),
      Notification.countDocuments({ userId, read: false }),
      Sensor.find({ userId }).lean(),
      fetchAndStoreWeatherForUser(req.user, false),
    ]);

    const avgMoisture =
      fields.length > 0
        ? Number(
            (
              fields.reduce((sum, f) => sum + (f.currentMoisture ?? 0), 0) /
              fields.length
            ).toFixed(1)
          )
        : latestReadings[0]?.moisturePercentage ?? 0;

    const anyPumpOn = fields.some((f) => f.pumpStatus === 'ON');
    const anyAlarmOn = fields.some((f) => f.alarmStatus === 'ON');
    const irrigationModes = [...new Set(fields.map((f) => f.irrigationMode))];
    const irrigationMode =
      irrigationModes.length === 1
        ? irrigationModes[0]
        : irrigationModes.length > 1
        ? 'mixed'
        : 'automatic';

    const waterUsageTodayLiters = Number(
      todayPumpLogs
        .reduce((sum, l) => sum + (l.estimatedWaterLiters || 0), 0)
        .toFixed(1)
    );

    const lastIrrigationTime =
      fields
        .map((f) => f.lastIrrigationAt)
        .filter(Boolean)
        .sort((a, b) => new Date(b) - new Date(a))[0] ||
      recentPumpLogs[0]?.startTime ||
      null;

    // Aggregate moisture chart points by hour
    const bucketMap = new Map();
    for (const r of hourlyTrend) {
      const label = new Date(r.timestamp).toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
      if (!bucketMap.has(label)) {
        bucketMap.set(label, { time: label, total: 0, count: 0 });
      }
      const b = bucketMap.get(label);
      b.total += r.moisturePercentage;
      b.count += 1;
    }

    const moistureChart = Array.from(bucketMap.values())
      .slice(-24)
      .map((b) => ({
        time: b.time,
        moisture: Number((b.total / b.count).toFixed(1)),
      }));

    res.json({
      success: true,
      data: {
        demoModeEnabled: req.user.demoModeEnabled,
        overview: {
          currentMoisture: avgMoisture,
          pumpStatus: anyPumpOn ? 'ON' : 'OFF',
          irrigationMode,
          temperature: weather.current?.temperature ?? null,
          humidity: weather.current?.humidity ?? null,
          rainfallProbability: weather.current?.rainfallProbability ?? 0,
          waterUsageTodayLiters,
          animalIntrusionToday: todayDetections,
          unacknowledgedIntrusions: unackedDetections,
          securityStatus: anyAlarmOn
            ? 'Alarm Active'
            : unackedDetections > 0
            ? 'Alert Pending'
            : 'Secure',
          alarmStatus: anyAlarmOn ? 'ON' : 'OFF',
          lastIrrigationTime,
          unreadNotifications: unreadCount,
          totalFarms: farms.length,
          totalFields: fields.length,
          onlineSensors: sensors.filter((s) => s.status === 'online').length,
          totalSensors: sensors.length,
        },
        fields,
        moistureChart,
        recentActivity: recentNotifications,
        recentPumpLogs,
        weather: {
          locationName: weather.locationName,
          current: weather.current,
          irrigationSuggestion: weather.irrigationSuggestion,
          source: weather.source,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

