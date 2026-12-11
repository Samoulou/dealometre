// L'IA du moteur (OpenRouter, D-004 et D-008) : comprendre l'offre et juger « même produit ».
// Le verdict lui-même reste un calcul sans IA (verdict.ts).
import { lireJson, type OptionsHttp } from "./http.ts";
import type { ContenuOffreQoqa, Correspondance, ProduitQoqa, ResultatPrix, TypeOffre } from "./types.ts";

export const MODELE_PAR_DEFAUT = "anthropic/claude-haiku-5.5";

export interface AnalyseOffre {
  type: TypeOffre;
  /** La marque de l'offre, pour reconnaître sa boutique officielle. */
  marque: string | null;
  produits: { id: string; requete: string; description: string; bonus: string | null }[];
}

export interface Jugement {
  index: number;
  correspondance: Correspondance;
  raison: string;
}

export interface Juge {
  analyser(offre: ContenuOffreQoqa, produits: ProduitQoqa[]): Promise<AnalyseOffre>;
  juger(description: string, resultats: ResultatPrix[]): Promise<Jugement[]>;
}

const TYPES: TypeOffre[] = ["marque", "producteur", "experience", "non_comparable"];
const CORRESPONDANCES: Correspondance[] = ["meme", "proche", "autre"];

/** Lit le JSON rendu par le modèle, même entouré de texte ou de ```. */
export function extraireJson(texte: string): unknown {
  const debut = texte.indexOf("{");
  const fin = texte.lastIndexOf("}");
  if (debut < 0 || fin < debut) throw new Error("Réponse de l'IA sans JSON");
  return JSON.parse(texte.slice(debut, fin + 1));
}

export function validerAnalyse(brut: unknown, produits: ProduitQoqa[]): AnalyseOffre {
  const objet = brut as { type?: unknown; marque?: unknown; produits?: unknown };
  const type = TYPES.includes(objet.type as TypeOffre) ? (objet.type as TypeOffre) : "non_comparable";
  const ids = new Set(produits.map((p) => p.id));
  const liste = Array.isArray(objet.produits) ? objet.produits : [];
  const resultat: AnalyseOffre["produits"] = [];
  for (const p of liste as { id?: unknown; requete?: unknown; description?: unknown; bonus?: unknown }[]) {
    if (typeof p?.id !== "string" || !ids.has(p.id)) continue;
    if (typeof p.requete !== "string" || p.requete.trim() === "") continue;
    const bonus = typeof p.bonus === "string" && p.bonus.trim() !== "" ? p.bonus.trim().slice(0, 150) : null;
    resultat.push({ id: p.id, requete: p.requete.trim().slice(0, 120), description: String(p.description ?? p.requete).slice(0, 300), bonus });
  }
  const marque = typeof objet.marque === "string" && objet.marque.trim() !== "" ? objet.marque.trim().slice(0, 60) : null;
  return { type, marque, produits: resultat };
}

export function validerJugements(brut: unknown, nombre: number): Jugement[] {
  const liste = (brut as { jugements?: unknown })?.jugements;
  const jugements: Jugement[] = [];
  const vus = new Set<number>();
  for (const j of (Array.isArray(liste) ? liste : []) as { index?: unknown; correspondance?: unknown; raison?: unknown }[]) {
    if (typeof j?.index !== "number" || j.index < 0 || j.index >= nombre || vus.has(j.index)) continue;
    const correspondance = CORRESPONDANCES.includes(j.correspondance as Correspondance) ? (j.correspondance as Correspondance) : "autre";
    vus.add(j.index);
    jugements.push({ index: j.index, correspondance, raison: String(j.raison ?? "").slice(0, 200) });
  }
  return jugements;
}

function resumeProduits(produits: ProduitQoqa[]): string {
  return produits
    .map((p) => {
      const variantes = p.variants.slice(0, 6).map((v) => `${v.name ?? "unique"} : ${v.price ?? "?"} CHF`).join(" ; ");
      const contenu = (p.content_markdown ?? "").slice(0, 800);
      return `- id ${p.id} : ${p.name ?? "(sans nom)"}${p.collection ? ` (${p.collection})` : ""}\n  Variantes : ${variantes}\n  ${contenu}`;
    })
    .join("\n");
}

