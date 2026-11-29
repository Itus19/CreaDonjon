import { describe, expect, it } from "vitest";
import { castIntrigue } from "./casting";
import { INTRIGUE_TEMPLATES } from "./gabarits";
import { advanceIntrigue, hastenIntrigue, startIntrigue, thwartIntrigue, zIntrigueState, type IntrigueWorld } from "./progress";
import type { IntrigueTemplate } from "./template";
import { VIVIER_ESSAI } from "./vivierEssai";

const OPTS = { playerMayTakeRoles: false };
const tpl = (key: string): IntrigueTemplate => INTRIGUE_TEMPLATES.find((t) => t.key === key)!;
const CALME: IntrigueWorld = { personStates: {} };

function naissance(key: string, week = 100) {
  const template = tpl(key);
  const casting = castIntrigue(template, VIVIER_ESSAI, 1, OPTS)!;
  return { template, casting, ...startIntrigue(casting, template, week) };
}

describe("startIntrigue", () => {
  it("ouvre la première étape, avec ses indices sur les vraies personnes", () => {
    const { state, events, casting } = naissance("vengeance_ancienne");
    expect(zIntrigueState.parse(state)).toEqual(state);
    expect(state.status).toBe("active");
    expect(state.stage).toBe(0);
    expect(state.stageEndsWeek).toBeGreaterThan(100);
    expect(events).toHaveLength(1);
    expect(events[0]!.kind).toBe("stage_started");
    expect(events[0]!.stageKey).toBe("guet");
    // L'indice de la première étape est posé dans un lieu de la ville, pas sur un rôle.
    expect(events[0]!.clues[0]).toMatchObject({ key: "silhouette", place: "street" });
    expect(casting.roles.instigateur).toBe(state.roles.instigateur);
  });

  it("même distribution, même semaine : même déroulé", () => {
    expect(naissance("chantage")).toEqual(naissance("chantage"));
  });
});

describe("advanceIntrigue", () => {
  it("une intrigue ignorée aboutit, et ses effets d'issue désignent les personnes", () => {
    const { template, state } = naissance("vengeance_ancienne");
    const { state: fin, events } = advanceIntrigue(state, template, CALME, 100 + 3 * 52);
    expect(fin.status).toBe("succeeded");
    expect(fin.endedWeek).not.toBeNull();
    expect(events.map((e) => e.kind)).toEqual(["stage_started", "stage_started", "succeeded"]);
    const issue = events.at(-1)!;
    expect(issue.effects).toContainEqual({ kind: "state", person: state.roles.cible, state: "dead" });
  });

  it("n'avance pas avant la fin de l'étape en cours, et deux appels pour la même semaine ne rejouent rien", () => {
    const { template, state } = naissance("chantage");
    const avant = advanceIntrigue(state, template, CALME, state.stageEndsWeek - 1);
    expect(avant.state).toEqual(state);
    expect(avant.events).toEqual([]);
    const une = advanceIntrigue(state, template, CALME, state.stageEndsWeek);
    const deux = advanceIntrigue(une.state, template, CALME, state.stageEndsWeek);
    expect(une.state.stage).toBe(1);
    expect(deux.events).toEqual([]);
  });

  it("le rattrapage d'un an se fait d'un coup, et donne le même résultat que semaine par semaine", () => {
    const { template, state } = naissance("contrebande");
    const dUnCoup = advanceIntrigue(state, template, CALME, 100 + 52);
    let pasAPas = state;
    const evenements = [];
    for (let w = 101; w <= 152; w++) {
      const r = advanceIntrigue(pasAPas, template, CALME, w);
      pasAPas = r.state;
      evenements.push(...r.events);
    }
    expect(dUnCoup.state).toEqual(pasAPas);
    expect(dUnCoup.events).toEqual(evenements);
  });

  it("une intrigue dont l'instigateur meurt s'éteint, sans les effets d'un échec", () => {
    const { template, state } = naissance("vengeance_ancienne");
    const monde: IntrigueWorld = { personStates: { [state.roles.instigateur!]: "dead" } };
    const { state: fin, events } = advanceIntrigue(state, template, monde, state.stageEndsWeek);
    expect(fin.status).toBe("fizzled");
    expect(events).toEqual([expect.objectContaining({ kind: "fizzled", effects: [], reason: "instigator_lost" })]);
  });

  it("une cible disparue éteint aussi l'intrigue ; une victime touchée par l'intrigue elle-même, non", () => {
    const vengeance = naissance("vengeance_ancienne");
    const cibleMorte: IntrigueWorld = { personStates: { [vengeance.state.roles.cible!]: "dead" } };
    expect(advanceIntrigue(vengeance.state, vengeance.template, cibleMorte, vengeance.state.stageEndsWeek).state.status).toBe("fizzled");

    // La disparition rend son « disparu » introuvable dès la première étape : c'est son propre effet.
    const disparition = naissance("disparition");
    expect(disparition.events[0]!.effects).toContainEqual({ kind: "state", person: disparition.state.roles.disparu, state: "missing" });
    const monde: IntrigueWorld = { personStates: { [disparition.state.roles.disparu!]: "missing" } };
    expect(advanceIntrigue(disparition.state, disparition.template, monde, 100 + 52).state.status).toBe("succeeded");
  });

  it("un rôle facultatif resté vide fait tomber ses indices et ses effets", () => {
    const { template, casting, state } = naissance("rivalite_de_guildes");
    expect(casting.roles.apprenti).toBeNull();
    const { events } = advanceIntrigue(state, template, CALME, 100 + 52);
    for (const e of events) {
      for (const c of e.clues) expect(c.person ?? c.place).toBeTruthy();
      for (const f of e.effects) expect(JSON.stringify(f)).not.toContain("null");
    }
  });
});

