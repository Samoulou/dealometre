// Passage quotidien (D-008) : lancé par GitHub Actions, ou à la main avec `pnpm passage`.
// Clés attendues dans l'environnement : SERPER_API_KEY, OPENROUTER_API_KEY (et MODELE_IA en option).
import { jugeOpenRouter, MODELE_PAR_DEFAUT, type Juge } from "../src/moteur/ia.ts";
import { lancerPassage } from "../src/moteur/passage.ts";
import { contenuOffre, offresEnCours } from "../src/moteur/qoqa.ts";
import { sourceSerper, type SourcePrix } from "../src/moteur/serper.ts";
import { stockage } from "../src/moteur/stockage.ts";

const cleSerper = process.env.SERPER_API_KEY?.trim();
const cleIa = process.env.OPENROUTER_API_KEY?.trim();
if (!cleSerper || !cleIa) {
  console.error("Il manque SERPER_API_KEY ou OPENROUTER_API_KEY : passage annulé.");
  process.exit(1);
}

let recherchesPrix = 0;
let appelsIa = 0;
const serper = sourceSerper(cleSerper);
const source: SourcePrix = { chercher: (q) => (recherchesPrix++, serper.chercher(q)) };
const ia = jugeOpenRouter(cleIa, process.env.MODELE_IA || MODELE_PAR_DEFAUT);
const juge: Juge = {
  analyser: (o, p) => (appelsIa++, ia.analyser(o, p)),
  juger: (d, r) => (r.length > 0 && appelsIa++, ia.juger(d, r)),
};

const maintenant = new Date();
const donnees = stockage("donnees");
const bilan = await lancerPassage({ offresEnCours, contenuOffre }, { source, juge }, donnees.idsVerifies(), maintenant);
donnees.enregistrer(bilan.nouvelles, bilan.enCours, maintenant, {
  enCours: bilan.enCours.length,
  nouvelles: bilan.nouvelles.length,
  erreurs: bilan.erreurs,
  recherchesPrix,
  appelsIa,
});

console.log(`Offres en cours : ${bilan.enCours.length}. Vérifiées ce passage : ${bilan.nouvelles.length}.`);
console.log(`Recherches de prix : ${recherchesPrix}. Appels à l'IA : ${appelsIa}.`);
for (const o of bilan.nouvelles) console.log(`  ${o.verdict.couleur.padEnd(6)} ${o.titre}`);
if (bilan.erreurs.length > 0) {
  console.error(`Erreurs : ${bilan.erreurs.map((e) => `${e.id} (${e.message})`).join(", ")}`);
}
// Une erreur sur toutes les offres signale une panne : le job échoue pour qu'on le voie.
if (bilan.enCours.length > 0 && bilan.erreurs.length === bilan.enCours.length) process.exit(1);
