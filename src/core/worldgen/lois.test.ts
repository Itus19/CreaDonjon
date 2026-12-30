import { describe, expect, it } from "vitest";
import { POLITIQUES } from "../economie/politiques";
import { agit, cransPerdus, griefContre, griefsDe, SEUIL, seuilDe, tortDe, type MesuresDeContestation } from "./contestation";
import type { Groupe } from "./groupes";
import {
  cleDeLoi, denreesDuMetier, ECHELLES_DE_LOI, EFFETS_DE_L_IMPOT, EFFETS_DE_LA_SERVITUDE, EFFETS_DES_EDITS, EFFETS_DES_TRACES_LOIS, EFFETS_DU_VICE, effetsSur, type Loi,
} from "./lois";
import { CLES_DE_TRACES, TRACES, type TraceDef } from "./reponses";
import { FORMES_DE_SERVITUDE } from "./servitude";
import { VALEURS, type Valeur } from "./valeurs";

const valeurs = (v: Partial<Record<Valeur, number>> = {}) => VALEURS.map((c) => v[c] ?? 0);
const g = (genre: Groupe["genre"], cle: string, x: Partial<Groupe> = {}): Groupe => ({ genre, cle, part: 0.2, bourse: 0.3, rang: 0.4, organisation: 0.1, secret: false, ...x });
const SAUNIERS = g("trade", "saunier·ère", { organisation: 0.8 });
const TAXE_DU_SEL: Loi = { sorte: "edict", politique: "tax", famille: "salt" };
const REQUISITION: Loi = { sorte: "edict", politique: "requisition", famille: "salt" };
const M: MesuresDeContestation = { valeurs: valeurs(), legitimite: 0.5, zele: 0.3, declin: false, ouverture: false, exemple: false };

describe("la table des effets (§2.7)", () => {
  const TOUTES = [EFFETS_DES_EDITS, EFFETS_DES_TRACES_LOIS, EFFETS_DE_LA_SERVITUDE, EFFETS_DU_VICE, EFFETS_DE_L_IMPOT].flatMap((t) => Object.entries(t));

  it("aucune ligne sans source, et aucun effet hors de −2 à 2", () => {
    for (const [cle, lignes] of TOUTES)
      for (const l of lignes) {
        expect(l.source.trim().length, cle).toBeGreaterThan(0);
        expect(Number.isInteger(l.delta) && Math.abs(l.delta) <= 2, cle).toBe(true);
        // Un zéro ne s'écrit que pour une thèse contestée : il doit alors la nommer.
        if (l.delta === 0) expect(l.source, cle).not.toBe("maison");
      }
  });

  it("chaque loi du catalogue a sa ligne : les sept politiques, les traces qui sont des lois, les huit servitudes", () => {
    expect(Object.keys(EFFETS_DES_EDITS).sort()).toEqual([...POLITIQUES].sort());
    expect(Object.keys(EFFETS_DES_TRACES_LOIS).sort()).toEqual(CLES_DE_TRACES.filter((k) => (TRACES[k] as TraceDef).loi).sort());
    expect(Object.keys(EFFETS_DE_LA_SERVITUDE).sort()).toEqual([...FORMES_DE_SERVITUDE].sort());
  });

  it("une loi ne pèse que sur qui elle vise", () => {
    expect(effetsSur(TAXE_DU_SEL, SAUNIERS).purse).toBe(-1);
    expect(effetsSur(TAXE_DU_SEL, g("trade", "bûcheron·ne"))).toEqual({ purse: 0, safety: 0, rank: 0, liberty: 0 });
    expect(effetsSur({ sorte: "trace", trace: "persecution" }, g("people", "sud")).liberty).toBe(-2);
    expect(cransPerdus(effetsSur({ sorte: "trace", trace: "persecution" }, g("class", "owners")))).toBe(0);
  });

  it("un monopole enrichit la guilde et ruine les autres vendeurs", () => {
    const l: Loi = { sorte: "edict", politique: "monopoly", famille: "salt" };
    expect(effetsSur(l, g("institution", "merchant_guild"))).toMatchObject({ purse: 2, rank: 1 });
    expect(effetsSur(l, SAUNIERS).purse).toBe(-2);
    expect(effetsSur(l, g("class", "workers")).purse).toBe(-1);
  });

  it("les métiers de la carte vendent quelque chose ; un métier inconnu, rien", () => {
    for (const m of ["paysan·ne", "éleveur·euse", "pêcheur·euse", "mineur·euse", "forgeron·ne", "saunier·ère", "bûcheron·ne", "carrier·ère", "orfèvre", "artisan·e", "commerçant·e"]) expect(denreesDuMetier(m).length, m).toBeGreaterThan(0);
    expect(denreesDuMetier("dresseuse de griffons")).toEqual([]);
  });

  it("chaque loi a un nom unique", () => {
    expect([TAXE_DU_SEL, { sorte: "vice", commerce: "pits", statut: "banned" } as const, { sorte: "bondage", forme: "corvee" } as const].map(cleDeLoi)).toEqual(["edict:tax:salt", "vice:pits:banned", "bondage:corvee"]);
  });
});

