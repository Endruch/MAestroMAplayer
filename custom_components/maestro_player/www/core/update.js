const ROOT = '/maestro_player/';
const KEY = 'maestroPlayerReloaded';
const BASE = new URL('../', import.meta.url).pathname;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function servedModules(conn, { tries = 20, delay = 3000 } = {}) {
  for (let i = 0; i < tries; i++) {
    try {
      const s = await conn.sendMessagePromise({ type: 'maestro_player/settings' });
      return (s?.modules || []).map((u) => new URL(u, 'http://host').pathname);
    } catch (_) {
      if (i < tries - 1) await wait(delay);
    }
  }
  return [];
}

export async function staleBuild(conn, base = BASE, opts) {
  const mods = await servedModules(conn, opts);
  return mods.length && !mods.some((p) => p.startsWith(base)) ? mods[0] : null;
}

export function watchUpdates(conn, { base = BASE, reload = () => location.reload(), store = globalThis.sessionStorage, ...opts } = {}) {
  if (!conn?.addEventListener || !base.startsWith(ROOT)) return false;
  conn.addEventListener('ready', async () => {
    const target = await staleBuild(conn, base, opts);
    if (!target || store?.getItem(KEY) === target) return;
    store?.setItem(KEY, target);
    reload();
  });
  return true;
}

export function startUpdateWatch(tries = 300) {
  if (typeof document === 'undefined' || window.__maestroPlayerUpdates) return;
  window.__maestroPlayerUpdates = true;
  const find = (n) => {
    const conn = document.querySelector('home-assistant')?.hass?.connection;
    if (conn) watchUpdates(conn);
    else if (n > 0) setTimeout(() => find(n - 1), 1000);
  };
  find(tries);
}
