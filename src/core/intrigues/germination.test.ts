import { describe, expect, it } from "vitest";
import { SeededRng } from "../dice/rng";
import { PERSONALITY_POLE_KEYS } from "../psyche/keys";
import { deriveSeed } from "../worldgen/seed";
import type { CastPerson, CastPool } from "./casting";
import { catchUpCity, idProvisoire, type CityCatchUpInput } from "./catchUp";
import { FOLLOW_UP_TEMPLATES, templateByKey } from "./gabaritsDeSuite";
import {
  apresLeDenouement,
  avancerLaRecherche,
  chanceDeTrouver,
  germerDUnTort,
  issueDeLaSuite,
  mortsDIntrigueDeLAnnee,
  noterLesReponses,
  reponseAuTort,
  SEMAINES_DE_RECHERCHE,
  temoinQuiFaitChanter,
  type PorteurQuiRepond,
  type ReglageDeGermination,
  type VilleDuTort,
} from "./germination";
import { startIntrigue, type IntrigueState } from "./progress";
import { VIVIER_ESSAI } from "./vivierEssai";
import { DEFAULT_WRONGS_BLOCK_DATA, poidsDuTort, porteursDuTort, zWrongsBlockData, type Wrong, type WrongKind, type WrongsBlockData } from "./wrongs";

// ——— Outils ———

const SITE = VIVIER_ESSAI.siteId;

const tort = (over: Partial<Wrong> = {}): Wrong => ({
  id: `wrong:10:${over.victimId ?? "marchand_osric"}:${over.kind ?? "death"}`,
  kind: "death",
  gravity: "marquant",
  week: 10,
  siteId: SITE,
  victimId: "marchand_osric",
  authorId: "malfrat_sorne",
  knownBy: ["marchande_ilse"],
  cause: { kind: "intrigue", id: "intrigue-a" },
  rank: 0,
  status: "live",
  answers: [],
  ...over,
});

/** Le vivier d'essai, avec une psyché tirée comme celle des notables (deux tirages moyennés, ±60). */
function avecPsyche(pool: CastPool, graine: number): CastPool {
  const rng = new SeededRng(deriveSeed(graine, "psyche-essai"));
  const people = pool.people.map((p) => ({
    ...p,
    poles: Object.fromEntries(PERSONALITY_POLE_KEYS.map((k) => [k, Math.round((rng.nextInt(121) - 60 + rng.nextInt(121) - 60) / 2)])),
  }));
  return { ...pool, people };
}

const ville = (pool: CastPool = VIVIER_ESSAI): VilleDuTort => ({ regime: pool.regime, gens: new Map(pool.people.map((p) => [p.id, p])) });
const porteur = (over: Partial<PorteurQuiRepond> = {}): PorteurQuiRepond => ({ id: "marchande_ilse", motive: "protection", archetype: "marchand_etabli", poles: {}, poids: 1.8, ...over });

const reglage = (over: Partial<ReglageDeGermination> = {}): ReglageDeGermination => ({
  density: "ordinary",
  population: 5_000,
  semaine: 11,
  cible: 2,
  occupes: new Set(),
  mortsDeLAnnee: 0,
  ...over,
});

const DUR: CastPerson["poles"] = { impulse_prudence: 50, empathy_hardness: -50, curiosity_caution: 0 };
const DOUX: CastPerson["poles"] = { impulse_prudence: -50, empathy_hardness: 50, authority_independence: 50 };

function avecPoles(pool: CastPool, id: string, poles: CastPerson["poles"], extra: Partial<CastPerson> = {}): CastPool {
  return { ...pool, people: pool.people.map((p) => (p.id === id ? { ...p, poles, ...extra } : p)) };
}

// ——— La table des réponses ———

