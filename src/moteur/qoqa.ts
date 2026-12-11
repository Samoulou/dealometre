// Collecte (E1) : l'API publique que QoQa ouvre aux agents (D-008), sans clé.
import { lireJson, type OptionsHttp } from "./http.ts";
import type { ContenuOffreQoqa, OffreQoqa } from "./types.ts";

export const API_QOQA = "https://api.qoqa.ch/v2/agents";

export async function offresEnCours(options: OptionsHttp = {}): Promise<OffreQoqa[]> {
  const reponse = await lireJson<{ offers: OffreQoqa[] }>(`${API_QOQA}/offers?locale=fr`, options);
  return reponse.offers.filter((o) => o.url_fr);
}

export async function contenuOffre(id: string, options: OptionsHttp = {}): Promise<ContenuOffreQoqa> {
  if (!/^\d+$/.test(id)) throw new Error(`Identifiant d'offre invalide : ${id}`);
  return lireJson<ContenuOffreQoqa>(`${API_QOQA}/offers/${id}?locale=fr`, { pause: 1000, ...options });
}
