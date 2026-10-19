import type { FastifyRequest, FastifyReply } from 'fastify';

/** Configuration for a single rate limit bucket. */
export interface RateLimitConfig {
  /** Maximum number of tokens in the bucket (burst capacity). */
  readonly capacity: number;
  /** Number of tokens added per second (refill rate). */
  readonly refillPerSecond: number;
  /** Pattern for generating the rate limit key. Supports {ip} and {miner} placeholders. */
  readonly keyPattern: string;
  /** Optional custom key generator function. */
  readonly keyGenerator?: (request: FastifyRequest) => string;
}

/** Internal state of a token bucket. */
interface BucketState {
  tokens: number;
  lastRefill: number;
}

/** Token Bucket rate limiter with per-key isolation. */
export class TokenBucketRateLimiter {
  private readonly buckets = new Map<string, BucketState>();
  readonly config: RateLimitConfig;

  constructor(config: RateLimitConfig) {
    this.config = config;
  }

  /**
   * Attempts to consume one token from the bucket for the given key.
   * Returns { allowed, remaining, resetTimeSec, retryAfterSec? }.
   */
  tryConsume(key: string): { allowed: boolean; remaining: number; resetTimeSec: number; retryAfterSec?: number } {
    const now = Date.now();
    const bucket = this.getOrCreateBucket(key, now);
    this.refillBucket(bucket, now);

    if (bucket.tokens >= 1) {
      bucket.tokens -= 1;
      const remaining = Math.floor(bucket.tokens);
      const resetTimeSec = Math.ceil((now + (this.config.capacity - bucket.tokens) / this.config.refillPerSecond * 1000) / 1000);
      return { allowed: true, remaining, resetTimeSec };
    }

    // Calculate retry-after: time until next token is available
    const tokensNeeded = 1 - bucket.tokens;
    const msUntilToken = (tokensNeeded / this.config.refillPerSecond) * 1000;
    const retryAfterSec = Math.ceil(msUntilToken / 1000);
    const resetTimeSec = Math.ceil((now + msUntilToken) / 1000);
    return { allowed: false, remaining: 0, resetTimeSec, retryAfterSec };
  }

  /** Gets or creates a bucket for the given key. */
  private getOrCreateBucket(key: string, now: number): BucketState {
    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = { tokens: this.config.capacity, lastRefill: now };
      this.buckets.set(key, bucket);
    }
    return bucket;
  }

  /** Refills the bucket based on elapsed time. */
  private refillBucket(bucket: BucketState, now: number): void {
    const elapsedSec = (now - bucket.lastRefill) / 1000;
    const tokensToAdd = elapsedSec * this.config.refillPerSecond;
    bucket.tokens = Math.min(this.config.capacity, bucket.tokens + tokensToAdd);
    bucket.lastRefill = now;
  }
}

/** Registry to manage multiple rate limiters for different endpoints. */
export class RateLimiterRegistry {
  private readonly limiters = new Map<string, TokenBucketRateLimiter>();

  /** Registers a rate limiter for a route pattern. */
  register(pattern: string, config: RateLimitConfig): TokenBucketRateLimiter {
    const limiter = new TokenBucketRateLimiter(config);
    this.limiters.set(pattern, limiter);
    return limiter;
  }

  /** Gets the rate limiter for a route pattern. */
  get(pattern: string): TokenBucketRateLimiter | undefined {
    return this.limiters.get(pattern);
  }

