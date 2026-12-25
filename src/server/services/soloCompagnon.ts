import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { enterScene, leaveScene, type ConvoqueEnScene, type SceneState } from "@/src/core/rules/scene";
import { statblockFromMonsterBlocks } from "@/src/core/rules/srdMapping";
import { attaquesDuConvoque, creatureProfile, entreesDeLaVariante, nomsDuConvoque, varianteDuProfil } from "@/src/core/rules/convocation";
import { appelDuCompagnon, chargeDuTexte, chiffrerLeTexte, ficheDuCompagnon, motsDuNom, pvAuCombat, rappelDuCompagnon, restaurable, type CompagnonDuPj } from "@/src/core/rules/compagnonPrimitif";
import { enMinutesDuMonde } from "@/src/core/rules/mortsAnimes";
import { distance } from "@/src/core/rules/geometry";
import { zActionsBlockData, zStatBlockBlockData, zTraitsBlockData } from "@/src/core/schemas/rule-blocks";
import { listCombatParticipants, updateCombatParticipant, type CombatParticipantRow } from "@/src/server/repos/combats";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { actorNumbersFor } from "@/src/server/services/actorNumbers";
import { availableSlotsAt, changeSpellSlotUsage, resolveCharacterActionContext, type CharacterActionContext } from "@/src/server/services/characterActions";
import { getRuleEntryForWorld } from "@/src/server/services/rules";
import { promoteToEntity } from "@/src/server/services/promotion";

type TypedClient = SupabaseClient<Database>;

/** La disposition du compagnon dans la scène (comme `familier`) : il suit son maître. */
export const DISPOSITION_COMPAGNON = "compagnon";

/** La fiche de créature d'une clé, lue et validée ; `null` si elle manque au ruleset. */
async function ficheDeRegle(supabase: TypedClient, worldId: string, cle: string, locale: Locale) {
  const entry = await getRuleEntryForWorld(supabase, worldId, cle, locale);
  const stat = zStatBlockBlockData.safeParse(entry?.blocks.find((b) => b.blockType === "stat_block")?.data);
  if (!entry || !stat.success) return null;
  const actions = zActionsBlockData.safeParse(entry.blocks.find((b) => b.blockType === "actions")?.data);
  const traits = zTraitsBlockData.safeParse(entry.blocks.find((b) => b.blockType === "traits")?.data);
  return { nom: entry.name, stat: stat.data, actions: actions.success ? actions.data.actions : [], traits: traits.success ? traits.data.traits : [] };
}

/**
 * V4-197 (Compagnon primitif) — ce que la phrase fait du compagnon, hors combat, à chaque tour du solo :
 *
 * - l'appeler (« j'appelle ma bête des terres ») : sa page du wiki naît (la fiche choisie, chiffrée avec les nombres
 *   du personnage), elle entre dans la scène et le suit. Une autre bête ne remplace la première qu'après un Repos long ;
 * - la ramener (« je ramène ma bête ») : tombée depuis moins d'une heure, elle revient avec tous ses PV, pour une action
 *   Magie (hors combat, rien à payer) et le plus petit emplacement de sort libre ;
 * - un Repos long du personnage lui rend tous ses PV et permet d'appeler une autre bête.
 *
 * Coût (QUOTAS) : rien sans compagnon sur la fiche ; à l'appel, la fiche de règle, une entité et son bloc ; au rappel,
 * l'état du personnage et une écriture de ses emplacements.
 */
