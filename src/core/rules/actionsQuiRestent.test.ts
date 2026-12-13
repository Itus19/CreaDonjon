import { describe, expect, it } from "vitest";
import { ACTIONS_SRD, lireActionsSrd, outilSrd } from "./actionsSrd";
import { conditionPourSeCacher, raisonSansAbri, DD_SE_CACHER } from "./cache";
import { attitudeDnd, classerDemande, estUneInfluence, faitSansTest, lireDemande, testDInfluence, type Demande } from "./influence";
import { competencePourLaCreature, etudeDeLaCreature } from "./etudier";
import { cleDOutil, testAvecOutil, usageDOutil, usagesParCompetence } from "./outils";
import { EMPTY_TURN_BUDGET, interagirAvecUnObjet, spendTurnBudget } from "./turnBudget";
import { ordreDesEffetsSimultanes } from "./effetsSimultanes";
import { DEMANDES_FR } from "../../i18n/fr";

describe("V4-90 — les données du SRD", () => {
  it("se lisent et se valident ; un chiffre mal saisi casse le chargement", () => {
    expect(ACTIONS_SRD.seCacher.dd).toBe(15);
    expect(ACTIONS_SRD.influencer.ddMin).toBe(15);
    expect(ACTIONS_SRD.outils.length).toBe(36);
    expect(() => lireActionsSrd({ ...ACTIONS_SRD, seCacher: { ...ACTIONS_SRD.seCacher, dd: "quinze" } })).toThrow();
  });
});

describe("V4-90 — se cacher en combat", () => {
  const goblin = (voit: "clear" | "obscured" | "unseen", abri: "none" | "half" | "three_quarters" | "total") => ({ label: "le gobelin", voit, abri });
  it("sans abri ni obscurité, refusé avec la raison en mots", () => {
    const r = conditionPourSeCacher([goblin("clear", "none"), { label: "le chef", voit: "obscured", abri: "half" }]);
    expect(r).toEqual({ ok: false, vuPar: ["le gobelin", "le chef"] });
    expect(raisonSansAbri("Mabelle", ["le gobelin", "le chef"])).toBe("Mabelle ne peut pas se cacher : ni abri suffisant ni obscurité ne le dérobe à la vue de le gobelin et le chef.");
  });
  it("derrière un abri important ou total, ou invisible à leurs yeux (visibilité nulle), le test se fait contre DD 15", () => {
    expect(conditionPourSeCacher([goblin("clear", "three_quarters"), goblin("unseen", "none"), goblin("clear", "total")])).toEqual({ ok: true });
    expect(DD_SE_CACHER).toBe(15);
  });
  it("sans plan, rien ne se mesure : le récit trouve l'abri", () => {
    expect(conditionPourSeCacher(null)).toEqual({ ok: true });
  });
});

