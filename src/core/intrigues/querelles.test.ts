import type { MaisonDetaillee } from "../family/houses";
import type { RegleDHeritage } from "../family/heritage";
import { describe, expect, it } from "vitest";
import type { HistorySummary } from "../schemas/blocks/historySummary";
import { PERSONALITY_POLE_KEYS } from "../psyche/keys";
import { MOTIVES } from "../psyche/motives";
import { SeededRng } from "../dice/rng";
import { castIntrigue, chooseIntrigue, type CastPool } from "./casting";
import { catchUpCity, idProvisoire, personStatesOf, type CityCatchUpInput } from "./catchUp";
import { INTRIGUE_TEMPLATES } from "./gabarits";
import { HOUSE_TEMPLATES } from "./gabaritsDeMaison";
import { templateByKey } from "./gabaritsDeSuite";
import { startIntrigue, thwartIntrigue, zIntrigueState, type IntrigueState } from "./progress";
import { declencheursDeMaison, declencheursDuPersonnage, faitsDeMaison, guerresDeLaVille, issueDeLaQuerelle, regneDe, reporterSurLesMaisons, type FaitsDeMaison, type MaisonsDuRattrapage } from "./querelles";
import { MAISONS_ESSAI, MAISON_DE_CHACUN, MINEURS_ESSAI, TROIS_MAISONS, VIVIER_TROIS_MAISONS } from "./vivierEssai";
import { DEFAULT_WRONGS_BLOCK_DATA, zWrongsBlockData, type Wrong, type WrongsBlockData } from "./wrongs";

/**
 * V4-239 — Les querelles de maisons (specs/intrigues.md §16.3, §18.3). Les
 * trois maisons d'essai (`vivierEssai.ts`) : Valombre (deux enfants adultes,
 * un enfant caché), Corvault (un seul héritier adulte, une branche
 * déshéritée), Serre (deux enfants trop jeunes, alliée à une maison d'Ostral).
 */
const SITE = VIVIER_TROIS_MAISONS.siteId;
const SEULES: MaisonsDuRattrapage = { ...MAISONS_ESSAI, guerres: [] };
const [VALOMBRE, CORVAULT, SERRE] = TROIS_MAISONS as [(typeof TROIS_MAISONS)[0], (typeof TROIS_MAISONS)[0], (typeof TROIS_MAISONS)[0]];

const faits = (over: Partial<FaitsDeMaison> = {}): FaitsDeMaison => ({ morts: new Map(), horsJeu: new Set(), ruines: new Map(), torts: [], ecartes: new Map(), prises: [], ouverts: new Set(), ...over });
const mort = (id: string, semaine: number | null = 10) => faits({ morts: new Map([[id, semaine]]), horsJeu: new Set([id]) });
const cles = (m: typeof VALOMBRE, f: FaitsDeMaison, semaine = 12, maisons = SEULES) => declencheursDeMaison(m, f, semaine, { maisons }).map((d) => d.templateKey);

const tort = (over: Partial<Wrong> = {}): Wrong => ({ id: "wrong:10:mahaut:ruin", kind: "ruin", gravity: "marquant", week: 10, siteId: SITE, victimId: "mahaut", authorId: "malfrat_sorne", knownBy: ["mahaut"], cause: { kind: "intrigue", id: "i" }, rank: 0, status: "live", answers: [], ...over });

/** Le rattrapage d'une ville avec ses maisons, une semaine après l'autre quand on le demande. */
function rattraper(over: Partial<CityCatchUpInput> = {}) {
  return catchUpCity({
    pool: VIVIER_TROIS_MAISONS,
    population: 5_000,
    intrigues: [],
    density: "ordinary",
    destiny: "anonymous",
    gameSeed: 4,
    lastWeek: 11,
    toWeek: 12,
    familles: { mineurs: MINEURS_ESSAI, morts: new Set(), maisons: MAISON_DE_CHACUN },
    maisons: SEULES,
    ...over,
  });
}

