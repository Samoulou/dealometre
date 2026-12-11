// Lecture polie d'une page de vendeur (D-006, D-011) : robots.txt respecté, une page à la fois,
// une pause entre deux, aucune reprise après un refus (garde-fou 5). Une page illisible rend null.
import { spawn } from "node:child_process";
import { attendre, USER_AGENT, type Fetch } from "./http.ts";

export interface Lien {
  url: string;
  texte: string;
}

export interface Page {
  url: string;
  texte: string;
  liens: Lien[];
}

export interface Lecteur {
  lire(url: string): Promise<Page | null>;
}

/** Texte gardé au plus par page : assez pour une carte ou une fiche produit. */
export const TEXTE_MAX = 15000;
const TAILLE_MAX = 4_000_000;

const ENTITES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", ndash: "–", mdash: "—", hellip: "…", laquo: "«", raquo: "»", euro: "€", eacute: "é", egrave: "è", agrave: "à", ccedil: "ç", ecirc: "ê", ocirc: "ô", uuml: "ü", ouml: "ö", auml: "ä" };

export function decoderEntites(texte: string): string {
  return texte.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (tout, code: string) => {
    if (code[0] === "#") {
      const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : tout;
    }
    return ENTITES[code.toLowerCase()] ?? tout;
  });
}

/** Le texte lisible d'une page HTML, une ligne par bloc. */
export function texteHtml(html: string): string {
  const sansCode = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|template|iframe)\b[\s\S]*?<\/\1>/gi, " ");
  const texte = decoderEntites(sansCode.replace(/<br\s*\/?>|<\/(p|div|li|h[1-6]|tr|td|th|section|article|dt|dd|span|a)>/gi, "\n").replace(/<[^>]+>/g, " "));
  return texte
    .split("\n")
    .map((l) => l.replace(/[ \t ]+/g, " ").trim())
    .filter((l) => l !== "")
    .join("\n")
    .slice(0, TEXTE_MAX);
}

