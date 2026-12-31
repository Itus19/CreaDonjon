import { describe, expect, it } from "vitest";
import { deriveSeed } from "../../seed";
import type { Decideur } from "../../sieges";
import type { AbstractWorld } from "../../world";
import { vivreLAbsence } from "../absence";
import { MONDE_ESSAI } from "../mondeEssai";
import { grandMonde } from "../grandMondeEssai";
import { bancCourt, regnesEnCours } from "./coherence/bancCourt";
import { quiFaceA } from "./decideurs";
import type { WorldSimState } from "./etat";
import { depuisInstantane, versInstantane } from "./instantane";
import { indexerMonde } from "./monde";
import { avancerDesAnnees, runSimulation } from "./pas";
import { acceder, CERCLE_MAX, cleDuVivant, DEBORDE, monter, retomber, tenirLeCercle, travailDuPresent, vivreLesSaisons, type PresentDecide, type VivantSim } from "./vivants";

/** V4-364 — le présent décidé. */
const vivent: AbstractWorld = { ...grandMonde(), personnes: "vivent", politique: "alive", diplomatie: "alive" };
const histoire = runSimulation(vivent, { years: 400, instantane: true });
const present = histoire.instantane!;
const regnants = regnesEnCours(histoire.journal.slice(0, histoire.journalAuPresent));
const autourDe = (etat: string, plus: Partial<PresentDecide> = {}): PresentDecide => ({ etats: [etat], graineDuPasse: vivent.seed, regnants, tronesDuPersonnage: [], especes: new Map(), ...plus });
const centre = present.states[present.politique.maitre.find((m) => m >= 0)!]!.id;

function monter1(state: WorldSimState, qui = autourDe(centre)) {
  const monde = indexerMonde(vivent);
  const t = travailDuPresent(qui);
  monde.personnes!.present = t;
  tenirLeCercle(state, monde, t, state.year);
  return { monde, t };
}

describe("le cercle (V4-364)", () => {
  it("suit au plus soixante personnes : les trônes du royaume et des voisins, leurs héritages, leurs armées, leurs grandes maisons", () => {
    const { t } = monter1(structuredClone(present));
    expect(t.par.size).toBeLessThanOrEqual(CERCLE_MAX);
    expect(t.par.has(cleDuVivant("throne", centre))).toBe(true);
    const genres = new Set([...t.par.values()].map((v) => v.genre));
    expect([...genres].sort()).toEqual(["command", "heir", "house", "throne"]);
    expect(t.cercle.size).toBeGreaterThan(1);
  });

  it("personne ne décide à la place du personnage sur son trône", () => {
    const { t } = monter1(structuredClone(present), autourDe(centre, { tronesDuPersonnage: [centre] }));
    expect(t.par.has(cleDuVivant("throne", centre))).toBe(false);
    expect(t.cercle.has(present.states.findIndex((s) => s.id === centre))).toBe(false);
  });

  it("qui sort du cercle reprend un règne à fin tirée d'avance", () => {
    const state = structuredClone(present);
    monter1(state);
    const e = state.states.findIndex((s) => s.id === centre);
    state.states[e]!.reignEnd = state.year - 3;
    monter1(state, autourDe("nulle-part"));
    expect(state.personnes!.vivants).toEqual([]);
    expect(state.states[e]!.reignEnd).toBeGreaterThan(state.year);
  });
});

describe("une envie, une patience (V4-364)", () => {
  const v = (graine: number): VivantSim => ({ genre: "throne", id: "x", rang: 1, graine, naissance: 0, sante: "well", unie: false, enfants: 0, envies: {} });

  it("monte sans dé, déborde à une saison donnée, retombe quand la décision est prise", () => {
    const p = { ...v(1), envies: { "war:2": 0 } };
    const saisons = Array.from({ length: 5 }, () => monter(p, "war:2", 0.21));
    expect(saisons.slice(0, 4)).toEqual([null, null, null, null]);
    expect(saisons[4]).toBe(3);
    expect(p.envies["war:2"]).toBe(DEBORDE);
    retomber(p, "war:2");
    expect(monter(p, "war:2", 0)).toBeNull();
    expect(monter(p, "war:2", 1)).toBe(3);
  });

  it("garde la cadence de l'histoire : sur beaucoup de gens, autant de décisions que le taux en promettait", () => {
    let n = 0;
    for (let k = 0; k < 2_000; k++) {
      const p = v(deriveSeed(7, "cadence", k));
      for (let an = 0; an < 10; an++) if (monter(p, "war:1", 0.02) !== null) {
        n += 1;
        retomber(p, "war:1");
      }
    }
    expect(n / 20_000).toBeGreaterThan(0.018);
    expect(n / 20_000).toBeLessThan(0.022);
  });
});

