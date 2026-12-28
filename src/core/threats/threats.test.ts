import { describe, expect, it } from "vitest";
import srd from "../../../data/srd/srd-2024.json";
import type { HistorySummary } from "../schemas/blocks/historySummary";
import { catchUpCity } from "../intrigues/catchUp";
import { reponseAuTort } from "../intrigues/germination";
import { renommerLesIntrigues, DEFAULT_WRONGS_BLOCK_DATA, type Wrong } from "../intrigues/wrongs";
import { VIVIER_ESSAI } from "../intrigues/vivierEssai";
import { INTRIGUE_DENSITIES } from "../intrigues/settings";
import type { RegimeValues } from "../worldgen/regime";
import { deriveSeed } from "../worldgen/seed";
import { creaturesDeLaMenace, DANGER_PAR_ETAPE, genresPossibles, type FicheDeMonstre } from "./creatures";
import { demandeDeLaMenace, demandeurPresent, faitDeLaMenace, indicesOuverts, primeOfferte, procheQuiDemande, queteDUnIndice, queteDUnProche, rumeurDeLaMenace, secretsDesMenaces } from "./contact";
import {
  ANS_ENTRE_MENACES,
  avancerLaMenace,
  causesDeMenace,
  detruireLaSource,
  germerUneMenace,
  reponseDeLaVille,
  THREAT_KINDS,
  tortsDeLaMenace,
  tuerSesCreatures,
  zThreatState,
  type CauseDeMenace,
  type EntreeDesMenaces,
  type InstantaneDesMenaces,
  type ThreatState,
  type VilleDeLaMenace,
} from "./threats";

const NEUTRE: RegimeValues = { stability: 0, grip: 0, legitimacy: 0, cohesion: 0, prosperity: 0, crime: 0, corruption: 0 };
const VILLE = { cityId: "page-ostral", siteId: "ostral", name: "Ostral" };
const TOUS = new Set(THREAT_KINDS);
const calme: VilleDeLaMenace = { regime: NEUTRE, notables: [] };

/** Un monde paisible : des villes, des liens, une histoire, mais ni bataille, ni ruine, ni fléau, ni artefact. */
const RESUME: HistorySummary = {
  __v: 1,
  startYear: 0,
  presentYear: 1000,
  climate: { globalAnomalyC: 0, centuryTrendC: 0 },
  towns: [
    ["ostral", 100, [], 2000, 900, null, null, [], []],
    ["brume", 200, [], 900, 900, null, null, [], []],
    ["loin", 200, [], 900, 900, null, null, [], []],
  ],
  states: [],
  ruins: [],
  grudges: [],
  present: { towns: [], states: [], regions: [] },
};
const paisible: InstantaneDesMenaces = {
  resume: RESUME,
  sites: [{ id: "ostral", name: "Ostral" }, { id: "brume", name: "Brume" }, { id: "loin", name: "Loin" }],
  links: [{ a: "ostral", b: "brume", kind: "road" }, { a: "brume", b: "loin", kind: "trail" }, { a: "ostral", b: "ile", kind: "sea" }],
  chronique: ["history:war_end:950:a|b", "history:famine:300:ostral"],
};
const avec = (resume: Partial<HistorySummary>, chronique: string[] = []): InstantaneDesMenaces => ({ ...paisible, resume: { ...RESUME, ...resume }, chronique });
const genres = (causes: readonly CauseDeMenace[]) => causes.map((c) => `${c.kind}:${c.cause.id}`);

const FICHES: FicheDeMonstre[] = (srd.Monsters as { index: string; name: string; challenge_rating: number; xp: number; type: string }[]).map((m) => ({ key: m.index, name: m.name, challengeRating: m.challenge_rating, xp: m.xp, type: m.type }));

/** Une menace née de force, pour suivre sa vie. */
function nee(cause: CauseDeMenace, graine = 7, semaine = 0): ThreatState {
  for (let g = graine; ; g++) {
    const pas = germerUneMenace([cause], { density: "turbulent", cityId: VILLE.cityId, semaine, connues: [], possibles: TOUS }, g);
    if (pas) return pas.state;
  }
}
const RUINE: CauseDeMenace = { kind: "lair", source: { siteId: "vieille-tour", name: "Vieille-Tour", ruin: true }, cause: { kind: "ruin", id: "ruin:800:vieille-tour", year: 800 } };