export const CONSIGNE_ANALYSE = `Tu aides un service suisse qui vérifie si une offre du jour est une vraie bonne affaire.
On te donne une offre et ses produits. Réponds en JSON seulement :
{"type": "marque" | "producteur" | "experience" | "non_comparable",
 "marque": "<la marque, ou null>",
 "produits": [{"id": "<id du produit>", "requete": "<requête Google Shopping>", "description": "<produit exact>", "bonus": "<ce que QoQa ajoute en plus, ou null>"}]}
- marque : produit d'une marque vendu par d'autres marchands (électronique, sport, maison, vêtements, spiritueux, vin de grande diffusion).
- producteur : vin ou produit alimentaire vendu surtout par son producteur.
- experience : hôtel, séjour, restaurant, spa, activité, concert.
- non_comparable : bon de réduction, lot créé pour l'offre, produit introuvable ailleurs.
- requete : marque + nom du modèle, en 2 à 4 mots, comme un acheteur la taperait. Sans couleur, taille, matière ni type de produit, sauf s'ils font partie du nom du modèle (ex. « Leki Hevon Zero », « Birkenstock Boston », pas « Birkenstock Boston sabot cuir velours »). Une requête trop longue ne trouve plus le produit.
- description : marque, modèle, génération, contenance ou quantité, sans les accessoires offerts en plus.
- bonus : accessoires ou consommables que QoQa ajoute gratuitement au produit (ex. « 3 sacs et 10 flacons de nettoyant »), sinon null.
Pour une expérience ou un produit non comparable, renvoie "produits": [].`;

export const CONSIGNE_JUGEMENT = `Tu compares un produit à des résultats Google Shopping de marchands suisses.
Pour chaque résultat, dis si c'est :
- "meme" : même marque, même modèle, même génération, même contenance ou nombre d'unités. La couleur, la taille ou la largeur peuvent différer. Un titre moins précis que le produit (matière ou couleur non indiquée) qui nomme le même modèle compte comme "meme" : les marchands abrègent souvent leurs titres ;
- "proche" : le même modèle avec une petite différence qu'un acheteur accepterait à la place (génération voisine, autre écran ou verre, autre contenance ou lot) ;
- "autre" : autre type de produit (pantoufle au lieu de sabot, veste au lieu de gilet), autre matière annoncée (laine au lieu de cuir), édition spéciale ou professionnelle, accessoire, pièce détachée, ou doute.
Exemple : pour « Birkenstock Boston en cuir velours », « Birkenstock Boston Sabots » est "meme", « Boston laine » et « Boston LEOI slipper » sont "autre".
Dans le doute, choisis la catégorie la plus prudente. Réponds en JSON seulement :
{"jugements": [{"index": 0, "correspondance": "meme" | "proche" | "autre", "raison": "<une phrase>"}]}`;

export function jugeOpenRouter(cle: string, modele = MODELE_PAR_DEFAUT, options: OptionsHttp = {}): Juge {
  async function demander(consigne: string, contenu: string): Promise<unknown> {
    const reponse = await lireJson<{ choices: { message: { content: string } }[] }>(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        ...options,
        init: {
          method: "POST",
          headers: { Authorization: `Bearer ${cle}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            model: modele,
            temperature: 0,
            response_format: { type: "json_object" },
            messages: [
              { role: "system", content: consigne },
              { role: "user", content: contenu },
            ],
          }),
        },
      },
    );
    return extraireJson(reponse.choices[0]?.message?.content ?? "");
  }

  return {
    async analyser(offre, produits) {
      const contenu = `Offre : ${offre.name}\nUnivers : ${offre.universe ?? "?"} / ${offre.sub_universes.join(", ")}\n\nProduits :\n${resumeProduits(produits)}\n\nTexte de l'offre (extrait) :\n${offre.content_markdown.slice(0, 2500)}`;
      return validerAnalyse(await demander(CONSIGNE_ANALYSE, contenu), produits);
    },
    async juger(description, resultats) {
      if (resultats.length === 0) return [];
      const liste = resultats.map((r, i) => `${i}. ${r.titre} — ${r.marchand} — ${r.prix} CHF`).join("\n");
      return validerJugements(await demander(CONSIGNE_JUGEMENT, `Produit : ${description}\n\nRésultats :\n${liste}`), resultats.length);
    },
  };
}
