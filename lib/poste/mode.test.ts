import { describe, expect, it } from "vitest";
import { modePoste, origineDesEmails, renvoiAuPortail, urlDuPortail } from "./mode";

describe("le mode poste (V4-4)", () => {
  it("absent par défaut, et seulement pour la valeur exacte 1", () => {
    expect(modePoste({})).toBe(false);
    expect(modePoste({ MODE_POSTE: "true" })).toBe(false);
    expect(modePoste({ MODE_POSTE: "1" })).toBe(true);
  });

  it("ignoré sur Vercel : le portail ne devient jamais un poste", () => {
    expect(modePoste({ MODE_POSTE: "1", VERCEL: "1" })).toBe(false);
  });

  it("l'adresse du portail : https, ou la machine elle-même ; sinon une erreur", () => {
    expect(urlDuPortail({ POSTE_PORTAIL_URL: "https://exemple.app/m/x" })).toBe("https://exemple.app");
    expect(urlDuPortail({ POSTE_PORTAIL_URL: "http://127.0.0.1:3100" })).toBe("http://127.0.0.1:3100");
    expect(() => urlDuPortail({ POSTE_PORTAIL_URL: "http://exemple.app" })).toThrow(/https/);
    expect(() => urlDuPortail({ POSTE_PORTAIL_URL: "http://localhost.exemple.app" })).toThrow(/https/);
    expect(() => urlDuPortail({})).toThrow(/POSTE_PORTAIL_URL/);
  });

  it("un email parti d'un poste mène au portail", () => {
    expect(origineDesEmails({ MODE_POSTE: "1", POSTE_PORTAIL_URL: "https://exemple.app" })).toBe("https://exemple.app");
  });

  it("les pages à jeton s'ouvrent sur le portail, le jeu reste sur le poste", () => {
    for (const chemin of ["/partage/abc", "/partage/abc/une-fiche", "/rejoindre/abc", "/rejoindre/abc/entrer", "/reinitialiser/abc", "/signup"]) expect(renvoiAuPortail("GET", chemin)).toBe("page");
    for (const chemin of ["/", "/login", "/m/faerun", "/m/faerun/apercu", "/api/compte/ia", "/m/partage/x"]) expect(renvoiAuPortail("GET", chemin)).toBeNull();
  });

  it("les gestes de compte se disent au portail, leurs voisins restent", () => {
    expect(renvoiAuPortail("POST", "/api/admin/view-as")).toBe("geste");
    expect(renvoiAuPortail("DELETE", "/api/admin/accounts/u1")).toBe("geste");
    expect(renvoiAuPortail("POST", "/api/campaigns/c1/members/u1/reset-password")).toBe("geste");
    expect(renvoiAuPortail("DELETE", "/api/campaigns/c1/members/u1")).toBeNull();
    expect(renvoiAuPortail("GET", "/api/admin/accounts")).toBeNull();
    expect(renvoiAuPortail("POST", "/api/admin/return-from-view-as")).toBeNull();
  });
});
