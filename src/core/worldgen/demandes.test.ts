import { describe, expect, it } from "vitest";
import { cleDeDemande, demandeDe, demandeDeLaCle, quiReclame, reponseALaDemande, voixQuiLAdmet, type SituationDesDemandes } from "./demandes";
import { direLaDemande, direLaLoi } from "./direLaContestation";
import type { Groupe } from "./groupes";
import { cleDeLoi, effetsSur, loiDeLaCle } from "./lois";
import { aVoix, regimeDeDepart } from "./regimeAxes";
import { VALEURS } from "./valeurs";

const g = (genre: Groupe["genre"], cle: string, x: Partial<Groupe> = {}): Groupe => ({ genre, cle, part: 0.2, bourse: 0.4, rang: 0.4, organisation: 0.5, secret: false, ...x });
const ROI = regimeDeDepart("orders", VALEURS.map((v) => (v === "freedom" ? -0.5 : 0)), 0);
const S: SituationDesDemandes = { regime: ROI, lois: [], cherte: false, pieuse: false, dure: true, editsPleins: false, tresor: 3 };
const cle = (x: Groupe, s = S, metiers = ["saunier·ère"]) => {
  const d = demandeDe(x, s, metiers);
  return d && cleDeDemande(d);
};

describe("les lois qu'on réclame (§2.7)", () => {
  it("chaque genre de groupe demande ce à quoi il tient", () => {
    expect(cle(g("institution", "craft_guilds"))).toBe("pose:edict:licensed:salt");
    expect(cle(g("institution", "merchant_guild"))).toBe("pose:edict:monopoly:salt");
    expect(cle(g("class", "workers"), { ...S, cherte: true })).toBe("pose:edict:price_cap:grain");
    expect(cle(g("class", "workers"))).toBe("voix");
    expect(cle(g("class", "clergy"), { ...S, pieuse: true })).toBe("pose:edict:ban:drink");
    expect(cle(g("class", "arms"))).toBe("pose:trace:standing_army");
    expect(cle(g("class", "owners"))).toBe("pose:trace:debt_bondage");
    expect(cle(g("class", "owners"), { ...S, dure: false })).toBe("voix");
    expect(cle(g("people", "c-2"))).toBe("pose:trace:charter");
  });

  it("on demande d'abord la fin de la taxe qui pèse sur soi, et jamais une loi qu'on a déjà", () => {
    const taxe = { sorte: "edict", politique: "tax", famille: "salt" } as const;
    expect(cle(g("trade", "saunier·ère"), { ...S, lois: [taxe] })).toBe("leve:edict:tax:salt");
    expect(cle(g("people", "c-2"), { ...S, lois: [{ sorte: "trace", trace: "charter" }] })).toBeNull();
    expect(cle(g("institution", "craft_guilds"), { ...S, editsPleins: true })).toBe("voix");
  });

  it("les lois de famille se réclament contre l'usage des maisons (V4-330)", () => {
    const sarranque = { ...S, dure: false, parente: { unions: "many_wives", inheritance: "eldest", exchange: "bridewealth" } } as const;
    expect(cle(g("class", "workers"), sarranque)).toBe("pose:trace:one_spouse");
    expect(cle(g("class", "workers"), { ...sarranque, lois: [{ sorte: "trace", trace: "one_spouse" }] })).toBe("pose:trace:equal_shares");
    expect(cle(g("class", "workers"), { ...sarranque, cherte: true })).toBe("pose:edict:price_cap:grain");
    expect(cle(g("class", "clergy"), { ...sarranque, pieuse: true })).toBe("pose:trace:one_spouse");
    expect(cle(g("class", "owners"), { ...sarranque, parente: { ...sarranque.parente, inheritance: "partition" } })).toBe("pose:trace:entail");
    expect(cle(g("institution", "school"), { ...sarranque, libre: true })).toBe("pose:trace:no_bride_price");
    expect(cle(g("institution", "school"), sarranque)).toBe("voix");
  });

  it("qui est tenu, caché ou mal organisé ne réclame rien", () => {
    expect(demandeDe(g("bonded", "bonded"), S, [])).toBeNull();
    expect(demandeDe(g("faith", "f", { secret: true }), S, [])).toBeNull();
    expect(quiReclame([g("class", "workers", { organisation: 0.1 })], S)).toBeNull();
    expect(quiReclame([g("class", "workers", { organisation: 0.1 }), g("class", "arms")], S)?.groupe.cle).toBe("arms");
  });

  it("le pouvoir donne à qui a voix et pèse, vend à qui paie quand le trésor est bas, refuse sinon", () => {
    const loi = demandeDe(g("class", "arms"), S, [])!;
    expect(reponseALaDemande(g("class", "arms"), loi, { ...S, regime: { ...ROI, voice: "arms" } })).toBe("given");
    expect(reponseALaDemande(g("class", "arms"), loi, S)).toBe("refused");
    expect(reponseALaDemande(g("class", "owners", { bourse: 0.8 }), loi, { ...S, tresor: 0 })).toBe("sold");
  });

  it("la voix s'ouvre au plus petit cercle qui admet le groupe", () => {
    for (const x of [g("class", "arms"), g("class", "workers"), g("house", "m"), g("class", "owners", { bourse: 0.8 })]) expect(aVoix(x, { ...ROI, voice: voixQuiLAdmet(x, ROI)! })).toBe(true);
    expect(voixQuiLAdmet(g("bonded", "bonded"), ROI)).toBeNull();
  });

  it("une demande gardée par sa clé se relit ; son refus est un tort, et se dit", () => {
    for (const c of ["voix", "pose:trace:charter", "leve:edict:tax:salt", "pose:edict:licensed:cloth"]) {
      expect(cleDeDemande(demandeDeLaCle(c)!)).toBe(c);
      const refus = loiDeLaCle(`refusal:${c}`)!;
      expect(cleDeLoi(refus)).toBe(`refusal:${c}`);
      expect(effetsSur(refus, g("class", "arms"))).toMatchObject({ rank: -1, liberty: -1 });
      expect(direLaLoi(refus)).toMatch(/^le refus d'accorder /);
      expect(direLaDemande(demandeDeLaCle(c)!)).not.toMatch(/[_:]/);
    }
    for (const c of ["", "pose:x", "leve:trace:charter"]) expect(demandeDeLaCle(c)).toBeNull();
  });
});