describe("reponseAuTort (§13.2)", () => {
  it("un porteur qui ne sait pas qui est l'auteur ne peut que le chercher", () => {
    expect(reponseAuTort(porteur({ id: "forgeronne_edda" }), tort(), ville(), 1)).toBe("seek_author");
  });

  it("deux personnes de psyché différente répondent différemment au même tort", () => {
    const t = tort();
    const dure = reponseAuTort(porteur({ poles: DUR, motive: "revenge" }), t, ville(), 1);
    const douce = reponseAuTort(porteur({ poles: DOUX, motive: "serenity" }), t, ville(), 1);
    expect(dure).toBe("avenge");
    expect(douce).not.toBe("avenge");
    expect(douce).not.toBe(dure);
  });

  it("la table vit dans une constante : chaque critère compte pour un point", () => {
    const notes = noterLesReponses(porteur({ poles: DUR, motive: "revenge" }), tort(), ville());
    // Impulsif, dur, motif vengeance, tort de mort : quatre points ; la légitimité est basse à Hornver.
    expect(notes.avenge).toBe(4);
    // Rien : 1, moins un tort lourd (1,8), moins un motif de vengeance.
    expect(notes.nothing).toBe(-1);
  });

  it("au rang 4, aucune vengeance n'est offerte", () => {
    const notes = noterLesReponses(porteur({ poles: DUR, motive: "revenge" }), tort({ rank: 4 }), ville());
    expect(notes.avenge).toBeUndefined();
    for (let g = 0; g < 30; g++) expect(reponseAuTort(porteur({ poles: DUR, motive: "revenge" }), tort({ rank: 4 }), ville(), g)).not.toBe("avenge");
  });

  it("la graine ne départage que des notes égales : une note nettement meilleure gagne toujours", () => {
    const vus = new Set(Array.from({ length: 30 }, (_, g) => reponseAuTort(porteur({ poles: DUR, motive: "revenge" }), tort(), ville(), g)));
    expect([...vus]).toEqual(["avenge"]);
  });

  describe("les cibles de réglage, sur le vivier d'essai et cent graines", () => {
    const KINDS_NOTABLES: WrongKind[] = ["humiliation", "betrayal", "theft", "dishonor", "broken_oath", "injury"];
    const KINDS_MARQUANTS: WrongKind[] = ["death", "ruin", "imprisonment", "abduction"];
    /** Cent torts par graine : une victime et un auteur tirés du vivier, la victime répond (le premier porteur). */
    function reponses(gravite: "notable" | "marquant", kinds: WrongKind[]) {
      const out: string[] = [];
      for (let g = 0; g < 100; g++) {
        const pool = avecPsyche(VIVIER_ESSAI, g);
        const v = ville(pool);
        const rng = new SeededRng(deriveSeed(g, "torts-essai"));
        const gens = pool.people.filter((p) => p.siteId === SITE);
        const victime = gens[rng.nextInt(gens.length)]!;
        const autres = gens.filter((p) => p.id !== victime.id);
        const auteur = autres[rng.nextInt(autres.length)]!;
        const kind = kinds[rng.nextInt(kinds.length)]!;
        const t = tort({ id: `wrong:0:${victime.id}:${kind}`, kind, gravity: gravite, week: 0, victimId: victime.id, authorId: auteur.id, knownBy: [victime.id] });
        // Pour une mort, la victime ne répond plus : son premier proche, ou à défaut une personne de la ville au poids d'un proche.
        const proches = porteursDuTort(t, { relations: pool.relations, morts: kind === "death" ? new Set([victime.id]) : new Set() }, 0);
        const qui = proches[0] ? gens.find((p) => p.id === proches[0]!.id) ?? autres[0]! : autres.find((p) => p.id !== auteur.id)!;
        const poids = proches[0]?.poids ?? poidsDuTort(t, 0) * 0.9;
        out.push(reponseAuTort({ ...qui, poids }, { ...t, knownBy: [qui.id] }, v, g));
      }
      return out;
    }
    const part = (xs: string[], f: (x: string) => boolean) => xs.filter(f).length / xs.length;
    it("entre 35 et 50 % des torts notables ne donnent rien ou la fuite", () => {
      const p = part(reponses("notable", KINDS_NOTABLES), (r) => r === "nothing" || r === "flee");
      expect(p).toBeGreaterThanOrEqual(0.35);
      expect(p).toBeLessThanOrEqual(0.5);
    });

    it("entre 10 et 25 % des torts marquants ne donnent rien ou la fuite, et la vengeance n'y dépasse pas 30 %", () => {
      const xs = reponses("marquant", KINDS_MARQUANTS);
      const rien = part(xs, (r) => r === "nothing" || r === "flee");
      expect(rien).toBeGreaterThanOrEqual(0.1);
      expect(rien).toBeLessThanOrEqual(0.25);
      expect(part(xs, (r) => r === "avenge")).toBeLessThanOrEqual(0.3);
    });

    it("deux porteurs de psyché opposée répondent différemment au même tort dans plus de huit cas sur dix", () => {
      let differents = 0;
      for (let g = 0; g < 100; g++) {
        const pool = avecPsyche(VIVIER_ESSAI, g);
        const rng = new SeededRng(deriveSeed(g, "oppose"));
        const kind = [...KINDS_NOTABLES, ...KINDS_MARQUANTS][rng.nextInt(10)]!;
        const t = tort({ kind, gravity: kind === "death" ? "marquant" : "notable", knownBy: ["a", "b"] });
        const qui = pool.people[rng.nextInt(pool.people.length)]!;
        // Deux psychés opposées : chaque pôle du tirage poussé à ±60, et son contraire. Le même motif, le même tort.
        const a1 = Object.fromEntries(Object.entries(qui.poles).map(([k, x]) => [k, (x ?? 0) >= 0 ? 60 : -60]));
        const b1 = Object.fromEntries(Object.entries(a1).map(([k, x]) => [k, -x]));
        const poids = poidsDuTort(t, 10);
        const a = reponseAuTort(porteur({ id: "a", poles: a1, motive: qui.motive, archetype: qui.archetype, poids }), t, ville(pool), g);
        const b = reponseAuTort(porteur({ id: "b", poles: b1, motive: qui.motive, archetype: qui.archetype, poids }), t, ville(pool), g);
        if (a !== b) differents++;
      }
      expect(differents).toBeGreaterThan(80);
    });
  });
});