describe("le grief et le seuil (§2.9)", () => {
  it("la même loi : contestée sous un pouvoir faible, subie sous un pouvoir tenu", () => {
    const faible = { ...M, legitimite: 0.25, zele: 0.2 };
    const tenu = { ...M, legitimite: 0.75, zele: 0.8 };
    expect(agit(griefContre(REQUISITION, SAUNIERS, faible)!)).toBe(true);
    expect(agit(griefContre(REQUISITION, SAUNIERS, tenu)!)).toBe(false);
  });

  it("qui n'y perd rien n'a pas de grief, même là où la loi heurte une valeur", () => {
    expect(griefContre({ sorte: "trace", trace: "persecution" }, g("class", "owners"), { ...M, valeurs: valeurs({ openness: 1 }), declin: true })).toBeNull();
  });

  it("une valeur heurtée et une prospérité qui baisse ajoutent chacune 0,2 au tort", () => {
    expect(tortDe(REQUISITION, SAUNIERS, M)).toBeCloseTo(0.75);
    expect(tortDe(TAXE_DU_SEL, SAUNIERS, { ...M, declin: true })).toBeCloseTo(0.45);
    expect(tortDe({ ...TAXE_DU_SEL, politique: "monopoly" }, SAUNIERS, { ...M, valeurs: valeurs({ commerce: 0.5 }) })).toBeCloseTo(0.7);
  });

  it("s'organiser, une ouverture et l'exemple d'une voisine abaissent le seuil, jamais sous zéro", () => {
    const seul = g("class", "workers", { organisation: 0 });
    expect(seuilDe(seul, M)).toBe(SEUIL);
    expect(seuilDe(SAUNIERS, M)).toBeCloseTo(0.06);
    expect(seuilDe(SAUNIERS, { ouverture: true, exemple: true })).toBe(0);
  });

  it("les gens sans attaches risquent plus volontiers, et seulement qui travaille (V4-330)", () => {
    const l: Loi = { sorte: "trace", trace: "entail" };
    const [libres, tenus] = [griefContre(l, g("class", "workers"), { ...M, sansAttaches: true })!, griefContre(l, g("class", "workers"), M)!];
    expect(libres.elan - tenus.elan).toBeCloseTo(0.05);
    expect(griefContre(REQUISITION, SAUNIERS, { ...M, sansAttaches: true })!.elan).toBe(griefContre(REQUISITION, SAUNIERS, M)!.elan);
  });

  it("une légitimité entière éteint tout grief", () => {
    for (const x of griefsDe([TAXE_DU_SEL, REQUISITION], [SAUNIERS, g("class", "workers")], { ...M, legitimite: 1 })) expect(agit(x)).toBe(false);
  });

  it("le grief le plus pressant vient d'abord", () => {
    const l = griefsDe([TAXE_DU_SEL, REQUISITION], [g("class", "workers"), SAUNIERS], M);
    expect(cleDeLoi(l[0]!.loi)).toBe("edict:requisition:salt");
    expect(l[0]!.groupe).toBe(SAUNIERS);
    for (const e of ECHELLES_DE_LOI) expect(effetsSur(l[0]!.loi, l[0]!.groupe)[e]).toBeLessThanOrEqual(0);
  });
});
