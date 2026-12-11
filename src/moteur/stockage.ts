// Les verdicts vivent en fichiers JSON dans donnees/ (D-008). Lus par le site, écrits par le passage.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { OffreVerifiee } from "./types.ts";

export interface EnCours {
  majLe: string;
  ids: string[];
}

export interface LigneJournal {
  le: string;
  enCours: number;
  nouvelles: number;
  erreurs: { id: string; message: string }[];
  recherchesPrix: number;
  /** Recherches web et pages lues (D-011) ; absentes avant. */
  recherchesWeb?: number;
  /** Recherches Google Hotels (D-013) ; absentes avant. */
  recherchesHotels?: number;
  pagesLues?: number;
  appelsIa: number;
}

const lire = <T>(chemin: string, defaut: T): T => (existsSync(chemin) ? (JSON.parse(readFileSync(chemin, "utf8")) as T) : defaut);
const ecrire = (chemin: string, valeur: unknown) => writeFileSync(chemin, `${JSON.stringify(valeur, null, 2)}\n`);

/** Date du jour en Suisse, AAAA-MM-JJ. */
export function jourSuisse(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zurich" }).format(date);
}

export function stockage(racine: string) {
  const offres = join(racine, "offres");
  const jours = join(racine, "jours");
  return {
    idsVerifies(): Set<string> {
      if (!existsSync(offres)) return new Set();
      return new Set(readdirSync(offres).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)));
    },
    lireOffre(id: string): OffreVerifiee | null {
      if (!/^\d+$/.test(id)) return null;
      return lire<OffreVerifiee | null>(join(offres, `${id}.json`), null);
    },
    lireEnCours(): EnCours {
      return lire<EnCours>(join(racine, "en-cours.json"), { majLe: "", ids: [] });
    },
    enregistrer(nouvelles: OffreVerifiee[], enCours: string[], maintenant: Date, journal: Omit<LigneJournal, "le">) {
      mkdirSync(offres, { recursive: true });
      mkdirSync(jours, { recursive: true });
      for (const o of nouvelles) ecrire(join(offres, `${o.id}.json`), o);
      const verifies = this.idsVerifies();
      const ids = enCours.filter((id) => verifies.has(id));
      ecrire(join(racine, "en-cours.json"), { majLe: maintenant.toISOString(), ids });
      const cheminJour = join(jours, `${jourSuisse(maintenant)}.json`);
      const dejaDuJour = lire<string[]>(cheminJour, []);
      ecrire(cheminJour, [...new Set([...dejaDuJour, ...ids])]);
      const cheminJournal = join(racine, "journal.json");
      ecrire(cheminJournal, [...lire<LigneJournal[]>(cheminJournal, []), { le: maintenant.toISOString(), ...journal }]);
    },
  };
}
