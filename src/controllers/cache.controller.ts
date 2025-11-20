import { Request, Response, NextFunction } from 'express';
import { cacheService } from '../services/cache.service';

export class CacheController {
  getCacheStatus = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const stats = await cacheService.getStats();
      res.status(200).json({
        status: 'success',
        data: stats
      });
    } catch (error) {
      next(error);
    }
  };

  clearCache = async (req: Request, res: Response, next: NextFunction) => {
    try {
      await cacheService.clear();
      res.status(200).json({
        status: 'success',
        message: 'Cache cleared successfully'
      });
    } catch (error) {
      next(error);
    }
  };
}

export const cacheController = new CacheController();
