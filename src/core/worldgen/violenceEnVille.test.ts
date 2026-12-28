import { describe, expect, it } from "vitest";
import { zSettlementBlockData, type SettlementBlockData } from "../schemas/blocks/settlement";
import { direLEvenement, EVENT_TYPES, eventsAt } from "./events";
import type { RegimeValues } from "./regime";
import type { MarqueDeViolence } from "./violence";
import {
  direLaMarque,
  direLePasse,
  facteurDeViolence,
  FORMES_DE_VIOLENCE,
  FORME_DE_L_EVENEMENT,
  formesMarquees,
  marqueEnMots,
  motDeLaViolence,
  passeViolent,
  phraseDeLaViolence,
  ROLES_DU_PASSE,
  TOUT_SOBRE,
  violenceDeLaVille,
  type PasseViolent,
} from "./violenceEnVille";

const present = { stability: 0.5, famine: null, epidemic: null, refugees: 0, war: null };
const ville = (plus: Record<string, unknown> = {}): SettlementBlockData => zSettlementBlockData.parse({ __v: 1, seed: 7, population: 4_000, zone: "ville", wealth: "correcte", biome: "grassland", ...plus });
const regime = (plus: Partial<RegimeValues>): RegimeValues => ({ stability: 0, grip: 0, legitimacy: 0, cohesion: 0, prosperity: 0, crime: 0, corruption: 0, ...plus });
const sac: MarqueDeViolence = { form: "sack", year: 960, force: 9, by: "Royaume de Karn", people: null };
const TOUT_MONTRER = { violence_crue: true, themes_durs: true };

const misereEtPoigne = {
  data: ville({ wealth: "modeste", history_present: { ...present, famine: { since: 998, end: null, force: 0.6, source: "famine:998:r" }, mores: [0, -7, -4, 0, -3, 5], traces: [{ key: "strong_rule", since: 950, crisis: "revolt", borrowed: false }] } }),
  regime: regime({ grip: 70, prosperity: -70, crime: 40, cohesion: -50, corruption: 40 }),
};
const prospereEtStable = { data: ville({ wealth: "reputee", history_present: { ...present, stability: 0.9, mores: [2, 4, 4, 0, 5, -5] } }), regime: regime({ stability: 60, prosperity: 70, cohesion: 50, crime: -40, grip: -10 }) };

