import { createTranslator } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "@/messages/fr.json";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { complementALire, REPONSE, type ReponseChoisie, type TraducteurDeDemande } from "./demande";
import { ErreurDeReponse } from "./demandesDeReponse";
import { tableChute, tableFenetre, tableOpportunite, tablePret, tableReaction, tableSauvegarde, tableVigilant } from "./demandesDeTable";
import type { FenetreReaction } from "./reactions";
import { corpsDInitiative } from "./reponsesDeDemande";
import type { DemandeSauvegarde } from "./sauvegardes";
import { vigilantDesLignes } from "./vigilantDuMj";

const t = createTranslator({ locale: "fr", messages, namespace: "demande", onError: (e) => { throw e; } }) as unknown as TraducteurDeDemande;
const appels: { url: string; corps: unknown }[] = [];
let reponse: { statut: number; corps: unknown };
const dit = (corps: unknown, statut = 200) => void (reponse = { statut, corps });
const agir = (plus: Partial<ReponseChoisie> = {}): ReponseChoisie => ({ cle: REPONSE.agir, choix: {}, ...plus });
const passer: ReponseChoisie = { cle: REPONSE.passer, choix: {} };

beforeEach(() => {
  appels.length = 0;
  dit({});
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    appels.push({ url, corps: JSON.parse(String(init.body)) });
    return new Response(JSON.stringify(reponse.corps), { status: reponse.statut });
  });
});
afterEach(() => vi.unstubAllGlobals());

const apres = vi.fn();
const mj = { campaignId: "camp", combatId: "co", vue: "mj" as const, t, apres };
const joueuse = { ...mj, vue: "joueuse" as const };