/** Ce que ferait ce trône devant la même occasion, année après année. */
function devantLaGuerre(paix: boolean, fondement: readonly string[], ans = 30): { annee: number; par: Decideur } | null {
  const state = structuredClone(present);
  const { monde, t } = monter1(state);
  const e = state.states.findIndex((s) => s.id === centre);
  const v = t.par.get(cleDuVivant("throne", centre))!;
  // Deux graines de caractère choisies aux deux bouts, la même situation, la même envie au départ.
  const graines = Array.from({ length: 200 }, (_, k) => k + 1).map((graine) => {
    monde.personnes!.lues.clear();
    monde.personnes!.ecarts.clear();
    v.graine = graine;
    return { graine, facteur: quiFaceA(state, monde, "war", e, 0, 9_000, e === 0 ? 1 : 0, () => true).facteur };
  }).sort((a, b) => a.facteur - b.facteur);
  v.graine = (paix ? graines[0] : graines.at(-1))!.graine;
  monde.personnes!.ecarts.clear();
  const cible = e === 0 ? 1 : 0;
  v.envies = { [`war:${cible}`]: 0 };
  t.frein.fill(1);
  for (let k = 1; k <= ans; k++) {
    t.grands.clear();
    const qui = quiFaceA(state, monde, "war", e, 0, 9_000 + k, cible, () => true);
    if (qui.veut(0.06, 0.99, fondement)) return { annee: k, par: qui.signer().par! };
  }
  return null;
}

describe("décider pour de bon (V4-364)", () => {
  it("deux trônes opposés, la même situation : l'un fait la guerre bien avant l'autre, chacun avec sa raison", () => {
    const dur = devantLaGuerre(false, ["war_end:350:a"])!;
    const doux = devantLaGuerre(true, ["war_end:350:a"]);
    expect(dur.annee).toBeLessThan(15);
    expect(doux?.annee ?? 99).toBeGreaterThan(dur.annee + 5);
    expect(dur.par.raisons.length).toBeGreaterThan(0);
    expect(dur.par).toMatchObject({ genre: "throne", id: centre, fondement: ["war_end:350:a"] });
    expect(dur.par.saison).toBeGreaterThanOrEqual(0);
  });

  it("la raison exigée : sans un fait du journal, la guerre n'est pas dans ses choix", () => {
    expect(devantLaGuerre(false, [], 200)).toBeNull();
  });

  it("le budget : un seul grand fait par royaume et par an, l'envie attend l'année suivante", () => {
    const state = structuredClone(present);
    const { monde, t } = monter1(state);
    const e = state.states.findIndex((s) => s.id === centre);
    const cible = e === 0 ? 1 : 0;
    t.par.get(cleDuVivant("throne", centre))!.envies[`war:${cible}`] = DEBORDE - 1;
    t.frein.fill(1);
    t.grands.add(e);
    expect(quiFaceA(state, monde, "war", e, 0, 9_000, cible, () => true).veut(0.5, 0, ["famine:1:r"])).toBe(false);
    t.grands.clear();
    const qui = quiFaceA(state, monde, "war", e, 0, 9_001, cible, () => true);
    expect(qui.veut(0.5, 0, ["famine:1:r"])).toBe(true);
    qui.signer();
    expect(t.grands.has(e)).toBe(true);
  });

  it("le frein de retour : un royaume en guerre, ruiné ou trop grand se retient, et le trop grand inquiète ses voisins", () => {
    const state = structuredClone(present);
    const e = state.states.findIndex((s) => s.id === centre);
    state.guerres.enCours = [];
    state.economie.tresor[e] = 1;
    const calme = monter1(state).t.frein[e]!;
    state.economie.tresor[e] = -1;
    expect(monter1(state).t.frein[e]).toBeCloseTo(calme / 2);
    state.politique.maitre = state.politique.maitre.map(() => e);
    const { t } = monter1(state);
    expect(t.frein[e]!).toBeLessThan(calme / 2);
    expect(t.menace[e]).toBe(2);
  });
});

