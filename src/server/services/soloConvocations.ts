import "server-only";
import { bloqueLesSoinsALaTouche } from "@/src/core/rules/soinsBloques";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { auraDeDebutDeTour, fouleeDeLEsprit, moitieDesPv, actionsBonusDeMonture, genreDeMonture, typeDeDegatsDuGenre, attaquesDuConvoque, convocationsDeLActivation, creatureProfile, entreesDeLaVariante, nomsDuConvoque, ordreAuConvoque, varianteDuProfil } from "@/src/core/rules/convocation";
import type { ConvoqueEnScene, SceneState } from "@/src/core/rules/scene";
import { zActionsBlockData, zStatBlockBlockData, zTraitsBlockData } from "@/src/core/schemas/rule-blocks";
import { riposteDuConvoque, soinDuConvoque } from "@/src/core/rules/pouvoirsDuConvoque";
import { vitesseDeDeplacement, vitessesAvecVariante } from "@/src/core/rules/vitessesCreature";
import { lignesDesPassifs, poserLesPassifs } from "@/src/server/services/passifsDuConvoque";
import { regenerationDesTraits } from "@/src/core/rules/legendaires";
import { zActivationBlockData } from "@/src/core/schemas/rule-blocks/playable";
import { retoucherHorsDeLaFiche } from "@/src/core/rules/patches";
import { insertSummonedParticipant, listCombatParticipants, listCombatsForCampaign, updateCombatParticipant, type CombatParticipantRow } from "@/src/server/repos/combats";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { actorNumbersFor } from "@/src/server/services/actorNumbers";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { getRuleEntryForWorld, resolveEntryBlocksInRuleset } from "@/src/server/services/rules";
import { depenserGesteSolo, lireTourDuPj } from "@/src/server/services/turnBudgetWrite";
import { actionCommuneDemandee, chargeDemandee, forceDemandee, paiementDeLOrdre, paiementDemande } from "@/src/core/rules/compagnonPrimitif";
import { suiteDuTour } from "@/src/core/rules/tourSolo";
import type { ActionCommuneJouee } from "@/src/server/services/actionsCommunesSolo";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-123 — les convocations en solo.
 *
 * Au lancer d'un sort dont l'activation convoque (Convocation de dragon), la
 * créature entre au combat à côté du personnage : sa ligne porte son profil du
 * lancer (CA, PV, brique C15), son initiative est celle du personnage (elle
 * joue juste après lui, règles 2024), et ses attaques chiffrées vont dans la
 * scène (`scene.convoques`). Le sort à concentration la tient : rompre la
 * concentration la renvoie (`endFormsAndSummons`).
 *
 * Hors combat, rien n'est posé : le moteur ne suit pas encore une créature
 * hors d'un combat ; le fait le dit, le récit la raconte.
 *
 * Coût (docs/QUOTAS.md) : au lancer seulement, la fiche du sort résolue, les
 * combats de la partie, la fiche de la créature, puis par créature une
 * insertion et une écriture de sa ligne ; une lecture et une écriture de la
 * scène.
 */
const GENRE_FR = { celestial: "céleste", fey: "fée", fiend: "fiélon" } as const;