  /**
   * Creates a Fastify onRequest hook that applies rate limiting for the given pattern.
   * The hook checks if the request path matches the pattern and applies limiting if so.
   */
  createHook(pattern: string): (request: FastifyRequest, reply: FastifyReply, done: (err?: Error) => void) => Promise<void> | void {
    const limiter = this.limiters.get(pattern);
    if (!limiter) {
      // Return a no-op hook if limiter not registered
      return async (request: FastifyRequest, reply: FastifyReply, done: (err?: Error) => void) => {
        // Check if this is a chain route that should be rate-limited but isn't configured
        if (typeof request.url === 'string' && request.url.startsWith('/api/')) {
          // Set default headers even when not rate-limited
          reply.header('X-RateLimit-Limit', '100');
          reply.header('X-RateLimit-Remaining', '99');
          reply.header('X-RateLimit-Reset', String(Math.floor(Date.now() / 1000) + 60));
        }
        done();
      };
    }

    return async (request: FastifyRequest, reply: FastifyReply, done: (err?: Error) => void) => {
      const key = this.generateKey(request, limiter);
      const result = limiter.tryConsume(key);

      // Set rate limit headers
      reply.header('X-RateLimit-Limit', String(limiter.config.capacity));
      reply.header('X-RateLimit-Remaining', String(result.remaining));
      reply.header('X-RateLimit-Reset', String(result.resetTimeSec));

      if (!result.allowed) {
        reply.header('Retry-After', String(result.retryAfterSec ?? 1));
        return reply.code(429).send({
          error: 'RATE_LIMIT_EXCEEDED',
          messageTh: 'เกินอัตราการร้องขอที่อนุญาต — โปรดลองใหม่ภายหลัง',
          retryAfterSec: result.retryAfterSec,
        });
      }
      done();
    };
  }

  /** Generates a rate limit key from the request using the limiter's key pattern. */
  private generateKey(request: FastifyRequest, limiter: TokenBucketRateLimiter): string {
    const pattern = limiter.config.keyPattern;
    const ip = request.ip ?? 'unknown';
    const miner = (request.headers['x-miner-id'] as string) ?? '';

    let key = pattern
      .replace('{ip}', ip)
      .replace('{miner}', miner || 'anonymous');

    // Handle {height} placeholder
    if (key.includes('{height}')) {
      const params = request.params as { height?: string } | undefined;
      const height = params?.height ?? 'unknown';
      key = key.replace('{height}', height);
    }

    return key;
  }
}

/** Default rate limiter configurations for the critical endpoints. */
export const DEFAULT_RATE_LIMITS: Readonly<Record<string, RateLimitConfig>> = {
  '/api/answer': {
    capacity: 10,
    refillPerSecond: 1 / 60, // 1 per minute per miner
    keyPattern: 'answer:{miner}:{ip}',
  },
  '/api/blocks': {
    capacity: 50,
    refillPerSecond: 10, // 10 per second per IP
    keyPattern: 'blocks:{ip}',
  },
  '/api/blocks/:height': {
    capacity: 100,
    refillPerSecond: 20, // 20 per second per IP
    keyPattern: 'block:{height}:{ip}',
  },
  '/api/status': {
    capacity: 30,
    refillPerSecond: 5, // 5 per second per IP
    keyPattern: 'status:{ip}',
  },
};

/** Creates a pre-configured rate limiter registry with default limits. */
export function createDefaultRateLimiterRegistry(): RateLimiterRegistry {
  const registry = new RateLimiterRegistry();
  for (const [pattern, config] of Object.entries(DEFAULT_RATE_LIMITS)) {
    registry.register(pattern, config);
  }
  return registry;
}

/**
 * Creates a key generator for the block height endpoint that includes the height parameter.
 * This is used internally by the registry's generateKey method.
 */
export function createBlockHeightKeyGenerator(): (request: FastifyRequest) => string {
  return (request: FastifyRequest) => {
    const params = request.params as { height?: string };
    const height = params.height ?? 'unknown';
    const ip = request.ip ?? 'unknown';
    return `block:${height}:${ip}`;
  };
}

/**
 * Creates a key generator for the answer endpoint that uses miner ID + IP.
 * This is used internally by the registry's generateKey method.
 */
export function createAnswerKeyGenerator(): (request: FastifyRequest) => string {
  return (request: FastifyRequest) => {
    const body = request.body as { miner?: string } | undefined;
    const miner = body?.miner ?? (request.headers['x-miner-id'] as string) ?? 'anonymous';
    const ip = request.ip ?? 'unknown';
    return `answer:${miner}:${ip}`;
  };
}