describe("les gabarits de maison", () => {
  it("sont onze, hors de la banque tirée au sort, et trouvés par leur clé", () => {
    expect(HOUSE_TEMPLATES).toHaveLength(11);
    for (const t of HOUSE_TEMPLATES) {
      expect(t.opensOn?.length).toBeGreaterThan(0);
      expect(INTRIGUE_TEMPLATES.some((x) => x.key === t.key)).toBe(false);
      expect(templateByKey(t.key)).toBe(t);
      expect(t.stages.every((s) => s.clues.length > 0), t.key).toBe(true);
    }
  });

  it("trouvent chacun preneur dans le vivier d'essai à trois maisons, par leurs seules conditions", () => {
    const tous: CastPool = { ...VIVIER_TROIS_MAISONS, people: [...VIVIER_TROIS_MAISONS.people, ...MAISONS_ESSAI.reserve!] };
    // Sans rôle posé, l'instigateur doit être quelqu'un que les conditions de famille n'écartent pas.
    const ouvert: CastPool = { ...tous, people: tous.people.map((p) => ({ ...p, familyOnly: false })) };
    for (const t of HOUSE_TEMPLATES) expect(castIntrigue(t, ouvert, 1, { playerMayTakeRoles: false }), t.key).not.toBeNull();
  });

  it("aucune issue ne tue", () => {
    for (const t of HOUSE_TEMPLATES) for (const e of [...t.outcomes.success, ...t.outcomes.failure, ...t.stages.flatMap((s) => s.effects)]) if (e.kind === "state") expect(e.state).not.toBe("dead");
  });
});

describe("les conditions kin, house et age", () => {
  const gabarit = (conditions: (typeof HOUSE_TEMPLATES)[0]["roles"][0]["conditions"]) => {
    const t = HOUSE_TEMPLATES[0]!;
    return { ...t, roles: [{ ...t.roles[0]!, key: "a", conditions: [] }, { ...t.roles[1]!, key: "b", conditions }] };
  };
  const qui = (de: string, conditions: Parameters<typeof gabarit>[0]) => {
    const vus = new Set<string>();
    for (let g = 0; g < 60; g++) {
      const c = castIntrigue(gabarit(conditions), VIVIER_TROIS_MAISONS, g, { playerMayTakeRoles: false, fixed: { a: de } });
      if (c) vus.add(c.roles.b!);
    }
    return [...vus].sort();
  };
  it("lisent la parenté, l'héritier et la maison", () => {
    expect(qui("orso", [{ kind: "kin", degrees: ["child"], to: "a" }])).toEqual(["isaure", "renaud"]);
    expect(qui("renaud", [{ kind: "kin", degrees: ["parent"], to: "a" }])).toEqual(["aude", "orso"]);
    expect(qui("orso", [{ kind: "kin", degrees: ["spouse", "sibling"], to: "a" }])).toEqual(["aude", "blanche"]);
    expect(qui("orso", [{ kind: "kin", degrees: ["heir"], to: "a" }])).toEqual(["renaud"]);
    expect(qui("mahaut", [{ kind: "kin", degrees: ["house_member"], to: "a" }])).toEqual(["eudes", "garin", "lucan"]);
    expect(qui("mahaut", [{ kind: "house", same: false, as: "a" }, { kind: "age", min: 50 }])).toEqual(["aude", "orso"]);
  });

  it("un mineur au vivier ne tient aucun rôle qui ne demande pas un âge", () => {
    const enfant = { ...MAISONS_ESSAI.reserve!.find((p) => p.id === "clio")!, familyOnly: false, motive: "love" as const };
    const pool: CastPool = { ...VIVIER_TROIS_MAISONS, people: [...VIVIER_TROIS_MAISONS.people, enfant], relations: [...VIVIER_TROIS_MAISONS.relations, { from: "journaliere_ada", type: "loves", to: "clio" }, { from: "clio", type: "loves", to: "journaliere_ada" }] };
    for (let g = 0; g < 200; g++) expect(Object.values(chooseIntrigue(INTRIGUE_TEMPLATES, pool, g, { playerMayTakeRoles: false })!.roles)).not.toContain("clio");
  });
});

