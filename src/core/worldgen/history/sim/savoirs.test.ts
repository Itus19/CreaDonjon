import { describe, expect, it } from "vitest";
import { CLES_DE_TRACES } from "../../reponses";
import { estUnSavoir, NOUVEAUX_SAVOIRS, peutTenir } from "../../savoirs";
import { deriveSeed } from "../../seed";
import { grandMonde } from "../grandMondeEssai";
import { depuisInstantane, versInstantane } from "./instantane";
import { avancerDesAnnees, rappelerLeSouverain, runSimulation } from "./pas";
import { villeDuSavoirDe } from "./savoirs";
import { indexerMonde } from "./monde";
import { CLES_D_INSTITUTIONS, type CleDInstitution } from "../../societe";
import { graineDeLAnnee } from "./couches";
import { keeperDansLHistoire } from "./detenteurs";
import type { WorldSimState } from "./etat";
import type { SimEvent } from "./journal";
import { poser, savoirsQuiPartent, stepReponses, travailReponses, type TravailReponses } from "./reponses";
import { stepSociete, travailSociete } from "./societe";

const base = grandMonde();
const vivant = { ...base, savoirs: "alive" as const };
const NOUVEAUX = new Set<number>(NOUVEAUX_SAVOIRS.map((k) => CLES_DE_TRACES.indexOf(k)));

describe("seize savoirs dans l'histoire (V4-343)", () => {
  it("au réglage simple, aucun des cinq nouveaux ne naît", () => {
    const s = runSimulation(base, { years: 600 });
    expect(s.state.reponses!.traces.flat().some((x) => NOUVEAUX.has(x[0]))).toBe(false);
    expect(s.journal.some((e) => e.kind === "response" && NOUVEAUX.has(CLES_DE_TRACES.indexOf(e.trace)))).toBe(false);
  });

  it("au réglage vivant, les nouveaux naissent, et jamais dans une ville qui ne réunit pas ce qu'ils exigent", () => {
    let nes = 0;
    const fautes: string[] = [];
    for (let k = 0; k < 2; k++) {
      const w = { ...vivant, seed: deriveSeed(base.seed, "savoirs", k) };
      const monde = indexerMonde(w);
      runSimulation(
        w,
        {
          years: 600,
          onYear: (state, year) => {
            state.reponses!.traces.forEach((liste, i) => {
              for (const x of liste) {
                const cle = CLES_DE_TRACES[x[0]]!;
                // Née ou arrivée cette année : elle a passé l'exigence l'année même.
                if (x[2] !== year || !estUnSavoir(cle)) continue;
                if (NOUVEAUX.has(x[0]) && x[4] === 0) nes++;
                if (!peutTenir(villeDuSavoirDe(state, monde, i, cle), cle)) fautes.push(`${year} ${i} ${cle}`);
              }
            });
          },
        },
      );
    }
    expect(fautes).toEqual([]);
    expect(nes).toBeGreaterThan(0);
  });

  it("un instantané écrit avant les cinq savoirs se relit, et l'histoire reprend", () => {
    const depart = runSimulation(base, { years: 100, instantane: true });
    const ancien = versInstantane(depart.instantane!);
    const r = (ancien.etat as { reponses?: { connues: number[] } }).reponses!;
    r.connues = r.connues.slice(0, CLES_DE_TRACES.length - NOUVEAUX_SAVOIRS.length);
    const relu = depuisInstantane(JSON.parse(JSON.stringify(ancien)));
    expect(relu.reponses!.connues).toHaveLength(CLES_DE_TRACES.length);
    expect(() => avancerDesAnnees(relu, vivant, 20)).not.toThrow();
  });
});

