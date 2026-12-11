import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import Accueil from "./page";

describe("page d'accueil du socle", () => {
  it("affiche le nom du produit", () => {
    render(<Accueil />);
    expect(screen.getByRole("heading", { level: 1, name: "Dealomètre" })).toBeInTheDocument();
  });

  it("affiche la promesse", () => {
    render(<Accueil />);
    expect(screen.getByText("Avant d'acheter, regarde le verdict.")).toBeInTheDocument();
  });

  it("dit que rien n'est encore publié", () => {
    render(<Accueil />);
    expect(screen.getByText(/aucun verdict n'est encore publié/i)).toBeInTheDocument();
  });
});
