import { validationResult } from 'express-validator';
import { AppError } from '../middleware/errorMiddleware.js';

export function validateRequest(req, _res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const details = errors.array().map((e) => ({
      field: e.path,
      message: e.msg,
    }));
    return next(new AppError(details[0].message, 400, details));
  }
  next();
}

export function classifyMoistureStatus(moisture, minThreshold = 30, maxThreshold = 70) {
  if (moisture < minThreshold) return 'Dry';
  if (moisture > maxThreshold) return 'Wet';
  return 'Normal';
}

export function parseDateRangeQuery(query) {
  const filter = {};
  if (query.startDate || query.endDate) {
    filter.$gte = query.startDate ? new Date(query.startDate) : undefined;
    if (query.endDate) {
      const end = new Date(query.endDate);
      if (query.endDate.length <= 10) {
        end.setHours(23, 59, 59, 999);
      }
      filter.$lte = end;
    }
    Object.keys(filter).forEach((k) => filter[k] === undefined && delete filter[k]);
  }
  return Object.keys(filter).length > 0 ? filter : null;
}

