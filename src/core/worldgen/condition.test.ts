import { describe, expect, it } from "vitest";
import { zSettlementBlockData, type SettlementBlockData } from "../schemas/blocks/settlement";
import { archetypeParCle, ARCHETYPES_DE_DEPART } from "./archetypes";
import {
  aisanceApparente,
  bonusDOffre,
  conditionDe,
  offreDeLArgent,
  pente,
  PENTES,
  bandeQuiRecrute,
  pentesDe,
  phraseDeLaCondition,
  pression,
  psycheCalculee,
  routineTeintee,
  seuilDe,
  type Condition,
  type PsycheDeCondition,
} from "./condition";

const present = { stability: 0.5, famine: null, epidemic: null, refugees: 0, war: null };
const ville = (plus: Record<string, unknown> = {}): SettlementBlockData => zSettlementBlockData.parse({ __v: 1, seed: 7, population: 4_000, zone: "ville", wealth: "correcte", biome: "grassland", ...plus });
const AFFAMEE = ville({ history_present: { ...present, famine: { since: 998, end: null, force: 0.6, source: "famine:998:r" } } });
const RELEVEE = ville({ history_present: { ...present, famine: { since: 998, end: 999, force: 0.6, source: "famine:998:r" } } });
const graines = Array.from({ length: 1_000 }, (_, i) => i + 1);
const part = (v: SettlementBlockData, archetype: string, f: (c: Condition) => boolean) => graines.filter((seed) => f(conditionDe({ seed, archetype }, v))).length / graines.length;
const SANS_PSYCHE: PsycheDeCondition = { poles: {}, valeurs: {}, lignes: [] };
const MISERE: Condition = { aisance: "destitute", dette: { poids: "heavy", envers: "person" }, faim: true, travail: "none", dependance: null, statut: null };
const AISEE: Condition = { aisance: "comfortable", dette: null, faim: false, travail: "steady", dependance: null, statut: null };

