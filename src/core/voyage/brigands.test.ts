import { describe, expect, it } from "vitest";
import { cuivreExige, ddPourLesFaireReculer, humeurDeLaBande, partExigee, premierGeste, reponseAuRacket } from "./brigands";

const neutre = null;
const coupeGorge = { stability: -60, grip: -60, legitimacy: 0, cohesion: 0, prosperity: -60, crime: 90, corruption: 0 };

describe("V3.2-234 — l'humeur d'une bande de brigands", () => {
  it("est la même à graine égale", () => {
    expect(humeurDeLaBande(42, neutre)).toEqual(humeurDeLaBande(42, neutre));
  });

  it("donne tantôt une attaque, tantôt un racket", () => {
    const gestes = new Set(Array.from({ length: 200 }, (_, k) => premierGeste(humeurDeLaBande(k, neutre))));
    expect(gestes).toEqual(new Set(["attaque", "racket"]));
  });

  it("un pays de crime et de misère rend les bandes plus cruelles et plus déterminées", () => {
    const moyenne = (r: typeof coupeGorge | null, cle: "cruaute" | "determination") => Array.from({ length: 300 }, (_, k) => humeurDeLaBande(k, r)[cle]).reduce((a, b) => a + b, 0) / 300;
    expect(moyenne(coupeGorge, "cruaute")).toBeGreaterThan(moyenne(neutre, "cruaute") + 10);
    expect(moyenne(coupeGorge, "determination")).toBeGreaterThan(moyenne(neutre, "determination") + 5);
  });

  it("la part exigée et le recul suivent l'humeur", () => {
    expect(partExigee({ cruaute: 10, determination: 20 })).toBe(0.25);
    expect(partExigee({ cruaute: 65, determination: 90 })).toBe(1);
    expect(cuivreExige({ cruaute: 50, determination: 50 }, 1000)).toBe(500);
    expect(ddPourLesFaireReculer({ cruaute: 40, determination: 30 })).toBe(13);
    expect(ddPourLesFaireReculer({ cruaute: 40, determination: 80 })).toBeNull();
  });
});

describe("la réponse écrite au racket", () => {
  it("lit payer, refuser, attaquer, ou rien", () => {
    expect(reponseAuRacket("Je leur donne ma bourse en grommelant")).toBe("payer");
    expect(reponseAuRacket("je paie")).toBe("payer");
    expect(reponseAuRacket("Non. Je force le passage.")).toBe("refuser");
    expect(reponseAuRacket("je reprends la route sans un mot")).toBe("refuser");
    expect(reponseAuRacket("je dégaine mon épée")).toBe("attaquer");
    expect(reponseAuRacket("je demande au chef d'où il vient")).toBeNull();
  });
});
