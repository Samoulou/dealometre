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
    expect(screen.getByText(/Ailleurs dès 199.00 CHF/)).toBeInTheDocument();
    expect(screen.getByText(/Ailleurs dès 57.90 CHF/)).toBeInTheDocument(); // gants : produit rouge, offre rouge
    expect(screen.getByText("Samedi midi et soir ; pas le dimanche")).toBeInTheDocument(); // repas : le week-end en clair
  });
});
