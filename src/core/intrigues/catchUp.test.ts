import { describe, expect, it } from "vitest";
import { castIntrigue } from "./casting";
import { catchUpCity, consignerLesTorts, effectsSoFar, personStatesOf, MAX_CATCH_UP_WEEKS, type CityCatchUpInput } from "./catchUp";
import { INTRIGUE_TEMPLATES } from "./gabarits";
import { departsAnnonces, plusUnDepart, suitesTropNombreuses } from "./germination";
import { startIntrigue, thwartIntrigue, type IntrigueState } from "./progress";
import { VIVIER_DES_GABARITS, VIVIER_ESSAI } from "./vivierEssai";
import type { Wrong } from "./wrongs";

const base = (over: Partial<CityCatchUpInput> = {}): CityCatchUpInput => ({
  pool: VIVIER_ESSAI,
  population: 5_000,
  intrigues: [],
  density: "ordinary",
  destiny: "anonymous",
  gameSeed: 42,
  lastWeek: 100,
  toWeek: 101,
  ...over,
});

const tpl = (key: string) => INTRIGUE_TEMPLATES.find((t) => t.key === key)!;

describe("catchUpCity : la germination", () => {
  it("une ville sans intrigue en voit naître une, distribuée parmi ses habitants", () => {
    const out = catchUpCity(base());
    const nees = out.changed.filter((c) => c.index === null);
    expect(nees.length).toBeGreaterThanOrEqual(1);
    expect(nees[0]!.state.siteId).toBe(VIVIER_ESSAI.siteId);
    expect(nees[0]!.state.startedWeek).toBe(101);
    expect(out.lastWeek).toBe(101);
  });

  it("à graine fixe : le même rattrapage donne les mêmes intrigues", () => {
    expect(catchUpCity(base({ toWeek: 120 }))).toEqual(catchUpCity(base({ toWeek: 120 })));
  });

  it("ne dépasse pas la cible de la densité", () => {
    const calme = catchUpCity(base({ density: "calm", toWeek: 126 }));
    const actives = calme.changed.filter((c) => c.state.status === "active");
    // Ville moyenne au régime neutre : une intrigue au plus en paisible (0,5 arrondi).
    expect(actives.length).toBeLessThanOrEqual(1);
  });

  it("rejoué après un tour annulé, ne fait pas naître une seconde fois les mêmes intrigues", () => {
    const premier = catchUpCity(base({ toWeek: 130, density: "turbulent" }));
    const nees = premier.changed.map((c) => c.state);
    const rejoue = catchUpCity(base({ toWeek: 130, density: "turbulent", intrigues: nees }));
    expect(rejoue.changed.filter((c) => c.index === null)).toEqual([]);
  });

  it("ne refait rien pour une semaine déjà rattrapée", () => {
    const out = catchUpCity(base({ lastWeek: 101, toWeek: 101 }));
    expect(out.changed).toEqual([]);
  });

  it("une première visite donne à la ville quelques semaines d'avance, pas un an", () => {
    const out = catchUpCity(base({ lastWeek: null, toWeek: 200 }));
    for (const c of out.changed) expect(c.state.startedWeek).toBeGreaterThanOrEqual(192);
  });
});

