import { describe, expect, it } from "vitest";
import {
  cleDeLInterdit, DD_DU_DEGRE, DEGRES_DE_L_OMBRE, degreDeLOmbre, demandeDeLInterdit, enversDe, GENRES_D_INTERDIT, GENRES_DE_REFUGE, interditsDe, pressionDe, refugesDe, resteDe, soutienDeLInterdit,
  type LienDeLEnvers, type VilleDeLEnvers,
} from "./envers";
import type { Groupe } from "./groupes";
import { VALEURS, type Valeur } from "./valeurs";

const valeurs = (v: Partial<Record<Valeur, number>> = {}) => VALEURS.map((c) => v[c] ?? 0);
const groupe = (genre: Groupe["genre"], cle: string, part: number, g: Partial<Groupe> = {}): Groupe => ({ genre, cle, part, bourse: 0.5, rang: 1, organisation: 1, secret: false, ...g });
const lien = (ville: string, jours: number, l: Partial<LienDeLEnvers> = {}): LienDeLEnvers => ({ ville, jours, autreEtat: false, malGarde: false, interdits: new Set(), ...l });

/** Une ville ordinaire où l'on n'interdit que de s'évader. */
const VILLE: VilleDeLEnvers = {
  population: 6_000,
  valeurs: valeurs(),
  groupes: [],
  regime: null,
  emprise: 0,
  zele: 0.5,
  denrees: [],
  commerces: null,
  usages: null,
  fois: [],
  punies: [],
  magiePunie: false,
  unionsPunies: false,
  traces: new Map(),
  servitude: null,
  asservis: 0,
  grief: 0,
  contrebandiers: false,
  port: false,
  liens: [],
};
const ville = (v: Partial<VilleDeLEnvers>): VilleDeLEnvers => ({ ...VILLE, ...v });
const seul = (v: VilleDeLEnvers, genre: string) => {
  const l = interditsDe(v).filter((i) => i.genre === genre);
  expect(l, genre).toHaveLength(1);
  return l[0]!;
};

/** Kharsel (§6.11) : la régie, le clergé et les charges ont réclamé l'interdit de la cendre-bleue, et la garde est zélée. */
const KHARSEL = ville({
  zele: 0.8,
  commerces: [4, 0, 0, 0],
  groupes: [groupe("institution", "temple_order", 0.04), groupe("institution", "smugglers", 0.04, { rang: 0, secret: true }), groupe("institution", "town_council", 0.03)],
  liens: [lien("Loin", 5), lien("Brume", 2), lien("Ambre", 1, { interdits: new Set(["substance:drugs"]) })],
});
/** Sarranque : un huitième de la ville perd le droit de posséder ; les marchands rivaux l'ont voulu. */
const SARRANQUE = ville({
  zele: 0.6,
  groupes: [groupe("people", "rive", 0.125, { rang: 0.2, organisation: 0.1 }), groupe("institution", "merchant_guild", 0.04), groupe("institution", "military_order", 0.02)],
  traces: new Map([["persecution", 5]]),
});
/** Corvelune : la foi du vainqueur, celle d'une garnison ; l'ancienne, celle de presque tout le monde. */
const CORVELUNE = ville({
  population: 900,
  zele: 0.9,
  fois: [{ cle: "vainqueur", part: 0.1, cachee: false, courant: false }, { cle: "veilleurs", part: 0.9, cachee: true, courant: false }],
  groupes: [groupe("faith", "vainqueur", 0.1, { organisation: 0 }), groupe("faith", "veilleurs", 0.9, { secret: true, rang: 0.2 })],
});

describe("les trois cas du §6.11", () => {
  it("la cendre-bleue à Kharsel : un tiers les dix premières années, la moitié ensuite, et des personnes sans lieu", () => {
    const i = seul(KHARSEL, "substance");
    const jeune = enversDe(KHARSEL, { ...i, ans: 3 });
    expect(jeune).toMatchObject({ demande: 0.6, soutien: 0.5, pression: 0.6, degre: "network", facteurDuPrix: 1.6, tenant: "shadow_company", tu: 0 });
    expect(jeune.reste).toBeCloseTo(0.35, 2);
    expect(jeune.alteree).toBeCloseTo(1 / 3, 2);
    expect(DD_DU_DEGRE[jeune.degre]).toBe(18);
    for (const ans of [10, 40, null]) expect(enversDe(KHARSEL, { ...i, ans }).reste, `${ans}`).toBeCloseTo(0.47, 2);
    // La ville voisine où cela se fume au grand jour, à deux jours : pas la plus proche, qui l'interdit aussi.
    expect(refugesDe(KHARSEL, i)).toContainEqual({ genre: "neighbour", ville: "Brume", jours: 2 });
  });

  it("les gens de la Rive à Sarranque : leur part, au troisième degré, et ils se tiennent eux-mêmes", () => {
    const i = seul(SARRANQUE, "people");
    expect(i).toMatchObject({ cle: "rive", ans: 5 });
    const e = enversDe(SARRANQUE, i);
    expect(e).toMatchObject({ demande: 0.125, pression: 0.5, degre: "front", tenant: "themselves" });
    expect(e.soutien).toBeCloseTo(2 / 3);
    // Ce qu'on est ne se réprime pas : ce qui ne se montre plus se tait, personne n'a disparu.
    expect(e.reste + e.tu).toBeCloseTo(0.125);
    expect(e.tu).toBeGreaterThan(0);
  });

  it("les Veilleurs de Corvelune : une loi de papier, dans des maisons à double usage", () => {
    const e = enversDe(CORVELUNE, seul(CORVELUNE, "faith"));
    expect(e).toMatchObject({ demande: 0.9, soutien: 0, pression: 0.45, degre: "front", tenant: "themselves" });
    expect(e.reste + e.tu).toBeCloseTo(0.9);
    expect(e.reste).toBeGreaterThan(0.7);
  });
});

