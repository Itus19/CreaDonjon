import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import {
  AFFLICTIONS_SRD,
  consequenceVide,
  coupEnduit,
  dureeDeRecolte,
  enduire,
  exposerAuPoison,
  minuteDeJeu,
  nommeDansLaPhrase,
  poisonsDuSac,
  recoltePossible,
  recolterPoison,
  viseDesProjectiles,
  type Consequence,
} from "@/src/core/rules/afflictions";
import { premiereTournure } from "@/src/core/rules/actionsCommunes";
import { testAvecOutil } from "@/src/core/rules/outils";
import { usesProficiency } from "@/src/core/rules/sheet";
import type { PendingRequest } from "@/src/core/schemas/runtimeState";
import { AFFLICTIONS_FR } from "@/src/i18n/fr";
import { getCombatParticipantById, listCombatParticipants, listCombatsForCampaign, updateCombatParticipant } from "@/src/server/repos/combats";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { MOTEUR_DES_AFFLICTIONS } from "@/src/server/services/afflictions";
import { recevoir } from "@/src/server/services/recueilDesFaits";
import { effetsDesPorteurs, jetsDuPorteur, jouerLaConsequence, porteursDeLaCampagne, type PorteurDAffliction } from "@/src/server/services/afflictionsEnBase";
import type { ActionCommuneJouee } from "@/src/server/services/actionsCommunesSolo";
import { armeDuPersonnage, type CharacterActionContext } from "@/src/server/services/characterActions";
import { readCurrencySystemForEntity } from "@/src/server/services/currencySystem";
import { getCampaign } from "@/src/server/services/campaigns";
import { applyTrade } from "@/src/server/services/inventoryActions";
import { serverRng } from "@/src/server/services/rng";
import { depenserGesteSolo } from "@/src/server/services/turnBudgetWrite";

type TypedClient = SupabaseClient<Database>;

const LEXIQUE = AFFLICTIONS_FR;
/** La marque, sur la ligne du combat d'une créature, qu'on a déjà tiré tout son poison. */
const POISON_RECUEILLI = "poison_recueilli";

export type AfflictionJouee = { geste: ActionCommuneJouee["geste"] | null; fait: string };

/**
 * V4-94 — les poisons au tour solo, par la phrase : « j'enduis ma dague de
 * venin de serpent » (action Bonus en combat), « je bois le poison »
 * (l'action Utiliser), « je recueille le venin de l'araignée » (hors combat,
 * 1d6 minutes). Le moteur trouve la dose dans le sac, l'arme en main, la
 * créature ; il lance les dés (règle 8) et écrit. `null` : pas l'un de ces
 * gestes. Coût (docs/QUOTAS.md) : rien pour une autre phrase ; sinon la
 * campagne, ses porteurs et leurs effets, l'inventaire écrit une fois.
 */
