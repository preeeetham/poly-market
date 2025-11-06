/**
 * Rate limiting middleware
 */

import { Request, Response, NextFunction } from 'express';
import { config } from '../config.js';

interface RateLimitStore {
  [key: string]: {
    count: number;
    resetTime: number;
  };
}

const store: RateLimitStore = {};

/**
 * Get client identifier for rate limiting
 */
function getClientId(req: Request): string {
  // In production, use IP address or API key
  return req.ip || req.headers['x-forwarded-for'] as string || 'unknown';
}

/**
 * Rate limiting middleware
 */
export function rateLimit(req: Request, res: Response, next: NextFunction): void {
  const clientId = getClientId(req);
  const now = Date.now();
  const windowMs = config.rateLimit.windowMs;
  const maxRequests = config.rateLimit.maxRequests;

  // Clean up old entries
  Object.keys(store).forEach((key) => {
    if (store[key].resetTime < now) {
      delete store[key];
    }
  });

  // Get or create entry for this client
  if (!store[clientId] || store[clientId].resetTime < now) {
    store[clientId] = {
      count: 0,
      resetTime: now + windowMs,
    };
  }

  // Increment count
  store[clientId].count++;

  // Check if limit exceeded
  if (store[clientId].count > maxRequests) {
    res.status(429).json({
      error: 'Rate limit exceeded',
      retryAfter: Math.ceil((store[clientId].resetTime - now) / 1000),
    });
    return;
  }

  // Add headers
  res.setHeader('X-RateLimit-Limit', maxRequests);
  res.setHeader('X-RateLimit-Remaining', maxRequests - store[clientId].count);
  res.setHeader('X-RateLimit-Reset', new Date(store[clientId].resetTime).toISOString());

  next();
}