describe("les causes réelles (§17.2)", () => {
  it("un monde sans bataille, ruine, fléau ni artefact n'offre aucune cause", () => {
    expect(causesDeMenace(paisible, VILLE, [])).toEqual([]);
    expect(causesDeMenace(null, VILLE, [])).toEqual([]);
    expect(causesDeMenace(paisible, { ...VILLE, siteId: null }, [])).toEqual([]);
  });

  it("une bataille ou une fosse d'épidémie proche et de moins de cent ans relève les morts", () => {
    const m = avec(
      { towns: [["ostral", 100, [], 2000, 900, null, null, [950, 0, 850, 0], []], ["brume", 200, [], 900, 900, null, null, [], []], ["loin", 200, [], 9, 900, null, null, [980, 0], []]] },
      ["history:town_taken:920:brume", "history:town_taken:890:brume", "history:town_taken:990:loin", "history:town_taken:1001:brume"],
    );
    // Ni le siège vieux de 110 ans, ni celui à deux liens, ni celui qui n'a pas eu lieu, ni l'épidémie de l'an 850.
    expect(genres(causesDeMenace(m, VILLE, []))).toEqual(["risen_dead:epidemic:950:ostral", "risen_dead:town_taken:920:brume"]);
  });

  it("une ruine de la carte ou une terre abandonnée proche devient un repaire", () => {
    const m = avec({ ruins: [["brume", "Brume", null, 200, 800, "famine", null], ["colonie", "Vaux-Morts", ["ostral", 12], 300, 640, null, null], ["perdue", "Perdue", ["loin", 4], 300, 640, null, null]] });
    const causes = causesDeMenace(m, VILLE, []);
    expect(genres(causes)).toEqual(["lair:ruin:640:colonie", "lair:ruin:800:brume"]);
    expect(causes[0]!.source).toEqual({ siteId: "colonie", name: "Vaux-Morts", ruin: true });
  });

  it("un artefact proche maudit un lieu ; une épidémie ou une famine en cours est un fléau", () => {
    const m = avec({
      artefacts: [[1, "Relique de Mael", "brume", 700, "figure:x", null], [1, "Relique de Tor", "loin", 700, "figure:y", null]],
      present: { towns: [["ostral", [999, null, 0.4, "famine:999:ostral"], [1000, null, "epidemic:1000:brume"], 0], ["brume", [998, null, 0.4, "famine:998:brume"], null, 0]], states: [], regions: [] },
    });
    expect(genres(causesDeMenace(m, VILLE, []))).toEqual(["blight:epidemic:1000:brume", "blight:famine:999:ostral", "cursed_place:artefact:relique:figure:x"]);
  });

  it("un fléau fini n'en est plus un, et une épidémie qui dure n'a pas encore de fosse", () => {
    const fini = avec({ present: { towns: [["ostral", [990, 995, 0.4, "famine:990:ostral"], null, 0]], states: [], regions: [] } });
    expect(causesDeMenace(fini, VILLE, [])).toEqual([]);
    const enCours = avec({
      towns: [["ostral", 100, [], 2000, 900, null, null, [1000, 0], []]],
      present: { towns: [["ostral", null, [1000, null, "epidemic:1000:ostral"], 0]], states: [], regions: [] },
    });
    expect(genres(causesDeMenace(enCours, VILLE, []))).toEqual(["blight:epidemic:1000:ostral"]);
  });

  it("un culte clandestin abouti dans la ville peut s'étendre, même sans carte", () => {
    const culte = (status: "succeeded" | "thwarted", siteId: string) => ({ id: "fiche-culte", state: { templateKey: "culte_clandestin", status, siteId } });
    expect(genres(causesDeMenace(null, { ...VILLE, siteId: null }, [culte("succeeded", VILLE.cityId)]))).toEqual(["spreading_cult:fiche-culte"]);
    expect(causesDeMenace(null, VILLE, [culte("thwarted", VILLE.cityId), culte("succeeded", "ailleurs")])).toEqual([]);
  });
});