describe("la condition matérielle d'une personne (V4-221)", () => {
  it("même graine, même ville : même condition ; et tous les archétypes en ont une", () => {
    for (const a of ARCHETYPES_DE_DEPART) expect(conditionDe({ seed: 12, archetype: a.key }, AFFAMEE)).toEqual(conditionDe({ seed: 12, archetype: a.key }, AFFAMEE));
    expect(conditionDe({ seed: 12, archetype: null }, ville()).aisance).toBeDefined();
  });

  it("dans une ville en famine, plus de gens dans la misère, et eux seuls ont faim ; la famine finie, chacun retrouve son rang", () => {
    for (const a of ["journalier", "artisan", "personnel_de_lieu"]) {
      expect(part(AFFAMEE, a, (c) => c.aisance === "destitute"), a).toBeGreaterThan(1.5 * part(ville(), a, (c) => c.aisance === "destitute"));
      expect(part(AFFAMEE, a, (c) => c.faim && c.aisance !== "destitute" && c.aisance !== "poor"), a).toBe(0);
    }
    expect(part(ville(), "journalier", (c) => c.faim)).toBe(0);
    for (const seed of graines.slice(0, 50)) expect(conditionDe({ seed, archetype: "artisan" }, RELEVEE)).toEqual(conditionDe({ seed, archetype: "artisan" }, ville()));
  });

  it("un noble vit mieux qu'un journalier, et une ville riche mieux qu'une ville pauvre", () => {
    const aise = (c: Condition) => c.aisance === "comfortable" || c.aisance === "wealthy";
    expect(part(ville(), "noble", aise)).toBeGreaterThan(0.8);
    expect(part(ville(), "journalier", aise)).toBeLessThan(0.1);
    expect(part(ville({ wealth: "reputee" }), "artisan", aise)).toBeGreaterThan(part(ville({ wealth: "modeste" }), "artisan", aise) + 0.2);
  });

  it("une ruine d'intrigue laisse dans la misère, avec une lourde dette", () => {
    const c = conditionDe({ seed: 3, archetype: "noble", ruinee: true }, ville());
    expect(c).toMatchObject({ aisance: "destitute", dette: { poids: "heavy" } });
  });

  it("la pression suit la spec, bornée à 100, et donne de 0 à +5 à une offre", () => {
    expect(pression(AISEE)).toBe(0);
    expect(pression({ ...MISERE, faim: false, travail: "steady", dette: null })).toBe(60);
    expect(pression(MISERE)).toBe(100);
    expect(bonusDOffre(MISERE)).toBe(5);
    expect(bonusDOffre(AISEE)).toBe(0);
    expect(bonusDOffre({ ...AISEE, aisance: "poor" })).toBe(1);
  });

  it("à psyché égale, une personne endettée dans la misère accepte plus souvent un pot-de-vin qu'une personne aisée", () => {
    const acceptent = (c: Condition) => graines.filter((g) => pente(c, psycheCalculee(g), "take_bribe")).length;
    expect(acceptent({ ...MISERE, faim: false, travail: "steady" })).toBeGreaterThan(500);
    expect(acceptent(AISEE)).toBe(0);
  });

  it("une ligne rouge ne cède jamais, même à 100 de pression ; l'honneur résiste plus longtemps", () => {
    expect(pente(MISERE, SANS_PSYCHE, "steal")).toBe(true);
    expect(pente(MISERE, { ...SANS_PSYCHE, lignes: ["Ne vole jamais, même pour manger."] }, "steal")).toBe(false);
    expect(pente(MISERE, { ...SANS_PSYCHE, lignes: ["Ne se laissera pas corrompre."] }, "take_bribe")).toBe(false);
    expect(pente(MISERE, { ...SANS_PSYCHE, lignes: ["Ne se laissera pas corrompre."] }, "steal")).toBe(true);
    for (const g of PENTES) expect(seuilDe(g, { ...SANS_PSYCHE, valeurs: { wealth_honor: 80 } }), g).toBeGreaterThanOrEqual(seuilDe(g, { ...SANS_PSYCHE, valeurs: { wealth_honor: -80 } }));
  });

  it("un enfant ou une personne tenue ne fait que demander de l'aide ; se vendre n'existe que là où la loi l'admet", () => {
    expect(pentesDe(MISERE, SANS_PSYCHE, ville(), true)).toEqual(["ask_help"]);
    expect(pentesDe({ ...MISERE, statut: "enslaved" }, SANS_PSYCHE, ville())).toEqual(["ask_help"]);
    expect(pentesDe(MISERE, SANS_PSYCHE, ville())).not.toContain("sell_self");
    const loi = ville({ history_present: { ...present, bondage: { law: [0, 0, 2, 0, 0, 0, 0, 0], share: 0, origin: null, market: "none" } } });
    expect(pentesDe(MISERE, SANS_PSYCHE, loi)).toContain("sell_self");
  });

  it("V4-216 : on ne rejoint une bande que là où l'histoire en connaît une, et le récit la nomme", () => {
    expect(pentesDe(MISERE, SANS_PSYCHE, ville())).not.toContain("join_gang");
    const tenue = ville({ history_present: { ...present, bands: [{ id: "b", genre: "brigands" as const, cause: "famine" as const, effectif: 40, chefs: ["Aude"], ville: "Gué", vers: ["Ostral"] }] } });
    expect(pentesDe(MISERE, SANS_PSYCHE, tenue)).toContain("join_gang");
    expect(pentesDe(MISERE, { ...SANS_PSYCHE, lignes: ["Jamais avec des brigands."] }, tenue)).not.toContain("join_gang");
    expect(phraseDeLaCondition(MISERE, ["join_gang"], "enough", bandeQuiRecrute(tenue))).toContain("rejoindre la bande de brigands d'Aude");
  });

  it("sans travail, on traîne dans la rue ; affamé, on est à la soupe du temple", () => {
    const journalier = archetypeParCle("journalier")!;
    expect(routineTeintee(journalier, { faim: false, travail: "precarious" })).toBe(journalier);
    expect(routineTeintee(journalier, { faim: false, travail: "none" }).routine.some((s) => s.where === "work")).toBe(false);
    expect(routineTeintee(journalier, { faim: true, travail: "steady" }).routine[0]).toMatchObject({ where: "temple", from: 12 });
  });

  it("dit au MJ ce qui se voit, ce qui se cache, et n'ose demander de l'aide qu'à qui a l'air mieux loti", () => {
    const pentes = pentesDe(MISERE, SANS_PSYCHE, ville());
    const texte = phraseDeLaCondition(MISERE, pentes, aisanceApparente("riche"));
    expect(texte).toContain("Vit dans la misère, a faim et cherche du travail : cela se voit.");
    expect(texte).toContain("Cache une lourde dette");
    expect(texte).toContain("demander de l'aide");
    expect(phraseDeLaCondition(MISERE, pentes, aisanceApparente("mendiant"))).not.toContain("demander de l'aide");
  });

  it("V4-218 : la dose qui manque pèse vingt-cinq de plus, et se dit sans nommer la dépendance", () => {
    for (const seed of graines.slice(0, 50)) {
      const sans = conditionDe({ seed, archetype: "journalier" }, ville());
      const avec = conditionDe({ seed, archetype: "journalier", enManque: true }, ville());
      expect({ ...avec, dependance: null }).toEqual(sans);
      expect(pression(avec)).toBe(Math.min(100, pression(sans) + 25));
      expect(phraseDeLaCondition(avec, [], "enough")).toContain("Une dose lui manque");
    }
  });

  it("reconnaît une offre d'argent, et rien d'autre", () => {
    for (const t of ["Je lui propose 10 po pour qu'il me laisse passer", "je glisse une bourse au garde", "Je tente de soudoyer Bran", "Je lui offre de l'argent"]) expect(offreDeLArgent(t), t).toBe(true);
    for (const t of ["Je lui demande où est l'orfèvre", "Je propose qu'on parte", "Je donne mon avis sur la guerre"]) expect(offreDeLArgent(t), t).toBe(false);
  });
});
