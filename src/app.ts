import express, { Application, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { errorHandler } from './middleware/errorHandler';
import { notFoundHandler } from './middleware/notFoundHandler';
import { router as apiRoutes } from './routes/index';

dotenv.config();

const app: Application = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 10;
const RATE_LIMIT_BURST = 5;
const RATE_LIMIT_BURST_WINDOW_MS = 10 * 1000;

const requestTimestamps = new Map<string, number[]>();

const rateLimiter = (req: Request, res: Response, next: NextFunction) => {
  const ip = req.ip || 'unknown';
  const now = Date.now();
  
  if (!requestTimestamps.has(ip)) {
    requestTimestamps.set(ip, []);
  }
  
  const timestamps = requestTimestamps.get(ip)!;
  
  const recentTimestamps = timestamps.filter(ts => now - ts < RATE_LIMIT_WINDOW_MS);
  requestTimestamps.set(ip, recentTimestamps);
  
  const burstTimestamps = recentTimestamps.filter(ts => now - ts < RATE_LIMIT_BURST_WINDOW_MS);
  if (burstTimestamps.length >= RATE_LIMIT_BURST) {
    const retryAfter = Math.ceil((burstTimestamps[0] + RATE_LIMIT_BURST_WINDOW_MS - now) / 1000);
    res.set('Retry-After', String(retryAfter));
    return res.status(429).json({
      status: 'error',
      message: `Too many requests, please try again in ${retryAfter} seconds`,
      retryAfter
    });
  }
  
  if (recentTimestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
    const retryAfter = Math.ceil((recentTimestamps[0] + RATE_LIMIT_WINDOW_MS - now) / 1000);
    res.set('Retry-After', String(retryAfter));
    return res.status(429).json({
      status: 'error',
      message: `Rate limit exceeded. Please try again in ${retryAfter} seconds`,
      retryAfter
    });
  }
  
  recentTimestamps.push(now);
  requestTimestamps.set(ip, recentTimestamps);
  
  res.set({
    'X-RateLimit-Limit': String(RATE_LIMIT_MAX_REQUESTS),
    'X-RateLimit-Remaining': String(RATE_LIMIT_MAX_REQUESTS - recentTimestamps.length),
    'X-RateLimit-Reset': String(Math.ceil((now + RATE_LIMIT_WINDOW_MS) / 1000))
  });
  
  next();
};

app.use(rateLimiter);

app.use('/api', apiRoutes);

app.get('/health', (req: Request, res: Response) => {
  res.status(200).json({ status: 'OK', timestamp: new Date().toISOString() });
});

app.use(notFoundHandler);

app.use(errorHandler);

export { app };

process.on('unhandledRejection', (err: Error) => {
  console.error('UNHANDLED REJECTION! 💥');
  console.error(err.name, err.message);
  process.exit(1);
});

process.on('uncaughtException', (err: Error) => {
  console.error('UNCAUGHT EXCEPTION! 💥 Shutting down...');
  console.error(err.name, err.message);
  process.exit(1);
});