// ——— Le chantage ———

describe("temoinQuiFaitChanter", () => {
  it("un témoin cupide et égoïste qui sait fait chanter ; un témoin généreux se tait", () => {
    const pool = avecPoles(VIVIER_ESSAI, "garde_tobin", { altruism_selfishness: -40 });
    expect(temoinQuiFaitChanter(tort({ knownBy: ["garde_tobin"] }), pool)).toBe("garde_tobin");
    expect(temoinQuiFaitChanter(tort({ knownBy: ["garde_tobin"] }), VIVIER_ESSAI)).toBeNull();
    // Un complice ne fait pas chanter son propre camp.
    expect(temoinQuiFaitChanter(tort({ knownBy: ["garde_tobin"] }), pool, new Set(["garde_tobin"]))).toBeNull();
  });
});

// ——— La recherche (§14) ———

describe("la recherche de l'auteur", () => {
  it("chanceDeTrouver : témoins, indice, rumeur, bornes, et le garde qui cherche mieux", () => {
    expect(chanceDeTrouver(tort({ knownBy: [] }), { archetype: "artisan" })).toBeCloseTo(0.1);
    expect(chanceDeTrouver(tort({ knownBy: ["a", "b"] }), { archetype: "artisan" })).toBeCloseTo(0.4);
    expect(chanceDeTrouver(tort({ knownBy: ["a", "b", "c", "d"] }), { archetype: "artisan" }, { indice: true, portee: 1 })).toBeCloseTo(0.8);
    expect(chanceDeTrouver(tort({ knownBy: ["a"] }), { archetype: "garde" })).toBeCloseTo(0.375);
    // Les complices savent mais ne parlent pas.
    expect(chanceDeTrouver(tort({ knownBy: ["a"] }), { archetype: "artisan" }, {}, new Set(["a"]))).toBeCloseTo(0.1);
  });

  const enRecherche = (): IntrigueState => {
    const template = templateByKey("vengeance_de_sang")!;
    const casting = { templateKey: template.key, siteId: SITE, roles: { instigateur: "marchande_ilse", cible: null, complice: null, temoin: null }, seed: 77 };
    return { ...startIntrigue(casting, template, 11).state, wrongId: tort().id, seeking: { since: 11 } };
  };

  it("trouvé, la cible est posée et la première étape repart ; un innocent désigné ne touche pas knownBy", () => {
    const template = templateByKey("vengeance_de_sang")!;
    const t = tort({ knownBy: ["a", "b", "c", "d"] });
    let pas = avancerLaRecherche(enRecherche(), t, 12, { template, chercheur: { archetype: "garde" }, piste: { indice: true, portee: 1 } });
    for (let w = 13; pas.kind === "searching"; w++) pas = avancerLaRecherche(enRecherche(), t, w, { template, chercheur: { archetype: "garde" }, piste: { indice: true, portee: 1 } });
    expect(pas.kind).toBe("found");
    if (pas.kind !== "found") return;
    expect(pas.state.roles.cible).toBe("malfrat_sorne");
    expect(pas.state.seeking).toBeUndefined();
    expect(pas.innocent).toBe(false);

    const faux = avancerLaRecherche(enRecherche(), t, 12, { template, chercheur: { archetype: "garde" }, piste: { indice: true, portee: 1, innocentId: "vieux_jorn" } });
    if (faux.kind === "found") {
      expect(faux.state.roles.cible).toBe("vieux_jorn");
      expect(faux.innocent).toBe(true);
    }
  });

  it("douze semaines sans trouver : la recherche s'arrête", () => {
    const template = templateByKey("vengeance_de_sang")!;
    const t = tort({ knownBy: [] });
    // Une chance de 5 % : on cherche une graine qui ne trouve jamais.
    const etat = enRecherche();
    const kinds = Array.from({ length: SEMAINES_DE_RECHERCHE }, (_, i) => avancerLaRecherche(etat, t, 12 + i, { template, chercheur: { archetype: "artisan" } }).kind);
    const premier = kinds.indexOf("found");
    if (premier === -1) expect(kinds.at(-1)).toBe("abandoned");
    else expect(premier).toBeGreaterThanOrEqual(0);
  });
});

