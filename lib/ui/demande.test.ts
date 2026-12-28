import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import fr from "@/messages/fr.json";
import en from "@/messages/en.json";
import { gesteDeFenetre } from "./reponsesDeDemande";
import type { FilItem, PendingRequest } from "@/lib/solo/types";
import {
  REPONSE,
  basculer,
  choixARendre,
  choixVisibles,
  danseChoisie,
  demandeDInitiative,
  demandeDOpportunite,
  demandeDeChute,
  demandeDeJet,
  demandeDePlace,
  demandeDePret,
  demandeDeReaction,
  demandeDeSauvegarde,
  demandeDeVigilant,
  demandeDeVigilantSolo,
  demandeDuFil,
  demandesDeFenetre,
  etatDuChoix,
  vraiDeOffert,
  type OffreDuFil,
  type TraducteurDeDemande,
} from "./demande";
import { ACTIONS_PRETES, DECLENCHEURS_PRETS } from "./pretsTable";
import type { FenetreReaction } from "./reactions";
import type { DemandeSauvegarde } from "./sauvegardes";

// Une clé absente ferait échouer le test au lieu de s'afficher telle quelle.
const t = createTranslator({ locale: "fr", messages: fr, namespace: "demande", onError: (e) => { throw e; } }) as unknown as TraducteurDeDemande;

const sauvegarde: DemandeSauvegarde = {
  id: "s1",
  label: "Moquerie cruelle · JS Sagesse DD 13",
  ability: "wis",
  dc: 13,
  status: "pending",
  combat_id: "c",
  target_id: "p1",
  target_entity_id: "e1",
  target_user_id: "u1",
  author_user_id: "mj",
  natural_roll: null,
  total: null,
  created_at: "2026-12-27T10:00:00Z",
};

const fenetre: FenetreReaction = {
  id: "f1",
  label: "Attaque du gobelin",
  view: { total: 17, natural: 12, outcome: "touche" },
  choices: [
    { user_id: "u1", actor_label: "Lia", rule_key: "shield", activation_id: "a", label: "Bouclier", changes_outcome: true },
    {
      user_id: "u1",
      actor_label: "Brann",
      rule_key: "sneak",
      activation_id: "b",
      label: "Attaque sournoise",
      changes_outcome: null,
      cunning: {
        max: 2,
        des: 3,
        options: [
          { id: "trip", nom: "Croc-en-jambe", cout: 1, refus: null },
          { id: "withdraw", nom: "Repli", cout: 1, refus: null },
          { id: "poison", nom: "Poison", cout: 1, refus: "no_poisoner_kit" },
        ],
        secondeCible: [{ id: "x", nom: "Gobelin 2" }],
      },
    },
    { user_id: null, actor_label: "Ogre", rule_key: "parry", activation_id: "c", label: "Parade", changes_outcome: false },
  ],
  answers: {},
  status: "pending",
  author_user_id: "mj",
  resumed_at: null,
  created_at: "2026-12-27T10:00:00Z",
};

const reaction = (regle: string) => ({ reactorId: "p1", sourceId: "m1", regle, reacteur: "Brann", source: "Ogre" });

