/* ------------------------------------------------------------------ */
/*  TÉLÉCHARGEMENT D'UNE ILLUSTRATION POLLINATIONS                      */
/*  Gratuit et sans clé, mais limité à une image toutes les 45 s par     */
/*  réseau (en 4G/5G, partagé avec des inconnus : attendre 45 s ne          */
/*  garantit donc pas d'avoir son tour). Au-delà, le service répond 402 + Retry-After, avec une     */
/*  bannière « Free limit reached » en guise d'image quand c'est une       */
/*  balise <img> qui demande. On télécharge donc nous-mêmes, en attendant   */
/*  notre tour, pour ranger ensuite la vraie image dans notre stockage.      */
/* ------------------------------------------------------------------ */
export const MAX_ATTEMPTS = 5;
const DEFAULT_WAIT_S = 45;
const MAX_WAIT_S = 90;
const RETRY_ERROR_S = 10;

export function isPollinationsUrl(url: string | null | undefined): boolean {
  return !!url && url.startsWith("https://image.pollinations.ai/");
}

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(signal.reason); return; }
    const onAbort = () => { clearTimeout(timer); reject(signal!.reason); };
    const timer = setTimeout(() => { signal?.removeEventListener("abort", onAbort); resolve(); }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/** Tous les essais ont trouvé la place gratuite déjà prise. */
export class FreeLimitError extends Error {
  constructor() { super("Illustration indisponible (limite gratuite atteinte)"); }
}

export interface DownloadOptions {
  signal?: AbortSignal;
  /** Appelé chaque seconde d'attente avec le temps restant (puis 0) et le numéro du prochain essai. */
  onWait?: (seconds: number, nextAttempt: number) => void;
}

export async function downloadPollinationsImage(url: string, { signal, onWait }: DownloadOptions = {}): Promise<Blob> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { mode: "cors", credentials: "omit", signal });
    const retryAfter = Number(res.headers.get("retry-after")) || 0;
    const limited = res.status === 402 || res.status === 429 || retryAfter > 0;
    // 5xx : panne passagère du service, fréquente quand il est chargé.
    if (!limited && res.status < 500) {
      if (!res.ok) throw new Error(`Illustration indisponible (${res.status})`);
      const blob = await res.blob();
      if (!blob.type.startsWith("image/")) throw new Error("Illustration indisponible (réponse inattendue)");
      return blob;
    }
    if (attempt >= MAX_ATTEMPTS) {
      if (limited) throw new FreeLimitError();
      throw new Error(`Illustration indisponible (panne ${res.status})`);
    }
    for (let left = Math.min(retryAfter || (limited ? DEFAULT_WAIT_S : RETRY_ERROR_S), MAX_WAIT_S) + 1; left > 0; left--) {
      onWait?.(left, attempt + 1);
      await wait(1000, signal);
    }
    onWait?.(0, attempt + 1);
  }
}