describe("la succession", () => {
  it("la mort d'un chef qui laisse deux prétendants ouvre une succession disputée", () => {
    const out = rattraper({ mortsDatees: new Map([["orso", 11]]) });
    const nee = out.changed.find((c) => c.index === null)!;
    expect(nee.state.templateKey).toBe("succession_disputee");
    expect(nee.state.roles).toMatchObject({ pretendant: "isaure", rival: "renaud" });
    expect(nee.state.houseTrigger).toEqual({ houseId: "valombre", about: "orso" });
    expect(zIntrigueState.safeParse(nee.state).success).toBe(true);
  });

  it("un chef tué par le personnage, ou mort dans une intrigue, l'ouvre aussi", () => {
    const parLePJ = tort({ id: "wrong:11:orso:death", kind: "death", week: 11, victimId: "orso", authorId: "pj", knownBy: [], cause: { kind: "deed", id: "d" } });
    const out = rattraper({ wrongs: { __v: 1, live: [parLePJ], past: [] } });
    expect(out.changed.find((c) => c.index === null)!.state.templateKey).toBe("succession_disputee");
  });

  it("un chef qui laisse un seul héritier adulte n'en ouvre pas", () => {
    expect(cles(CORVAULT, mort("mahaut"))).not.toContain("succession_disputee");
    expect(cles(CORVAULT, mort("mahaut"))).not.toContain("tutelle_d_un_heritier");
    expect(regneDe(CORVAULT, mort("mahaut"), 12).chefId).toBe("lucan");
    // Même avec tout le rattrapage : la maison passe à l'héritier sans histoire de succession.
    for (let g = 0; g < 20; g++) for (const c of rattraper({ gameSeed: g, toWeek: 30, mortsDatees: new Map([["mahaut", 11]]) }).changed) expect(c.state.templateKey).not.toBe("succession_disputee");
  });

  it("un héritier trop jeune ouvre une tutelle, et l'enfant entre en jeu par la réserve", () => {
    const nee = rattraper({ mortsDatees: new Map([["bertin", 11]]) }).changed.find((c) => c.index === null)!;
    expect(nee.state.templateKey).toBe("tutelle_d_un_heritier");
    expect(nee.state.roles).toMatchObject({ tuteur: "alix", heritier: "clio", parent_ecarte: "odile" });
  });

  it("une mort ancienne, ou sans date, n'ouvre rien ; un fait n'ouvre pas deux fois le même gabarit", () => {
    expect(cles(VALOMBRE, mort("orso", null))).toEqual([]);
    expect(cles(VALOMBRE, mort("orso", 10), 60)).toEqual([]);
    expect(cles(VALOMBRE, { ...mort("orso"), ouverts: new Set(["succession_disputee|orso", "enfant_cache_qui_se_revele|sylvain"]) })).toEqual([]);
  });

  it("qui l'emporte mène la maison ; l'autre porte le tort", () => {
    const template = templateByKey("succession_disputee")!;
    const ne = startIntrigue({ templateKey: template.key, siteId: SITE, roles: { pretendant: "isaure", rival: "renaud", soutien_pretendant: null, soutien_rival: null }, seed: 1 }, template, 12).state;
    const base = { ...ne, houseTrigger: { houseId: "valombre", about: "orso" } };
    const lire = (s: IntrigueState) => regneDe(VALOMBRE, faitsDeMaison({ intrigues: [s], bloc: DEFAULT_WRONGS_BLOCK_DATA, morts: new Map([["orso", 10]]), horsJeu: new Set(["orso"]) }), 30).chefId;
    expect(lire(base)).toBe("renaud");
    expect(lire({ ...base, status: "succeeded", endedWeek: 20 })).toBe("isaure");
    const echec = thwartIntrigue(base, template, 20);
    expect(lire(echec.state)).toBe("renaud");
    expect(echec.events[0]!.effects).toContainEqual({ kind: "wrong", wrong: "dispossession", victim: "isaure", author: "renaud", gravity: "marquant" });
  });

  it("se juge : ni toujours l'aîné·e, ni toujours l'autre ; la légitimité et les soutiens pèsent", () => {
    const etat = (seed: number, roles = {}) => ({ templateKey: "succession_disputee", seed, roles: { soutien_pretendant: null, soutien_rival: null, ...roles } }) as unknown as IntrigueState;
    const gagne = (legitimacy: number, roles = {}) => Array.from({ length: 300 }, (_, s) => issueDeLaQuerelle(etat(s, roles), { legitimacy })).filter((x) => x === "success").length;
    expect(gagne(0)).toBeGreaterThan(60);
    expect(gagne(0)).toBeLessThan(150);
    expect(gagne(60)).toBeLessThan(gagne(-60));
    expect(gagne(0, { soutien_pretendant: "x" })).toBeGreaterThan(gagne(0, { soutien_rival: "x" }));
  });
});