export async function convoquerEnSolo(
  supabase: TypedClient,
  params: { ctx: CharacterActionContext; spellKey: string; spellLabel: string; slotLevel: number; campaignId: string | null; worldId: string; locale: Locale; callerId: string; text: string; /** V4-197 (Créatures fantasmagoriques) */ moitieDesPv?: boolean },
): Promise<{ facts: string[]; poses: boolean } | null> {
  const { ctx } = params;
  const resolu = await resolveEntryBlocksInRuleset(supabase, ctx.rulesetId, params.spellKey);
  const lue = zActivationBlockData.safeParse(resolu?.blocksByType.get("activation"));
  if (!lue.success) return null;
  // V4-197 (Asservissement) : les retouches qu'une aptitude de la fiche porte sur le sort (ses formes sans concentration).
  const activation = { data: retoucherHorsDeLaFiche(ctx.sheet.features, params.spellKey, lue.data) };
  const refs = { ...actorNumbersFor(ctx, params.spellKey), "slot.level": params.slotLevel };
  const convocations = convocationsDeLActivation(activation.data.activations, refs, params.text, activation.data.durable_effects);
  if (convocations.length === 0) return null;

  const running = params.campaignId ? ((await listCombatsForCampaign(supabase, params.campaignId)).find((c) => c.status === "running") ?? null) : null;
  const lignes = running ? await listCombatParticipants(supabase, running.id) : [];
  const pj = lignes.find((l) => l.entity_id === ctx.entityId);
  const facts: string[] = [];
  if (!running || !pj || !params.campaignId) {
    facts.push(`${params.spellLabel} : hors combat, le moteur ne suit pas encore la créature convoquée ; elle reste au récit.`);
    return { facts, poses: false };
  }

  const nouveaux: ConvoqueEnScene[] = [];
  for (const c of convocations) {
    const fiche = await getRuleEntryForWorld(supabase, params.worldId, c.creature, params.locale);
    const stat = zStatBlockBlockData.safeParse(fiche?.blocks.find((b) => b.blockType === "stat_block")?.data);
    if (!fiche || !stat.success) {
      facts.push(`La fiche de « ${c.creature} » manque au ruleset : ${params.spellLabel} ne convoque rien.`);
      continue;
    }
    // V4-121 : la variante choisie (nommée dans la phrase, sinon la première) change le profil, les actions et le nom.
    const variante = varianteDuProfil(stat.data, c.variant);
    const profilLu = creatureProfile(stat.data, refs, c.variant);
    // V4-197 (Créatures fantasmagoriques) : lancée sans emplacement, la créature n'a que la moitié de ses points de vie.
    const profil = params.moitieDesPv ? { ...profilLu, hit_points: moitieDesPv(profilLu.hit_points) } : profilLu;
    const actions = zActionsBlockData.safeParse(fiche.blocks.find((b) => b.blockType === "actions")?.data);
    // V4-197 (Convocation d'aberration) : les traits de sa forme qui jouent au début de son tour (Régénération, aura).
    const traitsLus = zTraitsBlockData.safeParse(fiche.blocks.find((b) => b.blockType === "traits")?.data);
    const traitsDeLaForme = entreesDeLaVariante(traitsLus.success ? traitsLus.data.traits : [], stat.data, c.variant).map((t) => ({ name: t.name, text: t.description }));
    const regen = regenerationDesTraits(traitsDeLaForme);
    const aura = auraDeDebutDeTour(traitsDeLaForme);
    const debutDeTour = {
      ...(regen && regen.brique.amount.op === "num" ? { regeneration: { nom: regen.label, pv: regen.brique.amount.value } } : {}),
      ...(aura && profil.save_dc !== null ? { aura: { ...aura, dc: profil.save_dc } } : {}),
    };
    const sesActions = entreesDeLaVariante(actions.success ? actions.data.actions : [], stat.data, c.variant);
    // V4-258 : ses traits par leur nom, sa riposte et sa Vitesse, lus à son tour ; son soin par son action.
    const vitesses = vitessesAvecVariante(stat.data.speed, variante?.speed);
    const riposte = riposteDuConvoque(sesActions);
    const soin = soinDuConvoque(sesActions, refs);
    const pouvoirs = {
      ...(traitsDeLaForme.length > 0 ? { traits: traitsDeLaForme.map((t) => t.name).slice(0, 8) } : {}),
      vitesse: { metres: Math.min(100, vitesseDeDeplacement(vitesses)), ...((vitesses.fly?.value ?? 0) > 0 ? { vol: true as const } : {}) },
      ...(riposte ? { riposte } : {}),
    };
    const { attaques: attaquesLues, parTour } = attaquesDuConvoque(sesActions, profil, refs, variante);
    // V4-184 : les actions bonus réservées à un genre (la monture d'outre-monde : céleste, fée ou fiélon), le genre nommé par la phrase.
    const entrees = actions.success ? actions.data.actions : [];
    const reservees = entrees.some((a) => /\b(?:Fiend|Fey|Celestial) Only\b|\b(?:Fiélon|Fée|Céleste) uniquement\b/i.test(a.name));
    const genre = reservees ? genreDeMonture(params.text) : null;
    // V4-197 (Convocation de fée) : la Foulée féerique de l'esprit, avec l'humeur de sa forme.
    const foulee = fouleeDeLEsprit(entrees, c.variant, profil.save_dc);
    const bonus = [...(genre ? actionsBonusDeMonture(entrees, genre.genre, refs, profil.save_dc) : []), ...(foulee ? [foulee] : []), ...(soin ? [{ kind: "soin" as const, ...soin, action: true as const }] : [])];
    // V4-184 : le Coup d'outre-monde frappe radiant (céleste), psychique (fée) ou nécrotique (fiélon).
    const attaques = attaquesLues.map((a) => {
      const texte = entrees.find((e) => e.name === a.name)?.description ?? "";
      const type = genre ? typeDeDegatsDuGenre(texte, genre.genre) : null;
      // V4-247 (Griffes du slaad) : la touche bloque les soins de la cible.
      const lue = bloqueLesSoinsALaTouche(texte) ? { ...a, soinsBloques: true as const } : a;
      return type ? { ...lue, damage: lue.damage.map((d) => (d.type ? d : { ...d, type })) } : lue;
    });
    const nom = variante ? `${fiche.name} (${variante.label.toLowerCase()})` : genre ? `${fiche.name} (${GENRE_FR[genre.genre]})` : fiche.name;
    if (genre && !genre.nomme) facts.push(`Aucun genre nommé pour ${params.spellLabel} : le moteur prend une monture céleste.`);
    if (variante && c.varianteParDefaut) facts.push(`Aucune forme nommée pour ${params.spellLabel} : le moteur prend la première, ${variante.label.toLowerCase()}.`);
    for (let i = 0; i < c.count; i++) {
      const label = c.count > 1 ? `${nom} ${i + 1}` : nom;
      const id = randomUUID();
      await insertSummonedParticipant(supabase, { id, summoner: pj, ruleKey: c.creature, label, ac: profil.armor_class, hpMax: profil.hit_points, controlledBy: null, sourceRuleKey: params.spellKey });
      // Elle partage l'initiative de son maître et joue juste après lui (l'ordre d'affichage départage).
      if (pj.initiative !== null) await updateCombatParticipant(supabase, id, { initiative: pj.initiative });
      // V4-197 (Asservissement) : les PV temporaires que la forme choisie donne à la convocation.
      if (profil.temp_hp) await updateCombatParticipant(supabase, id, { tempHp: profil.temp_hp });
      // V4-258 : ce que les traits de sa forme lui font porter (auras, brûlure à la touche, explosion).
      await poserLesPassifs(supabase, { campaignId: params.campaignId, participantId: id, rows: lignesDesPassifs(fiche.blocks, { stat: stat.data, varianteId: c.variant, refs, participantId: id, maitreCle: ctx.entityId, round: running.round }) });
      nouveaux.push({ combatId: running.id, participantId: id, maitreId: ctx.entityId, noms: nomsDuConvoque(label, params.spellLabel).slice(0, 10), attaques: attaques.slice(0, 6), parTour: Math.min(10, parTour), ...(bonus.length > 0 ? { bonus: bonus.slice(0, 4) } : {}), ...(profil.bonus_vs_marked ? { contreMarque: profil.bonus_vs_marked } : {}), ...debutDeTour, ...pouvoirs });
    }
    const enBonus = bonus.filter((b) => !(b.kind === "soin" && b.action));
    const jeu =
      (attaques.length > 0 ? `${parTour > 1 ? `${parTour} × ` : ""}${attaques[0]!.name} (+${attaques[0]!.attackBonus})` : "aucune attaque que le moteur sache jouer") +
      (enBonus.length > 0 ? `, en action bonus ${enBonus.map((b) => b.nom).join(", ")} (une fois, jusqu'à un Repos long)` : "") +
      (soin ? `, ${soin.nom} à la place de ses attaques (une fois)` : "") +
      (riposte ? `, et ${riposte.nom} par sa réaction quand on la blesse` : "");
    facts.push(`${c.count > 1 ? `${c.count} × ` : ""}${nom} apparaît aux côtés de ${pj.label} : CA ${profil.armor_class}, ${profil.hit_points} PV, ${jeu}. Elle agit juste après ${pj.label}, selon ses ordres (sans ordre, elle esquive).`);
  }
  if (nouveaux.length > 0) {
    const scene = await getSceneState(supabase, params.campaignId);
    if (scene) {
      const encore = (scene.convoques ?? []).filter((x) => x.combatId === running.id && lignes.some((l) => l.id === x.participantId));
      await putSceneState(supabase, { campaignId: params.campaignId, state: { ...scene, convoques: [...encore, ...nouveaux] }, updatedBy: params.callerId });
    }
  }
  return { facts, poses: nouveaux.length > 0 };
}

