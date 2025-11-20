import NodeCache from 'node-cache';
import { performance } from 'perf_hooks';

interface ExtendedCacheStats {
  keys: number;
  hits: number;
  misses: number;
  ksize: number;
  vsize: number;
  pendingRequests: number;
  totalFetches: number;
  averageResponseTimeMs: number;
}

export interface ICacheService {
  get<T>(key: string): Promise<T | undefined>;
  get<T>(key: string, fetcher: () => Promise<T>, ttlSeconds?: number): Promise<T>;
  set<T>(key: string, value: T, ttlSeconds?: number): boolean;
  del(key: string): number;
  del(keys: string[]): number;
  delete(key: string): number;
  delete(keys: string[]): number;
  clear(): void;
  flushAll(): void;
  getStats(): ExtendedCacheStats;
}

export class NodeCacheService implements ICacheService {
  private cache: NodeCache;
  private pendingRequests: Map<string, Promise<any>> = new Map();
  private stats = {
    hits: 0,
    misses: 0,
    totalFetchTimeMs: 0,
    fetchCount: 0,
  };

  constructor(ttlSeconds = 60, checkPeriodSeconds = 30) {
    this.cache = new NodeCache({
      stdTTL: ttlSeconds,
      checkperiod: checkPeriodSeconds,
      useClones: false,
      deleteOnExpire: true,
    });
  }

  async get<T>(key: string): Promise<T | undefined>;
  async get<T>(key: string, fetcher: () => Promise<T>, ttlSeconds?: number): Promise<T>;
  async get<T>(
    key: string,
    fetcher?: () => Promise<T>,
    ttlSeconds?: number,
  ): Promise<T | undefined> {
    const cached = this.cache.get<T>(key);

    if (cached !== undefined) {
      this.stats.hits += 1;
      return cached;
    }

    this.stats.misses += 1;

    if (!fetcher) {
      return undefined;
    }

    if (this.pendingRequests.has(key)) {
      return this.pendingRequests.get(key) as Promise<T>;
    }

    const fetchPromise = this.wrapFetcher(key, fetcher, ttlSeconds);
    this.pendingRequests.set(key, fetchPromise);

    try {
      return await fetchPromise;
    } finally {
      this.pendingRequests.delete(key);
    }
  }

  set<T>(key: string, value: T, ttlSeconds?: number): boolean {
    if (ttlSeconds) {
      return this.cache.set(key, value, ttlSeconds);
    }
    return this.cache.set(key, value);
  }

  del(key: string): number;
  del(keys: string[]): number;
  del(keys: string | string[]): number {
    if (Array.isArray(keys)) {
      return this.cache.del(keys);
    }
    return this.cache.del(keys);
  }

  delete(key: string): number;
  delete(keys: string[]): number;
  delete(keys: string | string[]): number {
    if (Array.isArray(keys)) {
      return this.cache.del(keys);
    }
    return this.cache.del(keys);
  }

  clear(): void {
    this.cache.flushAll();
    this.pendingRequests.clear();
    this.stats = {
      hits: 0,
      misses: 0,
      totalFetchTimeMs: 0,
      fetchCount: 0,
    };
  }

  flushAll(): void {
    this.clear();
  }

  getStats(): ExtendedCacheStats {
    const baseStats = this.cache.getStats();
    return {
      ...baseStats,
      pendingRequests: this.pendingRequests.size,
      totalFetches: this.stats.fetchCount,
      averageResponseTimeMs:
        this.stats.fetchCount === 0
          ? 0
          : Number((this.stats.totalFetchTimeMs / this.stats.fetchCount).toFixed(2)),
    };
  }

  private async wrapFetcher<T>(
    key: string,
    fetcher: () => Promise<T>,
    ttlSeconds?: number,
  ): Promise<T> {
    const start = performance.now();
    try {
      const result = await fetcher();
      const duration = performance.now() - start;
      this.stats.totalFetchTimeMs += duration;
      this.stats.fetchCount += 1;

      if (result !== undefined && result !== null && !this.cache.has(key)) {
        this.set(key, result, ttlSeconds);
      }

      return result;
    } catch (error) {
      throw error;
    }
  }
}

export const cacheService = new NodeCacheService(60, 15);