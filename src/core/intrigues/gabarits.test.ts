import { describe, expect, it } from "vitest";
import { MOTIVES } from "../psyche/motives";
import { castIntrigue, chooseIntrigue, type CastPool } from "./casting";
import { INTRIGUE_TEMPLATES } from "./gabarits";
import { isLethalTemplate } from "./gabaritsDeSuite";
import { advanceIntrigue, startIntrigue, thwartIntrigue } from "./progress";
import { castChapter } from "./redThread";
import { VIVIER_DES_GABARITS, VIVIER_ESSAI } from "./vivierEssai";
import { tortsDeLEvenement } from "./wrongs";

const OPTS = { playerMayTakeRoles: false };

describe("la banque des gabarits de départ (V3.2-110)", () => {
  it("compte au moins trente-cinq gabarits aux clés uniques, dont un meurtre", () => {
    expect(INTRIGUE_TEMPLATES.length).toBeGreaterThanOrEqual(35);
    const keys = INTRIGUE_TEMPLATES.map((t) => t.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toEqual(expect.arrayContaining(["meurtre_premedite", "meurtre_de_colere"]));
  });

  it("chaque motif sert au moins deux gabarits", () => {
    for (const m of MOTIVES) {
      const servis = INTRIGUE_TEMPLATES.filter((t) => t.roles[0]!.conditions.some((c) => c.kind === "motive" && c.in.includes(m)));
      expect(servis.length, `motif peu servi : ${m}`).toBeGreaterThanOrEqual(2);
    }
  });

  it("chaque gabarit pose au moins un indice : le personnage peut toujours tomber dessus", () => {
    for (const t of INTRIGUE_TEMPLATES) {
      expect(t.stages.some((s) => s.clues.length > 0), t.key).toBe(true);
    }
  });

  it.each(INTRIGUE_TEMPLATES.map((t) => [t.key, t] as const))("%s trouve preneur et va jusqu'à chacune de ses issues", (_key, t) => {
    const casting = castIntrigue(t, VIVIER_DES_GABARITS, 1, OPTS);
    expect(casting).not.toBeNull();
    const { state } = startIntrigue(casting!, t, 10);
    const abouti = advanceIntrigue(state, t, { personStates: {} }, 10 + 200);
    expect(abouti.state.status).toBe("succeeded");
    expect(abouti.events.filter((e) => e.kind === "stage_started")).toHaveLength(t.stages.length - 1);
    const dejoue = thwartIntrigue(state, t, 11);
    expect(dejoue.state.status).toBe("thwarted");
    // Un effet d'issue qui cite un rôle obligatoire trouve toujours sa personne.
    const facultatifs = new Set(t.roles.filter((r) => casting!.roles[r.key] === null).map((r) => r.key));
    if (facultatifs.size === 0) {
      expect(abouti.events.at(-1)!.effects).toHaveLength(t.outcomes.success.length);
      expect(dejoue.events[0]!.effects).toHaveLength(t.outcomes.failure.length);
    }
  });

  it("aucun gabarit n'a deux issues qui tuent, et moins d'un tiers en ont une", () => {
    const tue = (effets: (typeof INTRIGUE_TEMPLATES)[number]["outcomes"]["success"]) => effets.some((e) => e.kind === "state" && e.state === "dead");
    for (const t of INTRIGUE_TEMPLATES) expect(tue(t.outcomes.success) && tue(t.outcomes.failure), t.key).toBe(false);
    const mortels = INTRIGUE_TEMPLATES.filter((t) => tue(t.outcomes.success) || tue(t.outcomes.failure));
    expect(mortels.length / INTRIGUE_TEMPLATES.length).toBeLessThan(1 / 3);
  });

  it("un gabarit dur n'est jamais tiré quand « thèmes durs » est coupé, et peut l'être sinon", () => {
    const durs = INTRIGUE_TEMPLATES.filter((t) => t.hard === "durs");
    expect(durs.map((t) => t.key)).toEqual(["lynchage"]);
    for (let seed = 0; seed < 30; seed++) {
      expect(chooseIntrigue(durs, VIVIER_DES_GABARITS, seed, OPTS)).toBeNull();
      expect(chooseIntrigue(durs, VIVIER_DES_GABARITS, seed, { ...OPTS, themesDurs: false })).toBeNull();
      expect(chooseIntrigue(durs, VIVIER_DES_GABARITS, seed, { ...OPTS, themesDurs: true })?.templateKey).toBe("lynchage");
    }
  });

  it("le fil rouge respecte le même réglage", () => {
    const durs = INTRIGUE_TEMPLATES.filter((t) => t.hard === "durs");
    const pool: CastPool = { ...VIVIER_DES_GABARITS, people: [...VIVIER_DES_GABARITS.people, { id: "pj", siteId: VIVIER_ESSAI.siteId, motive: null, archetype: null, poles: {}, isPlayer: true }] };
    const chapitre = { thread: { seed: 4, chapters: [{ level: 1 }] }, chapter: 0, templates: durs, pool, playerId: "pj" };
    expect(castChapter(chapitre)).toBeNull();
    expect(castChapter({ ...chapitre, themesDurs: true })?.templateKey).toBe("lynchage");
  });

  it("un meurtre se tire quel que soit le réglage : seul le récit change", () => {
    const meurtres = INTRIGUE_TEMPLATES.filter((t) => t.key.startsWith("meurtre_"));
    expect(meurtres.every((t) => t.hard === undefined && isLethalTemplate(t))).toBe(true);
    expect(chooseIntrigue(meurtres, VIVIER_DES_GABARITS, 1, OPTS)).not.toBeNull();
  });

  it("aucun enfant ne tient un rôle : une intrigue peut blesser ou tuer", () => {
    const enfants: CastPool = { ...VIVIER_DES_GABARITS, people: VIVIER_DES_GABARITS.people.map((p) => (p.id === "rivale_sanne" ? { ...p, archetype: "enfant" } : p)) };
    const colere = INTRIGUE_TEMPLATES.find((t) => t.key === "meurtre_de_colere")!;
    expect(castIntrigue(colere, VIVIER_DES_GABARITS, 1, OPTS)?.roles.cible).toBe("rivale_sanne");
    expect(castIntrigue(colere, enfants, 1, OPTS)).toBeNull();
  });

  it("sans prisonnier ni tort dans la ville, l'évasion, le témoin gênant et la dette de sang ne trouvent personne", () => {
    for (const key of ["evasion_d_un_prisonnier", "temoin_genant", "dette_de_sang"]) {
      const t = INTRIGUE_TEMPLATES.find((g) => g.key === key)!;
      expect(castIntrigue(t, { ...VIVIER_DES_GABARITS, absents: [], torts: [] }, 1, OPTS), key).toBeNull();
    }
  });

  it.each([
    ["meurtre_premedite", ["death"], []],
    ["meurtre_de_colere", ["death"], ["humiliation"]],
    ["adultere_decouvert", ["dishonor", "abandonment"], []],
    ["usurpation_d_identite", ["theft"], []],
    ["faux_heritier", ["dispossession"], ["dishonor"]],
    ["incendie_criminel", ["ruin"], []],
    ["enlevement_contre_rancon", ["theft"], []],
    ["corruption_d_un_juge", ["dispossession"], ["dishonor"]],
    ["duel", ["injury"], ["humiliation"]],
    ["desertion", ["broken_oath"], []],
    ["pacte_avec_une_puissance", ["abduction"], ["dishonor"]],
    ["detournement_d_un_bien_commun", ["theft"], []],
    ["lynchage", ["death"], ["humiliation"]],
    ["evasion_d_un_prisonnier", ["betrayal"], []],
    ["dette_de_sang", ["injury"], ["broken_oath"]],
    ["temoin_genant", ["abduction"], []],
  ])("%s écrit les torts de ses issues", (key, reussite, echec) => {
    const t = INTRIGUE_TEMPLATES.find((g) => g.key === key)!;
    const { state } = startIntrigue(castIntrigue(t, VIVIER_DES_GABARITS, 1, OPTS)!, t, 10);
    const fin = advanceIntrigue(state, t, { personStates: {} }, 210);
    expect(tortsDeLEvenement(fin.events.at(-1)!, fin.state, t, "i").map((x) => x.kind)).toEqual(reussite);
    const rate = thwartIntrigue(state, t, 11);
    expect(tortsDeLEvenement(rate.events[0]!, rate.state, t, "i").map((x) => x.kind)).toEqual(echec);
  });

  it("une ville calme, sans pègre ni crise, n'ouvre pas les gabarits qui les exigent", () => {
    const calme = { ...VIVIER_ESSAI, regime: {} };
    for (const key of ["complot_contre_le_pouvoir", "contrebande", "extorsion_du_quartier"]) {
      const t = INTRIGUE_TEMPLATES.find((g) => g.key === key)!;
      expect(castIntrigue(t, calme, 1, OPTS), key).toBeNull();
    }
  });

  it("le tirage d'une intrigue est reproductible et varie avec la graine", () => {
    const vus = new Set<string>();
    for (let seed = 0; seed < 30; seed++) {
      const a = chooseIntrigue(INTRIGUE_TEMPLATES, VIVIER_ESSAI, seed, OPTS);
      expect(a).toEqual(chooseIntrigue(INTRIGUE_TEMPLATES, VIVIER_ESSAI, seed, OPTS));
      vus.add(a!.templateKey);
    }
    expect(vus.size).toBeGreaterThan(3);
  });
});