describe("chaque demande de la table appelle sa route, avec le corps d'avant (V4-203)", () => {
  const sauvegarde: DemandeSauvegarde = { id: "s1", label: "Boule de feu · JS Dextérité DD 15", ability: "dex", dc: 15, status: "pending", combat_id: "co", target_id: "p1", target_entity_id: null, target_user_id: "u1", author_user_id: "mj", natural_roll: null, total: null, created_at: "" };

  it("la sauvegarde : l'app lance, ou le vrai dé, et le verdict se lit", async () => {
    dit({ passed: true, natural: 14, total: 17, changes: ["Lia perd 14 PV."], hints: [] });
    const d = tableSauvegarde(joueuse, sauvegarde, null, vi.fn());
    expect(await d.envoyer(agir())).toEqual({ titre: "Sauvegarde réussie : 17 contre DD 15", lignes: [sauvegarde.label, "Lia perd 14 PV."], ton: "reussite" });
    expect((await tableSauvegarde(mj, sauvegarde, "Lia", vi.fn()).envoyer(agir()))!.lignes![0]).toBe(`Lia · ${sauvegarde.label}`);
    appels.pop();
    await d.envoyer(agir({ vraiDe: { genre: "d20", natural: 14, modificateurInclus: false } }));
    expect(appels.map((a) => a.corps)).toEqual([{ mode: "roll" }, { mode: "die", natural: 14, modifierIncluded: false }]);
    expect(appels[0]!.url).toBe("/api/campaigns/camp/save-requests/s1/answer");
  });

  it("la sauvegarde qui attend une réaction ne dit aucun verdict ; ce qu'elle fait bouger s'annonce", async () => {
    dit({ passed: false, natural: 2, total: 4, changes: [], hints: [], rollWindowId: "f1" });
    expect((await tableSauvegarde(mj, sauvegarde, "Lia", vi.fn()).envoyer(agir()))!.titre).toBe("En attente des réactions…");
    const onAnnonces = vi.fn();
    dit({ passed: false, natural: 2, total: 4, changes: [], hints: [], annonces: [{ x: 1 }] });
    await tableSauvegarde(mj, sauvegarde, "Lia", onAnnonces).envoyer(agir());
    expect(onAnnonces).toHaveBeenCalledWith([{ x: 1 }], "co");
  });

  it("l'autre côté a répondu le premier : « déjà répondu », avec son nom chez le MJ, et le combat se relit", async () => {
    dit({ error: "Déjà répondue." }, 409);
    apres.mockClear();
    const d = tableSauvegarde(mj, sauvegarde, "Lia", vi.fn());
    await expect(d.envoyer(agir())).rejects.toBeInstanceOf(ErreurDeReponse);
    expect(d.dejaRepondu).toBe("Lia a déjà répondu.");
    expect(d.note).toContain("Lia");
    const o = tableOpportunite(mj, { reactorId: "p1", moverId: "m1", attaquant: "Lia", partant: "Ogre" }, true);
    await expect(o.envoyer(agir())).rejects.toMatchObject({ statut: 409 });
    expect(apres).toHaveBeenCalledTimes(2);
    expect(tableOpportunite(joueuse, { reactorId: "p1", moverId: "m1", attaquant: "Lia", partant: "Ogre" }, true).dejaRepondu).toBe("Le MJ a déjà répondu.");
  });

  it("l'attaque d'opportunité : frapper avec le d20 de la table, ou laisser ; seul le MJ lit les faits ici", async () => {
    dit({ faits: ["Lia frappe l'Ogre.", "8 dégâts."] });
    const o = { reactorId: "p1", moverId: "m1", attaquant: "Lia", partant: "Ogre" };
    const des = [{ faces: 20, value: 17 }] as never;
    expect(await tableOpportunite(mj, o, false).envoyer(agir({ vraiDe: { genre: "nu", des } }))).toEqual({ titre: "Lia frappe l'Ogre.", lignes: ["8 dégâts."] });
    expect(await tableOpportunite(joueuse, o, true).envoyer(passer)).toBeNull();
    expect(appels.map((a) => a.corps)).toEqual([
      { reactorId: "p1", moverId: "m1", frapper: true, tableDice: [{ faces: 20, value: 17 }] },
      { reactorId: "p1", moverId: "m1", frapper: false },
    ]);
  });

  it("la danse part avec ses places, et se refuse en restant sur place ; le soin part avec la créature cochée", async () => {
    const r = { reactorId: "p1", sourceId: "m1", regle: "dance", reacteur: "Lia", source: "Ogre" };
    const d = tableReaction(joueuse, r, true, {});
    await d.envoyer(agir({ choix: { barde: ["ecarter"], allie: ["p2|suivre"], frapper: ["oui"] } }));
    await d.envoyer({ cle: REPONSE.passer, choix: { barde: ["ecarter"] } });
    await d.envoyer(agir({ choix: { soigne: ["p3"] } }));
    const base = { reactorId: "p1", sourceId: "m1", regle: "dance" };
    expect(appels.map((a) => a.corps)).toEqual([
      { ...base, reagir: true, danse: { barde: "ecarter", allie: { id: "p2", cle: "suivre" }, frapper: true } },
      { ...base, reagir: false, danse: { barde: "rester", allie: null } },
      { ...base, reagir: true, soigne: "p3" },
    ]);
    expect(tableReaction(joueuse, r, true, undefined).enLecture).toBe(true);
    expect([complementALire("counterspell"), complementALire("dance")]).toEqual([null, "danse"]);
  });

  it("l'action prête : la garder n'envoie rien", async () => {
    dit({ ok: true, faits: ["Osk frappe."] });
    const garder = vi.fn();
    const d = tablePret(mj, { holderId: "p1", holder: "Osk", declencheur: "approche", action: "attaque" }, { id: "m1", label: "Ogre" }, garder);
    expect(await d.envoyer({ cle: REPONSE.garder, choix: {} })).toBeNull();
    expect([garder.mock.calls.length, appels.length]).toEqual([1, 0]);
    expect(await d.envoyer(agir())).toMatchObject({ titre: "Osk frappe." });
    expect(appels[0]!.corps).toEqual({ mode: "declencher", participantId: "p1", cibleId: "m1" });
  });

  it("la chute : rouler, donner le total, ou se poser", async () => {
    dit({ total: 9 });
    const d = tableChute(mj, { id: "p1", label: "Lia", metres: 6, des: 2 }, true);
    expect(await d.envoyer(agir())).toEqual({ titre: "Lia tombe : 9 dégâts contondants." });
    await d.envoyer(agir({ vraiDe: { genre: "total", total: 9 } }));
    expect(await d.envoyer({ cle: REPONSE.poser, choix: {} })).toEqual({ titre: "Lia se pose sans dommage." });
    expect(appels.map((a) => a.corps)).toEqual([
      { participantId: "p1", resolution: "rouler" },
      { participantId: "p1", resolution: "saisir", total: 9 },
      { participantId: "p1", resolution: "poser" },
    ]);
  });

  it("l'initiative : l'app ou le vrai dé, avec les cases cochées", () => {
    expect(corpsDInitiative(agir({ choix: { options: [] } }))).toEqual({ mode: "roll" });
    expect(corpsDInitiative(agir({ choix: { options: ["embuscade"] }, vraiDe: { genre: "d20", natural: 12, modificateurInclus: true } }))).toEqual({ mode: "die", natural: 12, modifierIncluded: true, choisies: ["embuscade"] });
  });
});