describe("la germination", () => {
  const reglage = { density: "turbulent" as const, cityId: VILLE.cityId, semaine: 10, connues: [], possibles: TOUS };

  it("sans cause, rien ne naît, quelle que soit la graine", () => {
    for (let g = 0; g < 5000; g++) expect(germerUneMenace([], reglage, g)).toBeNull();
  });

  it("sans créature au ruleset, le genre ne naît pas", () => {
    for (let g = 0; g < 2000; g++) expect(germerUneMenace([RUINE], { ...reglage, possibles: new Set(["blight"] as const) }, g)).toBeNull();
  });

  it("la même graine donne la même menace, et l'état se relit par son schéma", () => {
    const a = nee(RUINE);
    expect(nee(RUINE)).toEqual(a);
    expect(zThreatState.parse(JSON.parse(JSON.stringify(a)))).toEqual(a);
    expect(a.stageEndsWeek).toBeGreaterThanOrEqual(1);
    expect(a.stageEndsWeek).toBeLessThanOrEqual(6);
  });

  it("une seule active par ville, et une cause ne sert qu'une fois", () => {
    const active = nee(RUINE);
    const autre: CauseDeMenace = { ...RUINE, cause: { kind: "ruin", id: "ruin:1:autre" } };
    const ruineServie = detruireLaSource(active, 5).state;
    let naissances = 0;
    for (let g = 0; g < 3000; g++) {
      expect(germerUneMenace([autre], { ...reglage, connues: [active] }, g)).toBeNull();
      expect(germerUneMenace([RUINE], { ...reglage, connues: [ruineServie] }, g)).toBeNull();
      if (germerUneMenace([autre], { ...reglage, connues: [ruineServie] }, g)) naissances++;
    }
    expect(naissances).toBeGreaterThan(0);
  });
});

describe("la réponse de la ville", () => {
  it("suit le régime : la plus forte volonté l'emporte", () => {
    const pretre = [{ archetype: "pretre" }];
    expect(reponseDeLaVille({ ...NEUTRE, stability: 20 }, [])).toBe("militia");
    expect(reponseDeLaVille({ ...NEUTRE, prosperity: 20 }, [])).toBe("bounty");
    expect(reponseDeLaVille(NEUTRE, pretre)).toBe("temple");
    expect(reponseDeLaVille({ ...NEUTRE, cohesion: -60 }, [])).toBe("flight");
    expect(reponseDeLaVille({ ...NEUTRE, corruption: 60 }, [])).toBe("denial");
    expect(reponseDeLaVille({ ...NEUTRE, grip: 70 }, pretre)).toBe("denial");
    // Sous les seuils de la spec, et sans clergé : personne ne réagit.
    expect(reponseDeLaVille({ ...NEUTRE, cohesion: -30, corruption: 30, grip: 30, stability: -5 }, [])).toBeNull();
  });
});

/** Laisse une menace aller seule jusqu'au bout. */
function laisser(state: ThreatState, ville: VilleDeLaMenace) {
  let s = state;
  const events = [];
  for (let w = s.startedWeek + 1; w < 300 && s.status === "active"; w++) {
    const pas = avancerLaMenace(s, ville, w);
    s = pas.state;
    events.push(...pas.events);
  }
  return { state: s, events };
}

