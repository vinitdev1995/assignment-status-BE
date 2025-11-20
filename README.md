# User Data API – Advanced Caching & Rate Limiting

Express.js + TypeScript API that serves mock user data while showcasing manual cache management, burst-friendly rate limiting, and asynchronous processing for high-traffic scenarios.

## Features

- **LRU in-memory cache** with a 60 s TTL, automatic stale-entry cleanup, cache hit/miss counters, eviction tracking, and average fetch latency metrics.
- **Concurrent request deduplication**: only the first cache miss triggers the async fetch; other callers await the same promise.
- **Burst-aware rate limiting**: max 10 requests/minute plus bursts of 5 requests per rolling 10 s window, complete with `Retry-After` hints.
- **Queue-backed async “database”**: a lightweight in-memory queue serializes simulated database work (200 ms delay) without blocking the event loop.
- **Cache management endpoints**: clear the cache manually and inspect cache statistics (size, hits, misses, evictions, avg response time).
- **User CRUD** with cache invalidation so fresh data is served immediately after writes.

## Getting Started

```bash
npm install
npm run dev       # watches & restarts on changes
# or
npm run build && npm start
```

Set environment variables (e.g., `PORT`) via `.env`. The dev server defaults to `http://localhost:3000`.

## API Reference (`/api`)

| Method | Path            | Description                                                                        |
| ------ | --------------- | ---------------------------------------------------------------------------------- |
| GET    | `/users`        | List all users (primarily for testing)                                             |
| GET    | `/users/:id`    | Fetch one user with cache + async queue                                            |
| POST   | `/users`        | Create a user (`name`, `email`)                                                    |
| PUT    | `/users/:id`    | Update a user                                                                      |
| DELETE | `/users/:id`    | Delete a user                                                                      |
| GET    | `/cache-status` | Cache metrics (hits, misses, evictions, size, pending promises, avg response time) |
| DELETE | `/cache`        | Flush the entire cache manually                                                    |

All routes pass through the custom rate limiter. Exceeding the quota yields HTTP 429 with a helpful body and `Retry-After` header.

## Postman Collection

Use the provided collection (or import the JSON via the shared Postman link) to exercise the API quickly:

- `GET http://localhost:3000/api/users`
- `GET http://localhost:3000/api/users/123`
- `POST http://localhost:3000/api/users` with body `{"name":"Test User","email":"test@example.com"}`
- `DELETE http://localhost:3000/api/users/123`
- `GET http://localhost:3000/api/cache-status`

Each request mirrors the cURL examples included in the submission.

## Example cURL Commands

```bash
# List users
curl http://localhost:3000/api/users

# Fetch user 1 (observe cache hits on repeated calls)
curl http://localhost:3000/api/users/1

# Create a user
curl -X POST http://localhost:3000/api/users \
  -H "Content-Type: application/json" \
  -d '{"name":"Test User","email":"test@example.com"}'

# Delete a user
curl -X DELETE http://localhost:3000/api/users/123

# Inspect cache stats
curl http://localhost:3000/api/cache-status

# Flush cache manually
curl -X DELETE http://localhost:3000/api/cache
```

## Testing the Requirements

1. **Caching effect**: Hit `/api/users/1` twice—the second call is instant and registers a cache hit. Check `/api/cache-status` for updated metrics.
2. **Rate limiting**: Send >5 requests within 10 s or >10 within a minute; the API responds with HTTP 429 and `Retry-After`, proving burst handling works.
3. **Async queue**: Fire concurrent `GET /api/users/:id` calls; only one simulated DB call runs while others await the shared promise.
4. **Manual cache management**: Run the cURL above (or the Postman request) to clear cache or inspect stats.

Use Postman, k6/JMeter, or any load tool to measure latency and observe TTL expirations.

## Implementation Overview

- **Caching strategy**: `src/services/cache.service.ts` implements a custom LRU cache with TTL, background eviction, request deduplication, and performance metrics.
- **Rate limiting**: `src/app.ts` tracks per-IP timestamps to enforce rolling-window and burst limits, returning structured 429 errors.
- **Async processing**: `src/services/user.service.ts` relies on an in-memory queue so only one DB simulation per request runs at a time; writes also persist changes to `mockUsers.json`.
- **Cache management**: `cacheController` exposes `/cache-status` for stats and `/cache` (DELETE) for manual flushes, fulfilling submission requirements.

This repo is ready for GitHub submission and can be extended with persistent storage, distributed caches (Redis, Memcached), or production-grade monitoring (Prometheus, etc.).