describe("V4-90 — influencer", () => {
  const hors = (attitude: "amicale" | "indifferente" | "hostile") => ({ attitude, combat: null });
  it("l'attitude : le camp en combat, sinon l'axe amitié (bande forte)", () => {
    expect(attitudeDnd({ amitie: 80, camp: "ennemi" })).toBe("hostile");
    expect(attitudeDnd({ amitie: -80, camp: "allie" })).toBe("amicale");
    expect(attitudeDnd({ amitie: 40 })).toBe("amicale");
    expect(attitudeDnd({ amitie: -40 })).toBe("hostile");
    expect(attitudeDnd({ amitie: 10 })).toBe("indifferente");
    expect(attitudeDnd({ amitie: null })).toBe("indifferente");
  });
  it("une demande contraire à ses intérêts est refusée sans test", () => {
    expect(classerDemande("trahir", hors("amicale")).disposition).toBe("reticente");
    expect(classerDemande("don", hors("hostile")).disposition).toBe("reticente");
    expect(classerDemande("se_rendre", { attitude: "hostile", combat: { but: "vaincre", etat: "combat" } }).disposition).toBe("reticente");
  });
  it("une demande qu'elle souhaite est accordée sans test", () => {
    expect(classerDemande("renseigner", hors("amicale")).disposition).toBe("disposee");
    expect(classerDemande("fuir", { attitude: "hostile", combat: { but: "survivre", etat: "combat" } }).disposition).toBe("disposee");
    expect(classerDemande("se_rendre", { attitude: "hostile", combat: { but: "vaincre", etat: "fuite" } }).disposition).toBe("disposee");
  });
  it("sinon elle hésite", () => {
    expect(classerDemande("service", hors("amicale")).disposition).toBe("hesitante");
    expect(classerDemande("renseigner", hors("hostile")).disposition).toBe("hesitante");
    expect(classerDemande(null, hors("indifferente")).disposition).toBe("hesitante");
    expect(classerDemande("cesser", { attitude: "hostile", combat: { but: "defendre", etat: "combat" } }).disposition).toBe("hesitante");
  });
  it("si elle hésite : DD 15 ou son Intelligence, avantage si amicale, désavantage si hostile", () => {
    expect(testDInfluence({ intelligence: 8, attitude: "amicale" })).toEqual({ dd: 15, avantage: "advantage" });
    expect(testDInfluence({ intelligence: 18, attitude: "hostile" })).toEqual({ dd: 18, avantage: "disadvantage" });
    expect(testDInfluence({ intelligence: null, attitude: "indifferente" })).toEqual({ dd: 15, avantage: "normal" });
  });
  it("le Dressage n'influence qu'une Bête ou une Monstruosité", () => {
    expect(estUneInfluence("animal_handling", "beast")).toBe(true);
    expect(estUneInfluence("animal_handling", "humanoid")).toBe(false);
    expect(estUneInfluence("persuasion", "humanoid")).toBe(true);
    expect(estUneInfluence("athletics", "humanoid")).toBe(false);
  });
  it("le lexique fermé lit la demande, hors hypothèse", () => {
    const lu = (t: string): Demande | null => lireDemande(t, DEMANDES_FR);
    expect(lu("Je le persuade de me dire où est le trésor")).toBe("renseigner");
    expect(lu("Rends-toi, tu n'as aucune chance !")).toBe("se_rendre");
    expect(lu("Je lui demande de nous laisser passer")).toBe("laisser_passer");
    expect(lu("Je le convaincs de trahir son maître")).toBe("trahir");
    expect(lu("Je lui souris")).toBeNull();
  });
  it("la phrase de fait sans test", () => {
    expect(faitSansTest({ qui: "Mabelle", cible: "Brann", disposition: "reticente", raison: "elle vous est hostile" })).toContain("refuse net");
  });
});

describe("V4-90 — étudier", () => {
  it("le moteur choisit le domaine selon le type de la créature", () => {
    expect(competencePourLaCreature("undead")).toBe("religion");
    expect(competencePourLaCreature("humanoid")).toBe("history");
    expect(competencePourLaCreature("beast")).toBe("nature");
    expect(competencePourLaCreature("fey")).toBe("arcana");
    expect(etudeDeLaCreature({ demandee: "arcana", typeDeCreature: "undead" })).toEqual({ competence: "religion", changee: true });
    expect(etudeDeLaCreature({ demandee: "religion", typeDeCreature: "undead" })).toEqual({ competence: "religion", changee: false });
    expect(etudeDeLaCreature({ demandee: "perception", typeDeCreature: "undead" })).toBeNull();
  });
});

