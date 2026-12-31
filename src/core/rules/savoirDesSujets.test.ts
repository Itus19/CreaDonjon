import { describe, expect, it } from "vitest";
import { VIE_DITE_FR } from "@/src/i18n/conversationFr";
import { ARCHETYPES_DE_DEPART } from "../worldgen/archetypes";
import type { PresentQuiParle } from "./parolesDuTour";
import { cerclesDe, savoirDuSujet, sujetsFixesDe, type FaitsDesSujetsFixes, type MondeDuSavoir, type PageDuSujet, type QuiRepond } from "./savoirDesSujets";

const present = (extra: Partial<PresentQuiParle> = {}): PresentQuiParle => ({ id: "bran", name: "L'aubergiste", archetype: "personnel_de_lieu", poles: [], motive: null, ressenti: {}, facade: null, objets: [], peutRecevoir: true, parle: null, parlerDejaEntendu: true, aUneFiche: true, confidences: [], sait: [], ...extra });
const qui = (extra: Partial<QuiRepond> = {}): QuiRepond => ({ present: present(), metier: "aubergiste", vraiNom: "Bran", secret: null, ...extra });
const e = (id: string, name: string, kind = "character") => [id, { id, name, kind }] as const;
const l = (from: string, type: string, to: string, secret = false) => ({ from, type, to, secret });
const monde = (extra: Partial<MondeDuSavoir> = {}): MondeDuSavoir => ({
  graine: 42, day: 3, hour: 14, lieuId: "chaudron", cityId: "ville",
  entites: new Map([e("bran", "L'aubergiste"), e("mabelle", "Mabelle"), e("corvin", "Corvin"), e("lointain", "Lointain"), e("chaudron", "Le Chaudron", "location"), e("ville", "Gué", "location"), e("lavoir", "Le Lavoir", "location"), e("guilde", "La Guilde", "faction")]),
  liens: [l("bran", "works_at", "chaudron"), l("chaudron", "part_of", "ville"), l("lavoir", "part_of", "ville"), l("mabelle", "works_at", "chaudron"), l("mabelle", "rival_of", "corvin")],
  intrigues: [], presentIds: new Set(["bran"]), ...extra,
});
const page: PageDuSujet = { metier: "lingère", description: null, secret: "Elle a volé la caisse.", aspiration: null, vie: { archetype: "artisan", agenda: [] } };
const fixes: FaitsDesSujetsFixes = { lieu: { description: "Une salle basse.", secret: "Une trappe sous le comptoir." }, nouvelles: [], legende: null, offres: [], proches: [] };
const sur = (cle: Parameters<typeof savoirDuSujet>[0]["cle"], m = monde(), q = qui(), f = fixes, pg: PageDuSujet | null = page) => savoirDuSujet({ qui: q, cle, page: pg, fixes: f, monde: m });

describe("les cercles de savoir (§B4.3)", () => {
  it("soi, ses proches et collègues, la localité, puis un ouï-dire figé par la graine", () => {
    const c = cerclesDe(present(), monde());
    expect(["bran", "mabelle", "chaudron", "lavoir", "ville"].map(c)).toEqual([0, 1, 1, 2, 2]);
    expect(c("jamais-vu")).toBeNull();
    const loin = Array.from({ length: 200 }, (_, i) => cerclesDe(present({ id: `p${i}`, archetype: "noble" }), monde())("lointain"));
    const oui = loin.filter((x) => x === 3).length;
    expect(oui).toBeGreaterThan(25);
    expect(oui).toBeLessThan(80);
    expect(loin).toEqual(Array.from({ length: 200 }, (_, i) => cerclesDe(present({ id: `p${i}`, archetype: "noble" }), monde())("lointain")));
  });
});

