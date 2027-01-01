import { describe, expect, it } from "vitest";
import { aQuiParle, aUnPanneau, demandeDuTravail, litUnPanneau, offreDuTour, tirerQueteLibre, type SituationDOffre, afficheNommee, veutSInscrire } from "./quetesDuTour";
import { etapesConstatees, RIEN_A_CONSTATER, type ContexteDEtape } from "./soloQuests";

const mira = { id: "mira", name: "Mira" };
const bran = { id: "bran", name: "Bran" };
const tour = { id: "tour", name: "La Vieille Tour" };

describe("les phrases", () => {
  it("demander du travail", () => {
    for (const p of ["Mira, tu as du travail pour moi ?", "Je cherche un travail", "Je propose mes services à Mira", "As-tu besoin d’un coup de main ?"]) expect(demandeDuTravail(p), p).toBe(true);
    for (const p of ["Je travaille à la forge", "J'ai besoin d'aide !", "J'ai trouvé du travail", "Je salue Mira"]) expect(demandeDuTravail(p), p).toBe(false);
  });
  it("lire un panneau", () => {
    for (const p of ["Je lis le panneau d'affichage", "je regarde les annonces", "Je consulte les avis"]) expect(litUnPanneau(p), p).toBe(true);
    for (const p of ["Je regarde le panneau de bois", "Je lis une lettre", "J'arrache les affiches"]) expect(litUnPanneau(p), p).toBe(false);
  });
  it("un panneau se trouve là où passe du monde", () => {
    expect(aUnPanneau({ placeType: "inn", dansLaVille: false })).toBe(true);
    expect(aUnPanneau({ placeType: null, dansLaVille: true })).toBe(true);
    expect(aUnPanneau({ placeType: "street", dansLaVille: false })).toBe(true);
    expect(aUnPanneau({ placeType: "hermitage", dansLaVille: false })).toBe(false);
    expect(aUnPanneau({ placeType: null, dansLaVille: false })).toBe(false);
  });
  it("à qui l'on parle : nommé, visé par un jet, ou seul présent", () => {
    expect(aQuiParle("Je dis à Bran que tout va bien", [mira, bran])).toBe("bran");
    expect(aQuiParle("Je lui transmets le message", [bran])).toBe("bran");
    expect(aQuiParle("Je lui transmets le message", [mira, bran])).toBeNull();
    expect(aQuiParle("Je le persuade", [mira, bran], "bran")).toBe("bran");
    expect(aQuiParle("Je m'assois", [bran])).toBeNull();
  });
});

describe("offreDuTour", () => {
  const situation = (patch: Partial<SituationDOffre> = {}): SituationDOffre => ({
    graine: 1,
    tour: "t1",
    phrase: "Je salue Mira",
    adresse: { ...mira, disposition: "neutre", parle: true },
    quetes: [{ blockId: "q1", title: "L'anneau perdu", giverId: "mira", state: "not_started" }],
    enAttente: [],
    dejaOffertes: new Set(),
    ...patch,
  });
  const de = (disposition: "fermee" | "reservee" | "neutre") => ({ ...mira, disposition, parle: true });

  it("parler à qui porte une quête la fait offrir, si son attitude le permet", () => {
    expect(offreDuTour(situation())).toEqual({ kind: "wiki", blockId: "q1" });
    expect(offreDuTour(situation({ adresse: null }))).toBeNull();
    expect(offreDuTour(situation({ adresse: de("fermee") }))).toBeNull();
    expect(offreDuTour(situation({ adresse: de("reservee") }))).toBeNull();
    // Réservée, elle la confie quand on propose son aide.
    expect(offreDuTour(situation({ adresse: de("reservee"), phrase: "Tu as du travail ?" }))).toEqual({ kind: "wiki", blockId: "q1" });
    expect(offreDuTour(situation({ adresse: de("fermee"), phrase: "Tu as du travail ?" }))).toEqual({ kind: "rien", raison: "refuse" });
  });
  it("refusée, elle ne revient que si l'on redemande ; en attente, jamais deux cartes", () => {
    const refusee = { dejaOffertes: new Set(["q1"]), graine: 3 };
    expect(offreDuTour(situation(refusee))).not.toEqual({ kind: "wiki", blockId: "q1" });
    expect(offreDuTour(situation({ ...refusee, phrase: "Tu as toujours du travail ?" }))).toEqual({ kind: "wiki", blockId: "q1" });
    const attend = { enAttente: [{ blockId: "q1", title: "L'anneau perdu" }] };
    expect(offreDuTour(situation(attend))).toBeNull();
    expect(offreDuTour(situation({ ...attend, phrase: "Du travail ?" }))).toEqual({ kind: "rien", raison: "deja", title: "L'anneau perdu" });
  });
  it("une tâche à la fois par personne", () => {
    const enCours = [{ blockId: "q1", title: "L'anneau perdu", giverId: "mira", state: "in_progress" }];
    expect(offreDuTour(situation({ quetes: enCours, phrase: "Du travail ?" }))).toEqual({ kind: "rien", raison: "en_cours", title: "L'anneau perdu" });
  });
  it("une petite quête vient quand on demande du travail, rarement d'elle-même, jamais d'une bête", () => {
    const sans = { quetes: [] };
    expect(offreDuTour(situation({ ...sans, phrase: "Du travail ?" }))).toEqual({ kind: "libre" });
    expect(offreDuTour(situation({ ...sans, phrase: "Du travail ?", adresse: { ...mira, disposition: "neutre", parle: false } }))).toBeNull();
    const combien = (patch: Partial<SituationDOffre>) => Array.from({ length: 400 }, (_, i) => offreDuTour(situation({ ...sans, tour: `t${i}`, ...patch }))).filter(Boolean).length;
    expect(combien({})).toBeGreaterThan(8);
    expect(combien({})).toBeLessThan(45);
    const plein = Array.from({ length: 3 }, (_, i) => ({ blockId: `e${i}`, title: `e${i}`, giverId: "x", state: "in_progress" }));
    expect(combien({ quetes: plein })).toBe(0);
  });
});

