// MV3 service workers shut down after ~30s of inactivity. Bare setTimeout
// does NOT extend SW lifetime, but pending chrome.* API calls do. This
// helper sleeps in chunks and pings a cheap chrome API between chunks so
// long pauses don't kill the worker mid-loop.
export async function activeSleep(ms: number): Promise<void> {
  const end = Date.now() + ms;
  while (true) {
    const remaining = end - Date.now();
    if (remaining <= 0) return;
    await new Promise<void>((r) =>
      setTimeout(r, Math.min(remaining, 20000)),
    );
    if (Date.now() < end) {
      try {
        await chrome.runtime.getPlatformInfo();
      } catch {
        // best-effort keepalive
      }
    }
  }
}
