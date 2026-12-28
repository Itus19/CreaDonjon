import { describe, expect, it } from "vitest";
import type { LigneAgenda } from "../worldgen/agenda";
import { DEMENTIS, OU_L_ON_TROUVE, RUMEURS_FAUSSES } from "@/src/i18n/parolesFr";
import type { Legende } from "../worldgen/history/legendes";
import { blocHistoire, lignesDuBloc } from "../worldgen/history/histoire";
import { SeededRng } from "../dice/rng";
import type { KnowledgeFact } from "./npcKnowledge";
import { absentNomme, cleDuRendezVous, demandeOu, heureDemandee, legendesDeLHistoire, raconterLaLegende, temoigner, tirerLaParole, type Parole, type PresentQuiParle, type TirageDeLaParole } from "./parolesDuTour";
import { fauxTemoignage, rumeurFausse } from "./versionsFausses";

const present = (id: string, extra: Partial<PresentQuiParle> = {}): PresentQuiParle => ({
  id,
  name: id[0]!.toUpperCase() + id.slice(1),
  archetype: "artisan",
  poles: [],
  motive: null,
  ressenti: {},
  facade: null,
  objets: [],
  peutRecevoir: true,
  parle: null,
  parlerDejaEntendu: false,
  aUneFiche: true,
  confidences: [],
  sait: [],
  ...extra,
});
const base = (extra: Partial<TirageDeLaParole> = {}): TirageDeLaParole => ({
  graine: 7,
  tour: "t0",
  day: 3,
  hour: 14,
  phrase: "Je parle à Bran.",
  adresseId: "bran",
  presents: [present("bran")],
  agenda: [],
  lieux: [{ id: "auberge", name: "Le Chaudron" }, { id: "fanal", name: "Le Fanal" }],
  dejaEntendus: new Set(),
  dejaAnnonces: new Set(),
  ...extra,
});
/** Ce qui se dit sur `n` tours, d'un tirage qui ne change que de tour. */
const surTours = (n: number, t: Partial<TirageDeLaParole>): Parole[] => Array.from({ length: n }, (_, i) => tirerLaParole(base({ ...t, tour: `t${i}` }))).flatMap((p) => (p ? [p] : []));
const fait = (knowerId: string, extra: Partial<KnowledgeFact> = {}): KnowledgeFact => ({ knowerId, facet: "item:epee", claim: "porte Épée longue", isTrue: true, source: "observation", toldById: null, ...extra });

describe("se confier (V4-22)", () => {
  const confidences = [{ repere: "aspiration:a1", texte: "Reprendre la forge" }];

  it("sans confiance, jamais ; avec, cela finit par venir, et cite le repère de sa fiche", () => {
    for (const trust_distrust of [-50, 0, 33]) expect(surTours(200, { presents: [present("bran", { confidences, ressenti: { trust_distrust } })] }).some((p) => p.sorte === "confidence")).toBe(false);
    const aveux = surTours(40, { presents: [present("bran", { confidences, ressenti: { trust_distrust: 50 } })] }).filter((p) => p.sorte === "confidence");
    expect(aveux.length).toBeGreaterThan(3);
    expect(aveux[0]).toMatchObject({ id: "bran", repere: "aspiration:a1" });
    expect(aveux[0]!.sorte === "confidence" && aveux[0]!.texte).toContain("« Reprendre la forge »");
  });

  it("une personne qui dissimule se confie moins qu'une personne franche", () => {
    const n = (value: number) => surTours(300, { presents: [present("bran", { confidences, ressenti: { trust_distrust: 50 }, poles: [{ key: "frankness_concealment", value }] })] }).filter((p) => p.sorte === "confidence").length;
    expect(n(-60)).toBeLessThan(n(60) / 2);
  });

  it("même tour, même parole", () => {
    const t = base({ presents: [present("bran", { confidences, ressenti: { trust_distrust: 50 } })], tour: "t4" });
    expect(tirerLaParole(t)).toEqual(tirerLaParole(t));
  });
});

