import { env } from '../config/env.js';

let timer: ReturnType<typeof setInterval> | null = null;

/**
 * Optional self-ping keep-alive loop for Render deployments.
 *
 * NOTE: On Render's Free Tier, a process that has ALREADY spun down stops executing
 * timers, so self-pinging alone is best-effort while warm. Pair with an external
 * uptime monitor (e.g. UptimeRobot or cron-job.org every 10–14 minutes) targeting
 * `<YOUR_RENDER_URL>/api/v1/ping` for guaranteed wakefulness.
 */
export function startKeepAlive(): void {
  if (!env.keepAlive.enabled) return;
  if (!env.keepAlive.url) {
    console.log('[keep-alive] Enabled but no KEEP_ALIVE_URL / RENDER_EXTERNAL_URL set — skipping.');
    return;
  }

  const target = `${env.keepAlive.url}/api/v1/ping`;
  const intervalMs = env.keepAlive.intervalMin * 60 * 1000;

  console.log(
    `[keep-alive] Self-ping active every ${env.keepAlive.intervalMin} min -> ${target} (pair with external monitor on Render free tier)`
  );

  timer = setInterval(async () => {
    try {
      const res = await fetch(target, {
        method: 'GET',
        headers: { 'User-Agent': 'CivicSense-KeepAlive/1.0' },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        console.warn(`[keep-alive] Ping returned HTTP ${res.status}`);
      }
    } catch (err) {
      console.warn('[keep-alive] Ping failed:', err instanceof Error ? err.message : 'unknown error');
    }
  }, intervalMs);

  // Do not prevent clean Node process exit during shutdown/tests
  timer.unref?.();
}

export function stopKeepAlive(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
