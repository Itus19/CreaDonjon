import { describe, expect, it } from "vitest";
import { zDependenceBlockData, zSubstanceBlockData } from "../schemas/rule-blocks/substance";
import { avancerLesAfflictions, afflictionPourLeJoueur, dependanceDe, epuisementDesAfflictions, epuisementSansRepos, prendreUneSubstance, veillerSurLesSevrages, type Consequence, type Jets } from "./afflictions";
import { regleDeDependance, type Dependance, type RegleDeDependance } from "./dependance";
import { dependanceDUnPnj, substanceDeLaPersonne } from "./dependancePnj";
import type { ActiveDurableEffect } from "./durableEffects";
import { MINUTES_PAR_JOUR } from "./minutesDeJeu";

/** La table du ticket, injectée : le moteur n'a aucun chiffre à lui. */
const TABLE = zDependenceBlockData.parse({
  save: "con", window_days: 7, dc_per_dose: 2, dc_per_day: 2, care_dc: 15,
  degrees: {
    mild: { dc: 10, first_save_at: 4, delay_days: 3, successes: 2, withdrawal: { kind: "disadvantage" } },
    moderate: { dc: 13, first_save_at: 3, delay_days: 2, successes: 3, withdrawal: { kind: "exhaustion", levels: 1, resists_rest: false } },
    severe: { dc: 16, first_save_at: 2, delay_days: 1, successes: 3, withdrawal: { kind: "exhaustion", levels: 2, resists_rest: true } },
  },
});
const SEVERE = regleDeDependance(TABLE, { degree: "severe" })!;
const MOYENNE = regleDeDependance(TABLE, { degree: "moderate" })!;
const LEGERE = regleDeDependance(TABLE, { degree: "mild", withdrawal_ability: "wis" })!;

const des = (...totaux: number[]): Jets => ({ sauvegarde: () => totaux.shift() ?? 1, de: () => 1 });
const RATE = des();
const ctx = { qui: () => "Brann", epuisement: () => 0 };
const H = 60;
const J = (jour: number, heure = 12) => jour * MINUTES_PAR_JOUR + heure * H;

function apres(effets: ActiveDurableEffect[], c: Consequence): ActiveDurableEffect[] {
  return [...effets.filter((e) => !c.retirer.includes(e.instanceId)).map((e) => c.remplacer.find((r) => r.instanceId === e.instanceId) ?? e), ...c.poser];
}
/** Un personnage qui prend, attend, se soigne ; l'Épuisement est celui de sa fiche. */
function partie(regle: RegleDeDependance) {
  let effets: ActiveDurableEffect[] = [];
  let epuisement = 0;
  const jouer = (c: Consequence) => {
    effets = apres(effets, c);
    epuisement += c.epuisement.reduce((s, x) => s + x.niveaux, 0);
    return c;
  };
  return {
    prend: (maintenant: number, jets: Jets = RATE) => {
      const r = prendreUneSubstance(effets, { porteur: "pj", source: "pj", qui: "Brann", round: null, maintenant, substance: "opium", nom: "Opium", regle }, jets);
      jouer(r.consequence);
      return r;
    },
    attend: (jusqua: number, jets: Jets = RATE) => jouer(avancerLesAfflictions(effets, { kind: "temps", jusqua }, jets, ctx)),
    remede: (remede: "lesser-restoration" | "greater-restoration", maintenant: number) => jouer(avancerLesAfflictions(effets, { kind: "remede", porteur: "pj", remede, maintenant }, RATE, ctx)),
    dort: (fin: number) => jouer(avancerLesAfflictions(effets, { kind: "repos_long", porteur: "pj", fin }, RATE, ctx)),
    veille: (total: number) => jouer(veillerSurLesSevrages(effets, "pj", total, "Brann")),
    get etat(): Dependance | null { return dependanceDe(effets, "pj", "opium")?.affliction?.dependance ?? null; },
    get effet() { return dependanceDe(effets, "pj", "opium"); },
    get effets() { return effets; },
    get epuisement() { return epuisement; },
  };
}

