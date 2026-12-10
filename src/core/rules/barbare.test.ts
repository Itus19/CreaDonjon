import { describe, expect, it } from "vitest";
import {
  bonusDechirant,
  entreEnRage,
  COUP_BRUTAL,
  COUP_BRUTAL_AMELIORE_13,
  COUP_BRUTAL_AMELIORE_17,
  coupBrutalALaTouche,
  coupBrutalAuMax,
  coupBrutalDansLaPhrase,
  coupBrutalPermis,
  coupsBrutauxConnus,
  ddRageImplacable,
  desDeFrenesie,
  FRENESIE,
  frenesieSApplique,
  lireMarqueDeCoupBrutal,
  marqueDeCoupBrutal,
  marquesDeCoupBrutalEteintes,
  opportuniteInterdite,
  prolongeLaRage,
  pvRageImplacable,
  rageImplacableTentee,
  rageInterrompue,
  rageTientApresLeTour,
  RAGE_IMPLACABLE,
  sauvegardeStupefiee,
  sensDuDangerJoue,
  temeriteDansLaPhrase,
  totalIndomptable,
  vitesseAuJarret,
} from "./barbare";

describe("la Rage de tour en tour", () => {
  it("tient le tour où elle est entrée, puis seulement si elle est prolongée", () => {
    expect(rageTientApresLeTour({ entreeCeTour: true, prolongeeCeTour: false, persistante: false })).toBe(true);
    expect(rageTientApresLeTour({ entreeCeTour: false, prolongeeCeTour: true, persistante: false })).toBe(true);
    expect(rageTientApresLeTour({ entreeCeTour: false, prolongeeCeTour: false, persistante: false })).toBe(false);
  });
  it("Rage persistante : tient sans rien faire", () => {
    expect(rageTientApresLeTour({ entreeCeTour: false, prolongeeCeTour: false, persistante: true })).toBe(true);
  });
  it("finit sous Neutralisé (et Étourdi), sauf persistante qui ne craint qu'Inconscient", () => {
    expect(rageInterrompue({ conditions: ["stunned"], persistante: false })).toBe(true);
    expect(rageInterrompue({ conditions: ["incapacitated"], persistante: true })).toBe(false);
    expect(rageInterrompue({ conditions: ["unconscious"], persistante: true })).toBe(true);
    expect(rageInterrompue({ conditions: ["prone"], persistante: false })).toBe(false);
    expect(rageInterrompue({ conditions: [], persistante: true, armureLourde: true })).toBe(true);
  });
  it("la phrase prolonge la Rage", () => {
    expect(prolongeLaRage("Je prolonge ma rage en hurlant")).toBe(true);
    expect(prolongeLaRage("je garde ma rage")).toBe(true);
    expect(prolongeLaRage("j'attaque l'ogre")).toBe(false);
  });
});

describe("Témérité", () => {
  it("se lit dans la phrase", () => {
    expect(temeriteDansLaPhrase("J'attaque sans retenue l'ogre")).toBe(true);
    expect(temeriteDansLaPhrase("je frappe avec témérité")).toBe(true);
    expect(temeriteDansLaPhrase("je frappe prudemment")).toBe(false);
  });
});

