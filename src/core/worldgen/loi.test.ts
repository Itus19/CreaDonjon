import { describe, expect, it } from "vitest";
import { zSettlementBlockData, type SettlementBlockData } from "../schemas/blocks/settlement";
import type { Mores } from "./moeurs";
import type { CleDeTrace } from "./reponses";
import { delitDuHautFait, delitsDeLaVille, DELITS, facetteDeLoi, gardeAchetable, loiDeLaVille, loisConnues, phraseDeLaGarde, phraseDesPeines, rangDePeine } from "./loi";
import { isFacetKey } from "../rules/facets";

const NEUTRES: Mores = [0, 0, 0, 0, 0, 0];
/** Traditionaliste, autoritaire, fermée, pieuse. */
const DURES: Mores = [-8, -9, -5, 8, 2, 3];
/** Novatrice, éprise de liberté, accueillante, peu dévote. */
const LIBRES: Mores = [8, 9, 6, -8, 0, 0];

function ville(p: { mores?: Mores; intimates?: [number, number, number, number]; traces?: CleDeTrace[]; population?: number; seed?: number; wealth?: SettlementBlockData["wealth"] } = {}): SettlementBlockData {
  return zSettlementBlockData.parse({
    __v: 1,
    seed: p.seed ?? 7,
    population: p.population ?? 5_000,
    zone: "bourg",
    wealth: p.wealth ?? "correcte",
    biome: "temperate_deciduous_forest",
    history_present: {
      stability: 0.6,
      famine: null,
      epidemic: null,
      war: null,
      refugees: 0,
      mores: p.mores ?? NEUTRES,
      ...(p.intimates ? { intimates: p.intimates } : {}),
      traces: (p.traces ?? []).map((key) => ({ key, since: 800, crisis: "revolt", borrowed: false })),
    },
  });
}

describe("loiDeLaVille — V4-47", () => {
  it("le même vol n'a pas la même suite dans deux villes de mœurs opposées", () => {
    for (let seed = 0; seed < 200; seed++) {
      expect(loiDeLaVille(ville({ mores: LIBRES, seed })).peines.theft).toBe("fine");
      expect(rangDePeine(loiDeLaVille(ville({ mores: DURES, seed })).peines.theft)).toBeGreaterThan(rangDePeine("fine"));
    }
  });

  it("à graine fixe : la même ville a toujours la même loi", () => {
    expect(loiDeLaVille(ville({ mores: DURES }))).toEqual(loiDeLaVille(ville({ mores: DURES })));
  });

  it("la piété fait le sacrilège, la nouveauté tolère la magie de rue", () => {
    expect(rangDePeine(loiDeLaVille(ville({ mores: DURES })).peines.sacrilege)).toBeGreaterThanOrEqual(rangDePeine("jail"));
    expect(loiDeLaVille(ville({ mores: LIBRES })).peines.sacrilege).toBe("tolerated");
    expect(loiDeLaVille(ville({ mores: LIBRES })).peines.public_magic).toBe("tolerated");
    expect(loiDeLaVille(ville({ mores: DURES, traces: ["inquisition"] })).peines.public_magic).not.toBe("tolerated");
  });

  it("aucune ville ne tolère un meurtre, ni ne laisse un vol impuni", () => {
    for (let seed = 0; seed < 100; seed++) {
      const { peines } = loiDeLaVille(ville({ mores: LIBRES, seed, traces: ["charter"] }));
      expect(rangDePeine(peines.murder)).toBeGreaterThanOrEqual(rangDePeine("jail"));
      expect(peines.theft).not.toBe("tolerated");
    }
  });

  it("un hameau n'a pas de geôle : on y chasse, comme dans une ville fermée aux étrangers", () => {
    for (let seed = 0; seed < 50; seed++) {
      for (const v of [ville({ population: 120, seed, mores: [-4, -6, 0, 0, 0, 0] }), ville({ seed, traces: ["closed_gates"] })]) {
        expect(Object.values(loiDeLaVille(v).peines)).not.toContain("jail");
      }
    }
  });

  it("un pouvoir sans partage durcit les peines et le zèle, une charte les adoucit et met tout le monde sous la loi", () => {
    const dur = loiDeLaVille(ville({ traces: ["strong_rule"], mores: [0, -4, 0, 0, 0, 0] }));
    const doux = loiDeLaVille(ville({ traces: ["charter"], mores: [0, -4, 0, 0, 0, 0] }));
    for (const d of DELITS) expect(rangDePeine(dur.peines[d]), d).toBeGreaterThanOrEqual(rangDePeine(doux.peines[d]));
    expect(dur.zele).toBeGreaterThan(doux.zele);
    expect(dur.privilege).toBe("nobles");
    expect(doux.privilege).toBe("none");
  });

  it("la corruption du jour ouvre la main de la garde, sans changer les peines", () => {
    const v = ville();
    const base = { stability: 0, grip: 0, legitimacy: 0, cohesion: 0, prosperity: 0, crime: 0, corruption: 0 };
    const pourrie = loiDeLaVille(v, { ...base, corruption: 60 });
    const droite = loiDeLaVille(v, { ...base, corruption: -60 });
    expect(gardeAchetable(pourrie)).toBe(true);
    expect(gardeAchetable(droite)).toBe(false);
    expect(pourrie.privilege).toBe("rich");
    expect(pourrie.peines).toEqual(droite.peines);
  });

  it("les amendes sont en pièces d'or entières et suivent la richesse de la ville", () => {
    const pauvre = loiDeLaVille(ville({ wealth: "modeste" })).amendesCp;
    const riche = loiDeLaVille(ville({ wealth: "reputee" })).amendesCp;
    for (const d of DELITS) {
      expect(pauvre[d] % 100).toBe(0);
      expect(riche[d], d).toBeGreaterThan(pauvre[d]);
    }
  });

  it("une ville sans histoire a quand même une loi", () => {
    const { history_present: _h, ...sans } = ville();
    void _h;
    expect(loiDeLaVille(sans).peines.theft).not.toBe("tolerated");
  });
});

