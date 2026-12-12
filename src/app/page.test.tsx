import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import Accueil from "./page";

afterEach(() => vi.unstubAllEnvs());

describe("page d'accueil", () => {
  it("affiche le nom du produit et la promesse", () => {
    vi.stubEnv("DEALOMETRE_DONNEES", "tests/donnees-vides");
    render(<Accueil />);
    expect(screen.getByRole("heading", { level: 1, name: "Dealomètre" })).toBeInTheDocument();
    expect(screen.getByText("Avant d'acheter, regarde le verdict.")).toBeInTheDocument();
  });

  it("dit que rien n'est publié tant qu'il n'y a pas de verdict", () => {
    vi.stubEnv("DEALOMETRE_DONNEES", "tests/donnees-vides");
    render(<Accueil />);
    expect(screen.getByText(/aucun verdict n'est encore publié/i)).toBeInTheDocument();
  });

  it("liste les offres en cours, triées par verdict, avec le lien vers QoQa", () => {
    vi.stubEnv("DEALOMETRE_DONNEES", "tests/donnees-exemple");
    render(<Accueil />);
    const titres = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(titres[0]).toBe("Exemple Casque X5 à réduction de bruit");
    expect(titres).not.toContain("Exemple offre terminée");
    expect(screen.getAllByRole("link", { name: "L'offre sur QoQa" })[0]).toHaveAttribute("href", "https://www.qoqa.ch/fr/offers/900001");
    // Deux lignes « pourquoi » par carte, à la place du bloc de prix.
    expect(screen.getByText(/QoQa 149.00 CHF contre 199.00 CHF chez digitec.ch et 2 autres vendeurs : 25 % moins cher sur QoQa/)).toBeInTheDocument();
    expect(screen.getByText(/contre 57.90 CHF chez/)).toBeInTheDocument(); // gants : produit rouge, offre rouge
    expect(screen.getByText(/Deux vendeurs au moins font aussi bien ou mieux que QoQa/)).toBeInTheDocument();
    expect(screen.queryByText(/QoQa : /)).not.toBeInTheDocument();
    expect(screen.getByText("Samedi midi et soir ; pas le dimanche")).toBeInTheDocument(); // repas : le week-end en clair
  });
});
