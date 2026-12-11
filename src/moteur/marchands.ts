// Quels marchands comptent pour le prix de référence (D-007).
// Règle : on garde seulement les marchands suisses reconnus ; occasions, petites annonces
// et marchands étrangers sont écartés. Dans le doute, on écarte (garde-fou 2).

const OCCASIONS = ["stockx", "vestiaire", "ricardo", "tutti", "anibis", "ebay", "facebook", "marketplace", "vinted", "willhaben", "kleinanzeigen", "resell", "resale", "reseller", "occasion", "occasions", "second hand", "secondhand", "seconde main", "gebraucht", "brocki"];

const ETRANGERS = ["farfetch", "amazon", "onbuy", "made-in-china", "aliexpress", "temu", "reichelt", "cdiscount", "fnac", "idealo", "wish", "alibaba", "yoho", "big apple buddy"];

const SUISSES = [
  "digitec", "galaxus", "brack", "mediamarkt", "media markt", "interdiscount", "fust", "microspot", "melectronics",
  "manor", "coop", "migros", "do it + garden", "doit+garden", "jumbo", "hornbach", "ochsner", "sportx", "sport x",
  "swisscom", "sunrise", "salt", "mobilezone", "steg", "foletti", "nettoshop", "conforama", "globus", "jelmoli",
  "flaschenpost", "mövenpick", "movenpick", "gerstl", "denner", "zalando.ch", "pkz", "transa", "bächli", "bachli",
  "sportxx", "dosenbach", "landi", "qualipet", "pistor", "ackermann", "alltron", "techmania", "otto's",
];

export type Statut = "suisse" | "occasion" | "etranger" | "inconnu";

function normaliser(nom: string): string {
  return nom.toLowerCase().normalize("NFC").trim();
}

/** Le nom contient-il ce mot entier ? (« salt » ne doit pas trouver « Basalt ».) */
function contient(nom: string, mot: string): boolean {
  const echappe = mot.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^\\p{L}])${echappe}($|[^\\p{L}])`, "u").test(nom);
}

export function statutMarchand(nom: string): Statut {
  const n = normaliser(nom);
  if (OCCASIONS.some((m) => contient(n, m))) return "occasion";
  if (ETRANGERS.some((m) => contient(n, m))) return "etranger";
  if (SUISSES.some((m) => contient(n, m))) return "suisse";
  if (/(^|\s|\.)ch$/.test(n) || /\b(suisse|schweiz|svizzera|switzerland)\b/.test(n)) return "suisse";
  return "inconnu";
}

/**
 * Le marchand compte-t-il pour le prix de référence ?
 * Un marchand suisse reconnu, ou la boutique officielle de la marque (son prix public suisse, D-007).
 */
export function estRetenu(nom: string, marque: string | null = null): boolean {
  const statut = statutMarchand(nom);
  if (statut === "suisse") return true;
  if (statut !== "inconnu" || !marque) return false;
  const n = normaliser(nom).replace(/\b(official|store|shop|online|boutique|officiel(le)?)\b/g, "").trim();
  return n === normaliser(marque);
}

/** Enseignes d'une même société : elles comptent pour un seul marchand dans la confiance. */
const GROUPES: Record<string, string[]> = {
  "digitec galaxus": ["digitec", "galaxus"],
  coop: ["coop", "interdiscount", "microspot", "fust", "jumbo", "nettoshop"],
  migros: ["migros", "melectronics", "do it + garden", "doit+garden", "sportxx", "sport x", "sportx"],
};

/** Société derrière une enseigne ; le nom lui-même pour une enseigne indépendante. */
export function societe(nom: string): string {
  const n = normaliser(nom);
  for (const [groupe, enseignes] of Object.entries(GROUPES)) {
    if (enseignes.some((e) => contient(n, e))) return groupe;
  }
  return n;
}
