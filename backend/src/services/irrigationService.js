import Field from '../models/Field.js';
import MoistureReading from '../models/MoistureReading.js';
import PumpLog from '../models/PumpLog.js';
import DeviceCommand from '../models/DeviceCommand.js';
import { classifyMoistureStatus } from '../utils/helpers.js';
import { createNotification } from './notificationService.js';

/**
 * Starts the irrigation pump for a field, creating an immutable PumpLog cycle
 * with a START event and updating the field state.
 */
export async function startPumpForField({
  field,
  activationReason = 'manual',
  dataSource = 'demo',
  deviceId = 'PUMP-01',
  triggerMoisture = null,
  queueDeviceCommand = false,
}) {
  if (field.pumpStatus === 'ON') {
    const existingLog = await PumpLog.findOne({
      fieldId: field._id,
      status: 'running',
    }).sort({ startTime: -1 });
    return { field, pumpLog: existingLog, alreadyRunning: true };
  }

  const now = new Date();
  const moistureVal =
    triggerMoisture !== null ? triggerMoisture : field.currentMoisture;

  const pumpLog = await PumpLog.create({
    userId: field.userId,
    farmId: field.farmId,
    fieldId: field._id,
    deviceId,
    status: 'running',
    startTime: now,
    activationReason,
    triggerMoisture: moistureVal,
    dataSource,
    events: [
      {
        eventType: 'START',
        timestamp: now,
        reason: `Pump started (${activationReason}) at ${moistureVal}% moisture`,
        dataSource,
      },
    ],
  });

  field.pumpStatus = 'ON';
  field.lastIrrigationAt = now;
  await field.save();

  if (queueDeviceCommand) {
    await DeviceCommand.create({
      userId: field.userId,
      fieldId: field._id,
      deviceId,
      commandType: 'PUMP_ON',
      payload: {
        minThreshold: field.minMoistureThreshold,
        maxThreshold: field.maxMoistureThreshold,
        reason: activationReason,
      },
      issuedBy: dataSource === 'demo' ? 'demo' : 'farmer',
    });
  }

  await createNotification({
    userId: field.userId,
    farmId: field.farmId,
    fieldId: field._id,
    type: 'pump_started',
    title: `Pump Started – ${field.name}`,
    message: `Water pump activated (${activationReason}) at ${moistureVal}% soil moisture [${dataSource.toUpperCase()}].`,
    severity: 'info',
    dataSource,
    metadata: { pumpLogId: pumpLog._id, activationReason },
  });

  return { field, pumpLog, alreadyRunning: false };
}

/**
 * Stops an active irrigation pump for a field, finalizing stopTime, durationSeconds,
 * estimatedWaterLiters, and appending a STOP event.
 */
export async function stopPumpForField({
  field,
  stopReason = 'manual_stop',
  dataSource = 'demo',
  deviceId = 'PUMP-01',
  endMoisture = null,
  queueDeviceCommand = false,
}) {
  const now = new Date();
  const moistureVal = endMoisture !== null ? endMoisture : field.currentMoisture;

  const activeLog = await PumpLog.findOne({
    fieldId: field._id,
    status: 'running',
  }).sort({ startTime: -1 });

  let finalizedLog = null;
  if (activeLog) {
    const durationSeconds = Math.max(
      1,
      Math.round((now.getTime() - activeLog.startTime.getTime()) / 1000)
    );
    const flowRateLpm = field.pumpFlowRateLpm || 45;
    const estimatedWaterLiters = Number(
      ((durationSeconds / 60) * flowRateLpm).toFixed(2)
    );

    activeLog.status = 'completed';
    activeLog.stopTime = now;
    activeLog.durationSeconds = durationSeconds;
    activeLog.stopReason = stopReason;
    activeLog.endMoisture = moistureVal;
    activeLog.estimatedWaterLiters = estimatedWaterLiters;
    activeLog.events.push({
      eventType: 'STOP',
      timestamp: now,
      reason: `Pump stopped (${stopReason}) at ${moistureVal}% moisture`,
      dataSource,
    });
    finalizedLog = await activeLog.save();
  }

  const wasOn = field.pumpStatus === 'ON';
  field.pumpStatus = 'OFF';
  await field.save();

  if (queueDeviceCommand) {
    await DeviceCommand.create({
      userId: field.userId,
      fieldId: field._id,
      deviceId,
      commandType: 'PUMP_OFF',
      payload: { reason: stopReason },
      issuedBy: dataSource === 'demo' ? 'demo' : 'farmer',
    });
  }

  if (wasOn || finalizedLog) {
    await createNotification({
      userId: field.userId,
      farmId: field.farmId,
      fieldId: field._id,
      type: 'pump_stopped',
      title: `Pump Stopped – ${field.name}`,
      message: `Water pump stopped (${stopReason}). Duration: ${
        finalizedLog ? Math.round(finalizedLog.durationSeconds / 60) : 0
      } min, Est. water: ${finalizedLog?.estimatedWaterLiters || 0} L.`,
      severity: 'info',
      dataSource,
      metadata: { pumpLogId: finalizedLog?._id, stopReason },
    });
  }

  return { field, pumpLog: finalizedLog };
}

/**
 * Records a new immutable soil moisture reading and runs automatic irrigation
 * threshold evaluation when the field is in 'automatic' mode.
 */
export async function recordMoistureReading({
  userId,
  farmId,
  field,
  sensorId,
  moisturePercentage,
  dataSource = 'demo',
  timestamp = new Date(),
  autoControl = true,
}) {
  const clamped = Math.max(0, Math.min(100, Number(moisturePercentage.toFixed(1))));
  const status = classifyMoistureStatus(
    clamped,
    field.minMoistureThreshold,
    field.maxMoistureThreshold
  );

  const reading = await MoistureReading.create({
    userId,
    farmId,
    fieldId: field._id,
    sensorId,
    moisturePercentage: clamped,
    status,
    dataSource,
    timestamp,
  });

  field.currentMoisture = clamped;
  await field.save();

  if (status === 'Dry') {
    await createNotification({
      userId,
      farmId,
      fieldId: field._id,
      type: 'low_moisture',
      title: `Low Soil Moisture – ${field.name}`,
      message: `Soil moisture dropped to ${clamped}% (below ${field.minMoistureThreshold}% threshold).`,
      severity: 'warning',
      dataSource,
      metadata: { readingId: reading._id, moisturePercentage: clamped },
    });
  }

  if (autoControl && field.irrigationMode === 'automatic') {
    if (clamped < field.minMoistureThreshold && field.pumpStatus === 'OFF') {
      await startPumpForField({
        field,
        activationReason: dataSource === 'hardware' ? 'hardware_auto' : 'automatic',
        dataSource,
        triggerMoisture: clamped,
        queueDeviceCommand: dataSource === 'hardware',
      });
    } else if (clamped >= field.maxMoistureThreshold && field.pumpStatus === 'ON') {
      await stopPumpForField({
        field,
        stopReason: 'target_moisture_reached',
        dataSource,
        endMoisture: clamped,
        queueDeviceCommand: dataSource === 'hardware',
      });
    }
  }

  return reading;
}