describe("la vie d'une menace", () => {
  it("ignorée, elle passe ses quatre étapes, prend des victimes et perd le lieu", () => {
    const { state, events } = laisser(nee(RUINE), calme);
    expect(events.map((e) => `${e.kind}:${e.stage}`)).toEqual(["stage_started:1", "stage_started:2", "stage_started:3", "lost:3"]);
    expect(events.flatMap((e) => e.victims)).toHaveLength(5);
    expect(new Set(state.victims).size).toBe(5);
    expect(state.status).toBe("lost");
    expect(state.endedWeek).toBeLessThanOrEqual(24);
    // Le régime encaisse chaque étape.
    const stabilite = events.flatMap((e) => e.regime).filter((r) => r.aggregate === "stability").reduce((n, r) => n + r.delta, 0);
    expect(stabilite).toBe(-20);
  });

  it("la ville réagit à chaque aggravation d'après son régime", () => {
    const { state, events } = laisser(nee(RUINE), { regime: { ...NEUTRE, stability: 40 }, notables: [] });
    expect(state.responses.map((r) => r.response)).toEqual(["militia", "militia", "militia"]);
    expect(events.filter((e) => e.kind === "responded").every((e) => e.regime.length > 0)).toBe(true);
    const nie = laisser(nee(RUINE), { regime: { ...NEUTRE, corruption: 80 }, notables: [] }).state;
    expect(nie.responses.every((r) => r.response === "denial" && !r.helped)).toBe(true);
  });

  it("une réponse ralentit ou ne fait rien : elle ne détruit jamais", () => {
    let reponses = 0;
    let utiles = 0;
    for (let g = 1; g <= 40; g++) {
      const m = nee(RUINE, g * 1000);
      const seule = laisser(m, calme).state;
      const aidee = laisser(m, { regime: { ...NEUTRE, stability: 40 }, notables: [] }).state;
      expect(aidee.status).toBe("lost");
      expect(aidee.responses.some((r) => r.helped) || aidee.endedWeek === seule.endedWeek).toBe(true);
      reponses += aidee.responses.length;
      utiles += aidee.responses.filter((r) => r.helped).length;
    }
    // Une milice vaut contre une bête : sept fois sur dix environ.
    expect(utiles / reponses).toBeGreaterThan(0.55);
    expect(utiles / reponses).toBeLessThan(0.85);
  });

  it("détruire la source l'arrête, même une fois le lieu perdu", () => {
    const m = nee(RUINE);
    const { state, events } = detruireLaSource(m, 3);
    expect(state).toMatchObject({ status: "destroyed", endedWeek: 3 });
    expect(events).toHaveLength(1);
    expect(laisser(state, calme).events).toEqual([]);
    expect(detruireLaSource(state, 4).events).toEqual([]);
    expect(detruireLaSource(laisser(m, calme).state, 50).state.status).toBe("destroyed");
  });

  it("ne tuer que ses créatures la fait reculer d'une étape, sans l'éteindre", () => {
    let m = nee(RUINE);
    while (m.stage < 2) m = avancerLaMenace(m, calme, m.stageEndsWeek).state;
    const semaine = m.stageEndsWeek - 1;
    const recul = tuerSesCreatures(m, semaine).state;
    expect(recul).toMatchObject({ stage: 1, peak: 2, status: "active" });
    expect(recul.stageEndsWeek).toBeGreaterThan(semaine);
    const suite = laisser({ ...recul, startedWeek: semaine }, calme);
    expect(suite.state.status).toBe("lost");
    // Le choc des routes coupées ne se paie pas deux fois.
    expect(suite.events.find((e) => e.kind === "stage_started" && e.stage === 2)!.regime).toEqual([]);
    // Aux premiers signes, elle n'est que retardée.
    const debut = nee(RUINE);
    expect(tuerSesCreatures(debut, 0).state.stageEndsWeek).toBeGreaterThan(debut.stageEndsWeek);
  });
});

describe("les créatures", () => {
  it("chacune a une fiche du ruleset, d'un type qui convient, sous le danger de l'étape", () => {
    expect(genresPossibles(FICHES)).toEqual(new Set(THREAT_KINDS));
    const cles = new Set(FICHES.map((f) => f.key));
    for (const kind of THREAT_KINDS) {
      for (let stage = 0; stage < 4; stage++) {
        const troupe = creaturesDeLaMenace(kind, stage, FICHES);
        expect(troupe.length).toBeGreaterThan(0);
        for (const c of troupe) {
          expect(cles.has(c.key)).toBe(true);
          expect(c.challengeRating).toBeLessThanOrEqual(DANGER_PAR_ETAPE[stage]!);
        }
      }
    }
    expect(creaturesDeLaMenace("risen_dead", 0, FICHES).map((c) => c.key)).toContain("zombie");
    expect(creaturesDeLaMenace("spreading_cult", 0, FICHES).map((c) => c.key)).toContain("cultist");
    expect(creaturesDeLaMenace("spreading_cult", 3, FICHES).map((c) => c.key)).not.toContain("guard");
  });

  it("lit aussi un type saisi en français, et ne trouve rien dans un ruleset vide", () => {
    const f = { key: "revenant-maison", name: "Revenant", challengeRating: 0.25, xp: 50, type: "Mort-vivant" };
    expect(creaturesDeLaMenace("risen_dead", 0, [f])).toEqual([f]);
    expect(genresPossibles([f])).toEqual(new Set(["risen_dead", "cursed_place"]));
    expect(genresPossibles([]).size).toBe(0);
  });
});

