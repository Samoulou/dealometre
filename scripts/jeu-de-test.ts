// Jeu de test des verdicts (référence, section 6) : `pnpm jeu-de-test`.
//   (sans option)   rejoue le moteur sur les réponses enregistrées, gratuitement, et écrit le score.
//   --enregistrer   appelle Serper et OpenRouter (et SerpApi si SERPAPI_API_KEY) pour les seules réponses manquantes.
//   --verifier      échoue si le score recule par rapport à jeu-de-test/score.json.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { jugeOpenRouter, MODELE_PAR_DEFAUT } from "../src/moteur/ia.ts";
import { lecteurPoli } from "../src/moteur/lecteur.ts";
import { rechercheSerper } from "../src/moteur/web.ts";
import {
  calculerScore,
  estEnRecul,
  fetchEnregistre,
  ReponseManquante,
  type Cassette,
  type CasAttendu,
  type Score,
} from "../src/moteur/jeu-de-test.ts";
import { verifierOffre } from "../src/moteur/passage.ts";
import { sourceSerper } from "../src/moteur/serper.ts";
import { sourceSerpApiHotels } from "../src/moteur/hotels.ts";
import type { ContenuOffreQoqa, Couleur, OffreVerifiee } from "../src/moteur/types.ts";

const RACINE = "jeu-de-test";
const enregistrer = process.argv.includes("--enregistrer");
const verifier = process.argv.includes("--verifier");
/** Date fixe : le rejeu ne dépend pas du jour où il tourne. */
const RELEVE = new Date("2026-12-11T12:00:00Z");
/** Produits notés par offre, fixe pour que les scores restent comparables (le moteur peut en vérifier plus). */
const PRODUITS_NOTES = 3;

const lire = <T>(chemin: string): T => JSON.parse(readFileSync(chemin, "utf8")) as T;
const ecrire = (chemin: string, valeur: unknown) => writeFileSync(chemin, `${JSON.stringify(valeur, null, 2)}\n`);

const cleSerper = process.env.SERPER_API_KEY?.trim() ?? "";
const cleIa = process.env.OPENROUTER_API_KEY?.trim() ?? "";
if (enregistrer && (!cleSerper || !cleIa)) {
  console.error("--enregistrer demande SERPER_API_KEY et OPENROUTER_API_KEY.");
  process.exit(1);
}
// Google Hotels (D-013) : sans clé, seules les réponses déjà enregistrées servent.
const cleSerpApi = process.env.SERPAPI_API_KEY?.trim() ?? "";
const modele = process.env.MODELE_IA || MODELE_PAR_DEFAUT;
const sansPause = async () => {};

const texteAttendus = readFileSync(join(RACINE, "attendus.json"), "utf8");
/** Empreinte des attendus : si Sam les corrige, l'ancien score ne sert plus de référence. */
const empreinte = createHash("sha256").update(texteAttendus).digest("hex").slice(0, 12);
const { cas } = JSON.parse(texteAttendus) as { cas: CasAttendu[] };
const dossierCassettes = join(RACINE, "enregistrements");
mkdirSync(dossierCassettes, { recursive: true });

const resultats: Record<string, OffreVerifiee | undefined> = {};
const produitsDuJeu: Record<string, { id: string; nom: string }[]> = {};
const manquantes: string[] = [];
let nouveauxAppels = 0;

for (const c of cas) {
  const offre = lire<ContenuOffreQoqa>(join(RACINE, "offres", `${c.id}.json`));
  produitsDuJeu[c.id] = offre.products.map((p) => ({ id: p.id, nom: p.name ?? "Produit" }));
  const chemin = join(dossierCassettes, `${c.id}.json`);
  const cassette: Cassette = existsSync(chemin) ? lire<Cassette>(chemin) : {};
  const avant = Object.keys(cassette).length;
  const utilises = new Set<string>();
  const absents = new Set<string>();
  const f = fetchEnregistre(cassette, enregistrer ? "enregistrer" : "rejeu", utilises, fetch, absents);
  const options = { fetch: f, dormir: enregistrer ? undefined : sansPause, pause: enregistrer ? 500 : 0 };
  const outils = {
    source: sourceSerper(cleSerper || "rejeu", options),
    juge: jugeOpenRouter(cleIa || "rejeu", modele, options),
    web: rechercheSerper(cleSerper || "rejeu", options),
    hotels: sourceSerpApiHotels(cleSerpApi || "rejeu", options),
    // Lecture polie en enregistrement (1 s entre deux pages), immédiate en rejeu.
    lecteur: lecteurPoli({ fetch: f, dormir: options.dormir, pause: enregistrer ? 1000 : 0 }),
  };
  try {
    const verifiee = await verifierOffre(offre, outils, RELEVE);
    if (absents.size > 0) throw new ReponseManquante(`${absents.size} réponse(s) non enregistrée(s)`);
    resultats[c.id] = verifiee;
  } catch (erreur) {
    if (!(erreur instanceof ReponseManquante)) console.error(`${c.id} : ${(erreur as Error).message}`);
    manquantes.push(c.id);
  }
  if (enregistrer && !manquantes.includes(c.id)) {
    // On ne garde que les réponses lues par le moteur actuel.
    const propre: Cassette = Object.fromEntries(Object.entries(cassette).filter(([cle]) => utilises.has(cle)));
    nouveauxAppels += Object.keys(cassette).length - avant;
    ecrire(chemin, propre);
  }
}