describe("un jet en suspens", () => {
  const ligne = (plus: object) => ({ user_id: "u1", actor_label: "Lia", rule_key: "x", activation_id: "x", label: "Attaque sournoise", changes_outcome: null, ...plus });
  const f = (choices: object[], answers = {}): FenetreReaction => ({ id: "f1", label: "Attaque de Lia", view: { total: 17, natural: 12, outcome: null }, choices: choices as FenetreReaction["choices"], answers, status: "pending", author_user_id: "u1", resumed_at: null, created_at: "" });

  it("répond avec les Frappes malicieuses et la seconde cible ; ce que la reprise applique se lit", async () => {
    dit({ closed: true, resumed: { origin: "targeted", result: { ok: true, facts: ["Touché."], changes: ["−14 PV."] } } });
    const onReprise = vi.fn();
    const [d] = tableFenetre({ campaignId: "camp", vue: "joueuse", t }, f([ligne({})]), { userId: "u1", isMj: false }, onReprise);
    expect(await d!.envoyer(agir({ choix: { frappes: ["trip"], seconde: ["m2"] } }))).toEqual({ titre: "Résultat du jet", lignes: ["Attaque de Lia", "Touché.", "−14 PV."] });
    expect(appels[0]!.corps).toEqual({ action: "answer", index: 0, use: true, strikes: ["trip"], second_target: "m2" });
    expect(onReprise).toHaveBeenCalledWith("f1");
  });

  it("le MJ sans ligne à lui voit qui on attend, et continue", async () => {
    const [d, ...reste] = tableFenetre({ campaignId: "camp", vue: "mj", t }, f([ligne({}), ligne({ actor_label: "Osk" })], { "1": { use: false } }), { userId: "mj", isMj: true }, vi.fn());
    expect(reste).toEqual([]);
    expect(d!.vue.phrase).toBe("Attaque de Lia : en attente de Lia.");
    await d!.envoyer({ cle: d!.vue.reponses[0]!.cle, choix: {} });
    expect(appels[0]!.corps).toEqual({ action: "continue" });
  });

  it("une joueuse sans ligne ne voit rien", () => {
    expect(tableFenetre({ campaignId: "camp", vue: "joueuse", t }, f([ligne({ user_id: "u2" })]), { userId: "u1", isMj: false }, vi.fn())).toEqual([]);
  });
});

describe("Vigilant chez le MJ", () => {
  const l = (id: string, plus: object = {}) => ({ id, label: id, initiative: 10, is_ally: true, conditions: [], hidden_from_players: false, turn_usage: {}, ...plus }) as unknown as CombatParticipantRow;
  const avant = { status: "rolling", round: 0, turn_index: 0 } as const;
  const once = (cle: string, v: string) => ({ turn_usage: { reaction_at: null, once: { [cle]: v } } });

  it("l'offre d'une ligne propose ses alliés ; la demande reçue se répond pour le PNJ ; rien après le premier tour", async () => {
    const lignes = [l("Lia", once("vigilant:offre", "1")), l("Garde", { initiative: 4, ...once("vigilant:demande", "Osk") }), l("Osk", { initiative: 18 })];
    const lues = vigilantDesLignes(lignes, avant as never);
    const demandes = lues.map(({ ligne, vue }) => tableVigilant(mj, vue, ligne.label)!);
    expect(demandes.map((d) => d.vue.phrase)).toEqual(["Lia échange son Initiative (10) avec qui ?", "Osk veut échanger son Initiative avec Garde, qui passerait de 4 à 18."]);
    await demandes[0]!.envoyer({ cle: "Osk", choix: {} });
    await demandes[1]!.envoyer({ cle: REPONSE.accepter, choix: {} });
    expect(appels.map((a) => a.corps)).toEqual([{ kind: "demander", ligneId: "Lia", allieId: "Osk" }, { kind: "repondre", allieId: "Garde", accepte: true }]);
    expect(vigilantDesLignes(lignes, { status: "running", round: 2, turn_index: 0 } as never)).toEqual([]);
  });
});
