// Tiny in-memory rate limiter: counts hits per key inside a time window.
export function createRateLimiter({ max, windowMs }) {
  const hits = new Map(); // key -> { count, resetAt }

  function entry(key) {
    const now = Date.now();
    let e = hits.get(key);
    if (!e || e.resetAt <= now) {
      e = { count: 0, resetAt: now + windowMs };
      hits.set(key, e);
    }
    return e;
  }

  // Clean old entries now and then so the map doesn't grow forever.
  setInterval(() => {
    const now = Date.now();
    for (const [key, e] of hits) if (e.resetAt <= now) hits.delete(key);
  }, windowMs).unref();

  return {
    // Records a hit. Returns true if the key is now over the limit.
    hit(key) {
      const e = entry(key);
      e.count += 1;
      return e.count > max;
    },
    isBlocked(key) {
      return entry(key).count >= max;
    }
  };
}

// Behind Cloudflare Tunnel every request comes from 127.0.0.1, so use the
// visitor IP that Cloudflare adds. The server only listens on 127.0.0.1, so
// this header can't be faked by someone connecting directly.
export function clientIp(req) {
  return req.get("cf-connecting-ip") || req.socket.remoteAddress || "unknown";
}
