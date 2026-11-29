// ================================================================
//  server/middleware/rateLimit.js
//  Lightweight sliding-window in-memory rate limiter for Express API
// ================================================================

function createRateLimiter({ windowMs = 60000, maxRequests = 120 } = {}) {
  const hits = new Map();

  return function rateLimitMiddleware(req, res, next) {
    const key = req.ip || req.headers['x-forwarded-for'] || 'local';
    const now = Date.now();
    const cutoff = now - windowMs;

    const timestamps = (hits.get(key) || []).filter(ts => ts > cutoff);
    timestamps.push(now);
    hits.set(key, timestamps);

    // Opportunistic cleanup to keep map bounded
    if (hits.size > 500) {
      for (const [k, list] of hits.entries()) {
        if (!list.length || list[list.length - 1] <= cutoff) hits.delete(k);
      }
    }

    if (timestamps.length > maxRequests) {
      return res.status(429).json({
        success: false,
        error: 'Too many requests. Please slow down briefly.',
      });
    }

    next();
  };
}

module.exports = { createRateLimiter };
