import { describe, expect, it } from "vitest";
import { SAVOIRS } from "../worldgen/savoirs";
import { zEtudes } from "./etudesEtat";
import { abandonner, commencer, enseignantsDe, lApprennent, nouvellesEtudes, paroleDuSavoir, passerLesLecons, primeDuSavoir, prixDeLaLecon, saitLire, savoirsNommes, type QuiApprend } from "./etudes";

const PERSONNE: QuiApprend = { recu: new Set(), desNotres: false, duTemple: false };
const forge = { quoi: { genre: "savoir", savoir: "fine_metal", garde: true }, par: "guild", cityId: "v", jours: 50, prixCp: 100 } as const;

describe("qui enseigne un savoir (V4-345)", () => {
  it("la guilde aux siens, le temple aux siens, un peuple aux siens, l'État à personne ; un métier et les voisins à chacun", () => {
    const refus = (keeper: Parameters<typeof enseignantsDe>[0]["keeper"], qui = PERSONNE) => enseignantsDe({ keeper, ecole: false }, "fine_metal", qui).map((e) => [e.par, e.refus]);
    expect(refus("guild_secret")).toEqual([["guild", "guild"]]);
    expect(refus("guild_secret", { ...PERSONNE, recu: new Set(["workshops"]) })).toEqual([["guild", null]]);
    expect(refus("clergy")).toEqual([["temple", "temple"]]);
    expect(refus("clergy", { ...PERSONNE, duTemple: true })).toEqual([["temple", null]]);
    expect(refus("people")).toEqual([["people", "people"]]);
    expect(refus("people", { ...PERSONNE, desNotres: true })).toEqual([["people", null]]);
    expect(refus("state", { recu: new Set(["workshops"]), desNotres: true, duTemple: true })).toEqual([]);
    expect(refus("trade")).toEqual([["master", null]]);
    expect(refus("everyone")).toEqual([["neighbours", null]]);
  });
  it("l'école enseigne à qui n'est pas des leurs, sauf ce qui est gardé, et coûte plus cher", () => {
    expect(enseignantsDe({ keeper: "clergy", ecole: true }, "medicine", PERSONNE).at(-1)).toEqual({ par: "school", refus: null });
    expect(enseignantsDe({ keeper: "guild_secret", ecole: true }, "fine_metal", PERSONNE)).toHaveLength(1);
    expect(prixDeLaLecon("school", 100)).toBeGreaterThan(prixDeLaLecon("master", 100));
    expect(prixDeLaLecon("neighbours", 100)).toBe(0);
  });
});

describe("la leçon, jour après jour (V4-345)", () => {
  const e = commencer(nouvellesEtudes(10), forge);
  it("avance d'une journée par nuit passée dans la ville, tant qu'on la paie", () => {
    const r = passerLesLecons(e, { jour: 13, cityId: "v", pris: false, bourseCp: 250 });
    expect(r).toMatchObject({ payeCp: 200, suite: { quoi: "avance", jours: 2, reste: 48 } });
    expect(passerLesLecons(e, { jour: 13, cityId: "v", pris: false, bourseCp: 99 })).toMatchObject({ payeCp: 0, suite: { quoi: "bourse" } });
  });
  it("ailleurs, ou les journées dues à d'autres : rien n'avance, rien n'est perdu, et les nuits ne se rattrapent pas", () => {
    for (const p of [{ cityId: "x", pris: false }, { cityId: "v", pris: true }]) {
      const r = passerLesLecons(e, { jour: 20, bourseCp: 10_000, ...p });
      expect(r).toMatchObject({ payeCp: 0, suite: null, etudes: { jour: 20, lecon: { faits: 0 } } });
    }
  });
  it("au bout, on tient le savoir et la maîtrise de l'outil, une seule fois ; l'état se relit", () => {
    const r = passerLesLecons(e, { jour: 200, cityId: "v", pris: false, bourseCp: 1_000_000 });
    expect(r).toMatchObject({ payeCp: 5_000, suite: { quoi: "appris", outil: "smiths-tools" }, etudes: { savoirs: [{ savoir: "fine_metal", garde: true, cityId: "v" }], outils: ["smiths-tools"] } });
    expect(r.etudes.lecon).toBeUndefined();
    expect(zEtudes.parse(JSON.parse(JSON.stringify(r.etudes)))).toEqual(r.etudes);
    const encore = passerLesLecons(commencer(r.etudes, forge), { jour: 400, cityId: "v", pris: false, bourseCp: 1_000_000 });
    expect(encore.etudes.savoirs).toHaveLength(1);
    expect(encore.etudes.outils).toHaveLength(1);
  });
  it("une langue s'apprend de même, et l'on lit ensuite ce qu'elle écrit ; laisser là ses leçons les perd", () => {
    const langue = { key: "c-1", name: "Skips" };
    const r = passerLesLecons(commencer(nouvellesEtudes(0), { quoi: { genre: "langue", langue }, par: "master", cityId: "v", jours: 50, prixCp: 0 }), { jour: 50, cityId: "v", pris: false, bourseCp: 0 });
    const lit = (p: Partial<Parameters<typeof saitLire>[2]> = {}, x: Parameters<typeof saitLire>[0] = undefined) => saitLire(x, langue, { peupleDIci: null, comprendTout: false, ...p });
    expect(lit({}, r.etudes)).toBe(true);
    expect(lit()).toBe(false);
    expect(lit({ peupleDIci: "c-1" })).toBe(true);
    expect(lit({ comprendTout: true })).toBe(true);
    expect(abandonner(e).lecon).toBeUndefined();
  });
});

describe("porter un savoir (V4-345)", () => {
  it("un savoir gardé vaut le double, et ceux qui le gardaient l'apprennent souvent", () => {
    expect(primeDuSavoir(10, true)).toBe(2 * primeDuSavoir(10, false));
    expect(lApprennent(false, 0)).toBe(false);
    expect([lApprennent(true, 59), lApprennent(true, 60)]).toEqual([true, false]);
  });
});

describe("ce que dit la personne qui joue (V4-345)", () => {
  it("des phrases du jeu ordinaire ne disent rien d'un savoir", () => {
    for (const t of ["Je lis le panneau.", "J'ouvre la porte.", "J'apprends que la route est coupée.", "Je laisse le livre sur la table.", "Je quitte la ville.", "Je remets l'épée au forgeron.", "Je parle au maître."]) expect(paroleDuSavoir(t), t).toBeNull();
  });
  it("les demandes se reconnaissent, dites autrement que sur la carte", () => {
    expect(paroleDuSavoir("Qui peut m'apprendre un métier ici ?")).toBe("demande");
    expect(paroleDuSavoir("Je voudrais apprendre la médecine")).toBe("apprendre");
    expect(paroleDuSavoir("Je confie le livre aux maîtres de la guilde")).toBe("remettre");
    for (const t of ["Je paie un scribe", "Je fais lire mon livre ancien par un scribe", "Je demande à un scribe de me lire mon livre"]) expect(paroleDuSavoir(t), t).toBe("scribe");
    expect(paroleDuSavoir("Je vends mon livre à un scribe")).toBe("vendre");
    expect(paroleDuSavoir("J’abandonne mon apprentissage")).toBe("arreter");
    expect(savoirsNommes("l'art des routes")).toEqual(["road_building"]);
    expect(SAVOIRS).toHaveLength(16);
  });
});
