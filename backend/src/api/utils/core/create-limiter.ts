/** @format */

import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import { Request } from "express";
import RedisStore from "rate-limit-redis";
import { createClient } from "redis";

interface RateLimitOptions {
  windowMs: number; // time window in ms (e.g. 3 * 60 * 1000 = 3 minutes)
  max: number; // max number of requests allowed per window

  // response message when limit is exceeded
  message?: string;

  // function to generate a unique key per request (default: req.ip)
  keyGenerator?: (req: Request) => string;

  // only count fail request
  skipSuccessfulRequests?: boolean;
}

// Initialize Redis client (Shared across all limiters)
const REDIS_URL =
  process.env.REDIS_URL ||
  (process.env.NODE_ENV === "development"
    ? process.env.REDIS_URL_DEV
    : process.env.REDIS_URL_PROD);
const redisClient = createClient({
  url: REDIS_URL || "redis://localhost:6379",
});

redisClient.connect().catch((err) => {
  console.error("Redis Connection Error for Rate Limiter:", err);
});

export function createLimiter({
  max,
  windowMs,
  message = "Too many request. Please try again later",
  keyGenerator,
  skipSuccessfulRequests = false,
}: RateLimitOptions) {
  return rateLimit({
    windowMs, // e.g., 3 * 60 * 1000 = 3 minutes
    max, // e.g., 1 request in the window
    message:
      typeof message === "function" ? message : { status: "fail", message },
    skipSuccessfulRequests,

    // Attach RedisStore to enforce distributed sliding window counter
    store: new RedisStore({
      sendCommand: (...args: string[]) => redisClient.sendCommand(args),
    }),

    keyGenerator:
      keyGenerator ||
      ((req) => {
        const clientIp = req.ip;

        // Normalize IPv6 addresses to prevent rate-limit bypass.
        // IPv4 addresses retain their original identity.
        const normalizedIp = clientIp ? ipKeyGenerator(clientIp) : "unknown";

        // If user is logged in: use User ID
        const userId = req.user?.id;
        if (userId) {
          return `user:${userId}`;
        }

        // Get Device ID from header
        const deviceId = req.headers["x-device-id"];

        if (deviceId) {
          // Combine normalized IP and Device ID
          return `device:${normalizedIp}:${deviceId}`;
        }

        // Fallback: use IP
        return `ip:${normalizedIp}`;
      }),
  });
}