describe("les unions hors de l'usage (V4-49)", () => {
  it("ne se punissent que là où l'on réprime, jamais de mort", () => {
    const peine = (intimates: [number, number, number, number], mores: Mores) => loiDeLaVille(ville({ mores, intimates })).peines.forbidden_union;
    expect(peine([-10, -10, -10, -10], DURES)).not.toBe("tolerated");
    expect(peine([-10, -10, -10, -10], [-10, -10, -10, 10, 10, 10])).toMatch(/jail|banishment|fine/);
    expect(peine([8, 8, 8, 8], [8, 9, 6, -8, 0, 0])).toBe("tolerated");
    // Une histoire plus ancienne n'en fait pas un délit.
    expect(loiDeLaVille(ville({ mores: [0, 0, 0, 0, 0, 0] })).peines.forbidden_union).toBe("tolerated");
  });
});

describe("les armes et l'occupation (V4-342)", () => {
  const avec = (finances: object | undefined, p: Parameters<typeof ville>[0] = {}) => {
    const v = ville(p);
    return loiDeLaVille(finances ? zSettlementBlockData.parse({ ...v, history_present: { ...v.history_present, finances: { base: "heads", form: "coin", collector: "agents", levy: "paid", command: "ruler", funded: [], ...finances } } }) : v);
  };
  it("la désertion n'existe que là où l'on doit ses armes, et coûte la vie chez un peuple guerrier tenu de près", () => {
    expect(avec(undefined).peines.desertion).toBe("tolerated");
    expect(phraseDesPeines(avec(undefined).peines)).not.toContain("désertion");
    expect(avec({ levy: "mercenaries" }).peines.desertion).toBe("tolerated");
    expect(avec({}).peines.desertion).toBe("jail");
    expect(avec({}, { mores: [0, -9, 0, 0, 0, 9], traces: ["strong_rule"] }).peines.desertion).toBe("death");
  });
  it("une ville occupée a une garde plus dure ; une garde qu'on ne paie plus se relâche et s'achète", () => {
    const calme = avec({});
    expect(avec({ garrison: true }).zele).toBeCloseTo(calme.zele + 0.1);
    expect(phraseDeLaGarde(avec({ garrison: true }))).toContain("garnison");
    expect(avec({ cut: ["guard"] }).zele).toBeLessThan(calme.zele);
    expect(avec({ cut: ["guard"] }).corruption).toBeGreaterThan(calme.corruption);
  });
});