describe("catchUpCity : l'avancement", () => {
  it("une intrigue ignorée aboutit à la date prévue", () => {
    const template = tpl("vengeance_ancienne");
    const { state } = startIntrigue(castIntrigue(template, VIVIER_ESSAI, 1, { playerMayTakeRoles: false })!, template, 100);
    const out = catchUpCity(base({ intrigues: [state], lastWeek: 100, toWeek: 200, density: "calm" }));
    const suivie = out.changed.find((c) => c.index === 0)!;
    expect(suivie.state.status).toBe("succeeded");
    expect(suivie.events.at(-1)!.kind).toBe("succeeded");
  });

  it("une intrigue dont l'instigateur meurt s'arrête", () => {
    const template = tpl("vengeance_ancienne");
    const { state } = startIntrigue(castIntrigue(template, VIVIER_ESSAI, 1, { playerMayTakeRoles: false })!, template, 100);
    const out = catchUpCity(base({ intrigues: [state], lastWeek: 100, toWeek: 200, density: "calm", outOfPlay: { [state.roles.instigateur!]: "dead" } }));
    expect(out.changed.find((c) => c.index === 0)!.state.status).toBe("fizzled");
  });

  it("le rattrapage d'un an d'absence reste borné", () => {
    const out = catchUpCity(base({ lastWeek: 100, toWeek: 152, density: "turbulent" }));
    expect(out.weeksSimulated).toBe(MAX_CATCH_UP_WEEKS);
    // Les intrigues nées pendant l'absence le sont dans la fenêtre rattrapée.
    for (const c of out.changed) expect(c.state.startedWeek).toBeGreaterThan(152 - MAX_CATCH_UP_WEEKS);
    const dixAns = catchUpCity(base({ lastWeek: 100, toWeek: 620, density: "turbulent" }));
    expect(dixAns.weeksSimulated).toBe(MAX_CATCH_UP_WEEKS);
  });

  it("n'avance pas les intrigues d'une autre ville, mais écarte leurs instigateurs", () => {
    const ailleurs: IntrigueState = {
      __v: 1,
      templateKey: "chantage",
      siteId: "autre-ville",
      roles: { instigateur: VIVIER_ESSAI.people[0]!.id },
      seed: 1,
      status: "active",
      stage: 0,
      stageEndsWeek: 101,
      startedWeek: 90,
      endedWeek: null,
    };
    const out = catchUpCity(base({ intrigues: [ailleurs], toWeek: 140 }));
    expect(out.changed.some((c) => c.index === 0)).toBe(false);
    for (const c of out.changed) expect(c.state.roles.instigateur).not.toBe(VIVIER_ESSAI.people[0]!.id);
  });
});

describe("personStatesOf et effectsSoFar", () => {
  it("relit l'état des personnes dans les intrigues passées, sans le stocker", () => {
    const template = tpl("vengeance_ancienne");
    const { state } = startIntrigue(castIntrigue(template, VIVIER_ESSAI, 1, { playerMayTakeRoles: false })!, template, 100);
    const finie = catchUpCity(base({ intrigues: [state], toWeek: 200, density: "calm" })).changed.find((c) => c.index === 0)!.state;
    const etats = personStatesOf([finie]);
    const touches = effectsSoFar(finie, template).filter((e) => e.kind === "state");
    expect(touches.length).toBeGreaterThan(0);
    for (const e of touches) if (e.kind === "state") expect(etats[e.person]).toBe(e.state);
  });
});

