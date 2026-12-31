import { describe, expect, it } from "vitest";
import {
  auSujetDe,
  conversationSuivante,
  decider,
  deLe,
  contenuDeLaReponse,
  dresserLesSujets,
  echangesFaits,
  issueDeLEtape,
  mensongeDecele,
  patienceDe,
  rangerLaConversation,
  sujetsDejaDemandes,
  CLE_DE_SUJET,
  type ConversationEnCours,
  type Etape,
  type SavoirDuSujet,
} from "./conversation";
import type { Disposition } from "../psyche/disposition";

const etape = (rang: number, extra: Partial<Etape> = {}): Etape => ({ rang, couche: (["ouverte", "reservee", "gardee"] as const)[rang]!, sorte: "renseigner", dit: `dit ${rang}`, nomme: [], ...extra });
const savoir = (...etapes: Etape[]): SavoirDuSujet => ({ connait: true, etapes, renvoi: null, versionFausse: "Un mensonge." });
const juger = (s: SavoirDuSujet, disposition: Disposition, extra: Partial<Parameters<typeof decider>[0]> = {}) => decider({ savoir: s, dites: [], cle: "ent-m", disposition, dissimule: false, ...extra });

describe("la table des issues (§B4.4)", () => {
  it.each([
    ["ouverte", ["refuse", "dit", "dit", "dit", "dit"]],
    ["reservee", ["refuse", "refuse", "hesite", "dit", "dit"]],
    ["gardee", ["refuse", "refuse", "hesite", "hesite", "dit"]],
  ] as const)("couche %s", (couche, issues) => {
    const d: Disposition[] = ["fermee", "reservee", "neutre", "ouverte", "acquise"];
    expect(d.map((disposition) => issueDeLEtape({ couche }, { disposition, dissimule: true }))).toEqual(issues);
  });

  it("hésite : l'Influence réussie fait dire, ratée fait refuser", () => {
    const s = savoir(etape(2));
    expect(juger(s, "neutre").issue).toBe("hesite");
    expect(juger(s, "neutre", { influence: "reussie" }).issue).toBe("dit");
    expect(juger(s, "neutre", { influence: "ratee" })).toMatchObject({ issue: "refuse", sorte: "eluder" });
  });

  it("quelque chose à protéger : la personne franche refuse, celle qui dissimule ment, même sur une étape ouverte ; acquise, elle dit", () => {
    const s = savoir(etape(0, { aProteger: true }));
    expect(juger(s, "neutre").issue).toBe("refuse");
    expect(juger(s, "neutre", { dissimule: true }).issue).toBe("ment");
    expect(juger(s, "acquise", { dissimule: true }).issue).toBe("dit");
  });

  it("trahir les siens se refuse toujours, même après une Influence réussie", () => {
    const s = savoir(etape(2, { trahit: true }));
    expect(juger(s, "acquise").issue).toBe("refuse");
    expect(juger(s, "neutre", { influence: "reussie" }).issue).toBe("refuse");
  });

  it("ne sait pas : elle l'ignore, ou renvoie vers quelqu'un ; hostile, elle refuse sans l'avouer", () => {
    const rien: SavoirDuSujet = { connait: false, etapes: [], renvoi: null, versionFausse: null };
    expect(juger(rien, "neutre")).toMatchObject({ issue: "ignore", sorte: "ignorer" });
    expect(juger({ ...rien, renvoi: { id: "c", vers: "Le Chaudron" } }, "neutre").sorte).toBe("renvoyer");
    expect(juger(rien, "fermee").issue).toBe("refuse");
  });
});