describe("la règle d'héritage de la ville (V4-329)", () => {
  const regle = (inheritance: RegleDHeritage["inheritance"], plus: Partial<RegleDHeritage> = {}) => ({ inheritance, authority: "couple" as const, lignage: false, enfants: "lesser" as const, ...plus });
  const avec = (r: RegleDHeritage): MaisonDetaillee => ({
    ...VALOMBRE,
    regle: r,
    enfantsCaches: [],
    foyers: { ...VALOMBRE.foyers, orso: VALOMBRE.foyers.orso!.map((m) => ({ ...m, genre: m.id === "renaud" ? ("m" as const) : ("f" as const) })) },
  });

  it("l'aîné, le plus jeune ou la fille aînée mène la maison ensuite", () => {
    const chef = (i: RegleDHeritage["inheritance"]) => regneDe(avec(regle(i)), mort("orso"), 12).chefId;
    expect([chef("eldest"), chef("youngest"), chef("daughter")]).toEqual(["renaud", "isaure", "isaure"]);
  });

  it("là où la maison se partage, on se dispute sa part et non sa tête ; là où rien n'est à personne, rien", () => {
    for (const i of ["partition", "undivided"] as const) {
      const d = declencheursDeMaison(avec(regle(i)), mort("orso"), 12, { maisons: SEULES });
      expect(d.map((x) => x.templateKey)).toEqual(["part_refusee"]);
      expect(d[0]!.roles).toEqual({ demandeur: "isaure", tenant: "renaud" });
    }
    expect(cles(avec(regle("none")), mort("orso"))).toEqual([]);
  });

  it("qui survit à son conjoint et dépend de l'héritier réclame sa part ; l'enfant mis à l'écart aussi", () => {
    const m = avec(regle("eldest", { authority: "father", enfants: "outcast" }));
    expect(declencheursDeMaison(m, mort("orso"), 12, { maisons: SEULES }).find((x) => x.templateKey === "part_refusee")?.roles).toEqual({ demandeur: "aude", tenant: "renaud" });
    const ecartee = { ...m, regle: { ...m.regle!, authority: "couple" as const }, foyers: { ...m.foyers, orso: m.foyers.orso!.map((x) => (x.id === "isaure" ? { ...x, horsUnion: true as const } : x)) } };
    const d = declencheursDeMaison(ecartee, mort("orso"), 12, { maisons: SEULES });
    expect(d.map((x) => [x.templateKey, x.roles.demandeur])).toEqual([["part_refusee", "isaure"]]);
  });

  it("une part refusée s'obtient une fois sur deux, plus souvent sous un pouvoir légitime", () => {
    const obtenues = (legitimacy: number) => Array.from({ length: 300 }, (_, seed) => issueDeLaQuerelle({ templateKey: "part_refusee", seed, roles: {} } as unknown as IntrigueState, { legitimacy })).filter((x) => x === "success").length;
    expect(obtenues(0)).toBeGreaterThan(110);
    expect(obtenues(0)).toBeLessThan(190);
    expect(obtenues(60)).toBeGreaterThan(obtenues(-60));
  });
});

