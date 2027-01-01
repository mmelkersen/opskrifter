// En webapp på hjemmeskærmen genindlæser ikke selv. Her tjekkes for nye udgaver af siden og opskrifterne.
const FILES = ['index.html', 'style.css', 'app.js', 'lib.js', 'github.js', 'wakelock.js', 'varer.js', 'butik.js', 'update.js', 'opskrifter.json'];
const EVERY = 60_000;

const read = async (cache) => (await Promise.all(FILES.map(async (f) => {
  const res = await fetch(f, { cache });
  if (!res.ok) throw new Error(f);
  return res.text();
}))).join('\0');

let running; // det, der kører nu: samme udgave, som browseren havde liggende ved start
let last = 0;
let ready = false;

/** Genindlæser, når der er en ny udgave, og mayReload() siger, at intet går tabt. */
export function watchForUpdates(mayReload) {
  const apply = () => { if (ready && mayReload()) location.reload(); };
  const check = async () => {
    if (document.visibilityState !== 'visible') return;
    if (ready) return apply();
    if (Date.now() - last < EVERY) return;
    last = Date.now();
    try {
      running ??= await read('force-cache');
      ready = (await read('no-cache')) !== running; // opdaterer også browserens lager
      apply();
    } catch { last = 0; /* offline: prøv igen næste gang */ }
  };
  document.addEventListener('visibilitychange', check);
  addEventListener('pageshow', check);
  addEventListener('hashchange', () => setTimeout(check));
  check();
}
