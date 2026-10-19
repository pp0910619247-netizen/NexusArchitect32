import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

/** Configuration for a single rate limit bucket. */
export interface RateLimitConfig {
  /** Maximum number of tokens in the bucket (burst capacity). */
  readonly capacity: number;
  /** Number of tokens added per second (refill rate). */
  readonly refillPerSecond: number;
  /** Pattern for generating the rate limit key. Supports {ip}, {miner} and {height} placeholders. */
  readonly keyPattern: string;
  /** Optional custom key generator; wins over keyPattern when present. */
  readonly keyGenerator?: (request: FastifyRequest) => string;
}

/** Outcome of one `tryConsume` call. */
export interface RateLimitResult {
  readonly allowed: boolean;
  readonly remaining: number;
  /** Unix seconds at which the bucket is back to full capacity. */
  readonly resetTimeSec: number;
  /** Seconds until the next token (only when rejected). */
  readonly retryAfterSec?: number;
}

/** Internal state of a token bucket. */
interface BucketState {
  tokens: number;
  lastRefill: number;
}

/** Token Bucket rate limiter with per-key isolation. */
export class TokenBucketRateLimiter {
  readonly #buckets = new Map<string, BucketState>();
  readonly config: RateLimitConfig;

  constructor(config: RateLimitConfig) {
    if (!Number.isFinite(config.capacity) || config.capacity <= 0) {
      throw new Error('RATE_LIMIT_BAD_CAPACITY');
    }
    if (!Number.isFinite(config.refillPerSecond) || config.refillPerSecond <= 0) {
      throw new Error('RATE_LIMIT_BAD_REFILL');
    }
    this.config = config;
  }

  /** Consumes one token from the bucket for the given key, refilling by elapsed time first. */
  tryConsume(key: string, now = Date.now()): RateLimitResult {
    const bucket = this.#getOrCreateBucket(key, now);
    this.#refillBucket(bucket, now);

    if (bucket.tokens >= 1) {
      bucket.tokens -= 1;
      return {
        allowed: true,
        remaining: Math.floor(bucket.tokens),
        resetTimeSec: this.#resetsAtSec(bucket.tokens, now),
      };
    }

    // Time until the next whole token becomes available.
    const msUntilToken = ((1 - bucket.tokens) / this.config.refillPerSecond) * 1000;
    return {
      allowed: false,
      remaining: 0,
      resetTimeSec: this.#resetsAtSec(bucket.tokens, now),
      retryAfterSec: Math.max(1, Math.ceil(msUntilToken / 1000)),
    };
  }

  /** Gets or creates a bucket for the given key. */
  #getOrCreateBucket(key: string, now: number): BucketState {
    let bucket = this.#buckets.get(key);
    if (!bucket) {
      bucket = { tokens: this.config.capacity, lastRefill: now };
      this.#buckets.set(key, bucket);
    }
    return bucket;
  }

  /** Refills the bucket based on elapsed time (capped at capacity). */
  #refillBucket(bucket: BucketState, now: number): void {
    const elapsedSec = Math.max(0, now - bucket.lastRefill) / 1000;
    const tokensToAdd = elapsedSec * this.config.refillPerSecond;
    bucket.tokens = Math.min(this.config.capacity, bucket.tokens + tokensToAdd);
    bucket.lastRefill = now;
  }

  /** Unix seconds when the bucket returns to full capacity. */
  #resetsAtSec(tokens: number, now: number): number {
    return Math.ceil(now / 1000 + (this.config.capacity - tokens) / this.config.refillPerSecond);
  }
}

/** Fastify request hook produced by {@link RateLimiterRegistry.createHook}. */
export type RateLimitHook = (request: FastifyRequest, reply: FastifyReply) => Promise<void>;

/** Registry to manage multiple rate limiters for different routes. */
export class RateLimiterRegistry {
  readonly #limiters = new Map<string, TokenBucketRateLimiter>();

  /** Registers a rate limiter for a route pattern (e.g. `/api/answer`). */
  register(pattern: string, config: RateLimitConfig): TokenBucketRateLimiter {
    const limiter = new TokenBucketRateLimiter(config);
    this.#limiters.set(pattern, limiter);
    return limiter;
  }

  /** Gets the rate limiter for a route pattern. */
  get(pattern: string): TokenBucketRateLimiter | undefined {
    return this.#limiters.get(pattern);
  }

  /** All registered route patterns. */
  get patterns(): readonly string[] {
    return [...this.#limiters.keys()];
  }

  /**
   * Creates an onRequest hook for one route pattern. `onRequest` runs for
   * every route, so the hook first checks the *matched route pattern*
   * (`request.routeOptions.url`); only that route consumes this bucket — a
   * request to `/api/status` must never drain the `/api/answer` bucket.
   */
  createHook(pattern: string): RateLimitHook {
    const limiter = this.#limiters.get(pattern);
    return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
      if (!limiter || request.routeOptions?.url !== pattern) return;

      const key = limiter.config.keyGenerator?.(request) ?? this.#generateKey(request, limiter);
      const result = limiter.tryConsume(key);

      reply.header('X-RateLimit-Limit', String(limiter.config.capacity));
      reply.header('X-RateLimit-Remaining', String(result.remaining));
      reply.header('X-RateLimit-Reset', String(result.resetTimeSec));

      if (!result.allowed) {
        reply.header('Retry-After', String(result.retryAfterSec ?? 1));
        reply.code(429).send({
          error: 'RATE_LIMIT_EXCEEDED',
          messageTh: 'เกินอัตราการร้องขอที่อนุญาต — โปรดลองใหม่ภายหลัง',
          retryAfterSec: result.retryAfterSec,
        });
      }
    };
  }

  /**
   * Registers one onRequest hook per configured pattern on this instance.
   * Call BEFORE routes are registered: Fastify freezes a route's hook chain
   * at registration time.
   */
  applyTo(app: FastifyInstance): this {
    for (const pattern of this.#limiters.keys()) {
      app.addHook('onRequest', this.createHook(pattern));
    }
    return this;
  }

  /** Generates a rate limit key from the request using the limiter's key pattern. */
  #generateKey(request: FastifyRequest, limiter: TokenBucketRateLimiter): string {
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

/**
 * Default rate limiter configurations for the critical endpoints.
 *
 * Buckets are per key (miner+IP where a miner id is available), so one noisy
 * miner cannot lock out the rest. Admin login is deliberately slow and small:
 * 5 attempts burst, then one every 5 minutes per IP (brute-force gate).
 */
export const DEFAULT_RATE_LIMITS: Readonly<Record<string, RateLimitConfig>> = {
  '/api/answer': {
    capacity: 10,
    refillPerSecond: 1 / 60, // 1 per minute per miner+IP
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
  '/api/admin/login': {
    capacity: 5,
    refillPerSecond: 1 / 300, // 5 tries burst, then 1 per 5 minutes per IP
    keyPattern: 'admin-login:{ip}',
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