describe("les demandes de la table dans le type commun", () => {
  it("la sauvegarde : le DD du libellé n'est pas redit, « Plus tard » laisse la saisie au MJ", () => {
    const d = demandeDeSauvegarde(sauvegarde, "Brann", t);
    expect(d).toMatchObject({ genre: "sauvegarde", qui: "Brann", phrase: "Résiste à Moquerie cruelle · JS Sagesse DD 13", jet: null, vraiDe: { genre: "d20", pour: REPONSE.agir } });
    expect(d.reponses.map((r) => r.libelle)).toEqual(["Lancer"]);
    expect(d.renoncer).toEqual({ cle: REPONSE.plusTard, libelle: "Plus tard" });
  });

  it("un libellé sans DD le montre à part ; un test et une concentration se lisent seuls", () => {
    expect(demandeDeSauvegarde({ ...sauvegarde, label: "Moquerie cruelle" }, null, t).jet).toBe("DD 13");
    expect(demandeDeSauvegarde({ ...sauvegarde, label: "Acrobaties DD 10", skill: "acrobatics" }, null, t)).toMatchObject({ genre: "test", phrase: "Acrobaties DD 10" });
    expect(demandeDeSauvegarde({ ...sauvegarde, label: "Concentration de Lia (Toile)", concentration: true }, null, t).phrase).toBe("Concentration de Lia (Toile)");
  });

  it("la réaction à un jet : une demande par ligne à moi, le jet et « changerait l'issue »", () => {
    const [bouclier, sournoise, ...reste] = demandesDeFenetre(fenetre, { userId: "u1", isMj: false }, t);
    expect(reste).toEqual([]);
    expect(bouclier).toMatchObject({ id: "fen:f1:0", genre: "reaction", qui: "Lia", phrase: "Bouclier : Attaque du gobelin", jet: "Total 17 · touche", changeraitLIssue: true, autres: [] });
    expect(bouclier!.renoncer!.libelle).toBe("Passer");
    expect(sournoise!.changeraitLIssue).toBe(false);
    expect(sournoise!.choix.map((c) => c.cle)).toEqual(["frappes", "seconde"]);
  });

  it("le MJ répond pour les créatures sans joueuse et peut continuer sans attendre", () => {
    const demandes = demandesDeFenetre(fenetre, { userId: "mj", isMj: true }, t);
    expect(demandes.map((d) => d.qui)).toEqual(["Ogre"]);
    expect(demandes[0]!.autres.map((a) => a.cle)).toEqual([REPONSE.continuer]);
  });

  it("une cible à choisir part cochée sur la première", () => {
    const f = { ...fenetre, choices: [{ ...fenetre.choices[0]!, autres_cibles: [{ id: "a", nom: "Orc" }, { id: "b", nom: "Loup" }] }] };
    expect(demandesDeFenetre(f, { userId: "u1", isMj: false }, t)[0]!.choix[0]).toMatchObject({ cle: "cible", defaut: ["a"], facultatif: false });
  });

  it("V4-197 — l'Échappatoire brumeuse propose sa suite, ou rien ; le choix part avec la réponse", () => {
    const f = { ...fenetre, choices: [{ ...fenetre.choices[0]!, options_apres: [{ id: "disparaitre", nom: "Disparaître" }] }] };
    expect(demandesDeFenetre(f, { userId: "u1", isMj: false }, t)[0]!.choix).toMatchObject([{ cle: "apres", defaut: [], facultatif: true, options: [{ cle: "disparaitre", libelle: "Disparaître" }] }]);
    expect(gesteDeFenetre({ cle: REPONSE.agir, choix: { apres: ["disparaitre"] } }, 0)).toEqual({ action: "answer", index: 0, use: true, after: "disparaitre" });
    expect(gesteDeFenetre({ cle: REPONSE.agir, choix: { apres: [] } }, 0)).toEqual({ action: "answer", index: 0, use: true });
  });

  it("l'attaque d'opportunité se dit autrement au MJ et à la joueuse, avec les mêmes réponses", () => {
    const o = { reactorId: "p1", moverId: "m1", attaquant: "Brann", partant: "Ogre" };
    const joueuse = demandeDOpportunite(o, "joueuse", t);
    const mj = demandeDOpportunite(o, "mj", t);
    expect(joueuse.phrase).toBe("Ogre quitte ton allonge.");
    expect(mj.phrase).toBe("Ogre quitte l'allonge de Brann.");
    expect(joueuse.reponses).toEqual(mj.reponses);
    expect(joueuse.renoncer!.libelle).toBe("Passer");
    expect(joueuse.vraiDe).toMatchObject({ genre: "nu", faces: 20 });
  });

  it.each([
    ["retaliation", "Frapper", true],
    ["counterspell", "Contrer", false],
    ["attirer--branches", "Attirer", false],
    ["venger--vengeance", "Relever", false],
  ])("la réaction %s : « %s », vrai dé %s", (regle, verbe, vraiDe) => {
    const d = demandeDeReaction(reaction(regle), "joueuse", {}, t);
    expect(d.reponses[0]!.libelle).toBe(verbe);
    expect(d.vraiDe !== null).toBe(vraiDe);
    expect(d.renoncer!.libelle).toBe("Passer");
  });

  it("le soin de fin : sans candidats lus, la créature d'origine ; puis les candidats, jamais « Passer »", () => {
    const vide = demandeDeReaction(reaction("soigner--illusion"), "joueuse", {}, t);
    expect(vide.choix[0]).toMatchObject({ defaut: ["m1"], options: [{ cle: "m1", libelle: "Ogre" }] });
    const lu = demandeDeReaction(reaction("soigner--illusion"), "joueuse", { soin: { montant: 7, candidats: [{ id: "p1", label: "Brann" }, { id: "p2", label: "Lia" }] } }, t);
    expect(lu.phrase).toContain("7 PV");
    expect(lu.choix[0]!.defaut).toEqual(["p1"]);
    expect(lu.renoncer!.cle).toBe(REPONSE.plusTard);
  });

  it("la danse : places, allié et frappe deviennent des choix, et reviennent au corps de la route", () => {
    const danse = {
      label: "Lia",
      frappe: true,
      barde: [{ cle: "rester", label: "Rester", metres: 0 }, { cle: "ecarter", label: "S'écarter", metres: 4.5 }],
      allies: [{ id: "p2", label: "Brann", metres: 1.5, places: [{ cle: "rester", label: "Rester", metres: 0 }, { cle: "ecarter", label: "S'écarter", metres: 3 }] }],
    };
    const d = demandeDeReaction(reaction("danse"), "joueuse", { danse }, t);
    expect(d.choix.map((c) => [c.cle, c.defaut])).toEqual([["barde", ["ecarter"]], ["allie", []], ["frapper", ["oui"]]]);
    expect(d.choix[1]!.options).toEqual([{ cle: "p2|ecarter", libelle: "Brann, s'écarter", detail: "3 m" }]);
    expect(danseChoisie({ barde: ["ecarter"], allie: ["p2|ecarter"], frapper: ["oui"] })).toEqual({ barde: "ecarter", allie: { id: "p2", cle: "ecarter" }, frapper: true });
    expect(danseChoisie({ barde: ["rester"], allie: [], frapper: [] })).toEqual({ barde: "rester", allie: null });
    expect(vraiDeOffert(d, { frapper: ["oui"] })).not.toBeNull();
    expect(vraiDeOffert(d, { frapper: [] })).toBeNull();
  });

  it("l'action prête se garde, elle ne se passe pas", () => {
    const d = demandeDePret({ holderId: "p1", holder: "Brann", declencheur: "approche", action: "attaque" }, "Ogre", t);
    expect(d.phrase).toBe("Brann tient une attaque prête, quand un ennemi arrive à portée. C'est le tour de Ogre.");
    expect(d.renoncer).toEqual({ cle: REPONSE.garder, libelle: "Garder prête" });
  });

  it("chaque action prête et chaque déclencheur ont leurs mots", () => {
    for (const action of ACTIONS_PRETES) for (const declencheur of DECLENCHEURS_PRETS) expect(demandeDePret({ holderId: "p", holder: "Brann", declencheur, action }, "Ogre", t).reponses).toHaveLength(1);
  });

  it("la chute : le total des vrais dés, et « se pose » au MJ seul", () => {
    const c = { id: "p1", label: "Lia", metres: 7.5, des: 2 };
    const joueuse = demandeDeChute(c, "joueuse", t);
    expect(joueuse.phrase).toBe("Tu tombes de 7,5 m : 2d6 contondants, puis À terre.");
    expect(joueuse.vraiDe).toEqual({ genre: "total", pour: REPONSE.agir, min: 2, max: 12 });
    expect(joueuse.autres).toEqual([]);
    expect(demandeDeChute(c, "mj", t).autres.map((a) => a.cle)).toEqual([REPONSE.poser]);
    expect(demandeDeChute({ ...c, metres: 2, des: 0 }, "mj", t).vraiDe).toBeNull();
  });

  it("Vigilant : la demande reçue d'abord, l'offre avec un allié neutralisé grisé, l'attente, ou rien", () => {
    const offre = { ligneId: "p1", monInitiative: 8, attente: null, partenaires: [{ id: "p2", label: "Lia", initiative: 15, neutralise: false, pnj: true }, { id: "p3", label: "Osk", initiative: 4, neutralise: true, pnj: false }] };
    const recue = demandeDeVigilant({ offre, demande: { allieId: "p1", de: { id: "p2", label: "Lia", initiative: 15 }, monInitiative: 8 } }, "Brann", "joueuse", t);
    expect(recue).toMatchObject({ phrase: "Lia veut échanger son Initiative avec toi : tu passerais de 8 à 15.", reponses: [{ cle: REPONSE.accepter }], renoncer: { cle: REPONSE.passer } });
    const propre = demandeDeVigilant({ offre }, "Brann", "joueuse", t)!;
    expect(propre.reponses.map((r) => [r.cle, r.detail, r.refus])).toEqual([["p2", "15 · le MJ répond", null], ["p3", "4", "Neutralisé"]]);
    expect(demandeDeVigilant({ offre: { ...offre, attente: { id: "p2", label: "Lia" } } }, "Brann", "joueuse", t)).toMatchObject({ reponses: [], renoncer: { cle: REPONSE.annuler } });
    expect(demandeDeVigilant({}, "Brann", "joueuse", t)).toBeNull();
  });

  it("l'Initiative : les cases avant le jet, décochées", () => {
    expect(demandeDInitiative({ combatId: "c", qui: "Lia", options: [] }, t).choix).toEqual([]);
    expect(demandeDInitiative({ combatId: "c", qui: "Lia", options: [{ cle: "embuscade", libelle: "Embuscade" }] }, t).choix[0]).toMatchObject({ defaut: [], facultatif: true });
  });
});

