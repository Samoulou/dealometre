/** Lit un prix Google Shopping (« 1'600.47 CHF ») ; null s'il n'est pas en CHF ou illisible. */
export function lirePrixChf(texte: string | null | undefined): number | null {
  if (!texte) return null;
  if (!/CHF/i.test(texte)) return null;
  const nombre = texte.replace(/CHF/gi, "").replace(/['’\s ]/g, "").replace(/\.–$|\.-$/, "");
  if (!/^\d+(\.\d+)?$/.test(nombre)) return null;
  const valeur = Number(nombre);
  return Number.isFinite(valeur) && valeur > 0 ? valeur : null;
}