describe("les torts, l'aide et ce qui se voit", () => {
  const naissante = nee(RUINE);
  const ev = avancerLaMenace(naissante, calme, naissante.stageEndsWeek);
  const m = ev.state;
  const [tort] = tortsDeLaMenace(ev.events[0]!, m, "threat:x");

  it("une victime laisse un tort sans auteur, qui n'appelle ni vengeance ni plainte", () => {
    expect(tort).toMatchObject({ authorId: null, threatId: "threat:x", cause: { kind: "threat", id: "threat:x" }, gravity: "marquant" });
    expect(["death", "abduction"]).toContain(tort!.kind);
    const vengeur = { id: "fils", motive: "revenge" as const, poles: {}, poids: 3 };
    for (let g = 0; g < 50; g++) expect(reponseAuTort(vengeur as unknown as Parameters<typeof reponseAuTort>[0], tort!, { regime: { ...NEUTRE, grip: 80 }, gens: new Map() } as Parameters<typeof reponseAuTort>[2], g)).toBe("nothing");
    const page = renommerLesIntrigues({ ...DEFAULT_WRONGS_BLOCK_DATA, live: [tort!] }, new Map([["threat:x", "page-menace"]])).live[0]!;
    expect(page).toMatchObject({ threatId: "page-menace", cause: { kind: "threat", id: "page-menace" } });
  });

  it("un proche adulte de la victime demande de l'aide, jamais un enfant ni quelqu'un d'ailleurs", () => {
    const liens = { relations: [{ from: tort!.victimId, type: "parent_of", to: "fils" }, { from: tort!.victimId, type: "sibling_of", to: "soeur" }] };
    const gens = new Set(["fils", "soeur"]);
    expect(procheQuiDemande(m, "threat:x", [tort!], liens, gens, 5)).toBe("fils");
    expect(procheQuiDemande(m, "threat:x", [tort!], { ...liens, mineurs: new Set(["fils"]) }, gens, 5)).toBe("soeur");
    expect(procheQuiDemande(m, "threat:x", [tort!], liens, new Set(), 5)).toBeNull();
    expect(procheQuiDemande(m, "autre", [tort!], liens, gens, 5)).toBeNull();
    const avecProche = { ...m, petitionerId: "fils" };
    expect(demandeurPresent([avecProche], [{ id: "fils", name: "Garin" }], "anonymous")).toBeNull();
    expect(demandeurPresent([avecProche], [{ id: "fils", name: "Garin" }], "notable")).toMatchObject({ npcId: "fils", seed: m.seed });
    expect(demandeurPresent([{ ...avecProche, questBlockId: "q" }], [{ id: "fils", name: "Garin" }], "notable")).toBeNull();
  });

  it("vue du tamis du présent (V4-222) : ce qui se répète en ville, sans la source, et le proche qui cherche de l'aide", () => {
    const ici = { villeId: VILLE.cityId, jour: 20, destiny: "notable" as const };
    const dit = faitDeLaMenace({ ...m, stage: 1 }, { ...ev.events[0]!, kind: "stage_started", stage: 1 }, ici)!;
    expect(dit).toMatchObject({ genre: "menace", cache: true, sujets: [`menace:${m.seed}`] });
    expect(JSON.stringify(dit)).not.toContain("Vieille-Tour");
    const avecProche = { ...m, petitionerId: "fils" };
    const demande = demandeDeLaMenace(avecProche, ici)!;
    expect(demande).toMatchObject({ aide: ["fils"], affaire: m.seed, sujets: dit.sujets });
    expect(demande.phrase).toBeUndefined();
    expect(demandeDeLaMenace(m, ici)).toBeNull();
    expect(demandeDeLaMenace({ ...avecProche, questBlockId: "q" }, ici)).toBeNull();
    expect(demandeDeLaMenace(avecProche, { ...ici, destiny: "anonymous" })).toBeNull();
  });

  it("la prime ne se propose que dans la ville qui l'offre", () => {
    const prime = { ...m, responses: [{ response: "bounty" as const, stage: 1, week: 1, helped: false }] };
    expect(primeOfferte([prime], VILLE.cityId)).toBe(prime);
    expect(primeOfferte([prime], "ailleurs")).toBeNull();
    expect(primeOfferte([m], VILLE.cityId)).toBeNull();
    expect(primeOfferte([{ ...prime, questBlockId: "q" }], VILLE.cityId)).toBeNull();
  });

  it("ni la rumeur ni une quête ne nomment la source ; un indice le fait, le secret du MJ aussi", () => {
    for (const kind of THREAT_KINDS) {
      const s = { ...m, kind, stage: 3, peak: 3 };
      for (let stage = 0; stage < 4; stage++) expect(rumeurDeLaMenace(s, { ...ev.events[0]!, stage })!.phrase).not.toContain("Vieille-Tour");
      const indices = indicesOuverts(s);
      expect(indices).toHaveLength(3);
      expect(indices[0]!.label).not.toContain("Vieille-Tour");
      expect(indices[2]!.label).toContain("Vieille-Tour");
      expect(indices.every((c) => /^[a-z0-9_]+$/.test(c.key))).toBe(true);
    }
    expect(JSON.stringify([queteDUnProche("fils", "Garin", 7), queteDUnIndice("Une carcasse au rabais.", "Ostral", 7)])).not.toContain("Vieille-Tour");
    expect(secretsDesMenaces([m], [], VILLE.cityId)[0]!.text).toContain("Vieille-Tour");
    expect(secretsDesMenaces([m], [], "ailleurs")).toEqual([]);
    expect(indicesOuverts(detruireLaSource(m, 9).state)).toEqual([]);
  });
});

