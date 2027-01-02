import { describe, expect, it } from "vitest";
import { SeededRng } from "../dice/rng";
import { foiEcriteALaMain } from "../rules/foi";
import type { Domaine } from "./doctrineFaits";
import { graviteSelonLesMoeurs, jugerUneFoi, penchantDeLaFoi, type PenchantDeFoi } from "./foiJugee";
import { rapportDe, rapportDesFois } from "./history/sim/religions";
import { runSimulation } from "./history/sim/pas";
import { MONDE_ESSAI } from "./history/mondeEssai";
import { MORES_AXES, type MoresAxis } from "./moeurs";
import { rangDeValeur, type Valeur } from "./valeurs";

/** V5-80 — la même règle pour toutes les fois et tous les lieux : seul l'écart compte. */
type Lieu = Partial<Record<Valeur, number>>;
const penchant = (ways: string[], ...domaines: Domaine[]) => penchantDeLaFoi({ ...foiEcriteALaMain("Foi", domaines), ways });
const juger = (p: PenchantDeFoi, lieu: Lieu) => {
  const parRang = new Map(Object.entries(lieu).map(([v, x]) => [rangDeValeur(v as Valeur), x]));
  return jugerUneFoi(p, { valeur: (r) => parRang.get(r) ?? 0, gravite: graviteSelonLesMoeurs((a) => lieu[a] ?? 0) });
};
const DU_SANG = penchant(["holy_war"], "war");
const DU_DON = penchant(["poverty"], "hearth");
const DE_LA_PAIX = penchant(["no_weapons"], "healing");

describe("une foi jugée à ses rites (V5-80)", () => {
  it("la foi qui honore le meurtre est plus souvent méprisée ou pourchassée que celle qui honore le don, là où le meurtre est un délit", () => {
    const rng = new SeededRng(80);
    const axe = () => (rng.nextInt(1_001) - 500) / 1_000;
    const compte = { sang: 0, don: 0, persecuteSang: 0, persecuteDon: 0 };
    const cours = 400;
    for (let n = 0; n < cours; n++) {
      const lieu = Object.fromEntries(MORES_AXES.map((a) => [a, axe()])) as Record<MoresAxis, number>;
      expect(graviteSelonLesMoeurs((a) => lieu[a])("murder")).toBeGreaterThan(0);
      const rapport = (p: PenchantDeFoi) => rapportDe({ memeFamille: false, contradictions: 0, ouverture: lieu.openness, piete: lieu.piety, loi: 0, rites: juger(p, lieu).note });
      const [s, d] = [rapport(DU_SANG), rapport(DU_DON)];
      if (s !== "entente") compte.sang++;
      if (d !== "entente") compte.don++;
      if (s === "persecution") compte.persecuteSang++;
      if (d === "persecution") compte.persecuteDon++;
    }
    console.info("Sur 400 cours :", compte);
    expect(compte.sang).toBeGreaterThan(1.2 * compte.don);
    expect(compte.persecuteSang).toBeGreaterThan(2 * compte.persecuteDon);
  });

  it("un pays guerrier accueille mieux la foi du sang, et moins bien celle de la paix, qu'un pays paisible", () => {
    const guerrier = { warlike: 0.9 };
    const paisible = { warlike: -0.9 };
    console.info("Sang, paix :", juger(DU_SANG, guerrier).note, juger(DE_LA_PAIX, guerrier).note, "| chez les paisibles", juger(DU_SANG, paisible).note, juger(DE_LA_PAIX, paisible).note);
    expect(juger(DU_SANG, guerrier).note).toBeGreaterThan(juger(DU_SANG, paisible).note + 0.3);
    expect(juger(DE_LA_PAIX, guerrier).note).toBeLessThan(juger(DE_LA_PAIX, paisible).note - 0.3);
    expect(juger(DU_SANG, guerrier).note).toBeGreaterThan(juger(DE_LA_PAIX, guerrier).note);
  });

  it("le jugement nomme les actes que la loi punit, le plus lourd d'abord ; une foi du don n'en a aucun", () => {
    expect(juger(DU_SANG, {}).delits).toContain("murder");
    expect(juger(DU_DON, {}).delits).toEqual([]);
  });
});

describe("dans l'histoire (V5-80)", () => {
  const MONDE = {
    ...MONDE_ESSAI,
    religions: [
      { id: "r-sang", name: "Autel du Sang", kind: "cult" as const, cultureId: null, centerSiteId: null, form: "Dark cult", deity: "Morg, The Lord of War" },
      { id: "r-don", name: "Table Ouverte", kind: "folk" as const, cultureId: null, centerSiteId: null, form: "Polytheism", deity: "Ana, The Mother of Healing" },
    ],
    sites: MONDE_ESSAI.sites.map((s) => ({ ...s, religionId: s.stateId === "s-vriia" ? "r-sang" : "r-don" })),
  };

  it("au réglage simple, l'histoire est la même à l'octet que sans le réglage", () => {
    const [sans, simple] = [runSimulation(MONDE, { years: 300 }), runSimulation({ ...MONDE, fois: "simple" }, { years: 300 })];
    expect(JSON.stringify(simple.journal)).toBe(JSON.stringify(sans.journal));
    expect(JSON.stringify(simple.state)).toBe(JSON.stringify(sans.state));
  });

  it("la cour qui pratique une foi ne la pourchasse jamais pour ses rites ; une autre le peut, et l'écrit avec sa cause", () => {
    const { state, monde, journal } = runSimulation({ ...MONDE, fois: "alive" }, { years: 600 });
    const r = state.religions!;
    expect(r.penchants).toHaveLength(r.ids.length);
    state.states.forEach((s, e) => {
      const cap = monde.siteIds.indexOf(s.capitales.at(-1)?.[1] ?? s.capitalSiteId);
      if (r.religionDEtat[e]! >= 0) expect(rapportDesFois(state, cap, e, r.religionDEtat[e]!)).toBe("entente");
    });
    const mises = journal.flatMap((x) => (x.kind === "faith" && x.form === "outlawed" ? [x] : []));
    expect(mises).toHaveLength(r.proscrites!.length);
    expect(mises.length).toBeGreaterThan(0);
    expect(mises.find((x) => x.religionId === "r-sang")?.act).toBeTruthy();
  });
});