describe("les savoirs voyagent et se perdent (V4-344)", () => {
  const monde2 = { ...vivant, travail: "alive" as const };
  const depart = runSimulation(monde2, { years: 100, instantane: true });
  const m = depart.monde;
  const STURDY = CLES_DE_TRACES.indexOf("sturdy_building");
  const GUILDE = CLES_D_INSTITUTIONS.indexOf("craft_guilds");
  const etatDe = (st: WorldSimState, i: number) => st.politique.maitre[i]!;
  const capitales = (state: WorldSimState) =>
    state.states.flatMap((s) => {
      const i = m.siteIds.indexOf(s.capitales.at(-1)?.[1] ?? s.capitalSiteId);
      return s.founded && s.mort === null && i >= 0 && state.sites[i]!.founded && m.voisins[i]!.length >= 2 ? [i] : [];
    });
  /**
   * Les capitales qui peuvent tenir l'art de bâtir, et où il est le secret de leur guilde (ou un savoir de tous) ;
   * aucune de leurs voisines ne le sait encore.
   */
  function poserLeSecret(guilde: boolean, partout = false) {
    const state = structuredClone(depart.instantane!);
    const t: TravailReponses = { ...travailReponses(m), detenteur: (st, i, s) => keeperDansLHistoire(st, m, i, s) };
    const villes: number[] = [];
    const toutes = m.siteIds.map((_, i) => i).filter((i) => state.sites[i]!.founded && i % 3 === 0);
    for (const i of partout ? toutes : capitales(state)) {
      if (!peutTenir(villeDuSavoirDe(state, m, i, "sturdy_building"), "sturdy_building")) continue;
      const copie = structuredClone(state);
      if (guilde) copie.societe!.villes[i] = [[GUILDE, 1, copie.year, 0]];
      poser(copie, i, STURDY, 1, copie.year, 0, 0);
      const k = keeperDansLHistoire(copie, m, i, "sturdy_building");
      if (!(guilde ? k === "guild_secret" : k === "everyone" || k === "trade")) continue;
      if (guilde) state.societe!.villes[i] = [[GUILDE, 1, state.year, 0]];
      poser(state, i, STURDY, 1, state.year, 0, 0);
      villes.push(i);
    }
    for (const i of villes) for (const j of m.voisins[i]!) if (!villes.includes(j)) state.reponses!.traces[j] = state.reponses!.traces[j]!.filter((x) => x[0] !== STURDY);
    expect(villes.length).toBeGreaterThan(0);
    return { state, t, villes, i: villes[0]! };
  }
  const vivre = (state: WorldSimState, t: TravailReponses, ans: number, journal: (y: number) => SimEvent[] = () => [], tenir: readonly number[] = []) => {
    const out: SimEvent[] = [];
    for (let y = state.year; y < state.year + ans; y++) {
      // Le savoir des villes tenues ne s'use pas : on n'éprouve que son voyage.
      for (const i of tenir) for (const x of state.reponses!.traces[i]!) if (x[0] === STURDY) x[1] = 1;
      const j = journal(y);
      t.debutDuJournal = 0;
      stepReponses(state, y, graineDeLAnnee(base.seed, "reponses", y), m, t, j, (e) => void out.push(e as SimEvent));
    }
    return out;
  };
  const sait = (state: WorldSimState, j: number) => state.reponses!.traces[j]!.some((x) => x[0] === STURDY);

  it("un secret de guilde ne passe pas au voisinage ; un savoir de tous, si", () => {
    const secret = poserLeSecret(true, true);
    const passes = vivre(secret.state, secret.t, 300, undefined, secret.villes);
    for (const i of secret.villes)
      for (const j of m.voisins[i]!) if (!secret.villes.includes(j) && sait(secret.state, j)) expect(passes.some((e) => e.kind === "knowledge_passed" && e.siteId === m.siteIds[j] && e.knowledge === "sturdy_building"), m.siteIds[j]).toBe(true);
    const libre = poserLeSecret(false, true);
    vivre(libre.state, libre.t, 300, undefined, libre.villes);
    expect(libre.villes.some((i) => m.voisins[i]!.some((j) => !libre.villes.includes(j) && sait(libre.state, j)))).toBe(true);
  });

  it("une union entre deux maisons fait passer le secret, et le journal dit par où", () => {
    const { state, t, i } = poserLeSecret(true);
    const e = etatDe(state, i);
    const autre = state.states.findIndex((s, k) => {
      const c = m.siteIds.indexOf(s.capitales.at(-1)?.[1] ?? s.capitalSiteId);
      return k !== e && s.founded && s.mort === null && c >= 0 && state.sites[c]!.founded && peutTenir(villeDuSavoirDe(state, m, c, "sturdy_building"), "sturdy_building");
    });
    const cap = m.siteIds.indexOf(state.states[autre]!.capitales.at(-1)?.[1] ?? state.states[autre]!.capitalSiteId);
    state.reponses!.traces[cap] = state.reponses!.traces[cap]!.filter((x) => x[0] !== STURDY);
    const union = (y: number): SimEvent[] => [{ kind: "pact_signed", year: y, pact: "marriage", stateIds: [state.states[e]!.id, state.states[autre]!.id], againstId: null, joinedId: null, importance: 1 }];
    const out = vivre(state, t, 10, union, [i]);
    const passe = out.find((x): x is Extract<SimEvent, { kind: "knowledge_passed" }> => x.kind === "knowledge_passed" && x.carrier === "marriage");
    expect(passe).toMatchObject({ fromSiteId: m.siteIds[i], siteId: m.siteIds[cap] });
    expect(state.reponses!.traces[cap]!.some((x) => CLES_DE_TRACES[x[0]] === passe!.knowledge)).toBe(true);
  });

  it("une guilde qu'on chasse emporte son secret ; celle qui s'éteint le laisse à la ville", () => {
    const { state, t, i } = poserLeSecret(true);
    const id = m.siteIds[i];
    expect(savoirsQuiPartent(state, m, t, i, "temple_order")).toBeNull();
    const out: SimEvent[] = [];
    // Son grand âge n'y fait rien : la ville est prise, et le vainqueur n'en veut pas.
    state.societe!.villes[i] = [[GUILDE, 0.01, state.year - 50, 0]];
    const prise = { kind: "town_taken", year: state.year, siteId: id, fromStateId: null, toStateId: state.states[etatDe(state, i)]!.id, importance: 1 } as unknown as SimEvent;
    const ts = { ...travailSociete(m), savoirsQuiPartent: (st: WorldSimState, k: number, x: CleDInstitution) => savoirsQuiPartent(st, m, t, k, x) };
    stepSociete(state, state.year, graineDeLAnnee(base.seed, "societe", state.year), m, ts, [prise], (e, cause) => void out.push({ ...e, cause } as SimEvent));
    expect(out).toContainEqual(expect.objectContaining({ kind: "institution_ended", siteId: id, reason: "conquest" }));
    expect(out).toContainEqual(expect.objectContaining({ kind: "knowledge_lost", siteId: id, knowledge: "sturdy_building", reason: "holders_left", cause: { kind: "savoir", because: [expect.stringContaining("institution_ended")] } }));
    expect(sait(state, i)).toBe(false);
    const passe = out.find((x) => x.kind === "knowledge_passed");
    if (passe) expect(passe).toMatchObject({ carrier: "exile", fromSiteId: id });
  });

  it("un savoir qui ne sert plus depuis vingt ans s'efface, cause écrite ; la ruine garde le plus vif", () => {
    const { state, t, i } = poserLeSecret(false);
    const SHIP = CLES_DE_TRACES.indexOf("shipwrights");
    const sansPort = m.siteIds.findIndex((_, k) => state.sites[k]!.founded && m.port[k] === 0);
    poser(state, sansPort, SHIP, 1, state.year, 0, 0);
    const out = vivre(state, t, 30);
    expect(out.find((x) => x.kind === "knowledge_lost" && x.siteId === m.siteIds[sansPort])).toMatchObject({ knowledge: "shipwrights", reason: "unused" });
    // La ville meurt : sa ruine garde son savoir le plus vif.
    state.sites[i]!.founded = false;
    vivre(state, t, 1);
    expect(state.reponses!.ruines?.[i]?.[0]).toBe(STURDY);
  });
});