describe("l'enfant caché et la branche déshéritée", () => {
  const avecCache = (age: number, naissance = 0) => ({ ...VALOMBRE, enfantsCaches: [{ id: "sylvain", parentId: "orso", age, naissance }] });
  it("un enfant caché ne se révèle qu'adulte ou à la mort du parent", () => {
    // Adulte depuis longtemps, parent vivant : il se tait. Le parent meurt : il réclame.
    expect(cles(avecCache(19), faits())).toEqual([]);
    expect(cles(avecCache(19), mort("orso"))).toContain("enfant_cache_qui_se_revele");
    // Encore enfant : rien, même si le parent meurt.
    expect(cles(avecCache(12), faits())).toEqual([]);
    expect(cles(avecCache(12), mort("orso"))).not.toContain("enfant_cache_qui_se_revele");
    // Dix-huit ans atteints à la semaine 12 (17 ans, anniversaire quarante semaines plus tôt dans l'année).
    expect(cles(avecCache(17, 40), faits(), 11)).toEqual([]);
    expect(cles(avecCache(17, 40), faits(), 12)).toEqual(["enfant_cache_qui_se_revele"]);
  });

  it("la branche déshéritée revient quand la maison faiblit", () => {
    expect(cles(CORVAULT, faits())).toEqual([]);
    expect(cles(CORVAULT, mort("mahaut"))).toContain("desherite_qui_revient");
    const d = declencheursDeMaison(CORVAULT, faits({ ruines: new Map([["mahaut", 10]]) }), 12, { maisons: SEULES }).find((x) => x.templateKey === "desherite_qui_revient")!;
    expect(d.roles).toEqual({ desherite: "garin", chef: "mahaut" });
  });
});

describe("les enfants venus autrement (V4-387)", () => {
  const avecEnfant = (e: Partial<MaisonDetaillee["foyers"][string][number]>): MaisonDetaillee => ({ ...CORVAULT, desherites: [], foyers: { ...CORVAULT.foyers, mahaut: CORVAULT.foyers.mahaut!.map((x) => (x.id === "lucan" ? { ...x, ...e } : x)) } });
  it("le rang d'un enfant unique que la ville ne reconnaît pas se conteste à la mort du chef", () => {
    expect(cles(avecEnfant({}), mort("mahaut"))).not.toContain("rang_conteste");
    const m = avecEnfant({ voie: "carried", maniere: "gift", horsUnion: true });
    const d = declencheursDeMaison(m, mort("mahaut"), 12, { maisons: SEULES }).find((x) => x.templateKey === "rang_conteste")!;
    expect(d.roles).toEqual({ contestataire: "eudes", enfant: "lucan" });
    expect(cles(avecEnfant({ voie: "carried", maniere: "gift" }), mort("mahaut"))).not.toContain("rang_conteste");
  });
  it("qui a donné revient quand l'enfant a vingt ans", () => {
    const m = avecEnfant({ voie: "donor", age: 19, naissance: 40 });
    expect(cles(m, faits(), 11)).toEqual([]);
    expect(cles(m, faits(), 12)).toEqual(["donneur_revient"]);
    expect(cles(m, faits(), 60)).toEqual([]);
  });
  it("pour le personnage : un contrat se dédit plus souvent qu'un don, et jamais deux fois", () => {
    const combien = (contrat: boolean) => declencheursDuPersonnage(Array.from({ length: 1_000 }, (_, i) => ({ id: `e${i}`, parentId: "pj", avecId: "mira", voie: "carried" as const, contrat, semaine: 10 })), faits(), 12).length;
    expect(combien(true)).toBeGreaterThan(150);
    expect(combien(false)).toBeLessThan(120);
    const donne = [{ id: "e", parentId: "pj", avecId: "loic", voie: "donor" as const, contrat: false, semaine: 0 }];
    expect(declencheursDuPersonnage(donne, faits(), 1_041)).toMatchObject([{ templateKey: "donneur_revient", roles: { donneur: "loic", parent: "pj" } }]);
    expect(declencheursDuPersonnage(donne, { ...faits(), ouverts: new Set(["donneur_revient|e"]) }, 1_041)).toEqual([]);
  });
});