if (process.env.JEU_DETAILS) ecrire(process.env.JEU_DETAILS, resultats);
const score = calculerScore(cas, produitsDuJeu, resultats, PRODUITS_NOTES);
const EMOJI: Record<Couleur, string> = { vert: "🟢", jaune: "🟡", rouge: "🔴", blanc: "⚪" };
const MARQUE: Record<string, string> = { juste: "✅", manque: "·", faux_rouge: "❌ faux 🔴", faux_vert: "❌ faux 🟢", erreur: "❌" };

const lignes = [
  "# Score du jeu de test",
  "",
  "> Écrit par `pnpm jeu-de-test`. Ne pas modifier à la main.",
  "",
  `- **Score : ${score.score} %** (juste +1, ⚪ au lieu d'une couleur 0, mauvaise couleur −1, 🟢 à tort −2, 🔴 à tort −3)`,
  `- **Couleurs trouvées : ${score.couleursTrouvees} sur ${score.couleursAttendues}** (produits où l'on attend 🟢 🟡 ou 🔴)`,
  `- Faux 🔴 : ${score.fauxRouges} · faux 🟢 : ${score.fauxVerts}`,
  `- Modèle IA : ${modele} · produits notés : ${score.lignes.length}${manquantes.length > 0 ? ` · offres sans réponses enregistrées : ${manquantes.join(", ")}` : ""}`,
  "",
  "| Offre | Produit | Attendu | Moteur | Réf. CHF | |",
  "|---|---|---|---|---|---|",
  ...score.lignes.map((l) => {
    const titre = cas.find((c) => c.id === l.offre)?.titre ?? l.offre;
    return `| ${titre.slice(0, 40)} | ${l.nom.slice(0, 40)} | ${EMOJI[l.attendu]} | ${EMOJI[l.obtenu]} | ${l.reference ?? ""} | ${MARQUE[l.classe]} |`;
  }),
  "",
];

const cheminScore = join(RACINE, "score.json");
const precedent = existsSync(cheminScore) ? lire<Score & { attendus?: string }>(cheminScore) : null;
const ancien = precedent && precedent.attendus === empreinte ? precedent : null;
if (precedent && !ancien) console.log("Attendus modifiés : le score repart comme nouvelle référence.");
const resume = `Score ${score.score} % · couleurs trouvées ${score.couleursTrouvees}/${score.couleursAttendues} · faux 🔴 ${score.fauxRouges} · faux 🟢 ${score.fauxVerts}`;
console.log(resume);
if (enregistrer) console.log(`Nouveaux appels enregistrés : ${nouveauxAppels}.`);
if (ancien) console.log(`Score précédent : ${ancien.score} % · couleurs trouvées ${ancien.couleursTrouvees}/${ancien.couleursAttendues}`);

// Le détail est toujours écrit ; la référence (score.json) seulement si le score est complet et ne recule pas.
writeFileSync(join(RACINE, "score.md"), lignes.join("\n"));
if (manquantes.length > 0) {
  console.error(`Réponses manquantes pour ${manquantes.length} offre(s) : ${manquantes.join(", ")}. Lancer avec --enregistrer (workflow « Jeu de test »).`);
  if (verifier) process.exit(2);
} else if (verifier && ancien && estEnRecul(score, ancien)) {
  console.error("Le score recule : le changement du moteur n'est pas meilleur.");
  process.exit(1);
} else {
  const { lignes: details, ...chiffres } = score;
  ecrire(cheminScore, { ...chiffres, modele, attendus: empreinte, lignes: details });
}
// Pas de fichier de cassette orphelin : une offre retirée des attendus perd ses réponses.
for (const fichier of readdirSync(dossierCassettes)) {
  if (!cas.some((c) => `${c.id}.json` === fichier)) console.warn(`Cassette orpheline : ${fichier}`);
}