export async function compagnonDuTour(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; callerId: string; scene: SceneState; texte: string; reposLong: boolean; locale: Locale },
): Promise<{ scene: SceneState; faits: string[] }> {
  const offert = p.ctx.sheet.compagnon;
  if (!offert) return { scene: p.scene, faits: [] };
  const pcId = p.ctx.entityId;
  const nom = p.ctx.entityName;
  let scene = p.scene;
  let actuel = scene.compagnons?.[pcId];
  const faits: string[] = [];
  const poser = (c: CompagnonDuPj | undefined) => {
    const autres = { ...(scene.compagnons ?? {}) };
    delete autres[pcId];
    scene = { ...scene, compagnons: c ? { ...autres, [pcId]: c } : Object.keys(autres).length > 0 ? autres : undefined };
    actuel = c;
  };
  if (p.reposLong && actuel) {
    poser({ ...actuel, ...(actuel.mortA === undefined ? { pv: null } : {}), remplacable: true });
    if (actuel.mortA === undefined) faits.push(`Le Repos long rend à la bête de ${nom} tous ses points de vie.`);
  }
  if (scene.activeCombatId) return { scene, faits };

  if (rappelDuCompagnon(p.texte)) {
    if (!actuel || actuel.mortA === undefined) return { scene, faits: [...faits, `La bête de ${nom} n'est pas tombée : il n'y a rien à ramener.`] };
    if (!restaurable(actuel, enMinutesDuMonde(scene.time))) return { scene, faits: [...faits, `La bête de ${nom} est morte depuis plus d'une heure : elle ne peut plus revenir. Après un Repos long, ${nom} pourra en appeler une autre.`] };
    const etat = await getEntityRuntimeState(supabase, pcId, p.campaignId);
    const niveau = [1, 2, 3, 4, 5, 6, 7, 8, 9].find((n) => (etat.spell_slots_used[String(n)] ?? 0) < availableSlotsAt(p.ctx, n));
    if (!niveau) return { scene, faits: [...faits, `${nom} n'a plus d'emplacement de sort : la bête ne peut pas revenir.`] };
    const r = await changeSpellSlotUsage(supabase, { entityId: pcId, campaignId: p.campaignId, pool: "slots", level: niveau, delta: 1, actorUserId: p.callerId, locale: p.locale });
    if ("error" in r) return { scene, faits: [...faits, `L'emplacement de sort n'a pas pu être dépensé : la bête ne revient pas.`] };
    poser({ entityId: actuel.entityId, cle: actuel.cle, ...(actuel.variante ? { variante: actuel.variante } : {}), pv: null, ...(actuel.remplacable ? { remplacable: true as const } : {}) });
    scene = enterScene(leaveScene(scene, actuel.entityId), { entityId: actuel.entityId, zone: "engaged", disposition: DISPOSITION_COMPAGNON });
    return { scene, faits: [...faits, `${nom} touche sa bête et dépense un emplacement de niveau ${niveau} (action Magie) : au bout d'une minute, elle revient à la vie avec tous ses points de vie.`] };
  }

  const fiches = await Promise.all(offert.creatures.map(async (cle) => ({ cle, fiche: await ficheDeRegle(supabase, p.ctx.worldId, cle, p.locale) })));
  const choix = fiches.flatMap(({ cle, fiche }) =>
    fiche ? [{ cle, mots: motsDuNom(fiche.nom), variantes: (fiche.stat.profile_formulas?.variants ?? []).map((v) => ({ id: v.id, mots: motsDuNom(v.label) })) }] : [],
  );
  const appel = appelDuCompagnon(p.texte, choix);
  if (!appel) return { scene, faits };
  if (actuel && !actuel.remplacable) {
    return { scene, faits: [...faits, actuel.mortA === undefined ? `La bête de ${nom} est déjà là : une autre ne pourra la remplacer qu'après un Repos long.` : `${nom} ne pourra appeler une autre bête qu'après un Repos long ; tombée depuis moins d'une heure, la sienne peut encore être ramenée.`] };
  }
  const lue = fiches.find((f) => f.cle === appel.cle)?.fiche;
  if (!lue) return { scene, faits: [...faits, "La fiche de la bête manque au ruleset : le compagnon ne peut pas apparaître."] };
  const refs = actorNumbersFor(p.ctx, "");
  const variante = varianteDuProfil(lue.stat, appel.variante);
  const profil = creatureProfile(lue.stat, refs, appel.variante);
  const stat = ficheDuCompagnon(lue.stat, profil, offert.primalBond);
  const chiffre = <T extends { description: string }>(x: T): T => ({ ...x, description: chiffrerLeTexte(x.description, refs) });
  const fiche = statblockFromMonsterBlocks({
    statBlock: stat,
    traits: { traits: entreesDeLaVariante(lue.traits, lue.stat, appel.variante).map(chiffre) },
    actions: { actions: entreesDeLaVariante(lue.actions, lue.stat, appel.variante).map(chiffre) },
  });
  const etiquette = `${lue.nom}${variante ? ` (${variante.label.toLowerCase()})` : ""}, compagnon de ${nom}`;
  const cree = await promoteToEntity(supabase, {
    worldId: p.ctx.worldId,
    createdBy: p.callerId,
    name: etiquette,
    entityKind: "character",
    visibilityLevel: "public",
    visibilityScopeId: null,
    blocks: [{ label: "Description", text: `Une bête primitive liée à ${nom}, aux marques qui trahissent son origine surnaturelle. Elle est amicale envers ${nom} et ses compagnons, et obéit à ses ordres ; au combat, elle n'agit que sur son ordre et, sans ordre, elle esquive.` }],
    statblock: { label: "Fiche", data: fiche },
  });
  if (!cree.ok) return { scene, faits: [...faits, "La page de la bête n'a pas pu être créée dans le wiki."] };
  if (actuel) scene = leaveScene(scene, actuel.entityId);
  scene = enterScene(scene, { entityId: cree.entity.id, zone: "engaged", disposition: DISPOSITION_COMPAGNON });
  poser({ entityId: cree.entity.id, cle: appel.cle, ...(appel.variante ? { variante: appel.variante } : {}), pv: null });
  return {
    scene,
    faits: [
      ...faits,
      ...(actuel ? ["L'ancienne bête disparaît."] : []),
      `${etiquette} apparaît auprès de ${nom} : CA ${profil.armor_class}, ${profil.hit_points} PV. Elle le suit ; au combat, elle agit à son tour sur ses ordres (son action Bonus, ou une attaque cédée de son action Attaque pour sa frappe), et sans ordre elle esquive.`,
      ...(!appel.nomme && choix.length > 1 ? [`Aucun profil nommé : le moteur prend le premier, ${lue.nom.toLowerCase()}.`] : []),
    ],
  };
}

