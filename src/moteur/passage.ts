// Le passage : collecte, prix de référence, verdict (plan : docs/plans/mvp.md).
import { ErreurAcces } from "./http.ts";
import type { Juge } from "./ia.ts";
import { estRetenu, statutMarchand } from "./marchands.ts";
import type { SourcePrix } from "./serper.ts";
import { PRODUITS_PAR_OFFRE } from "./seuils.ts";
import type { ContenuOffreQoqa, OffreQoqa, OffreVerifiee, Preuve, ProduitQoqa, ProduitVerifie, TypeOffre } from "./types.ts";
import { verdictOffre, verdictProduit } from "./verdict.ts";

/** Résultats gardés au plus par produit pour le jugement de l'IA. */
const RESULTATS_JUGES = 20;
/** Un « même produit » à moins de 40 % du prix QoQa est suspect : on le traite comme « proche ». */
const PRIX_SUSPECT = 0.4;

export function prixDuProduit(produit: ProduitQoqa): { prix: number | null; barre: number | null } {
  const enVente = produit.variants.filter((v) => v.stock_status !== "sold_out" && v.price !== null);
  const base = enVente.length > 0 ? enVente : produit.variants.filter((v) => v.price !== null);
  const prix = base.length > 0 ? Math.min(...base.map((v) => v.price as number)) : null;
  const barres = produit.variants.map((v) => v.regular_price).filter((p): p is number => p !== null);
  return { prix, barre: barres.length > 0 ? Math.min(...barres) : null };
}

function produitBlanc(produit: ProduitQoqa, type: TypeOffre): ProduitVerifie {
  const { prix, barre } = prixDuProduit(produit);
  const verdict = verdictProduit(type, prix, []);
  return { id: produit.id, nom: produit.name ?? "Produit", prixQoqa: prix, prixBarreQoqa: barre, requete: null, preuves: [], ecartes: 0, verdict };
}

export interface Outils {
  source: SourcePrix;
  juge: Juge;
}

export async function verifierOffre(offre: ContenuOffreQoqa, outils: Outils, maintenant: Date): Promise<OffreVerifiee> {
  const selection = offre.products.slice(0, PRODUITS_PAR_OFFRE);
  let type: TypeOffre = "experience";
  let analyse: Awaited<ReturnType<Juge["analyser"]>> = { type, marque: null, produits: [] };
  if (offre.universe !== "Expériences") {
    analyse = await outils.juge.analyser(offre, selection);
    type = analyse.type;
  }

  const produits: ProduitVerifie[] = [];
  for (const produit of selection) {
    const a = analyse.produits.find((p) => p.id === produit.id);
    if ((type !== "marque" && type !== "producteur") || !a) {
      produits.push(produitBlanc(produit, type === "marque" || type === "producteur" ? "non_comparable" : type));
      continue;
    }
    {
      const { prix, barre } = prixDuProduit(produit);
      const resultats = await outils.source.chercher(a.requete);
      const vus = new Set<string>();
      const retenus = resultats
        .filter((r) => estRetenu(r.marchand, analyse.marque))
        .filter((r) => {
          // Une même annonce revient parfois plusieurs fois : on la garde une fois.
          const cle = `${r.marchand.toLowerCase()}|${r.titre.toLowerCase()}|${r.prix}`;
          if (vus.has(cle)) return false;
          vus.add(cle);
          return true;
        })
        .slice(0, RESULTATS_JUGES);
      const jugements = await outils.juge.juger(a.description, retenus);
      const preuves: Preuve[] = [];
      for (const j of jugements) {
        if (j.correspondance === "autre") continue;
        const r = retenus[j.index];
        const suspect = j.correspondance === "meme" && prix !== null && r.prix < prix * PRIX_SUSPECT;
        preuves.push({
          ...r,
          officiel: statutMarchand(r.marchand) !== "suisse",
          correspondance: suspect ? "proche" : j.correspondance,
          raison: suspect ? `Prix très inférieur à celui de QoQa : à vérifier. ${j.raison}` : j.raison,
        });
      }
      preuves.sort((x, y) => x.prix - y.prix);
      produits.push({
        id: produit.id,
        nom: produit.name ?? offre.name,
        prixQoqa: prix,
        prixBarreQoqa: barre,
        requete: a.requete,
        bonus: a.bonus,
        preuves,
        ecartes: resultats.length - preuves.length,
        verdict: verdictProduit(type, prix, preuves, a.bonus),
      });
    }
  }

  return {
    id: offre.id,
    titre: offre.name,
    univers: offre.universe,
    lien: offre.url,
    prixMin: offre.price_range_min,
    prixMax: offre.price_range_max,
    debut: offre.started_at,
    fin: offre.ends_at,
    type,
    produits,
    produitsNonVerifies: Math.max(0, offre.products.length - selection.length),
    verdict: verdictOffre(produits.map((p) => p.verdict)),
    releveLe: maintenant.toISOString(),
  };
}

export interface Collecte {
  offresEnCours(): Promise<OffreQoqa[]>;
  contenuOffre(id: string): Promise<ContenuOffreQoqa>;
}

export interface BilanPassage {
  enCours: string[];
  nouvelles: OffreVerifiee[];
  erreurs: { id: string; message: string }[];
}

/**
 * Vérifie les offres en cours qui ne l'ont pas encore été.
 * Une offre en erreur n'est pas enregistrée : elle sera reprise au passage suivant.
 * Une clé refusée arrête tout le passage.
 */
export async function lancerPassage(collecte: Collecte, outils: Outils, dejaVerifiees: Set<string>, maintenant: Date): Promise<BilanPassage> {
  const offres = await collecte.offresEnCours();
  const bilan: BilanPassage = { enCours: offres.map((o) => o.id), nouvelles: [], erreurs: [] };
  for (const offre of offres) {
    if (dejaVerifiees.has(offre.id)) continue;
    try {
      const contenu = await collecte.contenuOffre(offre.id);
      bilan.nouvelles.push(await verifierOffre(contenu, outils, maintenant));
    } catch (erreur) {
      if (erreur instanceof ErreurAcces) throw erreur;
      bilan.erreurs.push({ id: offre.id, message: (erreur as Error).message });
    }
  }
  return bilan;
}
