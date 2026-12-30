// Holder skærmen tændt, mens en opskrift er åben (Screen Wake Lock, iOS/iPadOS 16.4 og nyere).
const KEY = 'opskrifter:skaerm';
let button = null; // knappen på den åbne opskrift
let lock = null;
let pending = false;

const wanted = () => localStorage.getItem(KEY) === '1';

function show(error = '') {
  if (!button) return;
  button.setAttribute('aria-checked', String(wanted()));
  button.parentElement.querySelector('.hint').textContent = error;
}

async function sync() {
  if (!button || !wanted()) {
    const old = lock;
    lock = null;
    await old?.release().catch(() => {});
    return;
  }
  if (lock || pending || document.visibilityState !== 'visible') return;
  pending = true;
  try {
    const got = await navigator.wakeLock.request('screen');
    lock = got;
    // Systemet slipper selv låsen, når man skifter app eller låser telefonen.
    got.addEventListener('release', () => { if (lock === got) lock = null; });
    show();
  } catch {
    show('Skærmen kan ikke holdes tændt lige nu. Slå strømbesparelse fra, og tryk på siden igen.');
  } finally { pending = false; }
  if (!button || !wanted()) sync(); // slået fra, mens vi ventede
}

/** Kaldes ved hvert sideskift med knappen på en opskrift, ellers null. */
export function setWakeButton(el) {
  button = el;
  if (el && !('wakeLock' in navigator)) {
    el.hidden = true;
    button = null;
    el.parentElement.querySelector('.hint').textContent = 'Opdatér til iOS 16.4 eller nyere, hvis siden skal kunne holde skærmen tændt.';
  } else if (el) {
    el.onclick = () => { localStorage.setItem(KEY, wanted() ? '0' : '1'); show(); };
    show();
  }
  sync();
}

document.addEventListener('visibilitychange', sync);
document.addEventListener('click', sync); // nogle browsere kræver et tryk først