/**
 * V4-197 — à l'ouverture d'un combat (ou à l'entrée du maître) : le compagnon entré a sa ligne chiffrée par le profil
 * du moment (les nombres de son maître, règle 16 : rien de dérivé n'est gardé), les PV qu'il garde, l'initiative de son
 * maître (il agit à son tour), et sa place parmi les créatures convoquées, sans ordre au départ.
 *
 * Coût : par compagnon entré, la fiche de son maître, sa fiche de règle et une écriture de sa ligne.
 */
export async function convoquesDesCompagnonsEntres(
  supabase: TypedClient,
  p: { worldId: string; campaignId: string; scene: SceneState; combatId: string; lignes: readonly CombatParticipantRow[]; locale: Locale },
): Promise<ConvoqueEnScene[]> {
  const out: ConvoqueEnScene[] = [];
  for (const [maitreId, c] of Object.entries(p.scene.compagnons ?? {})) {
    if (c.mortA !== undefined) continue;
    const ligne = p.lignes.find((l) => l.entity_id === c.entityId);
    const maitre = p.lignes.find((l) => l.entity_id === maitreId);
    if (!ligne || !maitre) continue;
    const ctx = await resolveCharacterActionContext(supabase, maitreId, p.campaignId, p.locale);
    const offert = ctx?.sheet.compagnon;
    const lue = ctx && offert ? await ficheDeRegle(supabase, p.worldId, c.cle, p.locale) : null;
    if (!ctx || !offert || !lue) continue;
    const refs = actorNumbersFor(ctx, "");
    const profil = creatureProfile(lue.stat, refs, c.variante ?? null);
    const pv = pvAuCombat(c, profil.hit_points);
    await updateCombatParticipant(supabase, ligne.id, { ac: profil.armor_class, hpMax: profil.hit_points, hpCurrent: pv, ...(maitre.initiative !== null ? { initiative: maitre.initiative } : {}) });
    const { attaques } = attaquesDuConvoque(entreesDeLaVariante(lue.actions, lue.stat, c.variante ?? null), profil, refs, varianteDuProfil(lue.stat, c.variante ?? null));
    // La charge de sa frappe (la bête des terres), lue dans le texte de sa première action.
    const charge = chargeDuTexte(entreesDeLaVariante(lue.actions, lue.stat, c.variante ?? null)[0]?.description ?? "");
    // Fureur bestiale : le dé de la Marque du chasseur (1d10 avec Tueur d'ennemis, 1d6 sinon).
    const marque = offert.markBonus ? { count: 1, faces: ctx.sheet.features.some((f) => f.key === "ranger-foe-slayer") ? 10 : 6 } : undefined;
    out.push({
      combatId: p.combatId,
      participantId: ligne.id,
      maitreId,
      // Son nom entier, les mots de sa fiche et « compagnon » ; jamais le nom de son maître, que porte son étiquette.
      noms: [...new Set([ligne.label, ...nomsDuConvoque(lue.nom, ""), "compagnon"])].slice(0, 10),
      attaques: attaques.slice(0, 6),
      parTour: Math.max(1, Math.min(10, offert.strikes)),
      compagnon: true,
      ...(marque ? { marqueDuMaitre: marque } : {}),
      ...(charge ? { charge } : {}),
    });
  }
  return out;
}

/**
 * V4-197 (Partage des sorts) — le compagnon que touche aussi un sort que son maître lance sur lui-même : vivant, dans
 * la scène, et à `metres` ou moins de lui (lu sur le plan du combat ; sans positions, il est à ses côtés). En combat,
 * il est désigné par sa ligne ; hors combat, par sa page. `null` : aucun.
 *
 * Coût : la scène ; en combat, les lignes du combat.
 */
export async function compagnonAPorteeDuSort(
  supabase: TypedClient,
  p: { campaignId: string; pcId: string; metres: number; combatId: string | null },
): Promise<{ id: string; label: string } | null> {
  const scene = await getSceneState(supabase, p.campaignId);
  const c = scene?.compagnons?.[p.pcId];
  if (!scene || !c || c.mortA !== undefined || !scene.present.some((x) => x.entityId === c.entityId)) return null;
  if (!p.combatId) {
    const [page] = await listEntitiesByIds(supabase, [c.entityId]);
    return { id: `entity:${c.entityId}`, label: page?.name ?? "sa bête" };
  }
  const lignes = await listCombatParticipants(supabase, p.combatId);
  const bete = lignes.find((l) => l.entity_id === c.entityId && (l.hp_current ?? 0) > 0);
  const moi = lignes.find((l) => l.entity_id === p.pcId);
  if (!bete || !moi) return null;
  const pos = (l: CombatParticipantRow) => (l.pos_x !== null && l.pos_y !== null ? { x: Number(l.pos_x), y: Number(l.pos_y) } : null);
  const a = pos(bete);
  const b = pos(moi);
  if (a && b && distance(a, b) > p.metres) return null;
  return { id: `participant:${bete.id}`, label: bete.label };
}
