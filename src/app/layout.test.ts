import { describe, expect, it } from "vitest";
import { metadata } from "./layout";

// Garde-fou 6 : rien ne sort en public sans l'accord de Sam.
describe("métadonnées du site", () => {
  it("demande aux moteurs de recherche de ne pas référencer les pages", () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });
});