describe("répéter et inventer", () => {
  const silencieux = { adresseId: null, phrase: "J'attends." };

  it("on ne répète que ce qu'on sait, à qui l'ignore, sans chiffre de fiche ni objet caché", () => {
    expect(surTours(200, { ...silencieux, presents: [present("bran"), present("mabelle")] })).toEqual([]);
    const presents = [present("bran", { sait: [fait("bran"), fait("bran", { facet: "ability:str", claim: "Force 16 (+3)" }), fait("bran", { facet: "item:dague", claim: "Dague (caché)" })] }), present("mabelle")];
    const dites = surTours(300, { ...silencieux, presents });
    expect(dites.length).toBeGreaterThan(5);
    for (const p of dites) expect(p).toMatchObject({ sorte: "repetition", id: "bran", versId: "mabelle", fait: { facet: "item:epee" } });
    expect(dites[0]!.sorte === "repetition" && dites[0]!.texte).toBe("Bran dit à Mabelle ceci : le personnage porte Épée longue.");
    const deja = [presents[0]!, present("mabelle", { sait: [fait("mabelle")] })];
    expect(surTours(200, { ...silencieux, presents: deja })).toEqual([]);
  });

  it("qui se défie parle bas : le personnage n'entend pas quoi", () => {
    const presents = [present("bran", { sait: [fait("bran")], ressenti: { trust_distrust: -20 } }), present("mabelle")];
    const dites = surTours(300, { ...silencieux, presents });
    expect(dites.length).toBeGreaterThan(0);
    for (const p of dites) expect("texte" in p && p.texte).not.toContain("Épée");
  });

  it("ce qu'on lui a demandé sur quelqu'un se répète d'abord à cette personne (V4-228)", () => {
    const presents = [present("bran", { sait: [fait("bran"), fait("bran", { facet: "asked:ent-corvin-1", claim: "a posé des questions sur Corvin" })] }), present("corvin")];
    const dites = surTours(300, { ...silencieux, presents });
    expect(dites.length).toBeGreaterThan(0);
    for (const p of dites) expect(p).toMatchObject({ fait: { facet: "asked:ent-corvin-1" } });
  });

  it("une rumeur fausse vient de la table, d'une personne hostile seulement, et jamais deux fois la même", () => {
    const avec = (friendship_hostility: number) => surTours(400, { ...silencieux, presents: [present("bran", { ressenti: { friendship_hostility } }), present("mabelle", { ressenti: { friendship_hostility } })] });
    expect(avec(0)).toEqual([]);
    const fausses = avec(-50);
    expect(fausses.length).toBeGreaterThan(5);
    for (const p of fausses) expect(p.sorte === "rumeur_fausse" && RUMEURS_FAUSSES.includes(p.claim)).toBe(true);
    expect(rumeurFausse(new SeededRng(1), new Set(RUMEURS_FAUSSES))).toBeNull();
  });
});

describe("ce qu'on raconte du personnage", () => {
  const sait = [fait("bran", { facet: "rumour:d1", claim: "par ouï-dire : Perrin a sauvé Mira.", source: "rumour" })];

  it("demandé, il le dit tel qu'il l'a entendu ; sans rien avoir entendu, il le dit aussi", () => {
    const phrase = "Bran, que dit-on de moi ?";
    expect(tirerLaParole(base({ phrase, presents: [present("bran", { sait })] }))).toMatchObject({ sorte: "reputation", deedId: "d1", texte: "Bran répète au personnage ce qu'on raconte à son sujet : « Perrin a sauvé Mira. »" });
    expect(tirerLaParole(base({ phrase }))).toMatchObject({ sorte: "silence", texte: "Bran n'a rien entendu dire du personnage." });
    expect(tirerLaParole(base({ phrase, presents: [present("bran", { sait, ressenti: { friendship_hostility: -50 } })] }))).toMatchObject({ sorte: "silence" });
  });

  it("de lui-même, seulement ce que le personnage n'a pas encore entendu", () => {
    expect(surTours(100, { presents: [present("bran", { sait })] }).filter((p) => p.sorte === "reputation").length).toBeGreaterThan(5);
    expect(surTours(100, { presents: [present("bran", { sait })], dejaEntendus: new Set(["d1"]) }).filter((p) => p.sorte === "reputation")).toEqual([]);
  });
});