describe("la langue des siens (V4-376)", () => {
  it("une confidence demande un cran de confiance de moins ; le public et l'hostilité n'y changent rien", () => {
    const issue = (couche: "ouverte" | "reservee" | "gardee", disposition: "fermee" | "reservee" | "neutre" | "ouverte", langueDesSiens: boolean) => issueDeLEtape({ couche }, { disposition, dissimule: false, langueDesSiens });
    expect([issue("reservee", "neutre", false), issue("reservee", "neutre", true)]).toEqual(["hesite", "dit"]);
    expect([issue("gardee", "ouverte", false), issue("gardee", "ouverte", true)]).toEqual(["hesite", "dit"]);
    expect([issue("reservee", "reservee", false), issue("reservee", "reservee", true)]).toEqual(["refuse", "hesite"]);
    expect([issue("ouverte", "fermee", true), issue("reservee", "fermee", true)]).toEqual(["refuse", "refuse"]);
  });
});

describe("insister", () => {
  const s = savoir(etape(0), etape(1), etape(2));
  it("demande l'étape suivante, puis elle se répète", () => {
    expect(juger(s, "acquise", { dites: [{ cle: "ent-m", etape: 0 }] }).etape!.rang).toBe(1);
    expect(juger(s, "acquise", { dites: [0, 1, 2].map((etape) => ({ cle: "ent-m", etape })) })).toEqual({ issue: "ignore", sorte: "deja_dit", rappel: "dit 2", etape: null });
    expect(juger(s, "acquise", { dites: [{ cle: "ent-x", etape: 0 }] }).etape!.rang).toBe(0);
  });

  it("un mensonge devient une vérité quand la personne s'est ouverte", () => {
    const p = savoir(etape(0, { aProteger: true }), etape(1, { aProteger: true }));
    const dites = [{ cle: "ent-m", etape: 0, menti: true as const }];
    expect(juger(p, "acquise", { dites })).toMatchObject({ issue: "dit", etape: { rang: 0 } });
    expect(juger(p, "neutre", { dites, dissimule: true })).toMatchObject({ issue: "ment", etape: { rang: 1 } });
  });
});

describe("la liste des sujets (§B4.2)", () => {
  const e = (id: string, name: string, extra = {}) => ({ id, name, present: false, enQuete: false, ...extra });
  it("jamais une entité que la personne ne connaît pas, le neuf d'abord, douze au plus", () => {
    const connues = [e("z", "Zoé"), e("a", "Alba"), e("q", "Quentin", { enQuete: true }), e("p", "Paul", { present: true }), e("inconnu", "Personne")];
    const liste = dresserLesSujets({ fixes: ["self", "place", "news"], connues, duSavoir: new Set(["z", "a", "q", "p"]), abordes: new Set(["self", "ent-p"]) });
    expect(liste.map((x) => x.cle)).toEqual(["place", "news", "ent-q", "ent-a", "ent-z", "self", "ent-p"]);
    expect(liste.at(-1)).toEqual({ cle: "ent-p", libelle: "Paul", etat: "aborde" });
    const cent = Array.from({ length: 100 }, (_, i) => e(`e${i}`, `N${i}`));
    expect(dresserLesSujets({ fixes: ["self"], connues: cent, duSavoir: new Set(cent.map((x) => x.id)), abordes: new Set() })).toHaveLength(12);
  });

  it("les sujets déjà demandés se relisent de ce que la personne sait", () => {
    expect(sujetsDejaDemandes([{ facet: "asked:ent-3f-1" }, { facet: "asked:job-2" }, { facet: "item:x" }, { facet: null }])).toEqual(new Set(["ent-3f", "job"]));
  });

  it("la clé reçue est fermée", () => {
    expect(CLE_DE_SUJET.test("ent-0d000000-0000-4000-8000-000000000001")).toBe(true);
    for (const k of ["ent-x", "secret", "self ", "ent-"]) expect(CLE_DE_SUJET.test(k)).toBe(false);
  });
});

