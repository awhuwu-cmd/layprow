// Tela cheia + travamento de orientação (M4). Tudo com detecção de suporte e null-safe:
// em WebView sem Fullscreen API vira no-op e o jogo continua funcionando normalmente.

function doc() {
  return (typeof document !== 'undefined') ? document : null;
}

function screenEl(el) {
  if (el && typeof el.requestFullscreen === 'function') return el;
  const d = doc();
  return (d && d.documentElement) || el || null;
}

export function fullscreenElement() {
  const d = doc();
  if (!d) return null;
  return d.fullscreenElement || d.webkitFullscreenElement || d.mozFullScreenElement || d.msFullscreenElement || null;
}

export function isFullscreen() {
  const d = doc();
  if (d && typeof d.fullscreenEnabled === 'boolean' && !d.fullscreenEnabled) return !!fullscreenElement();
  return !!fullscreenElement();
}

export function fullscreenSupported() {
  const d = doc();
  if (!d) return false;
  const el = d.documentElement;
  if (!el) return false;
  return !!(el.requestFullscreen || el.webkitRequestFullscreen || el.mozRequestFullScreen || el.msRequestFullscreen);
}

async function lockLandscape() {
  try {
    const scr = (typeof screen !== 'undefined') ? screen : null;
    const ori = scr && scr.orientation;
    if (ori && typeof ori.lock === 'function') {
      await ori.lock('landscape');
      return true;
    }
  } catch (e) { /* WebView/navegador pode recusar sem gesto ou fora de tela cheia */ }
  return false;
}

export async function enterFullscreen(el) {
  const d = doc();
  if (!d) return false;
  const target = screenEl(el) || screenEl(null);
  if (!target) return false;
  try {
    let res = null;
    if (typeof target.requestFullscreen === 'function') res = target.requestFullscreen({ navigationUI: 'hide' });
    else if (typeof target.webkitRequestFullscreen === 'function') res = target.webkitRequestFullscreen();
    else if (typeof target.mozRequestFullScreen === 'function') res = target.mozRequestFullScreen();
    else if (typeof target.msRequestFullscreen === 'function') res = target.msRequestFullscreen();
    if (res && typeof res.then === 'function') await res;
  } catch (e) { /* ignora recusa */ }
  const locked = await lockLandscape();
  return isFullscreen() || locked;
}

export async function exitFullscreen() {
  const d = doc();
  if (!d) return false;
  try {
    const exits = [d.exitFullscreen, d.webkitExitFullscreen, d.mozCancelFullScreen, d.msExitFullscreen];
    for (const fn of exits) {
      if (typeof fn === 'function') { const r = fn.call(d); if (r && typeof r.then === 'function') await r; break; }
    }
  } catch (e) { /* ignora */ }
  return !isFullscreen();
}

export async function toggleFullscreen(el) {
  if (isFullscreen()) return !(await exitFullscreen());
  return enterFullscreen(el);
}

export function onFullscreenChange(fn) {
  const d = doc();
  if (!d || typeof d.addEventListener !== 'function' || typeof fn !== 'function') return () => {};
  const events = ['fullscreenchange', 'webkitfullscreenchange', 'mozfullscreenchange', 'MSFullscreenChange'];
  const handler = () => { try { fn(isFullscreen()); } catch (e) { /* ignora */ } };
  for (const ev of events) d.addEventListener(ev, handler);
  return () => {
    if (typeof d.removeEventListener !== 'function') return;
    for (const ev of events) { try { d.removeEventListener(ev, handler); } catch (e) { /* ignora */ } }
  };
}
