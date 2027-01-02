import { describe, expect, it } from "vitest";
import { zPacteGarde, type PacteGarde } from "../schemas/pacte";
import type { CatalogueDeCompetences } from "./competences";
import { detteDue, DETTE_MAX, heuresALaSignature, LIEN_A_LA_SIGNATURE, pacteEnJeu, prixDuPret, puiser, puissanceDisparue, reclamer, reserveDuPacte, rompre, sceller, servir, serviceDu } from "./pacte";
import { heuresPour } from "./pratique";

/** V5-35 — le pacte : la puissance prête d'abord, et réclame ensuite. */
const VORATH: PacteGarde["power"] = { kind: "dragon", name: "Vorath", source: "power_rise:1120:12:dragon" };
const signe = (jour: number | null = 100, graine = 7): PacteGarde => {
  const r = sceller(undefined, VORATH, { niveau: 3, jour, graine });
  if (!r.ok) throw new Error(r.refus);
  return r.pacte;
};
const CATALOGUE = [{ key: "c-pacte", name: "Lien de Pacte", family: "lien", roles: ["pact"], magic: { kind: "pact", common: ["lueur"], natures: { fire: ["feu", "lueur"], cold: ["givre"], death: ["glas"] } } }] as unknown as CatalogueDeCompetences;

describe("signer un pacte", () => {
  it("la puissance prête tout de suite, et la dette court", () => {
    const p = signe();
    expect(p).toMatchObject({ points: reserveDuPacte(3), served: 0, debt: { weight: 1 } });
    expect(zPacteGarde.parse(p)).toEqual(p);
  });

  it("la dette se réclame toujours dans l'année, quelle que soit la graine", () => {
    for (let graine = 0; graine < 1_000; graine += 1) {
      const due = signe(100, graine * 7_919).debt!.due!;
      expect(due).toBeGreaterThan(100);
      expect(due).toBeLessThanOrEqual(100 + 365);
    }
    const p = signe();
    expect(detteDue(p, 101)).toBe(false);
    expect(detteDue(p, 100 + 365)).toBe(true);
  });

  it("à la table, le MJ choisit le jour", () => {
    expect(signe(null).debt!.due).toBeNull();
    expect(detteDue(signe(null), 9_999)).toBe(false);
  });

  it("un seul pacte à la fois, et jamais deux fois avec qui l'on a trahi", () => {
    expect(sceller(signe(), VORATH, { niveau: 3, jour: 1, graine: 1 })).toEqual({ ok: false, refus: "deja_lie" });
    expect(sceller(rompre(signe(), "refused"), VORATH, { niveau: 3, jour: 1, graine: 1 })).toEqual({ ok: false, refus: "trahie" });
    const autre = { ...VORATH, name: "Ysm", source: "power_rise:900:4:fiend", kind: "fiend" as const };
    const r = sceller(reclamer(rompre(signe(), "refused"), 42), autre, { niveau: 3, jour: 1, graine: 1 });
    expect(r).toMatchObject({ ok: true, pacte: { power: autre, betrayed: [VORATH.source] } });
  });

  it("signer ouvre le Lien ; changer de puissance en coûte la moitié", () => {
    expect(heuresALaSignature(0, undefined, VORATH.source)).toBe(heuresPour(LIEN_A_LA_SIGNATURE));
    expect(heuresALaSignature(heuresPour(8), rompre(signe(), "gone"), "autre")).toBe(heuresPour(8) / 2);
    expect(heuresALaSignature(heuresPour(8), rompre(signe(), "gone"), VORATH.source)).toBe(heuresPour(8));
  });
});

