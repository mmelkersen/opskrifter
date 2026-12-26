// Læser og gemmer opskrifter direkte i repositoryet via GitHubs API.
const FILE = 'opskrifter.json';
const KEY = 'opskrifter:github';

export const getConfig = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
export const setConfig = (c) => (c ? localStorage.setItem(KEY, JSON.stringify(c)) : localStorage.removeItem(KEY));

/** Gætter "bruger/repo" ud fra adressen bruger.github.io/repo/ */
export function guessRepo() {
  const user = location.hostname.match(/^(.+)\.github\.io$/)?.[1];
  return user ? `${user}/${location.pathname.split('/')[1] || location.hostname}` : '';
}

const bytesToB64 = (bytes) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const b64ToText = (b) => new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\s/g, '')), (c) => c.charCodeAt(0)));

async function api(path, { config = getConfig(), body, method = 'GET' } = {}) {
  let res;
  try {
    res = await fetch(`https://api.github.com/repos/${config.repo}${path}`, {
      method, cache: 'no-store', body: body && JSON.stringify(body),
      headers: { Authorization: `Bearer ${config.token}`, Accept: 'application/vnd.github+json' },
    });
  } catch {
    throw new Error('Kunne ikke få forbindelse til GitHub. Tjek din internetforbindelse, og prøv igen.');
  }
  if (res.ok) return res.json();
  const err = new Error({
    401: 'Nøglen er ugyldig eller udløbet. Tryk på GitHub øverst, og indsæt en ny.',
    403: 'Nøglen har ikke lov til at gemme. Den skal have Contents: Read and write.',
    404: 'Repositoryet blev ikke fundet, eller nøglen har ikke adgang til det.',
  }[res.status] ?? `GitHub svarede med fejl ${res.status}. Prøv igen om lidt.`);
  err.status = res.status;
  throw err;
}

export async function load(config) {
  const f = await api(`/contents/${FILE}`, { config });
  // Filer over 1 MB kommer uden indhold og hentes i stedet som blob.
  const content = f.content || (await api(`/git/blobs/${f.sha}`, { config })).content;
  return { recipes: JSON.parse(b64ToText(content)), sha: f.sha };
}

/** Henter nyeste udgave, laver ændringen og gemmer, så andre enheders ændringer ikke overskrives. */
export async function commit(message, change) {
  for (let attempt = 0; ; attempt++) {
    const { recipes, sha } = await load();
    const next = change(recipes);
    try {
      const content = bytesToB64(new TextEncoder().encode(JSON.stringify(next, null, 2) + '\n'));
      await api(`/contents/${FILE}`, { method: 'PUT', body: { message, content, sha } });
      return next;
    } catch (e) {
      if (e.status !== 409 || attempt >= 2) throw e;
    }
  }
}

export async function uploadImage(path, blob) {
  const content = bytesToB64(new Uint8Array(await blob.arrayBuffer()));
  await api(`/contents/${path}`, { method: 'PUT', body: { message: `Tilføj billede ${path}`, content } });
}

/** Et nyt billede er først på selve siden efter et minut; indtil da hentes det fra repositoryet. */
export async function fetchImage(path) {
  const f = await api(`/contents/${path}`);
  const content = f.content || (await api(`/git/blobs/${f.sha}`)).content;
  return `data:image/jpeg;base64,${content.replace(/\s/g, '')}`;
}