describe("dire la loi", () => {
  it("groupe les délits de même peine, du plus lourd au plus léger", () => {
    expect(phraseDesPeines({ theft: "jail", murder: "death", jailbreak: "jail", public_magic: "tolerated" })).toBe(
      "On y punit de mort le meurtre. On y met au cachot pour le vol et l'évasion. On y ferme les yeux sur la magie en pleine rue."
    );
    expect(phraseDesPeines({})).toBe("");
  });

  it("dit la garde en mots, jamais en chiffres", () => {
    const loi = loiDeLaVille(ville({ mores: DURES }));
    expect(phraseDeLaGarde(loi)).not.toMatch(/\d/);
    expect(phraseDeLaGarde({ ...loi, zele: 0.9, corruption: 0.7, privilege: "nobles" })).toBe("La garde est zélée et se laisse acheter ; la noblesse échappe à la justice.");
  });
});

describe("les délits et ce qu'on en sait", () => {
  it("un haut fait est un délit ou ne l'est pas : se défendre n'en est pas un", () => {
    expect(delitDuHautFait("vol")).toBe("theft");
    expect(delitDuHautFait("victoire")).toBeNull();
    expect(delitDuHautFait("charite")).toBeNull();
  });

  it("chaque délit a une facette valide, relue dans l'ordre", () => {
    for (const d of DELITS) expect(isFacetKey(facetteDeLoi(d)), d).toBe(true);
    expect(loisConnues(["law:fraud", "custom:acceptance", "ac", "law:murder", "law:inconnu"])).toEqual(["murder", "fraud"]);
  });
});

describe("la magie courante devant qui juge (V4-344, §8.7)", () => {
  const base = { stability: 0, grip: 0, legitimacy: 0, cohesion: 0, prosperity: 0, crime: 0, corruption: 60 };
  function magique(magic: "rare" | "known" | "everywhere", knowledge: boolean, traces: CleDeTrace[] = []): SettlementBlockData {
    const v = ville({ traces });
    return { ...v, history_present: { ...v.history_present!, magic, ...(knowledge ? { knowledge: 1 as const } : {}) } };
  }

  it("la vérité contrainte fait tomber le privilège de l'argent, au réglage vivant seulement", () => {
    expect(loiDeLaVille(magique("known", false), base).privilege).toBe("rich");
    expect(loiDeLaVille(magique("rare", true), base).privilege).toBe("rich");
    const vivante = loiDeLaVille(magique("known", true), base);
    expect(vivante.privilege).toBe("none");
    expect(vivante.veriteContrainte).toBe(true);
    expect(phraseDeLaGarde(vivante)).toContain("les témoignages s'y éprouvent par la magie");
    // L'interdit de la magie l'éteint.
    expect(loiDeLaVille(magique("everywhere", true, ["magic_ban"]), base).privilege).toBe("rich");
  });

  it("là où rappeler un mort n'est pas mis au ban, tuer un rappelé se juge comme des coups", () => {
    const loi = loiDeLaVille(magique("everywhere", true), base);
    expect(loi.meurtreDuRappele).toBe(loi.peines.assault);
    expect(phraseDeLaGarde(loi)).toContain("se juge comme des coups");
    expect(loiDeLaVille(magique("everywhere", false), base).meurtreDuRappele).toBeUndefined();
  });
});

describe("la sédition (V4-346, §9.3)", () => {
  const jour = (grip: number) => ({ stability: 0, grip, legitimacy: 0, cohesion: 0, prosperity: 0, crime: 0, corruption: 0 });
  const parlante = (traces: CleDeTrace[] = []): SettlementBlockData => {
    const v = ville({ traces });
    return { ...v, history_present: { ...v.history_present!, speech: 1 } };
  };

  it("au réglage simple, elle n'existe pas ; sous un pouvoir qui tait, elle se punit, plus lourd sous un tribunal", () => {
    expect(loiDeLaVille(ville(), jour(80)).peines.sedition).toBe("tolerated");
    expect(delitsDeLaVille(loiDeLaVille(ville(), jour(80)))).not.toContain("sedition");
    expect(loiDeLaVille(parlante(), jour(-80)).peines.sedition).toBe("tolerated");
    expect(loiDeLaVille(parlante(), jour(0)).peines.sedition).toBe("fine");
    expect(loiDeLaVille(parlante(), jour(80)).peines.sedition).toBe("jail");
    expect(loiDeLaVille(parlante(["inquisition"]), jour(80)).peines.sedition).toBe("banishment");
    expect(delitsDeLaVille(loiDeLaVille(parlante(), jour(80)))).toContain("sedition");
    expect(DELITS.at(-1)).toBe("sedition");
  });
});