describe("les demandes du solo dans le type commun", () => {
  const base = { id: "i1", seq: 1, createdAt: "", pnjParticipantId: "m1", pnjLabel: "Ogre" };
  const offre = (o: Partial<FilItem>) => ({ ...base, ...o }) as OffreDuFil;

  it.each<[string, OffreDuFil, string, string]>([
    ["opportunité", offre({ kind: "opportunity_offer", etat: "en_attente" }), "Frapper", "Passer"],
    ["contresort", offre({ kind: "event_reaction_offer", reaction: "contresort", label: "Contresort", sort: null, etat: "en_attente" }), "Contrer", "Passer"],
    ["rattrapage", offre({ kind: "event_reaction_offer", reaction: "rattrapage", label: "Revitalisation", cible: "Lia", sort: null, etat: "en_attente" }), "Relever", "Passer"],
    ["recul préparé", offre({ kind: "ready_offer", action: "recul", sort: null, cibles: [], cibleLabel: null, etat: "en_attente" }), "Reculer", "Garder prête"],
  ])("%s", (_nom, item, verbe, refus) => {
    const d = demandeDuFil(item, t);
    expect(d.qui).toBeNull();
    expect(d.repondue).toBeNull();
    expect(d.reponses[0]!.libelle).toBe(verbe);
    expect(d.renoncer!.libelle).toBe(refus);
  });

  it("une action prête donne une réponse par cible ; répondue, elle garde sa réponse", () => {
    const pret: Partial<Extract<FilItem, { kind: "ready_offer" }>> = { kind: "ready_offer", action: "attaque", sort: null, cibles: [{ id: "m1", label: "Ogre" }, { id: "m2", label: "Loup" }] };
    expect(demandeDuFil(offre({ ...pret, cibleLabel: null, etat: "en_attente" }), t).reponses.map((r) => r.cle)).toEqual(["m1", "m2"]);
    expect(demandeDuFil(offre({ ...pret, cibleLabel: "Loup", etat: "joue" }), t).repondue).toBe("Visé : Loup");
    expect(demandeDuFil(offre({ ...pret, cibleLabel: null, etat: "garde" }), t).repondue).toBe("Gardée prête");
  });

  it("les places après le coup : un choix obligatoire", () => {
    const d = demandeDePlace({ id: "i1", faits: ["L'ogre s'arrête."], places: [{ cle: "rester", label: "Rester au contact", metres: 0 }, { cle: "reculer", label: "Reculer", metres: 4.5 }] }, t);
    expect(d.renoncer).toBeNull();
    expect(d.reponses.map((r) => r.detail)).toEqual([undefined, "4,5 m"]);
  });

  it("Vigilant en solo", () => {
    expect(demandeDeVigilantSolo({ monInitiative: null, partenaires: [{ id: "p2", label: "Lia", initiative: 15, neutralise: true }] }, t)).toMatchObject({ phrase: "Avec qui échanger ton Initiative ?", reponses: [{ refus: "Neutralisé" }] });
  });

  it("le jet : le DD se tait quand le réglage le masque ; un test se joue aussi sans jet ; l'Inspiration relance", () => {
    const jet: PendingRequest = { kind: "skill_check", action_id: "perception", target_id: null, target_label: null, advantage: "normal", dc: 15, die_max: 20, modifier: 3, chips: [], what: "Perception", actor_name: "Lia", player_action_text: "j'écoute", critical: false };
    expect(demandeDeJet(jet, false, t).jet).toBeNull();
    expect(demandeDeJet(jet, true, t).jet).toBe("DD 15");
    expect(demandeDeJet(jet, true, t).renoncer!.cle).toBe(REPONSE.sansJet);
    const hesite = demandeDeJet({ ...jet, influence: { sujet: { cle: "travail", couche: "reservee" }, replique: "« Ça ne te regarde pas. »" } as unknown as PendingRequest["influence"] }, false, t);
    expect(hesite).toMatchObject({ detail: "« Ça ne te regarde pas. »", renoncer: { cle: REPONSE.sansJet, libelle: "Ne pas insister" } });
    const attaque = demandeDeJet({ ...jet, kind: "weapon_attack" }, true, t);
    expect(attaque).toMatchObject({ jet: "CA 15", renoncer: null });
    expect(demandeDeJet({ ...jet, inspiration_offer: { natural: 4, total: 7 } }, false, t)).toMatchObject({ jet: "Total 7", reponses: [{ libelle: "Relancer" }], renoncer: { cle: REPONSE.passer } });
  });
});