describe("V4-90 — les outils", () => {
  it("des outils de voleur maîtrisés ajoutent la maîtrise ; la compétence maîtrisée aussi donne l'avantage", () => {
    expect(testAvecOutil({ bonusDeBase: 3, bonusDeMaitrise: 2, outilMaitrise: true, competenceMaitrisee: false })).toMatchObject({ bonus: 5, avantage: false });
    expect(testAvecOutil({ bonusDeBase: 3, bonusDeMaitrise: 2, outilMaitrise: true, competenceMaitrisee: true })).toMatchObject({ bonus: 5, avantage: true });
    expect(testAvecOutil({ bonusDeBase: 3, bonusDeMaitrise: 2, outilMaitrise: false, competenceMaitrisee: true })).toMatchObject({ bonus: 3, avantage: false });
  });
  it("les DD de l'Utilisation viennent des données", () => {
    expect(usageDOutil("thieves-tools", "pick-a-lock")).toMatchObject({ nom: "crocheter une serrure", dd: 15, competence: "sleight_of_hand" });
    expect(usagesParCompetence("thieves-tools", "sleight_of_hand").map((u) => u.cle)).toEqual(["pick-a-lock", "disarm-a-trap"]);
    expect(outilSrd("smiths-tools")?.usages[0]?.dd).toBe(20);
  });
  it("la maîtrise d'outil se lit par clé, par nom anglais ou français", () => {
    expect(cleDOutil("thieves-tools")).toBe("thieves-tools");
    expect(cleDOutil("tool-thieves-tools")).toBe("thieves-tools");
    expect(cleDOutil("Thieves' Tools")).toBe("thieves-tools");
    expect(cleDOutil("Outils de voleur")).toBe("thieves-tools");
    expect(cleDOutil("Matériel d'herboriste")).toBe("herbalism-kit");
    expect(cleDOutil("une épée")).toBeNull();
  });
});

describe("V4-90 — l'interaction gratuite", () => {
  const debut = { ...EMPTY_TURN_BUDGET, at: "1:0" };
  it("dégainer puis attaquer ne coûte qu'une action ; une seconde interaction coûte l'action", () => {
    const gratuites = { gratuitesParTour: ACTIONS_SRD.interaction.gratuitesParTour };
    const degaine = interagirAvecUnObjet(debut, gratuites);
    expect(degaine).toMatchObject({ payee: "gratuite", over: false, budget: { action: 1, interaction: true } });
    const attaque = spendTurnBudget(degaine.budget, "attack", 1);
    expect(attaque).toMatchObject({ over: false, budget: { action: 0 } });
    const porte = interagirAvecUnObjet(degaine.budget, gratuites);
    expect(porte).toMatchObject({ payee: "action", over: false, budget: { action: 0 } });
    // Après l'attaque, la seconde interaction est hors budget : signalée, jamais bloquée.
    expect(interagirAvecUnObjet(attaque.budget, gratuites)).toMatchObject({ payee: "action", over: true });
  });
});

describe("V4-90 — les effets simultanés", () => {
  const e = (cle: string, soin: boolean) => ({ cle, soin });
  const lot = [e("poison", false), e("regeneration", true), e("brulure", false)];
  it("sans choix, l'ordre fixe : les soins d'abord, puis le plus ancien", () => {
    expect(ordreDesEffetsSimultanes(lot, { cle: (x) => x.cle, soigne: (x) => x.soin }).map((x) => x.cle)).toEqual(["regeneration", "poison", "brulure"]);
  });
  it("le choix de qui contrôle la créature l'emporte", () => {
    expect(ordreDesEffetsSimultanes(lot, { cle: (x) => x.cle, soigne: (x) => x.soin, choix: ["brulure"] }).map((x) => x.cle)).toEqual(["brulure", "regeneration", "poison"]);
  });
});

describe("V4-90 — ce qu'une étude réussie apprend d'une créature", () => {
  it("ses traits, puis ses actions à 5 de marge, puis sa CA et ses PV à 10", async () => {
    const { facetsRevealedByCheck } = await import("./facetReveal");
    const npc = { sheet: { actions: 2, traits: 1 }, gear: null };
    expect(facetsRevealedByCheck({ check: { kind: "skill", key: "religion" }, total: 15, dc: 15, npc, known: new Set() })).toEqual(["trait:0"]);
    expect(facetsRevealedByCheck({ check: { kind: "skill", key: "religion" }, total: 25, dc: 15, npc, known: new Set(["trait:0"]) })).toEqual(["action:0", "action:1", "ac", "hp"]);
    expect(facetsRevealedByCheck({ check: { kind: "skill", key: "history" }, total: 12, dc: 15, npc, known: new Set() })).toEqual([]);
  });
});