describe("thwartIntrigue", () => {
  it("contrecarrée, l'intrigue échoue et applique ses effets d'échec, une seule fois", () => {
    const { template, state } = naissance("vengeance_ancienne");
    const { state: fin, events } = thwartIntrigue(state, template, 102);
    expect(fin.status).toBe("thwarted");
    expect(events[0]!.effects).toContainEqual({ kind: "state", person: state.roles.instigateur, state: "imprisoned" });
    expect(thwartIntrigue(fin, template, 103).events).toEqual([]);
    expect(advanceIntrigue(fin, template, CALME, 500).events).toEqual([]);
  });
});

describe("hastenIntrigue (V3.2-112)", () => {
  it("aidée, l'étape en cours se termine cette semaine : l'intrigue avance au prochain passage", () => {
    const { template, state } = naissance("vengeance_ancienne", 100);
    expect(state.stageEndsWeek).toBeGreaterThan(100);
    const aidee = hastenIntrigue(state, 100);
    expect(aidee.stageEndsWeek).toBe(100);
    expect(advanceIntrigue(aidee, template, CALME, 101).state.stage).toBeGreaterThan(state.stage);
  });

  it("ne recule jamais une échéance déjà plus proche, et laisse une intrigue finie telle quelle", () => {
    const { template, state } = naissance("vengeance_ancienne", 100);
    expect(hastenIntrigue(state, state.stageEndsWeek + 5)).toEqual(state);
    const fin = thwartIntrigue(state, template, 101).state;
    expect(hastenIntrigue(fin, 101)).toEqual(fin);
  });
});

describe("la banque et l'avancement", () => {
  it("aucune étape ne met l'instigateur ou une cible hors jeu : seule l'issue le peut", () => {
    for (const t of INTRIGUE_TEMPLATES) {
      const protege = new Set(t.roles.filter((r) => r.kind === "instigator" || r.kind === "target").map((r) => r.key));
      for (const s of t.stages) {
        for (const e of s.effects) {
          if (e.kind === "state") expect(protege.has(e.role), `${t.key}/${s.key}`).toBe(false);
        }
      }
    }
  });
});