describe("la dette", () => {
  it("demander davantage remplit la réserve, l'alourdit et la rapproche", () => {
    const p = { ...signe(), points: 2 };
    const r = puiser(p, { niveau: 3, jour: 110, graine: 1 });
    expect(r).toMatchObject({ ok: true, pacte: { points: 12, debt: { weight: 2 } } });
    if (r.ok) expect(r.pacte.debt!.due!).toBeLessThan(p.debt!.due!);
  });

  it("se refuse pleine, réclamée ou trop lourde", () => {
    const o = { niveau: 3, jour: 110, graine: 1 };
    expect(puiser(signe(), o)).toEqual({ ok: false, refus: "pleine" });
    expect(puiser(reclamer({ ...signe(), points: 0 }, 42), o)).toEqual({ ok: false, refus: "reclamee" });
    expect(puiser({ ...signe(), points: 0, debt: { weight: DETTE_MAX, due: 200 } }, o)).toEqual({ ok: false, refus: "trop_lourde" });
    expect(puiser(undefined, o)).toEqual({ ok: false, refus: "sans_pacte" });
  });

  it("une dette réclamée ne se réclame pas deux fois", () => expect(detteDue(reclamer(signe(), 42), 9_999)).toBe(false));

  it("le service rendu acquitte, remplit la réserve et nourrit le Lien", () => {
    const { pacte, heures } = servir({ ...signe(), points: 0, debt: { weight: 3, due: 120, seed: 42 } }, 3);
    expect(pacte).toMatchObject({ points: 12, debt: null, served: 1 });
    expect(heures).toBe(120);
    expect(servir(pacte, 3)).toEqual({ pacte, heures: 0 });
  });

  it("plus elle est lourde, plus le service l'est", () => {
    expect(serviceDu(1, true)).toBe("message");
    expect(serviceDu(3, true)).toBe("mort");
    expect(serviceDu(3, false)).toBe("garde");
  });
});

describe("la fin d'un pacte", () => {
  it("refuser le rompt : plus un point, plus un sort, et une puissance trahie", () => {
    const fini = rompre(signe(), "refused", 110);
    expect(fini).toMatchObject({ points: 0, debt: { weight: 1, due: 110 }, ended: "refused", betrayed: [VORATH.source] });
    expect(pacteEnJeu(CATALOGUE, { propres: { "c-pacte": 5 }, pacte: fini, siens: [] })!.prets.size).toBe(0);
    // Elle vient réclamer tout de suite, et l'on ne signe pas ailleurs pour y échapper.
    expect(detteDue(fini, 110)).toBe(true);
    expect(sceller(fini, { ...VORATH, source: "autre" }, { niveau: 3, jour: 111, graine: 1 })).toEqual({ ok: false, refus: "dette_en_cours" });
  });

  it("une puissance disparue ferme le pacte, et sa dette avec", () => {
    const p = signe();
    expect(puissanceDisparue(p, new Set([VORATH.source]))).toBe(false);
    expect(puissanceDisparue(p, new Set())).toBe(true);
    expect(puissanceDisparue(p, new Set([VORATH.source]), new Set([VORATH.source]))).toBe(true);
    const fini = rompre(p, "gone");
    expect(fini).toMatchObject({ points: 0, debt: null, ended: "gone", betrayed: [] });
    expect(detteDue(fini, 9_999)).toBe(false);
  });

  it("à la table, une puissance nommée par le MJ ne disparaît que par lui", () => {
    const p = { ...signe(null), power: { ...VORATH, source: "table:vorath" } };
    expect(puissanceDisparue(p, new Set())).toBe(false);
  });
});

describe("les sorts prêtés", () => {
  it("suivent la nature de la puissance, sans ce que l'entité tient d'ailleurs", () => {
    const j = pacteEnJeu(CATALOGUE, { propres: { "c-pacte": 3 }, pacte: signe(), siens: ["givre"] })!;
    expect([...j.prets]).toEqual(["lueur", "feu"]);
    expect(j.max).toBe(12);
  });

  it("se paient sur le crédit, et ne se forcent pas", () => {
    expect(prixDuPret("c-pacte", 3, 1)).toMatchObject({ pret: "pacte", effort: { geste: "libre" }, skills: ["c-pacte"] });
    expect(prixDuPret("c-pacte", 3, 5).effort.geste).toBe("refus");
  });
});
