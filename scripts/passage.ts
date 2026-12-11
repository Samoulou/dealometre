// Passage quotidien (D-008) : lancé par GitHub Actions, ou à la main avec `pnpm passage`.
// Clés attendues dans l'environnement : SERPER_API_KEY, OPENROUTER_API_KEY ; en option MODELE_IA et SERPAPI_API_KEY (prix des hôtels, D-013).
import { jugeOpenRouter, MODELE_PAR_DEFAUT, type Juge } from "../src/moteur/ia.ts";
import { lancerPassage } from "../src/moteur/passage.ts";
import { contenuOffre, offresEnCours } from "../src/moteur/qoqa.ts";
import { sourceSerper, type SourcePrix } from "../src/moteur/serper.ts";
import { stockage } from "../src/moteur/stockage.ts";
import { lecteurPoli } from "../src/moteur/lecteur.ts";
import { rechercheSerper, type RechercheWeb } from "../src/moteur/web.ts";
import { sourceSerpApiHotels, type SourceHotels } from "../src/moteur/hotels.ts";

const cleSerper = process.env.SERPER_API_KEY?.trim();
const cleIa = process.env.OPENROUTER_API_KEY?.trim();
if (!cleSerper || !cleIa) {
  console.error("Il manque SERPER_API_KEY ou OPENROUTER_API_KEY : passage annulé.");
  process.exit(1);
}

let recherchesPrix = 0;
let recherchesWeb = 0;
let appelsIa = 0;
const serper = sourceSerper(cleSerper);
const source: SourcePrix = { chercher: (q) => (recherchesPrix++, serper.chercher(q)) };
const serperWeb = rechercheSerper(cleSerper);
const web: RechercheWeb = { chercher: (q) => (recherchesWeb++, serperWeb.chercher(q)) };
const lecteur = lecteurPoli();
// Google Hotels (D-013) : sans clé, un hôtel se compare au seul site officiel, comme avant.
let recherchesHotels = 0;
const cleSerpApi = process.env.SERPAPI_API_KEY?.trim();
const serpApi = cleSerpApi ? sourceSerpApiHotels(cleSerpApi) : null;
const hotels: SourceHotels | undefined = serpApi ? { tarifs: (e, a, d, n) => (recherchesHotels++, serpApi.tarifs(e, a, d, n)) } : undefined;
const ia = jugeOpenRouter(cleIa, process.env.MODELE_IA || MODELE_PAR_DEFAUT);
const juge: Juge = {
  analyser: (o, p) => (appelsIa++, ia.analyser(o, p)),
  juger: (d, r, c) => (r.length > 0 && appelsIa++, ia.juger(d, r, c)),
  lirePrix: (a, p, e) => (a.length > 0 && p.length > 0 && appelsIa++, ia.lirePrix!(a, p, e)),
  analyserExperience: (o) => (appelsIa++, ia.analyserExperience!(o)),
};

const maintenant = new Date();
const donnees = stockage("donnees");
// RECALCUL=tout revérifie toutes les offres en cours ; RECALCUL=101426,102104 seulement celles-ci.
const recalcul = process.env.RECALCUL?.trim() ?? "";
const dejaVerifiees = donnees.idsVerifies();
if (recalcul === "tout") dejaVerifiees.clear();
else for (const id of recalcul.split(/[\s,]+/).filter(Boolean)) dejaVerifiees.delete(id);
const bilan = await lancerPassage({ offresEnCours, contenuOffre }, { source, juge, web, lecteur, hotels }, dejaVerifiees, maintenant);
donnees.enregistrer(bilan.nouvelles, bilan.enCours, maintenant, {
  enCours: bilan.enCours.length,
  nouvelles: bilan.nouvelles.length,
  erreurs: bilan.erreurs,
  recherchesPrix,
  recherchesWeb,
  recherchesHotels,
  pagesLues: lecteur.pagesLues(),
  appelsIa,
});

console.log(`Offres en cours : ${bilan.enCours.length}. Vérifiées ce passage : ${bilan.nouvelles.length}.`);
console.log(`Recherches Google Shopping : ${recherchesPrix}. Recherches web : ${recherchesWeb}. Recherches Google Hotels : ${recherchesHotels}. Pages lues : ${lecteur.pagesLues()}. Appels à l'IA : ${appelsIa}.`);
for (const o of bilan.nouvelles) console.log(`  ${o.verdict.couleur.padEnd(6)} ${o.titre}`);
if (bilan.erreurs.length > 0) {
  console.error(`Erreurs : ${bilan.erreurs.map((e) => `${e.id} (${e.message})`).join(", ")}`);
}
// Une erreur sur toutes les offres signale une panne : le job échoue pour qu'on le voie.
if (bilan.enCours.length > 0 && bilan.erreurs.length === bilan.enCours.length) process.exit(1);