describe("la magie courante rappelle les souverains (V4-344, §8.7)", () => {
  const raises = (journal: readonly { kind: string }[]) => journal.filter((e) => e.kind === "ruler_raised");

  it("au réglage simple, personne ne revient", () => {
    expect(raises(runSimulation(base, { years: 800 }).journal)).toEqual([]);
  });

  it("une capitale aux mages connus rappelle son souverain une fois par règne ; ni l'interdit ni une magie rare ne le permettent", () => {
    const { state, monde } = runSimulation(vivant, { years: 300 });
    const graine = vivant.seed;
    let rappeles = 0;
    state.states.forEach((s, e) => {
      if (!s.founded) return;
      const c = monde.siteIds.indexOf(s.capitales.at(-1)![1]);
      const magie = state.puissances!.magie;
      magie[c] = 0.1;
      expect(rappelerLeSouverain(state, monde, e, state.year, graine)).toBe(false);
      magie[c] = 0.9;
      const traces = state.reponses!.traces[c]!;
      traces.push([CLES_DE_TRACES.indexOf("magic_ban"), 1, state.year, 0, 0]);
      expect(rappelerLeSouverain(state, monde, e, state.year, graine)).toBe(false);
      traces.pop();
      for (let y = state.year; y < state.year + 20; y++) {
        if (!rappelerLeSouverain(state, monde, e, y, graine)) continue;
        rappeles++;
        expect(s.rappele).toBe(s.reignOrdinal);
        expect(s.reignEnd! - y).toBeGreaterThanOrEqual(3);
        expect(rappelerLeSouverain(state, monde, e, y + 1, graine)).toBe(false);
        break;
      }
    });
    expect(rappeles).toBeGreaterThan(0);
  });
});