describe("les rendez-vous", () => {
  const ligne: LigneAgenda = { who: { entityId: "bran" }, kind: "agenda", placeId: "fanal", startsAt: 4 * 24 + 9, endsAt: 4 * 24 + 11, reason: "Livrer le poison" };

  it("celui qu'on annonce est celui de l'agenda : son lieu et son heure, jamais sa raison ; une fois dit, il ne se redit pas", () => {
    const annonces = surTours(60, { agenda: [ligne] }).filter((p) => p.sorte === "annonce");
    expect(annonces.length).toBeGreaterThan(5);
    for (const a of annonces) expect(a).toEqual({ sorte: "annonce", id: "bran", cle: cleDuRendezVous("bran", ligne), texte: "Bran annonce un rendez-vous, demain, à 9 heures : Le Fanal." });
    expect(surTours(60, { agenda: [ligne], dejaAnnonces: new Set([cleDuRendezVous("bran", ligne)]) }).filter((p) => p.sorte === "annonce")).toEqual([]);
    expect(surTours(60, { agenda: [{ ...ligne, who: { entityId: "corvin" } }] }).filter((p) => p.sorte === "annonce")).toEqual([]);
    expect(surTours(60, { agenda: [{ ...ligne, startsAt: 3 * 24 + 8, endsAt: 3 * 24 + 9 }] }).filter((p) => p.sorte === "annonce")).toEqual([]);
  });

  it("demandé, il l'accepte au lieu et à l'heure que dit la phrase", () => {
    expect(tirerLaParole(base({ phrase: "Bran, retrouvons-nous demain matin au Fanal." }))).toMatchObject({ sorte: "rendez_vous", propose: { who: "bran", place_id: "fanal", day_offset: 1, hour: 9 }, texte: "Bran accepte le rendez-vous : Le Fanal, demain, à 9 heures." });
    expect(tirerLaParole(base({ phrase: "Je propose un rendez-vous à Bran." }))).toMatchObject({ propose: { place_id: "auberge", day_offset: 0, hour: 19 } });
  });

  it("hostile ou déjà pris, il refuse", () => {
    const phrase = "Bran, retrouvons-nous demain matin.";
    expect(tirerLaParole(base({ phrase, presents: [present("bran", { ressenti: { friendship_hostility: -50 } })] }))).toMatchObject({ sorte: "silence", texte: "Bran refuse le rendez-vous." });
    expect(tirerLaParole(base({ phrase, agenda: [ligne] }))).toMatchObject({ sorte: "silence" });
  });

  it("l'heure dite", () => {
    expect(heureDemandee("à 14 h", { hour: 10 })).toEqual({ day_offset: 0, hour: 14 });
    expect(heureDemandee("à 9 heures", { hour: 10 })).toEqual({ day_offset: 1, hour: 9 });
    expect(heureDemandee("après-demain à l'aube", { hour: 10 })).toEqual({ day_offset: 2, hour: 6 });
    expect(heureDemandee("demain après-midi", { hour: 10 })).toEqual({ day_offset: 1, hour: 15 });
    expect(heureDemandee("ce soir", { hour: 21 })).toEqual({ day_offset: 1, hour: 19 });
  });
});

