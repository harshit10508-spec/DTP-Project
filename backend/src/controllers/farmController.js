import Farm from '../models/Farm.js';
import Field from '../models/Field.js';
import Sensor from '../models/Sensor.js';
import { AppError } from '../middleware/errorMiddleware.js';
import { seedSampleForUser } from '../seed/seedData.js';

export async function loadSampleFarmSetup(req, res, next) {
  try {
    const result = await seedSampleForUser(req.user);
    if (result.skipped) {
      return res.json({
        success: true,
        message: 'Sample setup skipped because you already have farms configured.',
        data: result,
      });
    }
    res.status(201).json({
      success: true,
      message: 'Sample farms, fields, sensors, and 14-day demo history created.',
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function getFarmsAndFields(req, res, next) {
  try {
    const userId = req.user._id;
    const [farms, fields] = await Promise.all([
      Farm.find({ userId }).sort({ createdAt: -1 }).lean(),
      Field.find({ userId }).populate('farmId', 'name location').sort({ createdAt: -1 }).lean(),
    ]);

    res.json({
      success: true,
      farms,
      fields,
    });
  } catch (err) {
    next(err);
  }
}

export async function createFarm(req, res, next) {
  try {
    const { name, location, landArea, areaUnit, description } = req.body;
    const farm = await Farm.create({
      userId: req.user._id,
      name,
      location,
      landArea: Number(landArea),
      areaUnit: areaUnit || 'acres',
      description: description || '',
    });

    res.status(201).json({
      success: true,
      message: 'Farm created successfully.',
      data: farm,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateFarm(req, res, next) {
  try {
    const farm = await Farm.findOne({ _id: req.params.id, userId: req.user._id });
    if (!farm) throw new AppError('Farm not found.', 404);

    const { name, location, landArea, areaUnit, description } = req.body;
    if (name !== undefined) farm.name = name;
    if (location !== undefined) farm.location = location;
    if (landArea !== undefined) farm.landArea = Number(landArea);
    if (areaUnit !== undefined) farm.areaUnit = areaUnit;
    if (description !== undefined) farm.description = description;

    await farm.save();
    res.json({ success: true, message: 'Farm updated.', data: farm });
  } catch (err) {
    next(err);
  }
}

export async function deleteFarm(req, res, next) {
  try {
    const farm = await Farm.findOne({ _id: req.params.id, userId: req.user._id });
    if (!farm) throw new AppError('Farm not found.', 404);

    await Field.deleteMany({ farmId: farm._id, userId: req.user._id });
    await Sensor.deleteMany({ farmId: farm._id, userId: req.user._id });
    await farm.deleteOne();

    res.json({
      success: true,
      message: 'Farm and its associated fields removed.',
    });
  } catch (err) {
    next(err);
  }
}

export async function createField(req, res, next) {
  try {
    const {
      farmId,
      name,
      zoneName,
      cropName,
      soilType,
      plantingDate,
      area,
      minMoistureThreshold,
      maxMoistureThreshold,
      irrigationMode,
      pumpFlowRateLpm,
    } = req.body;

    const farm = await Farm.findOne({ _id: farmId, userId: req.user._id });
    if (!farm) throw new AppError('Parent farm not found.', 404);

    const minT =
      minMoistureThreshold !== undefined ? Number(minMoistureThreshold) : 30;
    const maxT =
      maxMoistureThreshold !== undefined ? Number(maxMoistureThreshold) : 70;
    if (minT >= maxT) {
      throw new AppError(
        'Minimum moisture threshold must be less than maximum threshold.',
        400
      );
    }

    const field = await Field.create({
      userId: req.user._id,
      farmId: farm._id,
      name,
      zoneName: zoneName || name,
      cropName,
      soilType: soilType || 'Loamy',
      plantingDate: plantingDate ? new Date(plantingDate) : new Date(),
      area: area ? Number(area) : 1,
      minMoistureThreshold: minT,
      maxMoistureThreshold: maxT,
      irrigationMode: irrigationMode || 'automatic',
      pumpFlowRateLpm: pumpFlowRateLpm ? Number(pumpFlowRateLpm) : 45,
    });

    res.status(201).json({
      success: true,
      message: 'Field created successfully.',
      data: field,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateField(req, res, next) {
  try {
    const field = await Field.findOne({ _id: req.params.id, userId: req.user._id });
    if (!field) throw new AppError('Field not found.', 404);

    const updatable = [
      'name',
      'zoneName',
      'cropName',
      'soilType',
      'plantingDate',
      'area',
      'minMoistureThreshold',
      'maxMoistureThreshold',
      'irrigationMode',
      'pumpFlowRateLpm',
    ];

    for (const key of updatable) {
      if (req.body[key] !== undefined) {
        field[key] = req.body[key];
      }
    }

    if (field.minMoistureThreshold >= field.maxMoistureThreshold) {
      throw new AppError(
        'Minimum moisture threshold must be less than maximum threshold.',
        400
      );
    }

    await field.save();
    res.json({ success: true, message: 'Field updated.', data: field });
  } catch (err) {
    next(err);
  }
}

export async function deleteField(req, res, next) {
  try {
    const field = await Field.findOne({ _id: req.params.id, userId: req.user._id });
    if (!field) throw new AppError('Field not found.', 404);

    await Sensor.deleteMany({ fieldId: field._id, userId: req.user._id });
    await field.deleteOne();

    res.json({ success: true, message: 'Field deleted.' });
  } catch (err) {
    next(err);
  }
}