describe("la patience (§B4.5)", () => {
  const t = (hour: number, minute = 0) => ({ day: 1, hour, minute });
  it("trois, cinq ou huit échanges selon l'intérêt ; sans limite pour une personne acquise", () => {
    expect([-50, 0, 60].map((interet) => patienceDe({ interet, disposition: "neutre" }))).toEqual([3, 5, 8]);
    expect(patienceDe({ interet: -50, disposition: "acquise" })).toBeNull();
  });

  it("se compte par échange, revient après une heure ; insister n'éloigne pas l'heure", () => {
    let c: ConversationEnCours | undefined;
    for (let i = 0; i < 3; i++) c = conversationSuivante(c, { avec: "b", maintenant: t(10, i), cle: "self", conge: false, dite: { etape: i, menti: false }, sansFiche: false });
    expect(echangesFaits(c, t(10, 30))).toBe(3);
    expect(conversationSuivante(c, { avec: "b", maintenant: t(10, 50), cle: "self", conge: true, dite: null, sansFiche: false })).toEqual(c);
    expect(echangesFaits(c, t(11, 2))).toBe(0);
    const apres = conversationSuivante(c, { avec: "b", maintenant: t(12), cle: "job", conge: false, dite: null, sansFiche: true });
    expect(apres).toMatchObject({ echanges: 1, abordes: ["job"] });
    // Ce qui a été dit reste dit.
    expect(apres.dites).toHaveLength(3);
  });

  it("la dernière conversation est rangée à la fin", () => {
    const c = (avec: string): ConversationEnCours => ({ avec, echanges: 1, derniere: t(8), dites: [] });
    expect(rangerLaConversation([c("a"), c("b")], c("a")).map((x) => x.avec)).toEqual(["b", "a"]);
  });
});

describe("dire la réponse", () => {
  it("ce qui se dit : la vérité ou la version fausse ; ni un refus ni une ignorance ne portent rien", () => {
    const s = savoir(etape(0, { aProteger: true }));
    const dit = (d: ReturnType<typeof decider>, de = s) => contenuDeLaReponse(d, de);
    expect(dit(juger(s, "acquise"))).toBe("dit 0");
    expect(dit(juger(s, "neutre", { dissimule: true }))).toBe("Un mensonge.");
    expect(dit(juger(s, "neutre"))).toBeNull();
  });

  it("elle se répète, vrai ou faux, sous la même sorte ; pas une note écrite sur sa fiche, ni quand elle en veut au personnage", () => {
    const s = savoir(etape(0));
    const dite = [{ cle: "ent-m", etape: 0 }];
    expect(juger(s, "neutre", { dites: dite })).toEqual({ issue: "ignore", sorte: "deja_dit", etape: null, rappel: "dit 0" });
    expect(juger(savoir(etape(0, { brut: true })), "neutre", { dites: dite }).sorte).toBe("rien_de_plus");
    expect(juger(s, "fermee", { dites: dite }).sorte).toBe("rien_de_plus");
    const protege = savoir(etape(0, { aProteger: true }), etape(1, { aProteger: true }));
    const encore = juger(protege, "neutre", { dissimule: true, dites: [{ ...dite[0]!, menti: true }] });
    expect(encore).toMatchObject({ issue: "ment", sorte: "deja_dit", rappel: "Un mensonge." });
  });

  it("une ignorance feinte se tient jusqu'au bout", () => {
    const s = { ...savoir(etape(0, { aProteger: true })), versionFausse: null };
    const premiere = juger(s, "neutre", { dissimule: true });
    const seconde = juger(s, "neutre", { dissimule: true, dites: [{ cle: "ent-m", etape: 0, menti: true }] });
    expect([premiere.sorte, seconde.sorte]).toEqual(["ignorer", "ignorer"]);
  });

  it("de, du, d'", () => {
    expect(["Mabelle", "Le Chaudron", "Les Teinturiers", "La Forge", "L'Ancre", "Odon"].map(deLe)).toEqual(["de Mabelle", "du Chaudron", "des Teinturiers", "de la Forge", "de l'Ancre", "d'Odon"]);
    expect(auSujetDe("news", "Les nouvelles")).toBe("au sujet des nouvelles");
  });

  it("l'Intuition passive décèle à égalité", () => {
    expect(mensongeDecele({ tromperie: 13, intuitionPassive: 13 })).toBe(true);
    expect(mensongeDecele({ tromperie: 14, intuitionPassive: 13 })).toBe(false);
  });
});
