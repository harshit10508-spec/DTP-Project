import { Router } from 'express';
import { getDashboardSummary } from '../controllers/dashboardController.js';
import { protect } from '../middleware/authMiddleware.js';
import User from '../models/User.js';

const router = Router();

router.get('/public', async (req, res, next) => {
  try {
    const demoUser = await User.findOne({ email: 'demo@smartfarm.io' });
    if (!demoUser) {
      return res.status(503).json({
        success: false,
        message: 'Public demo data is unavailable.',
      });
    }

    req.user = demoUser;
    return next();
  } catch (error) {
    return next(error);
  }
}, getDashboardSummary);

router.use(protect);
router.get('/', getDashboardSummary);

export default router;