describe("la règle (§6.3 et §6.4)", () => {
  it("sans soutien, même la garde la plus zélée laisse plus de la moitié de la demande", () => {
    for (const d of [0.1, 0.5, 1]) for (const ans of [0, 9, 10, null]) expect(resteDe(d, pressionDe(1, 0), ans)).toBeGreaterThan(d / 2);
  });

  it("ce que les valeurs réprouvent déjà reste près de zéro, garde ou pas", () => {
    const v = ville({ zele: 0.1, punies: [{ pratique: "forbidden_meat", sansLaLoi: "punished" }] });
    expect(enversDe(v, seul(v, "custom")).reste).toBeLessThanOrEqual(0.1);
    const pieuse = ville({ zele: 0.1, commerces: [0, 0, 4, 0], valeurs: valeurs({ piety: 0.8, pleasure: -0.8, modesty: -0.5 }) });
    expect(enversDe(pieuse, seul(pieuse, "vice")).reste).toBeLessThanOrEqual(0.2);
  });

  it("plus la garde serre, moins il en reste et plus c'est caché", () => {
    const zeles = [0.1, 0.3, 0.5, 0.7, 0.9, 1];
    const l = zeles.map((z) => ({ p: pressionDe(z, 1), r: resteDe(0.8, pressionDe(z, 1), 0) }));
    for (let k = 1; k < l.length; k++) {
      expect(l[k]!.r).toBeLessThan(l[k - 1]!.r);
      expect(DEGRES_DE_L_OMBRE.indexOf(degreDeLOmbre(l[k]!.p, 9_000))).toBeGreaterThanOrEqual(DEGRES_DE_L_OMBRE.indexOf(degreDeLOmbre(l[k - 1]!.p, 9_000)));
    }
  });

  it("cinq degrés, et une petite ville saute le quartier", () => {
    expect([0, 0.25, 0.4, 0.6, 0.8].map((p) => degreDeLOmbre(p, 5_000))).toEqual([...DEGRES_DE_L_OMBRE]);
    expect([0.1, 0.3, 0.5].map((p) => degreDeLOmbre(p, 2_000))).toEqual(["open_secret", "front", "front"]);
    expect(DD_DU_DEGRE.inward).toBeNull();
  });
});

describe("les interdits d'une ville (§6.2)", () => {
  it("se lisent là où chaque loi existe, une fois chacun, dans l'ordre des genres", () => {
    const v = ville({
      denrees: [{ famille: "drugs", politique: "ban", ans: 4 }, { famille: "drink", politique: "ban", ans: 12 }, { famille: "cloth", politique: "licensed", ans: null }],
      commerces: [4, 4, 4, 0],
      usages: { couple: "one", arranged_by: "families", acceptance: "repressed", modesty: "strict", pleasure: "suspect", separation: "forbidden", children: "outcast", sex_work: "forbidden" },
      fois: [{ cle: "a", part: 0.7, cachee: false, courant: false }, { cle: "b", part: 0.2, cachee: true, courant: true }, { cle: "c", part: 0.1, cachee: true, courant: false }],
      punies: [{ pratique: "usury", sansLaLoi: "frowned" }],
      unionsPunies: true,
      magiePunie: true,
      traces: new Map([["one_spouse", 40], ["hidden_resistance", 15], ["persecution", 2]]),
      groupes: [groupe("people", "sud", 0.3)],
      servitude: [2, 0, 0, 0, 0, 0, 0, 0],
      asservis: 0.1,
    });
    expect(interditsDe(v).map(cleDeLInterdit)).toEqual([
      "goods:drink", "substance:drugs", "vice:gambling", "vice:brothels", "faith:c", "current:b", "magic:public", "custom:usury", "custom:trade_cloth",
      "union:beyond_custom", "union:second", "love:same_gender", "dissent:power", "people:sud", "flight:bondage", "flight:sentence",
    ]);
    for (const i of interditsDe(v)) {
      const e = enversDe(v, i);
      for (const k of ["demande", "soutien", "pression", "reste", "alteree", "tu"] as const) {
        expect(e[k], `${cleDeLInterdit(i)} ${k}`).toBeGreaterThanOrEqual(0);
        expect(e[k], `${cleDeLInterdit(i)} ${k}`).toBeLessThanOrEqual(1);
      }
      expect(e.demande, cleDeLInterdit(i)).toBeGreaterThan(0);
    }
  });

  it("une ville sans loi particulière n'interdit que de s'évader ; aucun savoir n'est encore interdit", () => {
    expect(interditsDe(VILLE).map(cleDeLInterdit)).toEqual(["flight:sentence"]);
    expect(GENRES_D_INTERDIT).toHaveLength(13);
  });

  it("l'opposition n'est interdite que sans voie légale et sous une emprise qui surveille", () => {
    const sansVoix = { lawmaker: "one", voice: "none", belonging: "soil", selection: "birth", popular_vote: "never", powers: "one", term: "life", legitimacy_source: "force" } as const;
    const genres = (v: Partial<VilleDeLEnvers>) => interditsDe(ville(v)).map((i) => i.genre);
    expect(genres({ regime: sansVoix, emprise: 0.8 })).toContain("dissent");
    expect(genres({ regime: sansVoix, emprise: 0.1 })).not.toContain("dissent");
    expect(genres({ regime: { ...sansVoix, voice: "adults" }, emprise: 0.8 })).not.toContain("dissent");
  });

  it("la demande d'une denrée est ce qui manque sur l'étal", () => {
    const v = ville({ denrees: [{ famille: "salt", politique: "ban", ans: null }], manque: { salt: 0.9 } });
    const e = enversDe(v, seul(v, "goods"));
    expect(e.demande).toBe(0.9);
    // Son prix reste celui du marché noir existant (`facteurAuNoir`).
    expect(e.facteurDuPrix).toBeNull();
  });
});