describe("la mort ouvre la succession (V4-364)", () => {
  const suite = avancerDesAnnees(present, vivent, 25, [], autourDe(centre));

  it("près du personnage, un règne ne finit que par la mort d'une personne suivie ou par un coup de force", () => {
    const fins = suite.events.filter((e) => e.kind === "ruler_death" && e.stateId === centre);
    const proches = suite.events.filter((e) => e.kind === "ruler_death" && e.cause?.kind === "vie_du_monde");
    expect(proches.length).toBeGreaterThan(1);
    for (const e of fins) expect(["vie_du_monde", "contestation"]).toContain(e.cause?.kind);
  });

  it("une date de fin de règne tirée d'avance n'y tue plus personne", () => {
    const state = structuredClone(present);
    const { t } = monter1(state);
    for (const e of t.cercle) state.states[e]!.reignEnd = state.year;
    const un = avancerDesAnnees(state, vivent, 1, [], autourDe(centre));
    const cercle = new Set([...t.cercle].map((e) => state.states[e]!.id));
    for (const e of un.events) if (e.kind === "ruler_death" && cercle.has(e.stateId)) expect(["vie_du_monde", "contestation"]).toContain(e.cause?.kind);
  });

  it("l'enfant qui monte sur le trône garde son caractère et son âge", () => {
    const state = structuredClone(present);
    const { t } = monter1(state);
    const e = [...t.cercle].find((x) => t.par.has(cleDuVivant("heir", state.states[x]!.id)))!;
    const id = state.states[e]!.id;
    const enfant = t.par.get(cleDuVivant("heir", id))!;
    state.states[e]!.reignOrdinal += 1;
    acceder(state, t, e, state.year, false);
    expect(t.par.get(cleDuVivant("throne", id))).toMatchObject({ graine: enfant.graine, naissance: enfant.naissance, rang: state.states[e]!.reignOrdinal });
  });

  it("les noces, les naissances et les maladies d'un trône se racontent, une ligne chacune", () => {
    const titres = suite.events.flatMap((e) => (e.kind === "played_fact" && e.fact === "vie_de_cour" ? [e.title] : []));
    expect(titres.length).toBeGreaterThan(0);
    expect(titres.every((x) => x !== null && x.length > 10)).toBe(true);
  });

  it("une mort causée par le personnage passe avant celle du fil", () => {
    const state = structuredClone(present);
    const { t } = monter1(state);
    const faits = vivreLesSaisons(state, t, state.year, [{ id: `mort_de_notable:${state.year}:x`, genre: "mort_de_notable", annee: state.year, saison: 0, etat: centre, force: 0.15, source: "personnage", rang: "souverain" }]);
    expect(faits.some((f) => f.genre === "mort_de_notable" && f.etat === centre)).toBe(false);
  });
});

describe("le présent décidé tient (V4-364)", () => {
  it("dix fois un an valent dix ans, l'instantané compris", () => {
    const dix = avancerDesAnnees(present, vivent, 10, [], autourDe(centre));
    const un = Array.from({ length: 10 }).reduce<{ state: WorldSimState; events: typeof dix.events }>((r) => {
      const an = avancerDesAnnees(r.state, vivent, 1, [], autourDe(centre));
      return { state: an.state, events: [...r.events, ...an.events] };
    }, { state: present, events: [] });
    expect(un.events).toEqual(dix.events);
    expect(un.state.personnes).toEqual(dix.state.personnes);
    const garde = versInstantane(dix.state);
    expect(garde.etat.personnes!.vivants!.length).toBeLessThanOrEqual(CERCLE_MAX);
    expect(depuisInstantane(garde).personnes!.vivants).toEqual(dix.state.personnes!.vivants);
  });

  it("aux autres crans, et sans personnage, rien ne change", () => {
    const decident = { ...vivent, personnes: "decident" as const };
    const sans = avancerDesAnnees(present, decident, 8);
    expect(avancerDesAnnees(present, decident, 8, [], autourDe(centre))).toEqual(sans);
    expect(avancerDesAnnees(present, vivent, 8)).toEqual(sans);
    expect(sans.state.personnes!.vivants).toBeUndefined();
  });

  it("le passé d'un monde « vivent » est celui de « décident »", () => {
    const [a, b] = (["vivent", "decident"] as const).map((personnes) => runSimulation({ ...MONDE_ESSAI, personnes }, { years: 200 }).journal);
    expect(a).toEqual(b);
  });

  it("au banc court, chaque grande décision a sa raison, une par royaume et par an, et personne n'avale ses voisins", () => {
    const { decide } = bancCourt(vivent, present, regnants, centre, 20);
    expect(decide.gens).toBeLessThanOrEqual(CERCLE_MAX);
    expect([decide.sansRaison, decide.enTrop]).toEqual([0, 0]);
    expect(decide.croissance).toBeLessThan(2);
  });

  it("à l'absence, le MJ lit qui a décidé et pourquoi ; la frise ne le dit pas", () => {
    const ici = { etat: centre, villesConnuesProches: new Set<string>() };
    const r = vivreLAbsence({ world: vivent, instantane: versInstantane(present), jusquA: vivent.presentYear + 30, graineDePartie: 3, ici });
    expect(r.decisions.length).toBeGreaterThan(0);
    for (const d of r.decisions) expect(d.text).toMatch(/^(Au printemps|En été|À l'automne|En hiver), .+ décide .+\.$/);
    expect(JSON.stringify(r.entrees)).not.toContain(" décide ");
  });
});
