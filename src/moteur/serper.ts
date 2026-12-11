// Source de prix (D-006) : Google Shopping Suisse via l'API Serper.
import { lireJson, type OptionsHttp } from "./http.ts";
import { lirePrixChf } from "./prix.ts";
import type { ResultatPrix } from "./types.ts";

/** Interface du moteur : changer de fournisseur ne touche que ce fichier. */
export interface SourcePrix {
  chercher(requete: string): Promise<ResultatPrix[]>;
}

interface ReponseSerper {
  shopping?: { title: string; source: string; price?: string; link?: string }[];
}

export function lireReponseSerper(reponse: ReponseSerper): ResultatPrix[] {
  const resultats: ResultatPrix[] = [];
  for (const r of reponse.shopping ?? []) {
    const prix = lirePrixChf(r.price);
    if (prix === null) continue;
    resultats.push({ titre: r.title, marchand: r.source, prix, lien: r.link ?? null });
  }
  return resultats;
}

export function sourceSerper(cle: string, options: OptionsHttp = {}): SourcePrix {
  return {
    async chercher(requete) {
      const reponse = await lireJson<ReponseSerper>("https://google.serper.dev/shopping", {
        ...options,
        init: {
          method: "POST",
          headers: { "X-API-KEY": cle, "Content-Type": "application/json" },
          body: JSON.stringify({ q: requete, gl: "ch", hl: "fr" }),
        },
      });
      return lireReponseSerper(reponse);
    },
  };
}
