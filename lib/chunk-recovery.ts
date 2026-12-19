const RELOAD_STORAGE_KEY = "lenormand_chunk_reload_at";
const RELOAD_COOLDOWN_MS = 15_000;
const CHUNK_ERROR_PATTERN =
  /chunkloaderror|loading chunk|loading css chunk|failed to fetch dynamically imported module|importing a module script failed/i;
const NEXT_CHUNK_PATH = /\/_next\/static\/chunks\/[^?#]+\.js(?:[?#]|$)/;
type ReloadWindow = Window & { __lenormandChunkReloadAt?: number };

export function isChunkLoadError(error: unknown): boolean {
  if (!error) return false;
  if (typeof error === "string") return CHUNK_ERROR_PATTERN.test(error);
  if (typeof error === "object") {
    const value = error as { name?: unknown; message?: unknown; reason?: unknown; cause?: unknown };
    const name = typeof value.name === "string" ? value.name : "";
    const message = typeof value.message === "string" ? value.message : "";
    if (CHUNK_ERROR_PATTERN.test(name) || CHUNK_ERROR_PATTERN.test(message)) return true;
    if (value.reason && value.reason !== error && isChunkLoadError(value.reason)) return true;
    if (value.cause && value.cause !== error && isChunkLoadError(value.cause)) return true;
  }
  return false;
}

export function isFailedNextChunkTarget(target: unknown): boolean {
  if (!target || typeof target !== "object") return false;
  const candidate = target as { tagName?: unknown; src?: unknown };
  return (
    typeof candidate.tagName === "string" &&
    candidate.tagName.toUpperCase() === "SCRIPT" &&
    typeof candidate.src === "string" &&
    NEXT_CHUNK_PATH.test(candidate.src)
  );
}

export function reloadForChunkError(options: { force?: boolean } = {}): boolean {
  if (typeof window === "undefined") return false;
  const now = Date.now();
  const scope = window as ReloadWindow;
  let previous = typeof scope.__lenormandChunkReloadAt === "number" ? scope.__lenormandChunkReloadAt : 0;
  try {
    const stored = Number(window.sessionStorage.getItem(RELOAD_STORAGE_KEY) ?? "0");
    if (Number.isFinite(stored)) previous = Math.max(previous, stored);
  } catch {
    // Storage may be unavailable in private contexts; keep the in-memory cooldown.
  }
  if (!options.force && Number.isFinite(previous) && previous > 0 && now - previous < RELOAD_COOLDOWN_MS) {
    return false;
  }
  scope.__lenormandChunkReloadAt = now;
  try {
    window.sessionStorage.setItem(RELOAD_STORAGE_KEY, String(now));
  } catch {
    // Storage may be unavailable in private contexts; the in-memory cooldown still applies.
  }
  try {
    const url = new URL(window.location.href);
    url.searchParams.set("__chunk_reload", String(now));
    window.location.replace(url.toString());
    return true;
  } catch {
    window.location.reload();
    return true;
  }
}

export function clearChunkReloadParam(): void {
  if (typeof window === "undefined") return;
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("__chunk_reload")) return;
    url.searchParams.delete("__chunk_reload");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  } catch {
    // Ignore history failures; the query parameter is harmless.
  }
}

/**
 * Runs before React hydrates so an incompatible stale document/bundle pair can recover even
 * when the failed chunk belongs to the initial page or a dynamic import.
 */
export const CHUNK_RECOVERY_SCRIPT = `(function(){try{var KEY=${JSON.stringify(RELOAD_STORAGE_KEY)};var COOLDOWN=${RELOAD_COOLDOWN_MS};var reloading=false;var pattern=${CHUNK_ERROR_PATTERN.toString()};function isChunk(reason){if(!reason)return false;if(typeof reason==='string')return pattern.test(reason);var name=String(reason.name||'');var message=String(reason.message||'');if(pattern.test(name)||pattern.test(message))return true;if(reason.reason&&reason.reason!==reason)return isChunk(reason.reason);if(reason.cause&&reason.cause!==reason)return isChunk(reason.cause);return false;}function recover(){if(reloading)return;var now=Date.now();try{var last=Number(sessionStorage.getItem(KEY)||0);if(now-last<COOLDOWN)return;sessionStorage.setItem(KEY,String(now));}catch(e){}reloading=true;try{var u=new URL(window.location.href);u.searchParams.set('__chunk_reload',String(now));window.location.replace(u.toString());}catch(e){window.location.reload();}}window.addEventListener('error',function(event){var t=event.target;if(t&&String(t.tagName||'').toUpperCase()==='SCRIPT'&&typeof t.src==='string'&&t.src.indexOf('/_next/static/chunks/')!==-1){recover();return;}if(isChunk(event.error||event.message))recover();},true);window.addEventListener('unhandledrejection',function(event){if(isChunk(event.reason))recover();});try{var url=new URL(window.location.href);if(url.searchParams.has('__chunk_reload')){url.searchParams.delete('__chunk_reload');window.history.replaceState(null,'',url.pathname+url.search+url.hash);}}catch(e){}}catch(e){}})();`;