describe("V4-218 — la prise", () => {
  it("trois prises rapprochées d'une substance forte installent une dépendance, une seule jamais", () => {
    const p = partie(SEVERE);
    p.prend(J(1));
    expect(p.etat?.installee).toBeUndefined();
    p.prend(J(2), des(16));
    expect(p.etat?.installee).toBeUndefined();
    const { consequence } = p.prend(J(3), des(17));
    expect(consequence.faits[0]).toContain("17 contre DD 18");
    expect(p.etat?.installee).toMatchObject({ dd: 18, plusHaut: 18 });
  });

  it("une substance légère laisse trois prises sans rien demander, et des prises espacées n'installent rien", () => {
    const p = partie(LEGERE);
    for (const j of [1, 2, 3]) expect(p.prend(J(j)).consequence.faits).toEqual([]);
    const espacee = partie(SEVERE);
    for (const j of [1, 9, 17, 25]) espacee.prend(J(j));
    expect(espacee.etat?.installee).toBeUndefined();
  });

  it("des prises sans dépendance ne se voient pas, puis s'oublient", () => {
    const p = partie(SEVERE);
    p.prend(J(1));
    expect(afflictionPourLeJoueur(p.effet!)).toBeNull();
    p.attend(J(5));
    expect(p.effet).not.toBeNull();
    p.attend(J(9));
    expect(p.effet).toBeNull();
  });

  it("la tolérance : seule une personne déjà dépendante ne tire que la moitié de sa dose", () => {
    const p = partie(SEVERE);
    expect(p.prend(J(1)).tolerance).toBe(false);
    expect(p.prend(J(2)).tolerance).toBe(false);
    expect(p.prend(J(3)).tolerance).toBe(true);
  });

  it("une substance sans degré n'installe rien, un DD propre l'emporte sur celui du degré", () => {
    expect(regleDeDependance(TABLE, { degree: "none" })).toBeNull();
    expect(regleDeDependance(TABLE, { degree: "severe", dc: 12 })?.dd).toBe(12);
  });
});

describe("V4-218 — le manque et le sevrage", () => {
  const dependant = (regle: RegleDeDependance) => {
    const p = partie(regle);
    for (let i = 0; !p.etat?.installee; i++) p.prend(J(1, 8 + i));
    return p;
  };

  it("le manque vient à la première aube après le délai, et ne s'empile pas", () => {
    const p = dependant(SEVERE);
    p.attend(J(2, 6));
    expect(p.epuisement).toBe(0);
    p.attend(J(3, 6));
    expect(p.epuisement).toBe(2);
    expect(p.effet?.label).toBe("En manque : Opium");
    p.attend(J(6, 6));
    expect(p.epuisement).toBe(2);
  });

  it("une dépendance légère donne un désavantage, jamais d'Épuisement", () => {
    const p = dependant(LEGERE);
    p.attend(J(6));
    expect(p.epuisement).toBe(0);
    expect(p.effet?.modifiers).toMatchObject([{ target: "check.wis", op: "disadvantage" }]);
    p.attend(J(7), des(20));
    expect(p.effet?.modifiers).toEqual([]);
  });

  it("le sevrage réussi retire tout ce que le manque a posé ; un échec le reprend à zéro", () => {
    const p = dependant(MOYENNE);
    p.attend(J(4));
    expect(p.epuisement).toBe(1);
    p.attend(J(7), des(20, 20, 1));
    expect(p.etat?.installee?.reussites).toBe(0);
    p.attend(J(10), des(20, 20, 20));
    expect(p.effet).toBeNull();
    expect(p.epuisement).toBe(0);
  });

  it("le DD baisse chaque jour jusqu'à la base, et la rechute le ramène au plus haut", () => {
    const p = partie(SEVERE);
    for (let i = 0; i < 4; i++) p.prend(J(1, 8 + i));
    expect(p.etat?.installee?.plusHaut).toBe(20);
    p.attend(J(8));
    expect(p.etat?.installee?.dd).toBe(16);
    const { consequence } = p.prend(J(8, 13));
    expect(p.etat?.installee).toMatchObject({ dd: 20, reussites: 0 });
    expect(consequence.faits).toEqual(["Le manque quitte Brann aussitôt."]);
    expect(p.epuisement).toBe(0);
  });

  it("un Repos long emporte l'Épuisement d'un manque moyen, pas celui d'un manque sévère", () => {
    const moyen = dependant(MOYENNE);
    moyen.attend(J(4));
    moyen.dort(J(4, 23));
    expect(epuisementDesAfflictions(moyen.effets, "pj")).toBe(0);
    expect(epuisementSansRepos(moyen.effets, "pj")).toBe(0);
    const severe = dependant(SEVERE);
    severe.attend(J(3));
    severe.dort(J(3, 23));
    expect(epuisementSansRepos(severe.effets, "pj")).toBe(2);
  });

  it("les soins : Restauration partielle vaut une réussite, la supérieure guérit, la Médecine donne l'Avantage", () => {
    const p = dependant(SEVERE);
    p.attend(J(3));
    p.remede("lesser-restoration", J(3, 13));
    expect(p.epuisement).toBe(0);
    expect(p.etat?.installee?.reussites).toBe(1);
    p.veille(14);
    expect(p.etat?.installee?.avantage).toBeUndefined();
    p.veille(15);
    const vus: string[] = [];
    p.attend(J(4), { sauvegarde: (_, a) => (vus.push(a), 1), de: () => 1 });
    expect(vus).toEqual(["advantage"]);
    expect(p.etat?.installee?.avantage).toBeUndefined();
    p.remede("greater-restoration", J(4, 13));
    expect(p.effet).toBeNull();
    expect(p.epuisement).toBe(0);
  });
});

