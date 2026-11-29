import { describe, expect, it } from "vitest";
import { castIntrigue } from "./casting";
import { catchUpCity, effectsSoFar, personStatesOf, MAX_CATCH_UP_WEEKS, type CityCatchUpInput } from "./catchUp";
import { INTRIGUE_TEMPLATES } from "./gabarits";
import { startIntrigue, type IntrigueState } from "./progress";
import { VIVIER_ESSAI } from "./vivierEssai";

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