export async function afflictionsSolo(supabase: TypedClient, p: { ctx: CharacterActionContext; campaignId: string; callerId: string; text: string; enCombat: boolean }): Promise<AfflictionJouee | null> {
  const tournure = premiereTournure(p.text, LEXIQUE, ["enduire", "boire", "recolter"]);
  if (!tournure) return null;
  const nom = p.ctx.entityName;
  const items = p.ctx.inventoryData?.items ?? [];
  const scene = await getSceneState(supabase, p.campaignId);
  const maintenant = scene ? minuteDeJeu(scene.time) : 0;
  const { porteurs, combatId } = await porteursDeLaCampagne(supabase, p.campaignId);
  const pj = porteurs.find((x) => x.cle === p.ctx.entityId) ?? { cle: p.ctx.entityId, nom, entityId: p.ctx.entityId, participant: null, estPj: true };
  const pose = { porteur: pj.cle, source: pj.cle, qui: nom, round: null, maintenant };

  if (tournure.cle === "enduire") {
    const doses = poisonsDuSac(items).filter((d) => d.poison.voie === "blessure");
    const dose = nommeDansLaPhrase(doses, (d) => d.poison.nom, p.text);
    if (!dose) return { geste: null, fait: doses.length === 0 ? `${nom} n'a aucun poison à appliquer sur une arme.` : `${nom} doit dire quel poison appliquer (${doses.map((d) => d.poison.nom).join(", ")}).` };
    const armes = items.filter((i) => i.equipped && !("error" in armeDuPersonnage(p.ctx, i.id)));
    const arme = nommeDansLaPhrase(armes, (i) => ("label" in i ? i.label : (p.ctx.ruleNameByKey[i.ref.kind === "rule" ? i.ref.key : ""] ?? "")), p.text);
    if (!arme) return { geste: null, fait: armes.length === 0 ? `${nom} n'a aucune arme en main à enduire.` : `${nom} doit dire quelle arme enduire.` };
    let geste: AfflictionJouee["geste"] = null;
    if (p.enCombat) {
      const paye = await depenserGesteSolo(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId, cout: { kind: "bonus" }, attacksPerAction: p.ctx.sheet.attacksPerAction, callerId: p.callerId });
      if (paye && "interdit" in paye && paye.interdit) return { geste: paye, fait: `${nom} ne peut pas enduire son arme : ${paye.interdit}.` };
      geste = paye;
    }
    const r = enduire(dose.poison, { ...pose, itemId: arme.id, munitions: viseDesProjectiles(p.text) });
    if ("refus" in r) return { geste, fait: r.refus };
    await consommerUneDose(supabase, p, dose.item.id);
    await jouerLaConsequence(supabase, { campaignId: p.campaignId, callerId: p.callerId, combatId, porteurs: [pj], consequence: { ...consequenceVide(), poser: [r.effet] }, avant: [], note: "Arme enduite", moteur: MOTEUR_DES_AFFLICTIONS });
    recevoir(r.types);
    return { geste, fait: `${r.fait}${p.enCombat ? " (action Bonus)" : ""}` };
  }

  if (tournure.cle === "boire") {
    const doses = poisonsDuSac(items).filter((d) => d.poison.voie !== "blessure");
    const dose = nommeDansLaPhrase(doses, (d) => d.poison.nom, p.text);
    if (!dose) return { geste: null, fait: doses.length === 0 ? `${nom} n'a aucune dose de ce genre dans son sac.` : `${nom} doit dire quelle dose prendre (${doses.map((d) => d.poison.nom).join(", ")}).` };
    let geste: AfflictionJouee["geste"] = null;
    if (p.enCombat) geste = await depenserGesteSolo(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId, cout: { kind: "action" }, attacksPerAction: p.ctx.sheet.attacksPerAction, callerId: p.callerId });
    const campagne = await getCampaign(supabase, p.campaignId);
    if (!campagne) return null;
    const jets = await jetsDuPorteur(supabase, { campaignId: p.campaignId, worldId: campagne.worldId, porteur: pj, moteur: MOTEUR_DES_AFFLICTIONS });
    await consommerUneDose(supabase, p, dose.item.id);
    const c = exposerAuPoison(dose.poison, pose, jets);
    const faits = await jouerLaConsequence(supabase, { campaignId: p.campaignId, callerId: p.callerId, combatId, porteurs: [pj], consequence: c, avant: [], note: dose.poison.nom, moteur: MOTEUR_DES_AFFLICTIONS });
    return { geste, fait: faits.join(" ") || `${nom} prend une dose de ${dose.poison.nom.toLowerCase()}.` };
  }

  // Recueillir : une créature du dernier combat, morte ou neutralisée.
  const combats = await listCombatsForCampaign(supabase, p.campaignId);
  const dernier = combats[0];
  const lignes = dernier ? await listCombatParticipants(supabase, dernier.id) : [];
  const corps = lignes.filter((l) => l.entity_id !== p.ctx.entityId && ((l.hp_current ?? 1) <= 0 || etats(l.conditions).some((k) => ["incapacitated", "paralyzed", "stunned", "unconscious", "petrified"].includes(k))));
  const cible = nommeDansLaPhrase(corps, (l) => l.label, tournure.reste || p.text);
  if (!cible) return { geste: null, fait: corps.length === 0 ? `Aucune créature morte ou neutralisée ici dont ${nom} puisse tirer du poison.` : `${nom} doit dire de quelle créature tirer le poison.` };
  const aLOutil = items.some((i) => "ref" in i && i.ref.kind === "rule" && i.ref.key === AFFLICTIONS_SRD.recolte.outil && i.qty > 0);
  const possible = recoltePossible({
    cleDeCreature: cible.rule_key,
    morte: (cible.hp_current ?? 1) <= 0,
    neutralisee: (cible.hp_current ?? 1) > 0,
    dejaRecoltee: Boolean((cible.resources_used as Record<string, unknown> | null)?.[POISON_RECUEILLI]),
    aLOutil,
  });
  if ("raison" in possible) return { geste: null, fait: `${nom} ne peut pas recueillir de poison sur ${cible.label} : ${possible.raison}.` };
  // Intelligence (Nature) avec le matériel d'empoisonneur : la règle des outils (maîtrisé, sa maîtrise ; la compétence aussi, l'Avantage).
  const nature = p.ctx.sheet.skills.nature;
  const outil = testAvecOutil({ bonusDeBase: p.ctx.sheet.abilities.int.mod, bonusDeMaitrise: p.ctx.sheet.proficiencyBonus, outilMaitrise: p.ctx.sheet.toolProficiencies.includes(AFFLICTIONS_SRD.recolte.outil), competenceMaitrisee: usesProficiency(nature) });
  const bonus = Math.max(nature.mod, outil.bonus);
  const d20 = () => serverRng.nextInt(20) + 1;
  const de = outil.avantage ? Math.max(d20(), d20()) : d20();
  const total = de + bonus;
  const minutes = dureeDeRecolte({ sauvegarde: () => 0, de: (f) => serverRng.nextInt(f) + 1 });
  const issue = recolterPoison(possible.poison, total, nom, AFFLICTIONS_SRD, pj.cle);
  if (issue.kind === "impossible") return { geste: null, fait: issue.raison };
  recevoir(issue.types);
  const faits = [`${nom} travaille ${minutes} minute${minutes > 1 ? "s" : ""} sur ${cible.label}.`, issue.fait];
  if (issue.kind === "dose") {
    await updateCombatParticipant(supabase, cible.id, { resourcesUsed: { ...((cible.resources_used as Record<string, unknown> | null) ?? {}), [POISON_RECUEILLI]: true } as unknown as Json });
    const system = await readCurrencySystemForEntity(supabase, { entityId: p.ctx.entityId, campaignId: p.campaignId });
    await applyTrade(supabase, { entityId: p.ctx.entityId, trade: { give: [], receive: [{ kind: "item", item: { ref: { kind: "rule", key: issue.poison.cle } }, qty: 1 }] }, actorUserId: p.callerId, system });
  }
  if (issue.kind === "expose") {
    const campagne = await getCampaign(supabase, p.campaignId);
    if (campagne) {
      const jets = await jetsDuPorteur(supabase, { campaignId: p.campaignId, worldId: campagne.worldId, porteur: pj, moteur: MOTEUR_DES_AFFLICTIONS });
      const c = exposerAuPoison(issue.poison, pose, jets);
      faits.push(...(await jouerLaConsequence(supabase, { campaignId: p.campaignId, callerId: p.callerId, combatId, porteurs: [pj], consequence: c, avant: [], note: "Récolte ratée", moteur: MOTEUR_DES_AFFLICTIONS })));
    }
  }
  return { geste: null, fait: faits.join(" ") };
}