describe("les alliances, les mariages, les otages", () => {
  /** Mène une querelle à son terme et rend ce que le rattrapage en a fait. */
  const jusquAuBout = (templateKey: string, over: Partial<CityCatchUpInput>) => {
    const out = rattraper({ toWeek: 34, density: "calm", ...over });
    const c = out.changed.find((x) => x.state.templateKey === templateKey);
    return { out, c };
  };

  it("une alliance rompue écrit un tort porté par l'autre maison", () => {
    // Un des Corvault est ruiné : les Valombre, leurs alliés, rompent.
    const { out, c } = jusquAuBout("alliance_rompue", { wrongs: { __v: 1, live: [], past: [{ id: "wrong:11:lucan:ruin", kind: "ruin", victimId: "lucan", authorId: "malfrat_sorne", cause: { kind: "intrigue", id: "i" }, status: "faded", endedWeek: 11 }] } });
    expect(c?.state).toMatchObject({ status: "succeeded", roles: { chef: "orso", lese: "mahaut" } });
    const serment = [...out.wrongs.live, ...out.wrongs.past].find((t) => t.kind === "broken_oath")!;
    expect(serment).toMatchObject({ victimId: "mahaut", authorId: "orso" });
    expect(MAISON_DE_CHACUN[serment.victimId]).toBe("corvault");
    expect(out.tortsAilleurs).toEqual([]);
  });

  it("entre deux villes, elle germe ici et le tort s'écrit dans la ville de la maison lésée", () => {
    const { out, c } = jusquAuBout("alliance_rompue", { maisons: { ...MAISONS_ESSAI, guerres: [{ id: "history:war_end:352:s-grania+s-vriia", annees: 2, camp: "vaincu", ennemis: ["s-keld"] }] } });
    expect(c?.state).toMatchObject({ siteId: SITE, status: "succeeded", roles: { chef: "bertin", lese: "aymar", promis: "aymeric" } });
    expect(out.tortsAilleurs).toHaveLength(1);
    expect(out.tortsAilleurs[0]).toMatchObject({ kind: "broken_oath", siteId: "v-ostral", victimId: "aymar", authorId: "bertin" });
    expect([...out.wrongs.live, ...out.wrongs.past].some((t) => t.kind === "broken_oath")).toBe(false);
  });

  it("un tort entre deux maisons alliées rompt l'alliance, et le serment rompu en prend la cause", () => {
    const f = faits({ torts: [tort({ id: "wrong:10:mahaut:humiliation", kind: "humiliation", authorId: "orso" })] });
    const d = declencheursDeMaison(CORVAULT, f, 12, { maisons: SEULES }).find((x) => x.templateKey === "alliance_rompue")!;
    expect(d).toMatchObject({ roles: { chef: "mahaut", lese: "orso" }, wrongId: "wrong:10:mahaut:humiliation" });
  });

  it("dix-huit ans atteints : des fiançailles, et la troisième maison s'en mêle", () => {
    const jeune = { ...VALOMBRE, foyers: { ...VALOMBRE.foyers, orso: VALOMBRE.foyers.orso!.map((m) => (m.id === "isaure" ? { ...m, age: 17, naissance: 41 } : m)) } };
    const maisons = { ...SEULES, houses: [jeune, CORVAULT, SERRE] };
    expect(declencheursDeMaison(jeune, faits(), 10, { maisons })).toEqual([]);
    const d = declencheursDeMaison(jeune, faits(), 12, { maisons })[0]!;
    expect(d).toMatchObject({ templateKey: "mariage_qui_deplait", roles: { tiers: "bertin", promis: "isaure", promise: "lucan" } });
    // Déjouée, la noce se fait.
    const t = templateByKey("mariage_qui_deplait")!;
    const s = startIntrigue({ templateKey: t.key, siteId: SITE, roles: d.roles, seed: 1 }, t, 12).state;
    expect(thwartIntrigue(s, t, 14).events[0]!.effects).toContainEqual({ kind: "relation", from: "isaure", type: "married_to", to: "lucan" });
  });

  it("une guerre finie depuis moins de vingt ans laisse un seul otage par ville ; pas chez les vaincus", () => {
    const d = declencheursDeMaison(VALOMBRE, faits(), 12, { maisons: MAISONS_ESSAI })[0]!;
    expect(d).toMatchObject({ templateKey: "otage_ou_pupille", roles: { garde: "orso", origine: "aymar", pupille: "nolwenn" } });
    expect(cles(CORVAULT, faits({ ouverts: new Set([`otage_ou_pupille|${MAISONS_ESSAI.guerres![0]!.id}`]) }), 12, MAISONS_ESSAI)).toEqual([]);
    expect(cles(VALOMBRE, faits(), 52 * 15, MAISONS_ESSAI)).toEqual([]);
    expect(cles(VALOMBRE, faits(), 12, { ...MAISONS_ESSAI, guerres: [{ ...MAISONS_ESSAI.guerres![0]!, camp: "vaincu" }] })).toEqual([]);
  });

  it("sans destinée qui l'ouvre, le personnage ne tient pas un rôle posé", () => {
    const pool: CastPool = { ...VIVIER_TROIS_MAISONS, people: VIVIER_TROIS_MAISONS.people.map((p) => (p.id === "renaud" ? { ...p, isPlayer: true } : p)) };
    const deces = { pool, mortsDatees: new Map([["orso", 11]]) };
    const roles = (destiny: CityCatchUpInput["destiny"]) => rattraper({ ...deces, destiny }).changed.filter((c) => c.state.houseTrigger).flatMap((c) => Object.values(c.state.roles));
    expect(roles("anonymous")).not.toContain("renaud");
    expect(roles("heroic")).toContain("renaud");
  });
});