/** Les liens d'une page, en adresses absolues, sans ancre ni doublon. */
export function liensHtml(html: string, base: string): Lien[] {
  const liens: Lien[] = [];
  const vus = new Set<string>();
  for (const m of html.matchAll(/<a\b[^>]*?href\s*=\s*["']([^"'#][^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    let url: URL;
    try {
      url = new URL(decoderEntites(m[1]), base);
    } catch {
      continue;
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") continue;
    url.hash = "";
    if (vus.has(url.href)) continue;
    vus.add(url.href);
    liens.push({ url: url.href, texte: decoderEntites(m[2].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim().slice(0, 100) });
  }
  return liens;
}

interface Regle {
  autorise: boolean;
  motif: RegExp;
  longueur: number;
}

/** Les règles de robots.txt qui s'appliquent à Dealomètre (son propre groupe, sinon « * »). */
export function reglesRobots(robots: string): Regle[] {
  const groupes: { agents: string[]; regles: Regle[] }[] = [];
  let courant: { agents: string[]; regles: Regle[] } | null = null;
  let dernierEtaitAgent = false;
  for (const brute of robots.split(/\r?\n/)) {
    const ligne = brute.replace(/#.*/, "").trim();
    const m = /^([a-z-]+)\s*:\s*(.*)$/i.exec(ligne);
    if (!m) continue;
    const cle = m[1].toLowerCase();
    const valeur = m[2].trim();
    if (cle === "user-agent") {
      if (!dernierEtaitAgent || !courant) {
        courant = { agents: [], regles: [] };
        groupes.push(courant);
      }
      courant.agents.push(valeur.toLowerCase());
      dernierEtaitAgent = true;
      continue;
    }
    dernierEtaitAgent = false;
    if (!courant || (cle !== "allow" && cle !== "disallow")) continue;
    if (valeur === "") continue;
    const motif = new RegExp(
      `^${valeur
        .split("")
        .map((c) => (c === "*" ? ".*" : c === "$" ? "$" : c.replace(/[.+?^{}()|[\]\\]/g, "\\$&")))
        .join("")}`,
    );
    courant.regles.push({ autorise: cle === "allow", motif, longueur: valeur.length });
  }
  const nous = groupes.find((g) => g.agents.some((a) => a !== "*" && a !== "" && "dealometre".includes(a)));
  return (nous ?? groupes.find((g) => g.agents.includes("*")))?.regles ?? [];
}

/** Le chemin est-il permis ? La règle la plus longue l'emporte ; à égalité, Allow. */
export function permis(regles: Regle[], chemin: string): boolean {
  let meilleure: Regle | null = null;
  for (const r of regles) {
    if (!r.motif.test(chemin)) continue;
    if (!meilleure || r.longueur > meilleure.longueur || (r.longueur === meilleure.longueur && r.autorise)) meilleure = r;
  }
  return meilleure ? meilleure.autorise : true;
}

/** Texte d'un PDF par pdftotext (poppler) ; null s'il n'est pas installé ou si le PDF est illisible. */
export function pdfEnTexte(contenu: Uint8Array): Promise<string | null> {
  return new Promise((resoudre) => {
    let sortie = "";
    let fini = false;
    const finir = (v: string | null) => {
      if (!fini) {
        fini = true;
        resoudre(v);
      }
    };
    try {
      const p = spawn("pdftotext", ["-q", "-enc", "UTF-8", "-", "-"]);
      p.on("error", () => finir(null));
      p.stdout.setEncoding("utf8");
      p.stdout.on("data", (d: string) => (sortie += d));
      p.on("close", (code) => finir(code === 0 ? sortie : null));
      p.stdin.on("error", () => finir(null));
      p.stdin.end(Buffer.from(contenu));
    } catch {
      finir(null);
    }
  });
}

export interface OptionsLecteur {
  fetch?: Fetch;
  dormir?: (ms: number) => Promise<void>;
  /** Pause avant chaque requête, en millisecondes (1 s par défaut). */
  pause?: number;
  pdf?: (contenu: Uint8Array) => Promise<string | null>;
}

export function lecteurPoli(options: OptionsLecteur = {}): Lecteur & { pagesLues: () => number } {
  const f = options.fetch ?? fetch;
  const dormir = options.dormir ?? attendre;
  const pause = options.pause ?? 1000;
  const lirePdf = options.pdf ?? pdfEnTexte;
  const robots = new Map<string, Regle[]>();
  const cache = new Map<string, Page | null>();
  let lues = 0;

  async function telecharger(url: string): Promise<Response | null> {
    await dormir(pause);
    try {
      const r = await f(url, { headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/pdf;q=0.9,*/*;q=0.5" }, redirect: "follow", signal: AbortSignal.timeout(15000) });
      return r;
    } catch {
      return null;
    }
  }

  async function reglesDe(origine: string): Promise<Regle[]> {
    const connues = robots.get(origine);
    if (connues) return connues;
    const r = await telecharger(`${origine}/robots.txt`);
    // Pas de robots.txt (404) : tout est permis. Un refus ou une panne : on s'abstient (garde-fou 5).
    let regles: Regle[];
    if (r?.ok) regles = reglesRobots(await r.text());
    else if (r && r.status >= 400 && r.status < 500 && r.status !== 401 && r.status !== 403 && r.status !== 429) regles = [];
    else regles = [{ autorise: false, motif: /^/, longueur: 0 }];
    robots.set(origine, regles);
    return regles;
  }

  return {
    pagesLues: () => lues,
    async lire(adresse) {
      let url: URL;
      try {
        url = new URL(adresse);
      } catch {
        return null;
      }
      url.hash = "";
      if (cache.has(url.href)) return cache.get(url.href) ?? null;
      let page: Page | null = null;
      if (permis(await reglesDe(url.origin), url.pathname + url.search)) {
        const r = await telecharger(url.href);
        lues++;
        // Redirigé vers un autre site : son robots.txt compte aussi.
        let ailleursInterdit = false;
        if (r?.url) {
          try {
            const fin = new URL(r.url);
            if (fin.origin !== url.origin) ailleursInterdit = !permis(await reglesDe(fin.origin), fin.pathname + fin.search);
          } catch {
            ailleursInterdit = true;
          }
        }
        if (r?.ok && !ailleursInterdit) {
          const type = r.headers.get("content-type") ?? "";
          const taille = Number(r.headers.get("content-length") ?? "0");
          if (taille <= TAILLE_MAX) {
            if (/pdf/i.test(type) || /\.pdf$/i.test(url.pathname)) {
              const texte = await lirePdf(new Uint8Array(await r.arrayBuffer()));
              if (texte) page = { url: r.url || url.href, texte: texte.replace(/\n{3,}/g, "\n\n").slice(0, TEXTE_MAX), liens: [] };
            } else if (/html|text\/plain/i.test(type) || type === "") {
              const html = (await r.text()).slice(0, TAILLE_MAX);
              page = { url: r.url || url.href, texte: texteHtml(html), liens: liensHtml(html, r.url || url.href) };
            }
          }
        }
      }
      cache.set(url.href, page);
      return page;
    },
  };
}