describe("Coup brutal", () => {
  const n9 = [COUP_BRUTAL];
  const n13 = [COUP_BRUTAL, COUP_BRUTAL_AMELIORE_13];
  const n17 = [...n13, COUP_BRUTAL_AMELIORE_17];
  it("connaît deux effets au 9, quatre au 13, deux à la fois et 2d10 au 17", () => {
    expect(coupsBrutauxConnus(n9)).toEqual(["forceful", "hamstring"]);
    expect(coupsBrutauxConnus(n13)).toHaveLength(4);
    expect(coupsBrutauxConnus([])).toEqual([]);
    expect(coupBrutalAuMax(n9)).toEqual({ effets: 1, des: 1 });
    expect(coupBrutalAuMax(n17)).toEqual({ effets: 2, des: 2 });
  });
  it("exige la Témérité, la Force, pas de désavantage, une fois par tour", () => {
    const base = { aptitudes: n9, temeraire: true, caracteristique: "str", desavantageAilleurs: false, dejaCeTour: false };
    expect(coupBrutalPermis(base)).toBeNull();
    expect(coupBrutalPermis({ ...base, temeraire: false })).toBe("sans_temerite");
    expect(coupBrutalPermis({ ...base, caracteristique: "dex" })).toBe("pas_la_force");
    expect(coupBrutalPermis({ ...base, desavantageAilleurs: true })).toBe("desavantage");
    expect(coupBrutalPermis({ ...base, dejaCeTour: true })).toBe("deja_fait");
    expect(coupBrutalPermis({ ...base, aptitudes: [] })).toBe("sans_aptitude");
  });
  it("la phrase choisit, dans l'ordre, au plus le nombre permis", () => {
    expect(coupBrutalDansLaPhrase("je le frappe pour le repousser", coupsBrutauxConnus(n9), 1)).toBeNull();
    expect(coupBrutalDansLaPhrase("coup brutal au jarret", coupsBrutauxConnus(n9), 1)).toEqual(["hamstring"]);
    expect(coupBrutalDansLaPhrase("un coup brutal", coupsBrutauxConnus(n9), 1)).toEqual(["forceful"]);
    expect(coupBrutalDansLaPhrase("coup brutal pour l'étourdir et le repousser", coupsBrutauxConnus(n17), 2)).toEqual(["staggering", "forceful"]);
    // Un effet pas encore connu ne compte pas.
    expect(coupBrutalDansLaPhrase("coup brutal pour l'étourdir", coupsBrutauxConnus(n9), 1)).toEqual(["forceful"]);
  });
  it("à la touche : dés, marques, poussée ; un ancien jarret est remplacé", () => {
    const ancien = marqueDeCoupBrutal("hamstring", "p-2", 1);
    const r = coupBrutalALaTouche({ coups: ["hamstring", "forceful"], aptitudes: n17, targetKey: "participant:o", sourceId: "p-1", round: 3, etatsDeLaCible: [ancien] });
    expect(r.des).toEqual({ count: 2, faces: 10 });
    expect(r.push).toEqual({ metres: 4.5, suivre: true });
    expect(r.effects).toEqual([
      { action: "remove_condition", who: "participant:o", key: ancien },
      { action: "apply_condition", who: "participant:o", key: "botte:hamstring:p-1:3" },
    ]);
  });
  it("les marques : vitesse, opportunité, sauvegarde, +5 d'un autre, fin au tour de la source", () => {
    const etats = [marqueDeCoupBrutal("hamstring", "p-1", 2), marqueDeCoupBrutal("stagger", "p-1", 2), marqueDeCoupBrutal("staggersave", "p-1", 2), marqueDeCoupBrutal("sunder", "p-1", 2)];
    expect(lireMarqueDeCoupBrutal(etats[0]!)).toEqual({ kind: "hamstring", source: "p-1", round: 2 });
    expect(vitesseAuJarret(9, etats)).toBe(4.5);
    expect(vitesseAuJarret(3, etats)).toBe(0);
    expect(opportuniteInterdite(etats)).toBe(true);
    expect(sauvegardeStupefiee(etats)).toBe(etats[2]);
    expect(bonusDechirant(etats, "p-1")).toEqual({ bonus: 0, marque: null });
    expect(bonusDechirant(etats, "allie")).toEqual({ bonus: 5, marque: etats[3] });
    expect(marquesDeCoupBrutalEteintes(etats, { startingSource: "p-1" })).toEqual([etats[0], etats[1], etats[3]]);
    expect(marquesDeCoupBrutalEteintes(etats, { startingSource: "x" })).toEqual([]);
  });
});

describe("Frénésie", () => {
  const base = { aptitudes: [FRENESIE], enRage: true, temeraire: true, caracteristique: "str", dejaCeTour: false };
  it("en Rage, téméraire, à la Force, une fois par tour", () => {
    expect(frenesieSApplique(base)).toBe(true);
    expect(frenesieSApplique({ ...base, enRage: false })).toBe(false);
    expect(frenesieSApplique({ ...base, temeraire: false })).toBe(false);
    expect(frenesieSApplique({ ...base, caracteristique: "dex" })).toBe(false);
    expect(frenesieSApplique({ ...base, dejaCeTour: true })).toBe(false);
  });
  it("autant de d6 que le bonus de Rage", () => {
    expect(desDeFrenesie(3)).toEqual({ count: 3, faces: 6 });
  });
});

describe("Rage implacable, Puissance indomptable, Sens du danger", () => {
  it("DD 10, puis +5 par usage ; PV au double du niveau", () => {
    expect(ddRageImplacable(0)).toBe(10);
    expect(ddRageImplacable(2)).toBe(20);
    expect(pvRageImplacable(11)).toBe(22);
  });
  it("tentée en Rage, pas si tué sur le coup", () => {
    expect(rageImplacableTentee({ aptitudes: [RAGE_IMPLACABLE], enRage: true, tueSurLeCoup: false })).toBe(true);
    expect(rageImplacableTentee({ aptitudes: [RAGE_IMPLACABLE], enRage: false, tueSurLeCoup: false })).toBe(false);
    expect(rageImplacableTentee({ aptitudes: [RAGE_IMPLACABLE], enRage: true, tueSurLeCoup: true })).toBe(false);
  });
  it("le total de Force ne descend pas sous la valeur", () => {
    expect(totalIndomptable(12, 20, true)).toBe(20);
    expect(totalIndomptable(24, 20, true)).toBe(24);
    expect(totalIndomptable(12, 20, false)).toBe(12);
  });
  it("Sens du danger : Dextérité seulement, pas Neutralisé", () => {
    expect(sensDuDangerJoue({ sensDuDanger: true, caracteristique: "dex", conditions: [] })).toBe(true);
    expect(sensDuDangerJoue({ sensDuDanger: true, caracteristique: "str", conditions: [] })).toBe(false);
    expect(sensDuDangerJoue({ sensDuDanger: true, caracteristique: "dex", conditions: ["incapacitated"] })).toBe(false);
  });
});

describe("V4-130 — entrer en Rage par la phrase (solo)", () => {
  it("lit les tournures courantes", () => {
    expect(entreEnRage("J'entre en rage et je fonce")).toBe(true);
    expect(entreEnRage("je m'enrage")).toBe(true);
    expect(entreEnRage("je laisse éclater ma rage")).toBe(true);
    expect(entreEnRage("je bascule dans la rage")).toBe(true);
  });
  it("ne prend pas une phrase qui parle d'autre chose", () => {
    expect(entreEnRage("je regarde sa rage avec calme")).toBe(false);
    expect(entreEnRage("je prolonge ma rage")).toBe(false);
  });
});