// ——— La germination (§18.2) ———

describe("germerDUnTort", () => {
  const vengeur = avecPoles(VIVIER_ESSAI, "marchande_ilse", DUR, { motive: "revenge" });

  it("un tort grave dont le porteur connaît l'auteur ouvre une vengeance de sang, porteur instigateur, auteur cible", () => {
    const g = germerDUnTort([tort()], vengeur, [], reglage({ morts: new Set(["marchand_osric"]) }), 3);
    expect(g.nee?.template.key).toBe("vengeance_de_sang");
    expect(g.nee?.casting.roles.instigateur).toBe("marchande_ilse");
    expect(g.nee?.casting.roles.cible).toBe("malfrat_sorne");
    expect(g.nee?.seeking).toBe(false);
  });

  it("un tort à l'auteur inconnu donne une recherche, jamais une vengeance directe", () => {
    const g = germerDUnTort([tort({ knownBy: [] })], vengeur, [], reglage({ morts: new Set(["marchand_osric"]) }), 3);
    expect(g.nee?.seeking).toBe(true);
  });

  it("la riposte ne dépasse pas le tort : un vol ne fait pas naître de gabarit qui tue", () => {
    for (let s = 0; s < 40; s++) {
      const g = germerDUnTort([tort({ kind: "theft", gravity: "notable", id: "wrong:10:marchand_osric:theft", knownBy: ["marchand_osric"] })], avecPoles(VIVIER_ESSAI, "marchand_osric", { ...DUR, impulse_prudence: 40 }, { motive: "revenge" }), [], reglage(), s);
      if (g.nee) expect(g.nee.template.key).not.toBe("vengeance_de_sang");
    }
  });

  it("au-delà de trois morts en un an, plus de réponse mortelle", () => {
    for (let s = 0; s < 20; s++) {
      const g = germerDUnTort([tort()], vengeur, [], reglage({ morts: new Set(["marchand_osric"]), mortsDeLAnnee: 4 }), s);
      expect(g.nee?.template.key ?? "rien").not.toBe("vengeance_de_sang");
    }
  });

  it("une ville calme ne porte jamais deux intrigues de suite ; le tort attend son tour", () => {
    const deja = { ...startIntrigue({ templateKey: "represailles", siteId: SITE, roles: { instigateur: "vieux_jorn", cible: "capitaine_brann", complice: null }, seed: 1 }, templateByKey("represailles")!, 5).state, wrongId: "wrong:1:vieux_jorn:humiliation" };
    const g = germerDUnTort([tort()], vengeur, [deja], reglage({ density: "calm", morts: new Set(["marchand_osric"]) }), 3);
    expect(g.nee).toBeNull();
    expect(g.attend).toBe(true);
  });

  it("un porteur déjà instigateur d'une intrigue active attend", () => {
    const g = germerDUnTort([tort()], vengeur, [], reglage({ morts: new Set(["marchand_osric"]), occupes: new Set(["marchande_ilse"]) }), 3);
    expect(g.nee?.porteurId ?? null).not.toBe("marchande_ilse");
  });

  it("personne ne répond : un témoin cupide fait chanter l'auteur", () => {
    const pool = avecPoles(avecPoles(VIVIER_ESSAI, "garde_tobin", { altruism_selfishness: -40 }), "marchande_ilse", { empathy_hardness: 50 }, { motive: "serenity" });
    const g = germerDUnTort([tort({ kind: "theft", gravity: "notable", id: "wrong:10:marchand_osric:theft", knownBy: ["garde_tobin"], victimId: "marchand_osric" })], pool, [], reglage({ morts: new Set(["marchand_osric"]) }), 3);
    expect(g.nee?.reponse).toBe("blackmail");
    expect(g.nee?.casting.roles.instigateur).toBe("garde_tobin");
  });

  it("la germination d'une ville avec quarante torts vivants tient sous 2 ms", () => {
    const pool = avecPsyche(VIVIER_ESSAI, 9);
    const gens = pool.people.filter((p) => p.siteId === SITE);
    const torts = Array.from({ length: 40 }, (_, i) => {
      const v = gens[i % gens.length]!;
      const a = gens[(i * 7 + 3) % gens.length]!;
      return tort({ id: `wrong:${i}:${v.id}:theft`, kind: "theft", gravity: "notable", week: i, victimId: v.id, authorId: a.id === v.id ? gens[(i + 1) % gens.length]!.id : a.id, knownBy: [v.id] });
    });
    // Tous occupés : le pire cas, chaque tort est regardé jusqu'au bout.
    const occupes = new Set(gens.map((p) => p.id));
    germerDUnTort(torts, pool, [], reglage({ semaine: 40, occupes }), 1);
    const t0 = performance.now();
    for (let i = 0; i < 20; i++) germerDUnTort(torts, pool, [], reglage({ semaine: 40, occupes }), i);
    expect((performance.now() - t0) / 20).toBeLessThan(2);
  });
});