describe("les choix avant de répondre", () => {
  const [frappes, seconde] = demandesDeFenetre(fenetre, { userId: "u1", isMj: false }, t)[1]!.choix;

  it("les dés dépensés, le maximum et la raison d'un refus", () => {
    const vide = etatDuChoix(frappes!, []);
    expect(vide.reste).toBe(3);
    expect(vide.options[2]!.grisee).toEqual({ genre: "raison", texte: "il faut une trousse d'empoisonneur" });
    expect(etatDuChoix({ ...frappes!, reserve: { des: 1, faces: 6 } }, ["trip"]).options[1]!.grisee).toEqual({ genre: "des" });
    expect(etatDuChoix({ ...frappes!, max: 2, options: frappes!.options.map((o) => ({ ...o, refus: null })) }, ["trip", "withdraw"]).options[2]!.grisee).toEqual({ genre: "maximum" });
  });

  it("la seconde cible n'existe que sous le Croc-en-jambe, et ne part jamais cachée", () => {
    expect(choixVisibles([frappes!, seconde!], {})).toHaveLength(1);
    expect(choixARendre([frappes!, seconde!], { frappes: ["trip"], seconde: ["x"] })).toEqual({ frappes: ["trip"], seconde: ["x"] });
    expect(choixARendre([frappes!, seconde!], { frappes: [], seconde: ["x"] })).toEqual({ frappes: [] });
  });

  it("à une seule option, choisir remplace ; obligatoire, on ne décoche pas la dernière", () => {
    const un = { ...frappes!, max: 1, facultatif: false };
    expect(basculer(un, ["trip"], "withdraw")).toEqual(["withdraw"]);
    expect(basculer(un, ["trip"], "trip")).toEqual(["trip"]);
    expect(basculer({ ...un, facultatif: true }, ["trip"], "trip")).toEqual([]);
  });
});

it("les deux langues ont les mêmes clés", () => {
  const cles = (o: object, p = ""): string[] => Object.entries(o).flatMap(([k, v]) => (typeof v === "string" ? [p + k] : cles(v as object, `${p}${k}.`)));
  expect(cles(en.demande)).toEqual(cles(fr.demande));
});
