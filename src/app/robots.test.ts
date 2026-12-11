import { describe, expect, it } from "vitest";
import robots from "./robots";

// Garde-fou 6 : rien ne sort en public sans l'accord de Sam.
describe("robots", () => {
  it("ferme tout le site aux moteurs de recherche tant que Sam n'a pas validé la mise en ligne", () => {
    expect(robots().rules).toEqual({ userAgent: "*", disallow: "/" });
  });
});
