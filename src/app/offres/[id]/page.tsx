import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { idsOffres, offre } from "@/site/donnees";
import type { Preuve } from "@/moteur/types";
import { pourquoi } from "@/site/resume";
import { chf, dateHeure, ecart, fourchette, LIBELLE, LIBELLE_CONFIANCE, LIBELLE_CORRESPONDANCE, PASTILLE } from "@/site/format";

export const dynamicParams = false;

export function generateStaticParams() {
  return idsOffres().map((id) => ({ id }));
}

export async function generateMetadata(props: PageProps<"/offres/[id]">): Promise<Metadata> {
  const { id } = await props.params;
  const o = offre(id);
  return {
    title: o ? `${o.titre} : ${LIBELLE[o.verdict.couleur]} · Dealomètre` : "Dealomètre",
  };
}

export default async function Preuves(props: PageProps<"/offres/[id]">) {
  const { id } = await props.params;
  const o = offre(id);
  if (!o) notFound();
  const [ligne1, ligne2] = pourquoi(o);

  return (
    <main>
      <p>
        <Link href="/">← Toutes les offres</Link>
      </p>
      <p className={`verdict grand ${o.verdict.couleur}`}>
        <span aria-hidden="true">{PASTILLE[o.verdict.couleur]}</span> {LIBELLE[o.verdict.couleur]}
      </p>
      <h1 className="titre-offre">{o.titre}</h1>
      <p className="pourquoi">
        {ligne1}
        <br />
        <span className="discret">{ligne2}</span>
      </p>
      <p>
        Prix QoQa, livraison comprise : {fourchette(o.prixMin, o.prixMax)}
        <br />
        {o.verdict.confiance && <>{LIBELLE_CONFIANCE[o.verdict.confiance]} · </>}
        Relevé le {dateHeure(o.releveLe)}
      </p>
      {o.weekend && (
        <p className="weekend">
          <strong>Week-end, d&apos;après le bon :</strong> {o.weekend}
        </p>
      )}
      <p>
        <a href={o.lien} rel="noopener">
          Voir l&apos;offre sur QoQa
        </a>
      </p>

      <details className="detail">
        <summary>Le détail : prix relevés, vendeurs, réserves</summary>
        {o.verdict.reserves.length > 0 && (
          <ul className="reserves">
            {o.verdict.reserves.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        )}
        {o.produits.map((p) => (
          <section key={p.id} className={`produit ${p.verdict.couleur}`}>
            <h2>
              <span aria-hidden="true">{PASTILLE[p.verdict.couleur]}</span> {p.nom}
            </h2>
            <dl>
              <dt>Prix QoQa{p.variante ? ` (${p.variante.trim()})` : ""}</dt>
              <dd>{chf(p.prixQoqa)}</dd>
              {p.prixBarreQoqa !== null && (
                <>
                  <dt>Prix barré annoncé par QoQa</dt>
                  <dd>{chf(p.prixBarreQoqa)}</dd>
                </>
              )}
              <dt>Prix de référence</dt>
              <dd>{chf(p.verdict.reference)}</dd>
              <dt>Écart</dt>
              <dd>{ecart(p.verdict.ecart)}</dd>
              <dt>Verdict</dt>
              <dd>
                {LIBELLE[p.verdict.couleur]}
                {p.verdict.confiance && ` · ${LIBELLE_CONFIANCE[p.verdict.confiance]}`}
              </dd>
            </dl>
            <ul className="reserves">
              {p.verdict.reserves.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
            {p.composants &&
            (p.composants.length > 1 ||
              p.composants[0]?.quantite !== 1 ||
              p.composants.some((c) => c.preuves.some((x) => x.source && x.source !== "shopping"))) ? (
              p.composants.map((c, i) => (
                <div key={i} className="composant">
                  <h3>
                    {c.quantite} × {c.description}
                    {c.unite ? ` (prix par ${c.unite})` : ""}
                  </h3>
                  {c.preuves.length > 0 ? <TablePreuves preuves={c.preuves} /> : <p className="discret">Aucun prix sûr trouvé.</p>}
                </div>
              ))
            ) : (
              <>
                {p.preuves.length > 0 && <TablePreuves preuves={p.preuves} />}
                {p.requete && (
                  <p className="discret">
                    Recherche « {p.requete} » sur Google Shopping Suisse ; {p.ecartes} résultat(s) écarté(s) : occasion, marchand étranger
                    ou inconnu, autre produit.
                  </p>
                )}
              </>
            )}
          </section>
        ))}
        {o.produitsNonVerifies > 0 && (
          <p className="discret">{o.produitsNonVerifies} autre(s) produit(s) de l&apos;offre non vérifié(s).</p>
        )}
      </details>
      <footer>
        Verdict indicatif, calculé à partir des prix relevés à la date indiquée. Les prix changent : vérifie avant d&apos;acheter.
      </footer>
    </main>
  );
}

const LIBELLE_SOURCE: Record<NonNullable<Preuve["source"]>, string> = {
  shopping: "Google Shopping",
  web: "page du marchand",
  site: "site officiel",
  qoqa: "valeur indiquée par QoQa",
  hotel: "Google Hotels, à la date indiquée",
};

function TablePreuves({ preuves }: { preuves: Preuve[] }) {
  return (
    <table>
      <caption>Prix relevés</caption>
      <thead>
        <tr>
          <th scope="col">Vendeur</th>
          <th scope="col">Prix</th>
          <th scope="col">Produit</th>
        </tr>
      </thead>
      <tbody>
        {preuves.map((preuve, i) => (
          <tr key={i}>
            <td>{preuve.marchand}</td>
            <td>{chf(preuve.prix)}</td>
            <td>
              {preuve.lien ? (
                <a href={preuve.lien} rel="noopener nofollow">
                  {preuve.titre}
                </a>
              ) : (
                preuve.titre
              )}
              <br />
              <span className="discret">
                {LIBELLE_CORRESPONDANCE[preuve.correspondance]} · {LIBELLE_SOURCE[preuve.source ?? "shopping"]}
              </span>
              {preuve.citation && (
                <>
                  <br />
                  <q className="discret">{preuve.citation}</q>
                </>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