describe("V4-218 — un PNJ suit la même règle", () => {
  const graines = Array.from({ length: 200 }, (_, i) => i + 1);
  const etats = (regle: RegleDeDependance, jour = 400) => graines.map((graine) => dependanceDUnPnj({ graine, regle, maintenant: J(jour) }));

  it("la même personne, le même jour, est dans le même état, et sa règle est celle du personnage", () => {
    expect(etats(SEVERE)).toEqual(etats(SEVERE));
    for (const { etat } of etats(SEVERE)) if (etat) expect(etat.regle).toBe(SEVERE);
  });

  it("les dés d'un PNJ, donnés au personnage, le mènent au même état", () => {
    // Des dés toujours ratés des deux côtés : mêmes prises, même dépendance, même manque.
    const { etat } = dependanceDUnPnj({ graine: 7, regle: SEVERE, maintenant: J(400), bonusDeSauvegarde: -100 });
    const p = partie(SEVERE);
    for (const m of etat!.prises) {
      p.attend(m);
      p.prend(m);
    }
    p.attend(J(400));
    expect(p.etat?.installee?.manque).toBe(etat!.installee!.manque);
    expect(p.etat?.epuisement).toBe(etat!.epuisement);
    expect(p.etat?.installee?.prochain).toBe(etat!.installee!.prochain);
  });

  it("une partie des personnes qui consomment est en manque, plus rarement pour une substance légère", () => {
    const part = (regle: RegleDeDependance) => etats(regle).filter((e) => e.humeur === "en_manque").length / graines.length;
    expect(part(SEVERE)).toBeGreaterThan(0.08);
    expect(part(SEVERE)).toBeLessThan(0.45);
    expect(part(LEGERE)).toBeLessThan(part(SEVERE));
  });

  it("d'un jour à l'autre l'état se suit, même quand la période rejouée change", () => {
    let sauts = 0;
    for (const graine of graines) {
      const avant = dependanceDUnPnj({ graine, regle: SEVERE, maintenant: J(479, 23) }).etat;
      const suite = dependanceDUnPnj({ graine, regle: SEVERE, maintenant: J(480, 1) }).etat;
      if (Boolean(avant?.installee) !== Boolean(suite?.installee)) sauts++;
    }
    expect(sauts).toBe(0);
  });

  it("on ne prend que des drogues ordinaires que les règles connaissent", () => {
    const fiches = [
      zSubstanceBlockData.parse({ substance: "opium", degree: "severe" }),
      zSubstanceBlockData.parse({ substance: "tea", degree: "mild", withdrawal_ability: "int" }),
      zSubstanceBlockData.parse({ substance: "shadow_ink", degree: "severe" }),
      zSubstanceBlockData.parse({ substance: "psilocybe", degree: "none" }),
    ];
    expect(new Set(graines.map((g) => substanceDeLaPersonne(g, fiches)?.substance))).toEqual(new Set(["opium"]));
    expect(substanceDeLaPersonne(1, [])).toBeNull();
  });
});