describe("V4-241 : rendre une personne, faire parler un témoin, borner les suites", () => {
  it("la personne enlevée est hors jeu pendant l'affaire, et rendue à la ville à chacune des deux issues", () => {
    const template = tpl("enlevement_contre_rancon");
    const { state } = startIntrigue(castIntrigue(template, VIVIER_DES_GABARITS, 1, { playerMayTakeRoles: false })!, template, 100);
    const victime = state.roles.victime!;
    const cachee = { ...state, stage: 2 };
    expect(personStatesOf([cachee])[victime]).toBe("missing");
    expect(personStatesOf([{ ...cachee, status: "succeeded" }])[victime]).toBeUndefined();
    expect(personStatesOf([{ ...cachee, status: "thwarted" }])[victime]).toBeUndefined();
  });

  it("le témoin qu'on n'a pas su faire taire parle : qui porte le tort apprend l'auteur", () => {
    const template = tpl("temoin_genant");
    const { state } = startIntrigue(castIntrigue(template, VIVIER_DES_GABARITS, 1, { playerMayTakeRoles: false })!, template, 100);
    const { instigateur, temoin } = state.roles as Record<string, string>;
    const tort: Wrong = { id: "wrong:90:mort:death", kind: "death", gravity: "marquant", week: 90, siteId: state.siteId, victimId: "mort", authorId: instigateur!, knownBy: [temoin!], cause: { kind: "deed", id: "d" }, rank: 0, status: "live", answers: [] };
    const autre: Wrong = { ...tort, id: "wrong:91:mort2:death", victimId: "mort2", knownBy: [] };
    const bloc = { __v: 1 as const, live: [tort, autre], past: [] };
    const relations = [{ from: "veuve", type: "married_to", to: "mort" }, { from: "frere", type: "sibling_of", to: "mort2" }];
    const out = consignerLesTorts(bloc, thwartIntrigue(state, template, 101), template, "i", null, undefined, relations);
    expect(out.live[0]!.knownBy).toEqual([temoin, "veuve"]);
    // Ce que le témoin ne savait pas reste ignoré.
    expect(out.live[1]!.knownBy).toEqual([]);
  });

  it("plus de la moitié des dernières naissances répondaient à un tort : le hasard passe d'abord", () => {
    const nee = (startedWeek: number, wrongId?: string) => ({ startedWeek, ...(wrongId ? { wrongId } : {}) });
    expect(suitesTropNombreuses([1, 2, 3, 4].map((w) => nee(w, "w")))).toBe(false);
    expect(suitesTropNombreuses([nee(1), nee(2), nee(3), nee(4, "w"), nee(5, "w"), nee(6, "w")])).toBe(false);
    expect(suitesTropNombreuses([nee(1), nee(2), nee(3, "w"), nee(4, "w"), nee(5, "w"), nee(6, "w")])).toBe(true);
  });

  it("une ville dont le quart des gens manque ne perd plus personne ; ceux qu'une intrigue en cours va ôter comptent déjà", () => {
    const vivier = { siteId: "v", people: Array.from({ length: 12 }, (_, i) => ({ id: `p${i}`, siteId: "v", motive: null, archetype: null, poles: {}, isPlayer: false })) };
    expect(plusUnDepart(vivier, { p0: "dead", p1: "dead" })).toBe(false);
    expect(plusUnDepart(vivier, { p0: "dead", p1: "dead", p2: "fled" })).toBe(true);
    expect([...departsAnnonces([{ templateKey: "meurtre_premedite", roles: { instigateur: "a", cible: "b" } }], (k) => tpl(k))]).toEqual(["b"]);
  });

  it("le rattrapage n'ouvre pas de lynchage quand « thèmes durs » est coupé", () => {
    const vus = (themesDurs: boolean) => {
      const cles = new Set<string>();
      for (let gameSeed = 1; gameSeed <= 40; gameSeed++) {
        const out = catchUpCity({ ...base(), templates: [tpl("lynchage"), tpl("duel")], gameSeed, density: "turbulent", themesDurs, lastWeek: 0, toWeek: 20 });
        for (const c of out.changed) cles.add(c.state.templateKey);
      }
      return cles;
    };
    expect(vus(false).has("lynchage")).toBe(false);
    expect(vus(true).has("lynchage")).toBe(true);
  });

  it("à la longue, une ville tire les trois gabarits qui lisent son passé : une évasion, un témoin gênant, une dette de sang", () => {
    const vus = new Set<string>();
    for (let gameSeed = 1; gameSeed <= 60 && vus.size < 3; gameSeed++) {
      let intrigues: IntrigueState[] = [];
      let wrongs: CityCatchUpInput["wrongs"];
      for (let w = 26; w <= 104; w += 26) {
        const out = catchUpCity({ ...base(), intrigues, gameSeed, density: "ordinary", lastWeek: w - 26, toWeek: w, ...(wrongs ? { wrongs } : {}) });
        intrigues = [...intrigues.map((s, i) => out.changed.find((c) => c.index === i)?.state ?? s), ...out.changed.filter((c) => c.index === null).map((c) => c.state)];
        wrongs = out.wrongs;
      }
      for (const i of intrigues) if (["evasion_d_un_prisonnier", "temoin_genant", "dette_de_sang"].includes(i.templateKey)) vus.add(i.templateKey);
    }
    expect([...vus].sort()).toEqual(["dette_de_sang", "evasion_d_un_prisonnier", "temoin_genant"]);
  });
});
