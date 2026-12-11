// Appels HTTP polis : une requête à la fois, une pause entre deux, Retry-After respecté (garde-fou 5).

export type Fetch = typeof fetch;

export const USER_AGENT = "Dealometre/0.1 (verdicts sur les offres du jour)";

export const attendre = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export interface OptionsHttp {
  fetch?: Fetch;
  /** Pause avant chaque requête, en millisecondes. */
  pause?: number;
  /** Fonction d'attente, remplaçable dans les tests. */
  dormir?: (ms: number) => Promise<void>;
}

/** Erreur d'accès (clé refusée) : inutile de continuer le passage. */
export class ErreurAcces extends Error {}

/** Requête JSON, avec une seule reprise après un 429 ou une erreur 5xx. */
export async function lireJson<T>(url: string, options: OptionsHttp & { init?: RequestInit } = {}): Promise<T> {
  const f = options.fetch ?? fetch;
  const dormir = options.dormir ?? attendre;
  for (let essai = 0; essai < 2; essai++) {
    await dormir(options.pause ?? 0);
    const reponse = await f(url, {
      ...options.init,
      headers: { "User-Agent": USER_AGENT, Accept: "application/json", ...(options.init?.headers ?? {}) },
    });
    if (reponse.status === 429 && essai === 0) {
      const delai = Number(reponse.headers.get("Retry-After") ?? "60");
      await dormir(Math.min(Number.isFinite(delai) ? delai : 60, 300) * 1000);
      continue;
    }
    if (reponse.status >= 500 && essai === 0) {
      // Panne passagère du fournisseur (vue en 504 chez Serper) : une seule reprise.
      await dormir(3000);
      continue;
    }
    if (reponse.status === 401 || reponse.status === 403) throw new ErreurAcces(`${url} : accès refusé (HTTP ${reponse.status}), clé à vérifier`);
    if (!reponse.ok) throw new Error(`${url} : HTTP ${reponse.status}`);
    return (await reponse.json()) as T;
  }
  throw new Error(`${url} : échec après une reprise`);
}