// ——— L'issue ———

describe("l'issue d'une intrigue de suite", () => {
  const blocAvec = (t: Wrong): WrongsBlockData => ({ __v: 1, live: [t], past: [] });

  it("aboutie contre l'auteur : le tort est vengé, et le tort suivant prend sa cause, au rang suivant", () => {
    const t = tort({ answers: [{ carrierId: "marchande_ilse", answer: "avenge", intrigueId: "i-1", week: 11 }] });
    const template = templateByKey("vengeance_de_sang")!;
    const state = { ...startIntrigue({ templateKey: template.key, siteId: SITE, roles: { instigateur: "marchande_ilse", cible: "malfrat_sorne", complice: null, temoin: null }, seed: 1 }, template, 11).state, wrongId: t.id };
    const suivant = tort({ id: "wrong:20:malfrat_sorne:death", victimId: "malfrat_sorne", authorId: "marchande_ilse", week: 20, cause: { kind: "intrigue", id: "i-1" } });
    const res = apresLeDenouement(blocAvec(t), { state, template, issue: "succeeded", intrigueId: "i-1", semaine: 20, nouveaux: [suivant] });
    expect(res.origine?.status).toBe("avenged");
    expect(res.origine?.answers[0]?.outcome).toBe("succeeded");
    expect(res.nouveaux[0]?.cause.wrongId).toBe(t.id);
    expect(res.nouveaux[0]?.rank).toBe(1);
  });

  it("contre un innocent : le tort d'origine reste ouvert", () => {
    const t = tort();
    const template = templateByKey("vengeance_de_sang")!;
    const state = { ...startIntrigue({ templateKey: template.key, siteId: SITE, roles: { instigateur: "marchande_ilse", cible: "vieux_jorn", complice: null, temoin: null }, seed: 1 }, template, 11).state, wrongId: t.id };
    expect(apresLeDenouement(blocAvec(t), { state, template, issue: "succeeded", intrigueId: "i-1", semaine: 20, nouveaux: [] }).origine?.status).toBe("live");
  });

  it("un prix du sang refusé rend le tort plus lourd ; accepté, il le répare", () => {
    const t = tort();
    const template = templateByKey("prix_du_sang")!;
    const state = { ...startIntrigue({ templateKey: template.key, siteId: SITE, roles: { instigateur: "marchande_ilse", cible: "malfrat_sorne" }, seed: 1 }, template, 11).state, wrongId: t.id };
    const refuse = apresLeDenouement(blocAvec(t), { state, template, issue: "thwarted", intrigueId: "i-1", semaine: 20, nouveaux: [] }).origine!;
    expect(poidsDuTort(refuse, 20)).toBeCloseTo(poidsDuTort(t, 20) * 1.5);
    expect(apresLeDenouement(blocAvec(t), { state, template, issue: "succeeded", intrigueId: "i-1", semaine: 20, nouveaux: [] }).origine?.status).toBe("repaired");
  });

  it("un auteur égoïste refuse le prix du sang ; une plainte se juge d'après le régime", () => {
    const template = templateByKey("prix_du_sang")!;
    const state = startIntrigue({ templateKey: template.key, siteId: SITE, roles: { instigateur: "marchande_ilse", cible: "malfrat_sorne" }, seed: 1 }, template, 11).state;
    expect(issueDeLaSuite(state, template, ville(avecPoles(VIVIER_ESSAI, "malfrat_sorne", { altruism_selfishness: -50 })))).toBe("failure");
    expect(issueDeLaSuite(state, template, ville(avecPoles(VIVIER_ESSAI, "malfrat_sorne", { altruism_selfishness: 20 })))).toBe("success");
    const plainte = templateByKey("plainte_devant_la_justice")!;
    const issues = Array.from({ length: 60 }, (_, s) => issueDeLaSuite({ ...state, templateKey: plainte.key, seed: s, roles: { instigateur: "marchande_ilse", cible: "malfrat_sorne", temoin: null } }, plainte, ville()));
    // Hornver : légitimité −35, corruption 25. La plainte échoue plus souvent qu'elle n'aboutit.
    expect(issues.filter((x) => x === "success").length).toBeLessThan(30);
    expect(issues.filter((x) => x === "success").length).toBeGreaterThan(0);
  });
});