describe("un tort légendaire se reporte sur la maison", () => {
  it("à la mort de son auteur, le chef de la maison en répond", () => {
    const t = tort({ id: "wrong:-520:vieux_jorn:dispossession", kind: "dispossession", gravity: "legendaire", week: -520, victimId: "vieux_jorn", authorId: "orso", cause: { kind: "history", id: "h" } });
    const bloc: WrongsBlockData = { __v: 1, live: [t], past: [] };
    const out = reporterSurLesMaisons(bloc, SEULES, MAISON_DE_CHACUN, mort("orso"), 12);
    expect(out.live[0]).toMatchObject({ authorId: "renaud", authorHouseId: "valombre", status: "live" });
    expect(reporterSurLesMaisons(bloc, SEULES, MAISON_DE_CHACUN, faits(), 12)).toBe(bloc);
  });
});

describe("les guerres de l'histoire", () => {
  const resume = {
    presentYear: 354,
    states: [["s-grania", "Grania", 1, null, null, [], [null, 0], []], ["s-vriia", "Vriia", 1, null, null, [], [null, 0], []]],
    towns: [["v-hornver", 1, [[1, "s-grania"]], 0, null, null, null, [], []]],
  } as unknown as HistorySummary;
  const paix = (annee: number, title: string) => ({ id: `history:war_end:${annee}:s-vriia+s-grania`, title, date: { year: annee } });
  it("se lisent dans la chronique : le camp de la ville, ses ennemis, depuis quand", () => {
    const lu = guerresDeLaVille([paix(348, "Paix : victoire de Grania sur Vriia"), paix(352, "Paix : victoire de Vriia sur Grania"), paix(350, "Paix blanche entre Vriia et Grania"), paix(300, "Paix : victoire de Grania sur Vriia")], resume, "v-hornver");
    expect(lu.stateId).toBe("s-grania");
    expect(lu.guerres.map((g) => [g.annees, g.camp, g.ennemis])).toEqual([[2, "vaincu", ["s-vriia"]], [4, "paix_blanche", ["s-vriia"]], [6, "vainqueur", ["s-vriia"]]]);
    expect(guerresDeLaVille([paix(348, "Paix")], null, "v-hornver").guerres).toEqual([]);
  });
});