describe("le soutien et qui le tient", () => {
  it("personne ne soutient la loi qui le vise", () => {
    const v = ville({ fois: SARRANQUE.fois, groupes: [groupe("people", "rive", 0.5), groupe("people", "sud", 0.5)], traces: new Map([["persecution", null]]) });
    expect(soutienDeLInterdit(v, { genre: "people", cle: "rive" })).toBe(0);
  });

  it("le clergé tient à l'interdit du vin là où l'on prie", () => {
    const groupes = [groupe("institution", "temple_order", 0.05), groupe("institution", "town_council", 0.05)];
    const i = { genre: "goods", cle: "drink" } as const;
    expect(soutienDeLInterdit(ville({ groupes, valeurs: valeurs({ piety: 0.6 }) }), i)).toBeGreaterThan(soutienDeLInterdit(ville({ groupes }), i));
  });

  it("une bande tient ce qui se transporte ; un amour ne se confie qu'à des personnes", () => {
    const v = ville({ contrebandiers: true, commerces: [4, 0, 0, 0], usages: { couple: "one", arranged_by: "families", acceptance: "repressed", modesty: "strict", pleasure: "private", separation: "judged", children: "lesser", sex_work: "tolerated" } });
    expect(enversDe(v, seul(v, "substance")).tenant).toBe("smugglers");
    expect(enversDe(v, seul(v, "love")).tenant).toBe("persons");
    expect(demandeDeLInterdit(v, { genre: "love", cle: "same_gender" })).toBeGreaterThan(0.1);
  });
});

describe("les refuges (§6.6)", () => {
  const partout = ville({
    port: true,
    commerces: [4, 2, 0, 0],
    groupes: [groupe("institution", "temple_order", 0.05)],
    liens: [lien("Pres", 1, { interdits: new Set(["substance:drugs", "faith:b"]) }), lien("Etranger", 2, { autreEtat: true, interdits: new Set(["substance:drugs"]) }), lien("Marais", 4, { malGarde: true })],
  });

  it("six se déduisent, dans l'ordre de la liste ; le village de fugitifs, lui, est une bande", () => {
    expect(refugesDe(partout, { genre: "substance", cle: "drugs" })).toEqual([
      { genre: "franchise" }, { genre: "sanctuary" }, { genre: "border", ville: "Etranger", jours: 2 }, { genre: "neighbour", ville: "Marais", jours: 4 }, { genre: "wilds", ville: "Marais", jours: 4 }, { genre: "ship" },
    ]);
    expect(GENRES_DE_REFUGE.at(-1)).toBe("maroon");
  });

  it("le temple n'abrite pas ce qu'il condamne, et la garde y entre là où l'on ne prie plus", () => {
    expect(refugesDe(partout, { genre: "faith", cle: "b" }).map((r) => r.genre)).not.toContain("sanctuary");
    expect(refugesDe({ ...partout, valeurs: valeurs({ piety: -0.6 }) }, { genre: "flight", cle: "sentence" }).map((r) => r.genre)).not.toContain("sanctuary");
  });

  it("un lieu à l'écart de tout n'offre rien", () => {
    expect(refugesDe(VILLE, { genre: "flight", cle: "sentence" })).toEqual([]);
  });
});