describe("la violence d'une ville (V4-50)", () => {
  it("une ville misérable sous un régime dur est bien plus violente qu'une ville prospère et stable, et dit pourquoi", () => {
    const dure = violenceDeLaVille(misereEtPoigne.data, misereEtPoigne.regime);
    const douce = violenceDeLaVille(prospereEtStable.data, prospereEtStable.regime);
    expect(dure.total).toBeGreaterThan(3 * douce.total);
    for (const f of ["private", "crime", "power"] as const) expect(dure.formes[f].niveau, f).toBeGreaterThan(douce.formes[f].niveau);
    expect(dure.formes.power.causes).toContain("une poigne dure");
    expect(dure.formes.private.causes).toContain("la misère");
    expect(motDeLaViolence(dure)).not.toBe(motDeLaViolence(douce));
    expect(phraseDeLaViolence(douce)).toContain("paisible");
    expect(phraseDeLaViolence(dure)).toMatch(/violence (fréquente|partout) \(/);
  });

  it("chaque forme marquée a une cause : jamais un dé seul", () => {
    for (const cas of [misereEtPoigne, prospereEtStable]) {
      const v = violenceDeLaVille(cas.data, cas.regime);
      for (const f of formesMarquees(v, 5)) expect(v.formes[f].causes.length, f).toBeGreaterThan(0);
    }
  });

  it("la servitude vient des usages, la guerre de la guerre et des sacs récents", () => {
    const v = (h: Record<string, unknown>, annee = 1_000) => violenceDeLaVille(ville({ history_present: { ...present, ...h } }), regime({}), null, annee).formes;
    expect(v({}).servitude.niveau).toBe(0);
    expect(v({ traces: [{ key: "debt_bondage", since: 950, crisis: "famine", borrowed: false }] }).servitude).toMatchObject({ statut: "admitted", causes: ["la servitude pour dettes"] });
    expect(v({ war: "war:999:a+b" }).war.niveau).toBeGreaterThan(0.3);
    const recent = v({ scars: [{ ...sac, year: 990 }] }).war.niveau;
    expect(recent).toBeGreaterThan(0.3);
    expect(v({ scars: [sac] }).war.niveau).toBe(0);
  });

  it("les mêmes données redonnent la même violence, sans rien stocker", () => {
    expect(violenceDeLaVille(misereEtPoigne.data)).toEqual(violenceDeLaVille(misereEtPoigne.data));
    for (const f of FORMES_DE_VIOLENCE) {
      const n = violenceDeLaVille(misereEtPoigne.data).formes[f].niveau;
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThanOrEqual(1);
    }
  });
});

describe("dire la violence (V4-50)", () => {
  const marques: MarqueDeViolence[] = [sac, { ...sac, form: "massacre", by: null }, { ...sac, form: "purge" }];
  const passes: PasseViolent[] = ROLES_DU_PASSE.flatMap((role) => [{ role, annee: 960, marque: "sack" as const }, { role, annee: null, marque: null }]);

  it("le même fait est dit sobrement réglages coupés, et montré réglages allumés", () => {
    for (const m of marques) {
      const sobre = direLaMarque(m, TOUT_SOBRE);
      const montre = direLaMarque(m, TOUT_MONTRER);
      expect(sobre).toContain("960");
      expect(montre.startsWith(sobre)).toBe(true);
      expect(montre.length).toBeGreaterThan(sobre.length + 40);
    }
    for (const p of passes) expect(direLePasse(p, TOUT_MONTRER).startsWith(direLePasse(p, TOUT_SOBRE))).toBe(true);
    const rixe = EVENT_TYPES.find((t) => t.key === "rixe")!.phrase;
    expect(direLEvenement(rixe, false)).toBe(rixe);
    expect(direLEvenement(rixe, true)).toContain("sang");
  });

  it("chaque réglage n'ouvre que ce qu'il nomme", () => {
    const crue = direLaMarque(sac, { violence_crue: true, themes_durs: false });
    expect(crue).toContain("brûlé");
    expect(crue).not.toMatch(/viol[ée]/);
    expect(direLaMarque(sac, { violence_crue: false, themes_durs: true })).not.toContain("brûlé");
  });

  it("les violences sexuelles ne se nomment qu'avec les thèmes durs, comme un fait du passé jamais mis en scène, et jamais pour un enfant", () => {
    const tout = [...marques.map((m) => (r: typeof TOUT_SOBRE) => direLaMarque(m, r)), ...passes.map((p) => (r: typeof TOUT_SOBRE) => direLePasse(p, r))];
    for (const dire of tout) {
      expect(dire(TOUT_SOBRE)).not.toMatch(/viol(é|er|s\b)/);
      expect(dire({ violence_crue: true, themes_durs: false })).not.toMatch(/viol(é|er|s\b)/);
      const montre = dire(TOUT_MONTRER);
      if (/viol(é|er)/.test(montre)) expect(montre).toContain("ne les met jamais en scène");
    }
  });

  it("une page dit la marque en un mot, son année et son auteur", () => {
    expect(marqueEnMots(sac)).toBe("Sac en 960 (Royaume de Karn)");
    expect(marqueEnMots({ ...sac, form: "massacre", by: null })).toBe("Massacre d'une minorité en 960");
  });
});

describe("le passé violent des gens (V4-50)", () => {
  const v = violenceDeLaVille(misereEtPoigne.data, misereEtPoigne.regime);
  const marquee = ville({ history_present: { ...present, scars: [{ ...sac, force: 10 }] } });
  const passes = (age: number, data = marquee, n = 400) => Array.from({ length: n }, (_, seed) => passeViolent({ seed: seed * 7_919 + 1, age, adulte: 18, people: null }, data, v, 1_000));

  it("vient de ce qui est arrivé ici, à qui a l'âge de l'avoir vécu", () => {
    const vieux = passes(70);
    expect(vieux.filter((p) => p?.marque === "sack").length).toBeGreaterThan(100);
    expect(vieux.every((p) => p === null || p.marque === null || p.annee === 960)).toBe(true);
    // Trente ans après sa naissance : la personne n'était pas née.
    expect(passes(30).some((p) => p?.marque === "sack")).toBe(false);
  });

  it("qui était enfant y a perdu les siens ou a fui, rien d'autre", () => {
    const enfants = passes(50).filter((p) => p?.marque === "sack");
    expect(enfants.length).toBeGreaterThan(50);
    expect(new Set(enfants.map((p) => p!.role))).toEqual(new Set(["orphan", "witness", "fled"]));
  });

  it("une victime d'un massacre est du peuple visé ; un bourreau n'en est pas", () => {
    const data = ville({ history_present: { ...present, scars: [{ form: "massacre", year: 960, force: 10, by: null, people: "elfe" }] } });
    const roles = (people: string) => new Set(Array.from({ length: 300 }, (_, s) => passeViolent({ seed: s * 31 + 5, age: 70, adulte: 18, people }, data, v, 1_000)).filter((p) => p?.marque === "massacre").map((p) => p!.role));
    expect(roles("elfe")).toEqual(new Set(["widowed", "maimed", "witness"]));
    expect(roles("humain")).toEqual(new Set(["witness", "executioner"]));
  });

  it("dans une ville paisible sans marque, presque personne n'en porte ; la même personne a toujours le même passé", () => {
    const douce = violenceDeLaVille(prospereEtStable.data, prospereEtStable.regime);
    const n = Array.from({ length: 400 }, (_, s) => passeViolent({ seed: s, age: 40, adulte: 18, people: null }, prospereEtStable.data, douce, 1_000)).filter((p) => p !== null).length;
    expect(n).toBeLessThan(20);
    expect(passes(70)).toEqual(passes(70));
  });
});

describe("la violence ordinaire en jeu (V4-50)", () => {
  it("chaque événement violent a sa forme, et l'histoire de la ville en règle la fréquence", () => {
    for (const k of Object.keys(FORME_DE_L_EVENEMENT)) expect(EVENT_TYPES.some((t) => t.key === k), k).toBe(true);
    expect(facteurDeViolence("foire", undefined)).toBe(1);
    expect(facteurDeViolence("rixe", undefined)).toBe(1);
    expect(facteurDeViolence("travail_force", undefined)).toBe(0);
    const dur = misereEtPoigne.data.history_present;
    const doux = prospereEtStable.data.history_present;
    for (const k of ["rixe", "chatiment_public"]) expect(facteurDeViolence(k, dur)).toBeGreaterThan(1.5 * facteurDeViolence(k, doux));
  });

  it("un mois dans la ville dure voit plus de violences qu'un mois dans la ville prospère", () => {
    const compte = (c: typeof misereEtPoigne) => {
      let n = 0;
      for (let d = 0; d < 30; d++) for (let h = 0; h < 24; h++) n += eventsAt({ seed: 3, population: 4_000, zone: "ville", present: c.data.history_present }, c.regime, d, h).filter((e) => FORME_DE_L_EVENEMENT[e.key]).length;
      return n;
    };
    expect(compte(misereEtPoigne)).toBeGreaterThan(3 * compte(prospereEtStable));
  });
});