describe("dire où trouver un absent", () => {
  const absents = [
    { id: "n0", notableId: "n0", label: "noble, d'âge mûr", enVue: true as const, deLaVille: true as const },
    { id: "m", notableId: null, label: "Mabelle", deLaVille: true as const },
    { id: "k", notableId: "kin:bran:sibling:0", label: "sœur de Bran", deQui: "bran" },
  ];
  const vie = { archetype: "pilier_de_bar", agenda: [] };
  const dit = (informateur: PresentQuiParle, absent = absents[2]!, v: Parameters<typeof temoigner>[0]["vie"] = vie) => temoigner({ graine: 7, day: 3, hour: 20, informateur, absent, vie: v });

  it("la phrase demande où, et nomme quelqu'un qui n'est pas là", () => {
    for (const p of ["Je demande à Bran où est Mabelle.", "« Tu as vu Mabelle ? »", "Je demande à Bran s'il sait où trouver Mabelle"]) {
      expect(demandeOu(p), p).toBe(true);
      expect(absentNomme(p, absents, [{ name: "Bran" }])?.id, p).toBe("m");
    }
    expect(absentNomme("Où est le noble ?", absents, [])?.id).toBe("n0");
    expect(absentNomme("Bran, où est ta sœur ?", absents, [{ name: "Bran" }])?.id).toBe("k");
    expect(demandeOu("Je demande à Bran si Mabelle est heureuse ou triste.")).toBe(false);
    expect(demandeOu("Je marche jusqu'au pont où coule la rivière.")).toBe(false);
    expect(absentNomme("Je demande à Bran où est la forge.", absents, [{ name: "Bran" }])).toBeNull();
    expect(absentNomme("Où est Mabelle ?", [...absents, { id: "m2", notableId: null, label: "Mabelle" }], [])).toBeNull();
  });

  it("il dit ce que la simulation sait : la routine à cette heure, ou ce qui l'empêche", () => {
    expect(dit(present("bran"))).toMatchObject({ issue: "dit", claim: `Le soir, on trouve d'habitude cette personne ${OU_L_ON_TROUVE.tavern}.` });
    const prison: LigneAgenda = { who: { entityId: "k" }, kind: "prison", placeId: null, startsAt: 10, endsAt: null, reason: "vol" };
    expect(dit(present("bran"), absents[2], { archetype: "artisan", agenda: [prison] })).toMatchObject({ issue: "dit", claim: "Cette personne est en prison." });
  });

  it("tout le monde ne sait pas tout, mais chacun connaît une personnalité publique ; la réponse ne change pas", () => {
    const issues = Array.from({ length: 40 }, (_, i) => dit(present(`p${i}`), { ...absents[1]!, deLaVille: undefined } as never).issue);
    expect(new Set(issues)).toEqual(new Set(["dit", "ignore"]));
    expect(Array.from({ length: 40 }, (_, i) => dit(present(`p${i}`), absents[0]).issue).every((x) => x === "dit")).toBe(true);
    expect(dit(present("bran"))).toEqual(dit(present("bran")));
  });

  it("hostile, il refuse ; s'il protège un proche et sait mentir, il ment, sans que rien ne le montre", () => {
    const hostile = { ressenti: { trust_distrust: -50 } };
    expect(dit(present("bran", hostile))).toMatchObject({ issue: "refuse", claim: null });
    const ment = dit(present("bran", { ...hostile, facade: {} }));
    expect(ment).toMatchObject({ issue: "ment" });
    expect(ment.claim).not.toContain(OU_L_ON_TROUVE.tavern);
    expect(ment.texte).toBe(`Bran répond au personnage au sujet de sœur de Bran : « ${ment.claim} »`);
    expect(dit(present("bran", { ...hostile, facade: {} }), absents[0])).toMatchObject({ issue: "refuse" });
  });

  it("une version fausse n'est jamais le vrai lieu", () => {
    for (let s = 0; s < 100; s++) {
      const faux = fauxTemoignage(new SeededRng(s), { vrai: "tavern", moment: "Le soir" });
      expect(faux.includes(OU_L_ON_TROUVE.tavern)).toBe(false);
      expect(DEMENTIS.includes(faux) || faux.startsWith("Le soir")).toBe(true);
    }
  });
});

describe("une légende du monde", () => {
  it("une légende n'est retenue que pour la ligne du même fait : même année, même genre", () => {
    const legende = (factId: string): Legende => ({ factId, year: Number(factId.split(":")[1]), grossi: 2, vainqueur: "intact", religionId: "r-1", figureId: null, decalage: -10 });
    const lignes = lignesDuBloc(blocHistoire([{ year: 300, text: "Épidémie partie de Gué" }, { year: 500, text: "Siège de Gué, prise de l'Ost" }, { year: 700, text: "Crue du sud" }]));
    expect(legendesDeLHistoire(lignes, [legende("epidemic:300:b-1"), legende("epidemic:500:b-9")])).toEqual([{ year: 300, texte: "Épidémie partie de Gué", genre: "epidemic", grossi: 2, vainqueur: "intact", dieu: true, decalage: -10 }]);
  });

  it("demandée, elle se raconte avec ses déformations ; sans légende, il le dit", () => {
    expect(tirerLaParole(base({ phrase: "Bran, tu connais une légende ?" }))).toEqual({ sorte: "legende", id: "bran" });
    const informateur = { id: "bran", name: "Bran" };
    const l = { year: 300, texte: "Épidémie partie de Gué.", genre: "epidemic", grossi: 3, vainqueur: "intact" as const, dieu: true, decalage: 0 };
    expect(raconterLaLegende({ graine: 1, informateur, presentYear: 800, legendes: [l] })).toBe("Bran raconte une vieille légende du pays : « Il y a 5 siècles : Épidémie partie de Gué. On parle de morts sans nombre. Un dieu y aurait mis la main. »");
    expect(raconterLaLegende({ graine: 1, informateur, presentYear: 800, legendes: [] })).toContain("ne connaît pas");
  });
});
