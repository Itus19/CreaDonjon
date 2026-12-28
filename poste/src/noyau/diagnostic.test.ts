import { describe, expect, it, vi } from "vitest";
import { verifierLaBase } from "./diagnostic";

const BASE = { url: "https://base.exemple", clePublique: "publique" };
const PORTAIL = "https://portail.exemple";
const TEMOINS = [{ table: "a", colonne: null, migration: "1" }, { table: "b", colonne: "x", migration: "2" }];
const rep = (status: number, corps: unknown = []) => ({ status, json: async () => corps });

describe("vérifier la base au démarrage (V4-5)", () => {
  it("prête quand chaque témoin répond, même par un refus d'accès", async () => {
    const appeler = vi.fn(async (u: string) => (u.includes("/a?") ? rep(200) : rep(401, { code: "42501" })));
    expect(await verifierLaBase(appeler, BASE, PORTAIL, TEMOINS)).toEqual({ etat: "prete", manquants: [] });
    expect(appeler).toHaveBeenCalledTimes(2);
  });

  it("plus ancienne quand un témoin manque, et dit lequel", async () => {
    const r = await verifierLaBase(async (u) => (u.includes("/b?") ? rep(400, { code: "42703" }) : rep(200)), BASE, PORTAIL, TEMOINS);
    expect(r).toEqual({ etat: "base-ancienne", manquants: [TEMOINS[1]] });
  });

  it("distingue Internet coupé d'une base muette", async () => {
    const coupe = async () => Promise.reject(new Error("réseau"));
    expect((await verifierLaBase(coupe, BASE, PORTAIL, TEMOINS)).etat).toBe("sans-internet");
    const baseMuette = async (u: string) => (u === PORTAIL ? rep(200) : rep(503));
    expect((await verifierLaBase(baseMuette, BASE, PORTAIL, TEMOINS)).etat).toBe("base-injoignable");
  });
});