/** Les convoqués de ce maître encore au combat (leur ligne existe, au même combat). */
export function convoquesDuMaitre(scene: SceneState | null, combatId: string, lignes: readonly CombatParticipantRow[], maitreId: string): ConvoqueEnScene[] {
  return (scene?.convoques ?? []).filter((x) => x.combatId === combatId && x.maitreId === maitreId && lignes.some((l) => l.id === x.participantId && (l.hp_current ?? 0) > 0));
}

/** Les adversaires qu'un ordre peut viser : debout, dans l'autre camp ; nommés par leur étiquette et ses mots. */
function ciblesPossibles(lignes: readonly CombatParticipantRow[], pj: CombatParticipantRow) {
  return lignes
    .filter((l) => l.is_ally !== pj.is_ally && (l.hp_current ?? 0) > 0)
    .map((l) => ({ id: l.id, noms: [l.label, ...l.label.split(/[\s'’\-,]+/).filter((m) => m.length >= 4)] }));
}

/**
 * V4-123 — la phrase est-elle un ordre à une créature convoquée, pendant un
 * combat ? Lexique fermé, aucun modèle (ADR 0145). Lit la scène seulement.
 */
export async function ordreAuxConvoquesEnCombat(supabase: TypedClient, params: { campaignId: string; entityId: string; text: string }): Promise<boolean> {
  const scene = await getSceneState(supabase, params.campaignId);
  if (!scene?.activeCombatId) return false;
  const miens = (scene.convoques ?? []).filter((x) => x.combatId === scene.activeCombatId && x.maitreId === params.entityId);
  if (miens.length === 0) return false;
  return ordreAuConvoque(params.text, miens.map((x) => ({ id: x.participantId, noms: x.noms })), []) !== null;
}

/**
 * V4-123 — donner un ordre à une créature convoquée : aucune action du
 * personnage (règles 2024, « aucune action requise »), le tour continue.
 * L'ordre tient jusqu'au prochain, ou jusqu'à ce que sa cible ne se batte
 * plus ; la créature le joue à son tour (`jouerTourDesPnj`).
 *
 * Coût : le combat et ses lignes (déjà lus par le compte du tour).
 */
export async function donnerOrdreSolo(
  supabase: TypedClient,
  params: { campaignId: string; entityId: string; text: string; scene: SceneState; /** V4-197 : la fiche du maître, pour payer l'ordre d'un compagnon. */ ctx?: CharacterActionContext; callerId?: string },
): Promise<(ActionCommuneJouee & { convoques: ConvoqueEnScene[] }) | null> {
  const miens = (params.scene.convoques ?? []).filter((x) => x.combatId === params.scene.activeCombatId && x.maitreId === params.entityId);
  if (miens.length === 0) return null;
  const lu = await lireTourDuPj(supabase, params);
  if (!lu) return null;
  const vivants = miens.filter((x) => lu.lignes.some((l) => l.id === x.participantId && (l.hp_current ?? 0) > 0));
  const ordre = ordreAuConvoque(params.text, vivants.map((x) => ({ id: x.participantId, noms: x.noms })), ciblesPossibles(lu.lignes, lu.ligne));
  if (!ordre) return null;
  const convoque = lu.lignes.find((l) => l.id === ordre.convoqueId)!;
  const cible = ordre.cibleId ? lu.lignes.find((l) => l.id === ordre.cibleId) : undefined;
  const lui = vivants.find((x) => x.participantId === ordre.convoqueId);
  if (lui?.compagnon) return ordreAuCompagnon(supabase, { ...params, lu, convoque, cible, convoqueEnScene: lui });
  const convoques = (params.scene.convoques ?? []).map((x) => (x.participantId === ordre.convoqueId ? { ...x, ordre: { cibleId: ordre.cibleId } } : x));
  const fait = cible
    ? `${lu.ligne.label} ordonne à ${convoque.label} d'attaquer ${cible.label} (aucune action) : elle le fera à son tour.`
    : `${lu.ligne.label} ordonne à ${convoque.label} de se protéger (aucune action) : à son tour, elle esquive.`;
  return { geste: { budget: lu.budget, over: false, neuf: !suiteDuTour(lu.budget, lu.stamp), lu }, fait, aide: null, convoques };
}

/**
 * V4-197 (Compagnon primitif) — l'ordre à la bête se paie : une attaque cédée de l'action Attaque pour sa frappe, ou
 * l'action Bonus pour toute action (`paiementDeLOrdre`). Il ne vaut que pour son prochain tour. Avec Coordination
 * facilitée, l'ordre payé par l'action Bonus lui fait prendre aussi une action commune nommée (Esquiver, Se
 * désengager, Foncer, Aider), et la phrase peut lui faire frapper en force. Se protéger ne coûte rien : sans ordre,
 * elle esquive déjà.
 *
 * Coût : une écriture du compte du tour du maître, celle que paie le geste.
 */
async function ordreAuCompagnon(
  supabase: TypedClient,
  p: {
    campaignId: string;
    entityId: string;
    text: string;
    scene: SceneState;
    ctx?: CharacterActionContext;
    callerId?: string;
    lu: NonNullable<Awaited<ReturnType<typeof lireTourDuPj>>>;
    convoque: CombatParticipantRow;
    cible: CombatParticipantRow | undefined;
    convoqueEnScene: ConvoqueEnScene;
  },
): Promise<ActionCommuneJouee & { convoques: ConvoqueEnScene[] }> {
  const { lu, convoque, cible } = p;
  const sansGeste = (fait: string, convoques = p.scene.convoques ?? []) => ({ geste: { budget: lu.budget, over: false, neuf: !suiteDuTour(lu.budget, lu.stamp), lu }, fait, aide: null, convoques });
  if (!cible) {
    const convoques = (p.scene.convoques ?? []).map((x) => (x.participantId === convoque.id ? { ...x, ordre: undefined } : x));
    return sansGeste(`${lu.ligne.label} laisse ${convoque.label} se protéger : sans ordre, elle esquive à son tour.`, convoques);
  }
  const offert = p.ctx?.sheet.compagnon;
  const paiement = paiementDeLOrdre({
    demande: paiementDemande(p.text),
    frappe: true,
    attaqueLibre: lu.budget.attacks > 0 || lu.budget.action > 0,
    bonusLibre: lu.budget.bonus > 0,
  });
  if (!paiement.ok) return sansGeste(paiement.raison === "sans_bonus" ? `${lu.ligne.label} n'a plus d'action Bonus ni d'attaque à céder : ${convoque.label} ne reçoit pas l'ordre.` : `${lu.ligne.label} n'a plus d'attaque à céder : ${convoque.label} ne reçoit pas l'ordre.`);
  const geste = await depenserGesteSolo(supabase, { campaignId: p.campaignId, entityId: p.entityId, cout: { kind: paiement.paiement === "bonus" ? "bonus" : "attack" }, attacksPerAction: p.ctx?.sheet.attacksPerAction ?? 1, ...(p.callerId ? { callerId: p.callerId } : {}) });
  if (!geste) return sansGeste(`L'ordre à ${convoque.label} n'a pas pu se payer.`);
  if (geste.interdit) return { geste, fait: `${lu.ligne.label} ne peut pas donner cet ordre : ${geste.interdit}.`, aide: null, convoques: p.scene.convoques ?? [] };
  const commune = offert?.commonAction && paiement.paiement === "bonus" ? actionCommuneDemandee(p.text) : null;
  const force = offert?.forceDamage === true && forceDemandee(p.text);
  const charge = (p.scene.convoques ?? []).some((x) => x.participantId === convoque.id && x.charge !== undefined) && chargeDemandee(p.text);
  const convoques = (p.scene.convoques ?? []).map((x) => (x.participantId === convoque.id ? { ...x, ordre: { cibleId: cible.id, ...(commune ? { commune } : {}), ...(force ? { force: true as const } : {}), ...(charge ? { charge: true as const } : {}) } } : x));
  const paye = paiement.paiement === "bonus" ? "son action Bonus" : "une attaque de son action Attaque";
  const nomsCommune = { dodge: "Esquiver", disengage: "Se désengager", dash: "Foncer", help: "Aider" } as const;
  const fait = `${lu.ligne.label} ordonne à ${convoque.label} d'${charge ? "charger" : "attaquer"} ${cible.label} (${paye}) : elle le fait à son tour${force ? ", en dégâts de force" : ""}${commune ? `, puis prend l'action ${nomsCommune[commune]}` : ""}.`;
  return { geste: { budget: geste.budget, over: geste.over, neuf: geste.neuf, lu: geste.lu }, fait, aide: null, convoques };
}