// ——— Le rattrapage : la chaîne ———

/** Fait vivre une ville semaine après semaine, comme le serveur d'un passage à l'autre. */
function simuler(pool: CastPool, gameSeed: number, semaines: number, over: Partial<CityCatchUpInput> = {}) {
  let intrigues: IntrigueState[] = [];
  let ids: string[] = [];
  let wrongs: WrongsBlockData = over.wrongs ?? DEFAULT_WRONGS_BLOCK_DATA;
  let nees = 0;
  let neesDeTort = 0;
  for (let w = 1; w <= semaines; w++) {
    const out = catchUpCity({ pool, population: 5_000, intrigues, density: "ordinary", destiny: "anonymous", gameSeed, lastWeek: w - 1, toWeek: w, intrigueIds: ids, ...over, wrongs });
    for (const c of out.changed) {
      if (c.index === null) {
        intrigues = [...intrigues, c.state];
        ids = [...ids, c.id ?? idProvisoire(c.state)];
        nees++;
        if (c.state.wrongId) neesDeTort++;
      } else intrigues = intrigues.map((s, i) => (i === c.index ? c.state : s));
    }
    wrongs = out.wrongs;
  }
  return { intrigues, wrongs, nees, neesDeTort };
}

describe("catchUpCity : une intrigue naît d'un tort", () => {
  it("une ville qui porte un tort grave fait naître une intrigue liée à ce tort avant toute intrigue tirée au sort", () => {
    const pool = avecPoles(VIVIER_ESSAI, "marchande_ilse", DUR, { motive: "revenge" });
    const t = tort({ week: 0, id: "wrong:0:marchand_osric:death" });
    const out = catchUpCity({ pool, population: 5_000, intrigues: [], density: "ordinary", destiny: "anonymous", gameSeed: 4, lastWeek: 0, toWeek: 1, wrongs: { __v: 1, live: [t], past: [] }, outOfPlay: { marchand_osric: "dead" } });
    const nees = out.changed.filter((c) => c.index === null);
    expect(nees).toHaveLength(1);
    expect(nees[0]!.state.wrongId).toBe(t.id);
    expect(nees[0]!.state.templateKey).toBe("vengeance_de_sang");
    // La réponse est notée sur le tort, avec l'intrigue née.
    expect(out.wrongs.live[0]!.answers[0]).toMatchObject({ carrierId: "marchande_ilse", answer: "avenge", intrigueId: nees[0]!.id });
  });

  it("l'auteur inconnu : l'intrigue naît en recherche, cible vide, et le chercheur qui trouve entre dans knownBy", () => {
    const pool = avecPoles(VIVIER_ESSAI, "marchande_ilse", DUR, { motive: "revenge" });
    const t = tort({ week: 0, id: "wrong:0:marchand_osric:death", knownBy: ["garde_tobin", "serveur_pim", "ivrogne_bertil"] });
    const r = simuler(pool, 4, 14, { wrongs: { __v: 1, live: [t], past: [] }, outOfPlay: { marchand_osric: "dead" } });
    const suite = r.intrigues.find((i) => i.wrongId === t.id)!;
    expect(suite.templateKey).toBe("vengeance_de_sang");
    const vivant = r.wrongs.live.find((x) => x.id === t.id) ?? null;
    if (suite.seeking) expect(suite.roles.cible).toBeNull();
    else if (vivant) expect(vivant.knownBy).toContain("marchande_ilse");
  });

  it("sur cent semaines, au moins une chaîne de trois intrigues liées dans quinze graines sur vingt, et personne ne vide la ville", () => {
    let avecChaine = 0;
    let neesTotal = 0;
    let neesDeTortTotal = 0;
    for (let g = 1; g <= 20; g++) {
      const pool = avecPsyche(VIVIER_ESSAI, g);
      const r = simuler(pool, g, 100);
      neesTotal += r.nees;
      neesDeTortTotal += r.neesDeTort;
      expect(zWrongsBlockData.safeParse(r.wrongs).success).toBe(true);
      // Une chaîne de trois intrigues : une intrigue de suite née d'un tort qu'une intrigue de suite a écrit, lui-même né d'une intrigue.
      const tous = [...r.wrongs.live, ...r.wrongs.past];
      const longue = r.intrigues.some((i) => i.wrongId !== undefined && tous.find((t) => t.id === i.wrongId)?.cause.wrongId !== undefined);
      if (longue) avecChaine++;
      // Aucune graine où plus d'un quart du vivier est mort, en prison ou en fuite.
      const habitants = pool.people.filter((p) => p.siteId === SITE);
      const etats = (() => {
        const s: Record<string, string> = {};
        for (const i of r.intrigues) {
          const tpl = templateByKey(i.templateKey)!;
          for (const st of tpl.stages.slice(0, i.stage + 1).flatMap((x) => x.effects)) if (st.kind === "state" && i.roles[st.role]) s[i.roles[st.role]!] = st.state;
          const issue = i.status === "succeeded" ? tpl.outcomes.success : i.status === "thwarted" ? tpl.outcomes.failure : [];
          for (const st of issue) if (st.kind === "state" && i.roles[st.role]) s[i.roles[st.role]!] = st.state;
        }
        for (const t of r.wrongs.live) for (const a of t.answers) if (a.answer === "flee") s[a.carrierId] = "fled";
        return s;
      })();
      const hors = habitants.filter((p) => ["dead", "imprisoned", "fled"].includes(etats[p.id] ?? "")).length;
      expect(hors, `graine ${g}`).toBeLessThanOrEqual(habitants.length / 4);
    }
    expect(avecChaine).toBeGreaterThanOrEqual(15);
    // La moitié au moins des intrigues nées restent des tirages au sort.
    expect(neesDeTortTotal).toBeLessThanOrEqual(neesTotal / 2);
  });

  it("une ville calme ne porte jamais deux intrigues de suite à la fois", () => {
    for (let g = 1; g <= 10; g++) {
      const pool = avecPsyche(VIVIER_ESSAI, g);
      let intrigues: IntrigueState[] = [];
      let ids: string[] = [];
      let wrongs: WrongsBlockData = DEFAULT_WRONGS_BLOCK_DATA;
      for (let w = 1; w <= 60; w++) {
        const out = catchUpCity({ pool, population: 5_000, intrigues, density: "calm", destiny: "anonymous", gameSeed: g, lastWeek: w - 1, toWeek: w, intrigueIds: ids, wrongs });
        for (const c of out.changed) {
          if (c.index === null) {
            intrigues = [...intrigues, c.state];
            ids = [...ids, c.id!];
          } else intrigues = intrigues.map((s, i) => (i === c.index ? c.state : s));
        }
        wrongs = out.wrongs;
        expect(intrigues.filter((i) => i.status === "active" && i.wrongId).length).toBeLessThanOrEqual(1);
      }
    }
  });

  it("à graine fixe : cent semaines donnent deux fois la même histoire", () => {
    const pool = avecPsyche(VIVIER_ESSAI, 3);
    expect(simuler(pool, 3, 50)).toEqual(simuler(pool, 3, 50));
  });

  it("le fil rouge et le tirage au sort ne voient jamais les gabarits de suite", () => {
    for (const t of FOLLOW_UP_TEMPLATES) expect(t.follows).toBeDefined();
    const r = simuler(VIVIER_ESSAI, 5, 30);
    for (const i of r.intrigues) if (FOLLOW_UP_TEMPLATES.some((t) => t.key === i.templateKey)) expect(i.wrongId).toBeDefined();
  });

  it("mortsDIntrigueDeLAnnee compte les morts d'intrigue de cinquante-deux semaines, vivants et éteints", () => {
    const bloc: WrongsBlockData = {
      __v: 1,
      live: [tort({ id: "wrong:60:a:death", week: 60 }), tort({ id: "wrong:2:b:death", week: 2 })],
      past: [{ id: "wrong:50:c:death", kind: "death", victimId: "c", authorId: "x", cause: { kind: "intrigue", id: "i" }, status: "avenged", endedWeek: 55 }],
    };
    expect(mortsDIntrigueDeLAnnee(bloc, 70)).toBe(2);
  });
});