describe("ce qui se dit d'une entité", () => {
  it("ouverte : qui c'est, où elle travaille, où la trouver ; réservée : un lien, qui nomme quelqu'un", () => {
    const s = sur("ent-mabelle");
    expect(s.etapes[0]).toMatchObject({ rang: 0, couche: "ouverte", nomme: ["chaudron"] });
    expect(s.etapes[0]!.dit).toMatch(/^Mabelle \? Lingère\. Cette personne travaille ici même\. L'après-midi, on trouve/);
    expect(s.etapes[1]).toMatchObject({ rang: 1, couche: "reservee", dit: "Entre Mabelle et Corvin, c'est la rivalité.", nomme: ["corvin"] });
  });

  it("le secret : une fois sur deux, et seulement par un lien de confiance ; livrer les siens, c'est trahir", () => {
    const avec = (type: string) => Array.from({ length: 60 }, (_, graine) => sur("ent-mabelle", monde({ graine, liens: [l("bran", type, "mabelle")] })).etapes.find((x) => x.couche === "gardee"));
    const amis = avec("friend_of").filter((x) => x !== undefined);
    expect(amis.length).toBeGreaterThan(15);
    expect(amis.length).toBeLessThan(45);
    expect(amis[0]).toMatchObject({ dit: "Elle a volé la caisse." });
    expect(amis[0]!.trahit).toBeUndefined();
    expect(avec("sibling_of").find((x) => x)!.trahit).toBe(true);
    expect(avec("knows").every((x) => x === undefined)).toBe(true);
  });

  it("une personne qui mène une intrigue a quelque chose à protéger dès la première étape, et son mensonge ne change pas", () => {
    const affaire = { dit: "Un usurier étrangle le quartier.", meneurs: new Set(["bran"]), gens: new Set(["bran", "corvin"]) };
    const m = monde({ intrigues: [affaire] });
    const s = sur("ent-corvin", m);
    expect(s.etapes.every((x) => x.aProteger)).toBe(true);
    expect(s.etapes.at(-1)).toMatchObject({ couche: "gardee", dit: affaire.dit });
    expect(sur("ent-corvin", m).versionFausse).toBe(s.versionFausse);
    expect(sur("ent-mabelle", m).etapes[0]!.aProteger).toBeUndefined();
    // Un parent de qui la mène protège autant ; une victime n'a rien à cacher.
    expect(sur("ent-corvin", monde({ liens: [l("bran", "sibling_of", "frere")], intrigues: [{ ...affaire, meneurs: new Set(["frere"]) }] })).etapes[0]!.aProteger).toBe(true);
    expect(sur("ent-corvin", monde({ intrigues: [{ ...affaire, meneurs: new Set(["corvin"]) }] })).etapes[0]!.aProteger).toBeUndefined();
  });

  it("un lieu, une faction : sa description et sa place, jamais une routine", () => {
    const s = sur("ent-lavoir", monde(), qui(), fixes, { ...page, metier: null, description: "On y lave le linge.", secret: null });
    expect(s.etapes).toEqual([{ rang: 0, couche: "ouverte", sorte: "renseigner", dit: "Le Lavoir ? On y lave le linge. Cela se trouve à cet endroit : Gué.", nomme: ["ville"] }]);
  });

  it("ne connaît pas : renvoie vers un proche du sujet, sinon vers l'auberge ; une personne de l'auberge ne renvoie nulle part", () => {
    const m = (graine: number) => monde({ graine, liens: [l("lavoir", "part_of", "ville"), l("lavoir", "located_in", "ville"), l("lointain", "knows", "lavoir")] });
    const graine = Array.from({ length: 200 }, (_, g) => g).find((g) => cerclesDe(present({ archetype: "noble" }), m(g))("lointain") === null)!;
    const noble = qui({ present: present({ archetype: "noble" }) });
    expect(sur("ent-lointain", m(graine), noble)).toMatchObject({ connait: false, renvoi: { id: "lavoir", vers: "Le Lavoir" } });
    const seul = monde({ graine, liens: [] });
    expect(sur("ent-lointain", seul, noble).renvoi).toMatchObject({ id: null });
    const g2 = Array.from({ length: 500 }, (_, g) => g).find((g) => cerclesDe(present(), monde({ graine: g, liens: [] }))("lointain") === null)!;
    expect(sur("ent-lointain", monde({ graine: g2, liens: [] })).renvoi).toBeNull();
  });
});

describe("les sujets fixes", () => {
  it("quatre valent toujours ou presque ; le commerce, la rumeur, la famille seulement s'il y a de quoi dire", () => {
    expect(sujetsFixesDe(qui(), fixes, monde())).toEqual(["self", "place", "news", "job", "quest"]);
    const plein = { ...fixes, offres: ["soupe", "bière"], proches: [{ id: "kin:bran:sibling:0", label: "membre de la fratrie de Bran" }] };
    const q = qui({ present: present({ sait: [{ knowerId: "bran", facet: "rumour:d1", claim: "par ouï-dire : a sauvé le pont.", isTrue: true, source: "rumour", toldById: null }] }) });
    expect(sujetsFixesDe(q, plein, monde())).toEqual(["self", "place", "news", "job", "trade", "me", "family", "quest"]);
    // V4-24 : on ne demande pas du travail à qui ne veut rien avoir à faire avec le personnage.
    expect(sujetsFixesDe(qui({ present: { ...present(), ressenti: { friendship_hostility: -80, trust_distrust: -80 } } }), fixes, monde())).not.toContain("quest");
    expect(sur("me", monde(), q, plein).etapes[0]).toMatchObject({ dit: "Voici le bruit qui court : a sauvé le pont.", effet: { genre: "reputation", deedId: "d1" } });
    expect(sur("family", monde(), q, plein).etapes[0]).toMatchObject({ couche: "ouverte", dit: "J'ai ma famille ici : membre de la fratrie de Bran.", proche: { id: "kin:bran:sibling:0" } });
  });

  it("qui es-tu : son vrai nom et son métier, une confidence, puis son secret", () => {
    const q = qui({ secret: "Bran a déserté.", present: present({ confidences: [{ repere: "limit:0", texte: "Le mensonge" }] }) });
    expect(sur("self", monde(), q).etapes.map((x) => [x.rang, x.couche, x.dit])).toEqual([
      [0, "ouverte", "Je m'appelle Bran. Aubergiste."],
      [1, "reservee", "Le mensonge"],
      [2, "gardee", "Bran a déserté."],
    ]);
    // La confidence dite quitte la fiche : le secret garde son rang.
    expect(sur("self", monde(), { ...q, present: present() }).etapes.map((x) => x.rang)).toEqual([0, 2]);
  });

  it("ce lieu : le secret n'est su que de qui y travaille", () => {
    expect(sur("place").etapes.map((x) => x.couche)).toEqual(["ouverte", "ouverte", "gardee"]);
    expect(sur("place", monde({ liens: [] })).etapes.map((x) => x.couche)).toEqual(["ouverte"]);
  });

  it("les nouvelles, la plus récente d'abord, puis la légende ; une nouvelle fraîche ne prend pas la place d'une autre", () => {
    const f = { ...fixes, legende: "Il y a 3 siècles : une crue.", nouvelles: [{ id: "a", phrase: "Un incendie." }, { id: "b", phrase: "Une noce." }] };
    const etapes = sur("news", monde(), qui(), f).etapes;
    expect(etapes.map((x) => x.dit)).toEqual(["Une noce.", "Un incendie.", "Il y a 3 siècles : une crue."]);
    expect(etapes[2]!.longue).toBe(true);
    const plus = sur("news", monde(), qui(), { ...f, nouvelles: [...f.nouvelles, { id: "c", phrase: "Un vol." }] }).etapes;
    expect(plus.find((x) => x.dit === "Une noce.")!.rang).toBe(etapes[0]!.rang);
  });

  it("V4-347 — ce que la ville n'ose pas dire tout haut est une confidence : réservé à qui lui fait confiance", () => {
    const f = { ...fixes, nouvelles: [], confidences: [{ id: "defaite:1200:col", phrase: "Entre nous, le Col est tombé.", tu: true }] };
    expect(sur("news", monde(), qui(), f).etapes).toMatchObject([{ couche: "reservee", sorte: "se_confier", dit: "Entre nous, le Col est tombé.", effet: { genre: "confidence", faitId: "defaite:1200:col", tu: true } }]);
  });

  it("V4-325 — les nouvelles disent qui gouverne ; cela s'écrit sur la page de l'État, qui devient connue", () => {
    const f = { ...fixes, nouvelles: [{ id: "a", phrase: "Un incendie." }], trone: { dit: "Le trône de Valmont est tenu, et nul ne le dispute.", etat: { id: "valmont", label: "Valmont" } } };
    const etapes = sur("news", monde(), qui(), f).etapes;
    const trone = etapes.find((x) => x.dit.startsWith("Le trône"))!;
    expect(trone).toMatchObject({ couche: "ouverte", sorte: "nouvelle", nomme: ["valmont"], surLaPage: { id: "valmont", label: "Valmont" } });
    // Sans trône, rien ne change.
    expect(sur("news", monde(), qui(), { ...fixes, nouvelles: [{ id: "a", phrase: "Un incendie." }] }).etapes.map((x) => x.dit)).toEqual(["Un incendie."]);
  });

  it("une personne sans fiche n'a que des étapes ouvertes, et ne se nomme pas par son allure", () => {
    const q = qui({ vraiNom: null, secret: "x", present: present({ id: "calc-1", aUneFiche: false, confidences: [{ repere: "limit:0", texte: "y" }] }) });
    expect(sur("self", monde(), q).etapes).toEqual([{ rang: 0, couche: "ouverte", sorte: "se_presenter", dit: "Aubergiste.", nomme: [] }]);
  });
});

describe("ce qu'une personne dit de sa vie", () => {
  it("a une phrase pour chaque façon de vivre, et personne n'avoue ses rapines", () => {
    expect(Object.keys(VIE_DITE_FR).sort()).toEqual(ARCHETYPES_DE_DEPART.map((a) => a.key).sort());
    expect(VIE_DITE_FR.malfrat).not.toMatch(/malfrat|vol/i);
    expect(VIE_DITE_FR.revendeur).not.toMatch(/vend|drogue|dose/i);
  });
});