describe("deux cents semaines", () => {
  /** Des psychés tirées, pour que les réponses varient d'une graine à l'autre. */
  const avecPsyche = (g: number): CastPool => {
    const rng = new SeededRng(g);
    return { ...VIVIER_TROIS_MAISONS, people: VIVIER_TROIS_MAISONS.people.map((p) => ({ ...p, motive: MOTIVES[rng.nextInt(MOTIVES.length)]!, poles: Object.fromEntries(PERSONALITY_POLE_KEYS.map((k) => [k, rng.nextInt(161) - 80])) })) };
  };
  it("les querelles ne vident aucune maison de tous ses membres", () => {
    let querelles = 0;
    const vues = new Set<string>();
    for (let g = 1; g <= 20; g++) {
      const pool = avecPsyche(g);
      let intrigues: IntrigueState[] = [];
      let ids: string[] = [];
      let wrongs: WrongsBlockData = DEFAULT_WRONGS_BLOCK_DATA;
      for (let w = 1; w <= 200; w += 4) {
        const out = rattraper({ pool, gameSeed: g, lastWeek: w - 1, toWeek: w + 3, intrigues, intrigueIds: ids, wrongs, maisons: MAISONS_ESSAI, density: "turbulent", mortsDatees: new Map([["orso", 20]]) });
        for (const c of out.changed) {
          if (c.index === null) {
            intrigues = [...intrigues, c.state];
            ids = [...ids, c.id ?? idProvisoire(c.state)];
          } else intrigues = intrigues.map((s, i) => (i === c.index ? c.state : s));
        }
        wrongs = out.wrongs;
      }
      expect(zWrongsBlockData.safeParse(wrongs).success).toBe(true);
      const etats = personStatesOf(intrigues);
      const partis = new Set([...Object.entries(etats).filter(([, s]) => s !== "ruined").map(([id]) => id), ...wrongs.live.flatMap((t) => t.answers.filter((a) => a.answer === "flee").map((a) => a.carrierId)), "orso"]);
      for (const m of TROIS_MAISONS) expect(Object.keys(m.rangs).filter((id) => !partis.has(id)).length, `graine ${g}, ${m.id}`).toBeGreaterThan(0);
      const deMaison = intrigues.filter((i) => i.houseTrigger);
      querelles += deMaison.length;
      for (const i of deMaison) vues.add(i.templateKey);
      // Un même fait n'ouvre pas deux fois la même querelle.
      const faitsVus = deMaison.map((i) => `${i.templateKey}|${i.houseTrigger!.about}`);
      expect(new Set(faitsVus).size).toBe(faitsVus.length);
    }
    expect(querelles).toBeGreaterThan(40);
    expect(vues.size).toBeGreaterThanOrEqual(4);
    // Vingt mondes sur deux cents semaines : près de cinq secondes sur une machine chargée.
  }, 30_000);
});
