import Link from "next/link";
import { offresEnCours } from "@/site/donnees";
import { chf, dateHeure, ecart, fourchette, LIBELLE, LIBELLE_CONFIANCE, PASTILLE } from "@/site/format";

export default function Accueil() {
  const { majLe, offres } = offresEnCours();
  return (
    <main>
      <h1>Dealomètre</h1>
      <p className="promesse">Avant d&apos;acheter, regarde le verdict.</p>
      {offres.length === 0 ? (
        <p>Aucun verdict n&apos;est encore publié.</p>
      ) : (
        <>
          <p className="discret">
            {offres.length} offres QoQa en cours, relevées le {dateHeure(majLe)}.
          </p>
          <ul className="offres">
            {offres.map((o) => {
              // Le prix affiché vient d'un produit qui a la même couleur que l'offre, pour ne pas se contredire.
              const principal = o.produits.find((p) => p.verdict.couleur === o.verdict.couleur && p.verdict.reference !== null);
              return (
                <li key={o.id} className={`carte ${o.verdict.couleur}`}>
                  <p className="verdict">
                    <span aria-hidden="true">{PASTILLE[o.verdict.couleur]}</span> {LIBELLE[o.verdict.couleur]}
                    {o.verdict.confiance && <span className="discret"> · {LIBELLE_CONFIANCE[o.verdict.confiance]}</span>}
                  </p>
                  <h2>
                    <Link href={`/offres/${o.id}`}>{o.titre}</Link>
                  </h2>
                  <p>
                    QoQa : {fourchette(o.prixMin, o.prixMax)}
                    {principal && principal.verdict.couleur !== "blanc" && (
                      <>
                        <br />
                        Ailleurs dès {chf(principal.verdict.reference)} ({ecart(principal.verdict.ecart)})
                      </>
                    )}
                  </p>
                  {o.weekend && (
                    <p className="weekend">
                      <strong>Week-end, d&apos;après le bon :</strong> {o.weekend}
                    </p>
                  )}
                  <p className="liens">
                    <Link href={`/offres/${o.id}`}>Voir les preuves</Link>
                    <a href={o.lien} rel="noopener">
                      L&apos;offre sur QoQa
                    </a>
                  </p>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <footer>
        Verdicts indicatifs, calculés à partir des prix relevés à la date indiquée. Les prix changent : vérifie avant
        d&apos;acheter.
      </footer>
    </main>
  );
}
