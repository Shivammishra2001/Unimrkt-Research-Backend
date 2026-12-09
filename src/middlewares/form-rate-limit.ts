import type { Core } from '@strapi/strapi';

/**
 * Registered as `global::form-rate-limit`. Per-client-IP throttle for the two public write endpoints
 * (contact-submission / job-application `create`). Strapi has no built-in limiter for the content API,
 * so without this anyone can flood the lead inboxes and (for job applications) the upload folder.
 *
 * Client IP: staging sits behind a load balancer -> nginx -> Strapi, and the frontend's /contact-submit
 * route also calls Strapi server-to-server. Koa's own `ctx.ip` (with `proxy: true`) trusts the LEFTMOST
 * X-Forwarded-For entry, which any client can spoof. Instead, walk X-Forwarded-For right-to-left, skipping
 * hops we trust (loopback, private ranges, and the prefixes in RATE_LIMIT_TRUSTED_PROXIES), and key on the
 * first untrusted address. Only honoured when the direct TCP peer is itself trusted (nginx / the Next.js
 * server on this host). Requests with no resolvable client (internal scripts) are not limited.
 *
 * In-memory, single-process (PM2 fork mode) — counts reset on restart, which is acceptable for this purpose.
 */

interface Rule {
  path: string;
  max: number;
  windowMs: number;
}

const RULES: Rule[] = [
  { path: '/api/contact-submissions', max: 10, windowMs: 10 * 60 * 1000 },
  { path: '/api/job-applications', max: 5, windowMs: 10 * 60 * 1000 },
];

const PRIVATE_PREFIXES = ['127.', '10.', '192.168.', '::1', 'fc', 'fd', '::ffff:127.', '::ffff:10.', '::ffff:192.168.'];

function isPrivate(ip: string): boolean {
  if (PRIVATE_PREFIXES.some((p) => ip.startsWith(p))) return true;
  const m = /^(?:::ffff:)?172\.(\d+)\./.exec(ip);
  return !!m && Number(m[1]) >= 16 && Number(m[1]) <= 31;
}

export default (_config: unknown, { strapi }: { strapi: Core.Strapi }) => {
  const extraTrusted = (process.env.RATE_LIMIT_TRUSTED_PROXIES || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const isTrusted = (ip: string) => isPrivate(ip) || extraTrusted.some((p) => ip.startsWith(p));

  const hits = new Map<string, { count: number; resetAt: number }>();
  let lastSweep = Date.now();

  function clientIp(ctx: any): string | null {
    const peer: string = ctx.req?.socket?.remoteAddress || '';
    if (!isTrusted(peer)) return peer || null; // direct, un-proxied caller: its socket address is the truth
    const xff = String(ctx.get('X-Forwarded-For') || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    for (let i = xff.length - 1; i >= 0; i -= 1) {
      if (!isTrusted(xff[i])) return xff[i];
    }
    return null;
  }

  return async (ctx: any, next: () => Promise<unknown>) => {
    if (ctx.method !== 'POST') return next();
    const rule = RULES.find((r) => ctx.path === r.path);
    if (!rule) return next();

    const ip = clientIp(ctx);
    if (!ip) return next();

    const now = Date.now();
    if (now - lastSweep > 60_000) {
      for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
      lastSweep = now;
    }

    const key = `${rule.path}|${ip}`;
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + rule.windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;

    ctx.set('X-RateLimit-Limit', String(rule.max));
    ctx.set('X-RateLimit-Remaining', String(Math.max(0, rule.max - entry.count)));

    if (entry.count > rule.max) {
      ctx.set('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
      strapi.log.warn(`[form-rate-limit] 429 ${rule.path} for ${ip}`);
      ctx.status = 429;
      ctx.body = { data: null, error: { status: 429, name: 'TooManyRequestsError', message: 'Too many submissions. Please try again later.' } };
      return undefined;
    }
    return next();
  };
};