describe("tirerQueteLibre", () => {
  const monde = { personnes: [mira, bran], lieux: [tour] };
  const tirages = Array.from({ length: 60 }, (_, i) => tirerQueteLibre({ graine: i, cle: "j1", donneur: mira, monde, titresConnus: [] })!);

  it("même graine, même quête ; les trois genres sortent", () => {
    expect(tirerQueteLibre({ graine: 5, cle: "j1", donneur: mira, monde, titresConnus: [] })).toEqual(tirages[5]);
    expect(new Set(tirages.map((q) => q.title.split(" ")[0]))).toEqual(new Set(["Un", "Des", "Trouver"]));
  });
  it("tous ses objectifs sont vérifiables, et le moteur la mène au bout", () => {
    const faits: ContexteDEtape = {
      ...RIEN_A_CONSTATER,
      lieux: ["tour"],
      objets: ["Corde", "Torche", "Savon", "Couverture", "Seau", "Panier", "Parchemin", "Pelle"],
      parleA: new Set(["bran"]),
      dons: [],
    };
    for (const q of tirages) {
      expect(q.objectives.every((o) => o.check !== undefined), q.title).toBe(true);
      expect(q).toMatchObject({ giverId: "mira", stakes: "modeste" });
      const data = { __v: 1 as const, state: "in_progress" as const, giver: { kind: "entity" as const, id: "mira" }, objectives: q.objectives.map((o, i) => ({ id: `o${i}`, text: o.text, done: false, ...(o.check ? { check: o.check } : {}) })), rewards: [], prerequisites: [] };
      expect(etapesConstatees(data, faits), q.title).toEqual(["o0"]);
      const apres = { ...data, objectives: data.objectives.map((o, i) => ({ ...o, done: i === 0 })) };
      const retour = { ...RIEN_A_CONSTATER, parleA: new Set(["mira"]), dons: faits.objets.map((objet) => ({ objet, a: "mira" })) };
      expect(etapesConstatees(apres, retour), q.title).toEqual(["o1"]);
    }
  });
  it("jamais un message à soi-même, jamais un titre déjà connu", () => {
    expect(tirages.some((q) => q.title === "Un message pour Mira")).toBe(false);
    const connus = tirages.map((q) => q.title);
    const suite = tirerQueteLibre({ graine: 5, cle: "j1", donneur: mira, monde, titresConnus: connus });
    expect(suite === null || !connus.includes(suite.title)).toBe(true);
    expect(tirerQueteLibre({ graine: 5, cle: "j1", donneur: null, monde: { personnes: [], lieux: [] }, titresConnus: [] })).toBeNull();
  });
  it("une annonce n'a pas de donneur, et finit sans revenir voir personne", () => {
    for (let graine = 0; graine < 30; graine++) {
      const q = tirerQueteLibre({ graine, cle: "j1", donneur: null, monde, titresConnus: [] })!;
      expect(q.giverId).toBeNull();
      expect(q.objectives.every((o) => o.check)).toBe(true);
      expect(q.objectives.some((o) => o.text.startsWith("Revenir"))).toBe(false);
    }
  });
});

describe("V4-353 — la guilde dans la phrase", () => {
  it("reconnaît qu'on donne son nom au registre", () => {
    expect(["Je m'inscris à la guilde", "Je veux m'inscrire au registre", "Je rejoins la guilde", "Je demande une plaque"].map(veutSInscrire)).toEqual([true, true, true, true]);
    expect(["Je rejoins Mira", "Je lis l'inscription du tombeau", "Je parle de la guilde"].map(veutSInscrire)).toEqual([false, false, false]);
  });

  it("retrouve l'affiche nommée, par son titre ou un mot qui n'est qu'à elle", () => {
    const titres = ["Un pli pour Mira", "Mener un convoi à Orsène", "Garder la foire d'Orsène"];
    expect(afficheNommee("Je décroche l'affiche « Un pli pour Mira »", titres)).toBe(0);
    expect(afficheNommee("Je regarde l'affiche du convoi", titres)).toBe(1);
    expect(afficheNommee("Je regarde les affiches d'Orsène", titres)).toBeNull();
  });
});