function etats(conditions: Json): string[] {
  return Array.isArray(conditions) ? conditions.filter((c): c is string => typeof c === "string") : [];
}

async function consommerUneDose(supabase: TypedClient, p: { ctx: CharacterActionContext; campaignId: string; callerId: string }, itemId: string): Promise<void> {
  const system = await readCurrencySystemForEntity(supabase, { entityId: p.ctx.entityId, campaignId: p.campaignId });
  const r = await applyTrade(supabase, { entityId: p.ctx.entityId, trade: { give: [{ kind: "item", itemId, qty: 1 }], receive: [] }, actorUserId: p.callerId, system });
  if ("error" in r) console.error("Dose de poison non retirée du sac", itemId, r.error);
}

/**
 * Un coup du personnage solo qui touche avec une arme enduite : la cible est
 * exposée au poison, la dose part. Rien pour une arme qui n'est pas enduite
 * (aucune lecture : les effets du personnage sont déjà dans sa fiche).
 */
export async function poisonALaTouche(supabase: TypedClient, p: { ctx: CharacterActionContext; campaignId: string; callerId: string; pending: PendingRequest }): Promise<string[]> {
  const itemId = p.pending.action_id;
  if (!itemId || !(p.ctx.activeEffects ?? []).some((e) => e.affliction?.famille === "enduit" && e.item === `item:${itemId}`)) return [];
  const arme = armeDuPersonnage(p.ctx, itemId);
  const types = "error" in arme || !arme.weapon.damageType ? [] : [arme.weapon.damageType.toLowerCase()];
  const coup = coupEnduit(p.ctx.activeEffects ?? [], { porteur: p.ctx.entityId, itemId, touche: true, typesDeDegats: types });
  if (!coup.poison) return [];
  const ref = p.pending.combat_ref;
  const cibleLigne = ref ? await getCombatParticipantById(supabase, ref.target) : null;
  const { porteurs, combatId } = await porteursDeLaCampagne(supabase, p.campaignId);
  const pj = porteurs.find((x) => x.cle === p.ctx.entityId);
  const cible: PorteurDAffliction | undefined = cibleLigne ? porteurs.find((x) => x.participant?.id === cibleLigne.id) : undefined;
  const campagne = await getCampaign(supabase, p.campaignId);
  let c: Consequence = coup.consequence;
  if (cible && campagne) {
    const scene = await getSceneState(supabase, p.campaignId);
    const jets = await jetsDuPorteur(supabase, { campaignId: p.campaignId, worldId: campagne.worldId, porteur: cible, moteur: MOTEUR_DES_AFFLICTIONS });
    const expo = exposerAuPoison(coup.poison, { porteur: cible.cle, source: p.ctx.entityId, qui: cible.nom, round: null, maintenant: scene ? minuteDeJeu(scene.time) : 0 }, jets);
    c = { ...c, degats: expo.degats, poser: expo.poser, faits: expo.faits };
  }
  const avant = await effetsDesPorteurs(supabase, p.campaignId, pj ? [pj] : []);
  return jouerLaConsequence(supabase, { campaignId: p.campaignId, callerId: p.callerId, combatId, porteurs: [...(pj ? [pj] : []), ...(cible ? [cible] : [])], consequence: c, avant, note: `Poison : ${coup.poison.nom}`, moteur: MOTEUR_DES_AFFLICTIONS });
}
