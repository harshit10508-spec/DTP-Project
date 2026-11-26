import Notification from '../models/Notification.js';
import { AppError } from '../middleware/errorMiddleware.js';

export async function getNotifications(req, res, next) {
  try {
    const userId = req.user._id;
    const { type, severity, read, page = 1, limit = 25 } = req.query;

    const filter = { userId };
    if (type) filter.type = type;
    if (severity && ['info', 'warning', 'critical'].includes(severity)) {
      filter.severity = severity;
    }
    if (read === 'true') filter.read = true;
    if (read === 'false') filter.read = false;

    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(100, Math.max(1, Number(limit) || 25));

    const [notifications, total, unreadCount] = await Promise.all([
      Notification.find(filter)
        .sort({ createdAt: -1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .populate('fieldId', 'name zoneName')
        .lean(),
      Notification.countDocuments(filter),
      Notification.countDocuments({ userId, read: false }),
    ]);

    res.json({
      success: true,
      data: notifications,
      unreadCount,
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

export async function markNotificationRead(req, res, next) {
  try {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      { read: true },
      { new: true }
    );
    if (!notification) {
      throw new AppError('Notification not found.', 404);
    }
    res.json({ success: true, data: notification });
  } catch (err) {
    next(err);
  }
}

export async function acknowledgeNotification(req, res, next) {
  try {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      { read: true, acknowledged: true, acknowledgedAt: new Date() },
      { new: true }
    );
    if (!notification) {
      throw new AppError('Notification not found.', 404);
    }
    res.json({
      success: true,
      message: 'Notification acknowledged.',
      data: notification,
    });
  } catch (err) {
    next(err);
  }
}

export async function markAllNotificationsRead(req, res, next) {
  try {
    await Notification.updateMany(
      { userId: req.user._id, read: false },
      { read: true }
    );
    res.json({
      success: true,
      message: 'All notifications marked as read.',
    });
  } catch (err) {
    next(err);
  }
}

