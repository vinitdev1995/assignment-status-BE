import { Router } from 'express';
import { userRouter } from './user.routes';
import { cacheController } from '@/controllers/cache.controller';
import { asyncHandler } from '@/utils/asyncHandler';

export const router = Router();

router.use('/users', userRouter);

router.get('/cache-status', asyncHandler(cacheController.getCacheStatus));
router.get('/cache/cache-status', asyncHandler(cacheController.getCacheStatus));
router.delete('/cache', asyncHandler(cacheController.clearCache));
router.get('/cache/status', asyncHandler(cacheController.getCacheStatus));

router.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok' });
});