describe("dans le rattrapage d'une ville", () => {
  const entree = (causes: CauseDeMenace[], connues: ThreatState[] = []): EntreeDesMenaces => ({
    ville: { cityId: VIVIER_ESSAI.siteId, siteId: "ostral", name: "Ostral" },
    connues,
    ids: connues.map((_, i) => `page-${i}`),
    causes,
    regime: { ...NEUTRE, stability: 15 },
    possibles: TOUS,
    density: "turbulent",
  });
  /** Soixante causes, pour mesurer le débit sans les épuiser. */
  const beaucoup: CauseDeMenace[] = Array.from({ length: 60 }, (_, i) => ({ ...RUINE, cause: { kind: "ruin", id: `ruin:${i}:r` } }));

  it("le débit moyen par densité tient sur vingt graines, une seule active à la fois", () => {
    for (const density of INTRIGUE_DENSITIES) {
      let naissances = 0;
      const ans = 60;
      for (let g = 1; g <= 20; g++) {
        const connues: ThreatState[] = [];
        for (let w = 0; w < ans * 52; w++) {
          // Seule la dernière peut encore vivre : une autre ne naît qu'après elle.
          const derniere = connues.at(-1);
          if (derniere) connues[connues.length - 1] = avancerLaMenace(derniere, { regime: { ...NEUTRE, stability: 15 }, notables: [] }, w).state;
          const pas = germerUneMenace(beaucoup, { density, cityId: VILLE.cityId, semaine: w, connues, possibles: TOUS }, deriveSeed(g, "essai", w));
          if (pas) connues.push(pas.state);
        }
        expect(connues.slice(0, -1).filter((m) => m.status === "active")).toEqual([]);
        naissances += connues.length;
      }
      const ecart = (20 * ans) / naissances;
      expect(ecart).toBeGreaterThan(ANS_ENTRE_MENACES[density] * 0.8);
      expect(ecart).toBeLessThan(ANS_ENTRE_MENACES[density] * 1.2);
    }
  });

  it("la menace avance après les intrigues, écrit ses torts dans la mémoire de la ville, et le même monde donne le même résultat", () => {
    const debut = { ...nee(RUINE), siteId: VIVIER_ESSAI.siteId };
    const passer = () =>
      catchUpCity({ pool: VIVIER_ESSAI, population: 3000, intrigues: [], density: "calm", destiny: "notable", gameSeed: 11, lastWeek: 0, toWeek: 26, menaces: entree([RUINE], [debut]) });
    const out = passer();
    expect(passer()).toEqual(out);
    expect(out.menaces).toHaveLength(1);
    expect(out.menaces[0]).toMatchObject({ index: 0, id: "page-0" });
    const torts = [...out.wrongs.live].filter((t: Wrong) => t.threatId === "page-0");
    expect(torts.length).toBe(out.menaces[0]!.events.flatMap((e) => e.victims).length);
    expect(torts.length).toBeGreaterThan(0);
  });

  it("sans cause, aucune menace en mille semaines ; les intrigues vivent comme avant", () => {
    const base = { pool: VIVIER_ESSAI, population: 3000, intrigues: [], density: "turbulent" as const, destiny: "notable" as const, gameSeed: 11 };
    for (let w = 0; w < 1000; w += 25) {
      const p = { ...base, lastWeek: w, toWeek: w + 25 };
      const out = catchUpCity({ ...p, menaces: entree([]) });
      // Seul un culte abouti (une vraie cause) pourrait en faire naître une.
      expect(out.menaces.filter((m) => m.state.kind !== "spreading_cult")).toEqual([]);
      if (out.menaces.length === 0) expect(out).toEqual(catchUpCity(p));
    }
  });
});
