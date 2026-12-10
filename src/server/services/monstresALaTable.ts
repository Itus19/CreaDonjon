import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { z } from "zod";
import { zQuoiLancer } from "@/lib/combats/schemas";
import type { Locale } from "@/src/i18n/request";
import { CONDITION_LABELS_FR } from "@/src/i18n/fr";
import { ABILITY_LABELS, type Ability } from "@/src/core/rules/abilities";
import { abilityModifier } from "@/src/core/rules/combat";
import { abilityKey, abilityName, creatureResourcesFrom, depenserUsage, usagesRestants } from "@/src/core/rules/creatureRecharge";
import { npcSaveActionFromAction, resoudreSauvegardePnj } from "@/src/core/rules/actionsDeSauvegarde";
import { sauvegardesAvecAvantage } from "@/src/core/rules/actionsCommunes";
import { cleDEtat, profilDEtats, sauvegardeSelonEtats } from "@/src/core/rules/etats";
import { distance } from "@/src/core/rules/geometry";
import { DAMAGE_TYPE_LABELS_FR } from "@/src/core/rules/npcRolls";
import { incantationDuPnj } from "@/src/core/rules/npcSpells";
import { CONTRESORT, offresDeReaction, poserOffreDeReaction, retirerOffreDeReaction } from "@/src/core/rules/reactionsAuxEvenements";
import { turnStamp, turnUsageOf } from "@/src/core/rules/rollWindow";
import { monsterSaveBonus } from "@/src/core/rules/targeting";
import type { ResolvedEffect } from "@/src/core/rules/triggers";
import type { TurnActor } from "@/src/core/rules/turn";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { getCampaignById, listCampaignCharacters } from "@/src/server/repos/campaigns";
import { getCombatById, listCombatParticipants, updateCombatParticipant, type CombatParticipantRow, type CombatRow } from "@/src/server/repos/combats";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { checkCombatAccess, getParticipantCharacteristics, journalCombatEvent, patchCombatParticipant } from "@/src/server/services/combats";
import { contrerLeSortDUnPnj } from "@/src/server/services/contresortDuPj";
import { chargerSortsDesPnj, resoudreSortDePnj, type CibleDeSort } from "@/src/server/services/npcSpellCasting";
import { depenserReaction, usageDe } from "@/src/server/services/reactionDuParticipant";
import { reactionsDuPj } from "@/src/server/services/reactionsDuPj";
import { serverRng } from "@/src/server/services/rng";
import { applyResolvedEffects, targetDamageDefenses, targetSaveBonus } from "@/src/server/services/targetedRoll";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-127 (esquisse A, choix de l'auteur du 10 décembre 2026) — à la table, le MJ fait lancer à un
 * monstre ou à un PNJ un sort de son incantation, ou une action à sauvegarde (Souffle, Toile), depuis
 * la rangée « Lancer ▸ » de ses actions dans le suivi d'initiative, sur les cibles qu'il coche. Le
 * moteur fait le reste, avec les mêmes fonctions que le solo : les dés du serveur (règle 8), la
 * sauvegarde de chaque cible (sa fiche, ses états, l'Esquive), les dégâts et leurs défenses, les états
 * d'un échec, l'usage décompté sur la ligne (`resources_used`), la concentration posée.
 *
 * Un personnage ennemi du lanceur qui a Contresort à portée reçoit l'offre sous sa ligne (V4-109,
 * clé `reaction:counterspell:<monstre>`) ; le sort attend sur la ligne du lanceur
 * (`SORT_DE_MONSTRE_EN_ATTENTE`) jusqu'à la réponse, que le MJ donne pour la table.
 */

export type QuoiLancer = z.infer<typeof zQuoiLancer>;

/** La clé du sort d'un monstre suspendu par un Contresort possible, sur la ligne du lanceur (`turn_usage.once`). */
export const SORT_DE_MONSTRE_EN_ATTENTE = "sort_de_monstre_en_attente";
const zEnAttente = z.object({
  stamp: z.string(),
  quoi: zQuoiLancer,
  cibleIds: z.array(z.string().min(1).max(60)).min(1).max(30),
});

export type RefusLancer = "not_found" | "not_running" | "forbidden" | "action_inconnue" | "plus_d_usage" | "sans_cible";

/** La fiche d'un lanceur : ses actions écrites (actions et actions légendaires), ses caractéristiques. */
interface FicheDeLanceur {
  actions: { name: string; text: string }[];
  abilities: Record<Ability, number>;
  sauvegarde: (a: Ability) => number;
}

async function ficheDe(supabase: TypedClient, p: CombatParticipantRow, campaignId: string, locale: Locale): Promise<FicheDeLanceur | null> {
  if (p.source_kind === "entity" && p.entity_id) {
    const [bloc] = await listBlocksByTypeForEntities(supabase, [p.entity_id], "statblock");
    const lu = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
    if (!lu?.success) return null;
    const f = lu.data;
    return {
      actions: [...f.actions, ...f.legendary_actions],
      abilities: f.abilities,
      sauvegarde: (a) => f.saving_throws?.[a] ?? abilityModifier(f.abilities[a]),
    };
  }
  if (p.source_kind === "statblock" && p.rule_key) {
    const car = await getParticipantCharacteristics(supabase, {
      participant: p,
      campaignId,
      locale,
    });
    if (car.kind !== "monster") return null;
    const entrees = [...(car.actions?.actions ?? []), ...(car.legendaryActions?.actions ?? [])];
    return {
      actions: entrees.map((a) => ({ name: a.name, text: a.description })),
      abilities: car.statBlock.abilities,
      sauvegarde: (a) => monsterSaveBonus(car.statBlock, a),
    };
  }
  return null;
}

const usagesDe = (p: CombatParticipantRow): Record<string, number> =>
  typeof p.resources_used === "object" && p.resources_used !== null && !Array.isArray(p.resources_used) ? (p.resources_used as Record<string, number>) : {};
const etatsDe = (p: CombatParticipantRow): string[] => (Array.isArray(p.conditions) ? p.conditions.filter((c): c is string => typeof c === "string") : []);
const position = (p: CombatParticipantRow) => (p.pos_x === null || p.pos_y === null ? null : { x: Number(p.pos_x), y: Number(p.pos_y) });
const etatFr = (cle: string) => (CONDITION_LABELS_FR[cle.charAt(0).toUpperCase() + cle.slice(1)] ?? cle).toLowerCase();

/**
 * Le MJ lance. Coût (docs/QUOTAS.md) : au geste du MJ seulement ; le combat, l'accès, les lignes, la
 * partie, la fiche du lanceur, celles des sorts de son incantation (un sort) ; la fiche de chaque cible
 * pour sa sauvegarde et ses défenses ; pour un sort de niveau 1 ou plus, la fiche de chaque personnage
 * ennemi (Contresort) ; les écritures des PV, une de la ligne du lanceur, une ligne de journal.
 */
export async function lancerPourUnMonstre(
  supabase: TypedClient,
  params: {
    campaignId: string;
    combatId: string;
    userId: string;
    acteurId: string;
    quoi: QuoiLancer;
    cibleIds: string[];
    locale: Locale;
  },
): Promise<{ ok: true; faits: string[]; enAttente: boolean } | { ok: false; reason: RefusLancer }> {
  const combat = await getCombatById(supabase, params.combatId);
  if (!combat || combat.campaign_id !== params.campaignId) return { ok: false, reason: "not_found" };
  if (combat.status !== "running") return { ok: false, reason: "not_running" };
  if (
    (await checkCombatAccess(supabase, {
      userId: params.userId,
      campaignId: params.campaignId,
      combatId: params.combatId,
      participantId: params.acteurId,
    })) !== "ok"
  )
    return { ok: false, reason: "forbidden" };
  const lignes = await listCombatParticipants(supabase, combat.id);
  return jouer(supabase, { ...params, combat, lignes, sansContresort: false });
}

async function jouer(
  supabase: TypedClient,
  p: {
    campaignId: string;
    userId: string;
    acteurId: string;
    quoi: QuoiLancer;
    cibleIds: string[];
    locale: Locale;
    combat: CombatRow;
    lignes: CombatParticipantRow[];
    sansContresort: boolean;
    avant?: string[];
  },
): Promise<{ ok: true; faits: string[]; enAttente: boolean } | { ok: false; reason: RefusLancer }> {
  const acteur = p.lignes.find((l) => l.id === p.acteurId);
  if (!acteur) return { ok: false, reason: "not_found" };
  const cibles = [...new Set(p.cibleIds)].flatMap((id) => p.lignes.filter((l) => l.id === id));
  if (cibles.length === 0) return { ok: false, reason: "sans_cible" };
  const fiche = await ficheDe(supabase, acteur, p.campaignId, p.locale);
  if (!fiche) return { ok: false, reason: "action_inconnue" };
  const campagne = await getCampaignById(supabase, p.campaignId);
  if (!campagne) return { ok: false, reason: "not_found" };
  const pcs = new Set((await listCampaignCharacters(supabase, p.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
  const estPj = (l: CombatParticipantRow) => l.entity_id !== null && pcs.has(l.entity_id);
  const utilises = usagesDe(acteur);
  const faits: string[] = [...(p.avant ?? [])];

  // Les fiches du wiki des cibles qui ne sont pas des personnages, lues une fois (sauvegarde).
  const pnjDuWiki = cibles.filter((c) => c.source_kind === "entity" && c.entity_id && !estPj(c)).map((c) => c.entity_id!);
  const fichesDuWiki = new Map<string, ReturnType<typeof zStatblockBlockData.parse>>();
  if (pnjDuWiki.length > 0) {
    for (const b of await listBlocksByTypeForEntities(supabase, pnjDuWiki, "statblock")) {
      const lu = zStatblockBlockData.safeParse(b.data);
      if (lu.success) fichesDuWiki.set(b.entity_id, lu.data);
    }
  }
  const bonusDe = async (c: CombatParticipantRow, a: Ability): Promise<number> => {
    const duWiki = c.entity_id ? fichesDuWiki.get(c.entity_id) : undefined;
    if (duWiki) return duWiki.saving_throws?.[a] ?? abilityModifier(duWiki.abilities[a]);
    return (
      await targetSaveBonus(supabase, {
        target: c,
        isPc: estPj(c),
        ability: a,
        campaignId: p.campaignId,
        worldId: campagne.world_id,
        locale: p.locale,
      })
    ).bonus;
  };
  const defensesDe = async (ids: Iterable<string>, type: string | undefined): Promise<Record<string, TurnActor["defenses"]>> => {
    if (!type) return {};
    const out: Record<string, TurnActor["defenses"]> = {};
    for (const id of ids) {
      const c = p.lignes.find((l) => l.id === id);
      if (c)
        out[`participant:${id}`] = await targetDamageDefenses(supabase, {
          target: c,
          isPc: estPj(c),
          campaignId: p.campaignId,
          worldId: campagne.world_id,
          locale: p.locale,
        });
    }
    return out;
  };
  const appliquer = async (effects: ResolvedEffect[], note: string, defenses: Record<string, TurnActor["defenses"]>): Promise<string[]> => {
    if (effects.length === 0) return [];
    const { changes } = await applyResolvedEffects(supabase, {
      campaignId: p.campaignId,
      callerId: p.userId,
      actor: null,
      scene: null,
      spend: null,
      effects,
      note,
      fromEventId: null,
      combatId: p.combat.id,
      participants: p.lignes,
      gmJournal: true,
      defenses,
    });
    return changes;
  };

  if (p.quoi.kind === "sauvegarde") {
    const nom = p.quoi.nom;
    const action = fiche.actions.find((a) => a.name === nom);
    const cap = action ? npcSaveActionFromAction(action) : null;
    if (!cap) return { ok: false, reason: "action_inconnue" };
    // Une recharge (5–6) ou des usages par jour : décomptés ; sans mention, l'action se répète à volonté.
    const ressource = creatureResourcesFrom(fiche.actions).find((r) => r.key === abilityKey(cap.name));
    if (ressource && usagesRestants(utilises, ressource) <= 0) return { ok: false, reason: "plus_d_usage" };
    const avecBonus = await Promise.all(
      cibles.map(async (c) => ({
        id: c.id,
        sauvegardes: { [cap.ability]: await bonusDe(c, cap.ability) },
        avantage: sauvegardesAvecAvantage(etatsDe(c)),
      })),
    );
    const r = resoudreSauvegardePnj(cap, avecBonus, serverRng);
    const carac = ABILITY_LABELS[cap.ability];
    const type = cap.failDamage ? (DAMAGE_TYPE_LABELS_FR[cap.failDamage.type] ?? cap.failDamage.type) : "";
    faits.push(`${acteur.label} utilise ${abilityName(cap.name)}${cap.failDamage ? ` (dégâts : ${r.degatsLances} ${type})` : ""}.`);
    const effets: ResolvedEffect[] = [];
    for (const issue of r.issues) {
      const c = cibles.find((x) => x.id === issue.id)!;
      faits.push(
        `${c.label} ${issue.passed ? "réussit" : "rate"} sa sauvegarde de ${carac} (${issue.total} contre DD ${cap.dc})` +
          `${issue.degats > 0 ? ` : ${issue.degats} dégâts ${type}` : ""}${issue.etats.length > 0 ? `${issue.degats > 0 ? " et" : " :"} ${issue.etats.map(etatFr).join(", ")}` : ""}.`,
      );
      if (issue.degats > 0)
        effets.push({
          action: "deal_damage",
          who: `participant:${c.id}`,
          amount: issue.degats,
          ...(cap.failDamage ? { damage_type: cap.failDamage.type } : {}),
        });
      for (const e of issue.etats)
        effets.push({
          action: "apply_condition",
          who: `participant:${c.id}`,
          key: e,
        });
    }
    faits.push(
      ...(await appliquer(
        effets,
        abilityName(cap.name),
        await defensesDe(
          r.issues.filter((i) => i.degats > 0).map((i) => i.id),
          cap.failDamage?.type,
        ),
      )),
    );
    if (ressource)
      await patchCombatParticipant(supabase, {
        participantId: acteur.id,
        patch: { resourcesUsed: depenserUsage(utilises, ressource.key) },
        actorUserId: p.userId,
        note: faits.join(" "),
      });
    else
      await journalCombatEvent(supabase, p.combat, {
        target: "participant",
        targetId: acteur.id,
        before: acteur,
        after: acteur,
        note: faits.join(" "),
        actorUserId: p.userId,
        actor: "gm",
      });
    return { ok: true, faits, enAttente: false };
  }

  // Un sort de son incantation.
  const cle = p.quoi.cle;
  const incantation = incantationDuPnj(fiche.actions);
  const sort = incantation?.sorts.find((s) => s.key === cle);
  if (!incantation || !sort) return { ok: false, reason: "action_inconnue" };
  const deja = utilises[`spell:${sort.key}`] ?? 0;
  if (sort.usages !== null && deja >= sort.usages) return { ok: false, reason: "plus_d_usage" };
  const mecanique = (
    await chargerSortsDesPnj(supabase, {
      campaignId: p.campaignId,
      incantations: [{ ...incantation, sorts: [sort] }],
      locale: p.locale,
    })
  ).get(sort.key);
  const usageApres = sort.usages !== null ? { ...utilises, [`spell:${sort.key}`]: deja + 1 } : null;
  const nomDuSort = mecanique?.nom ?? sort.nom;
  const niveau = sort.niveauLance ?? mecanique?.niveau ?? 0;

  // V4-109 : un personnage ennemi qui a Contresort à portée ; le sort attend sa réponse, rien n'est dépensé.
  const composantes = (mecanique?.composantes ?? []).filter((c) => !(c === "M" && incantation.sansMateriel));
  if (!p.sansContresort && mecanique && niveau >= 1 && composantes.length > 0) {
    const stamp = turnStamp(p.combat.round, p.combat.turn_index);
    const ici = position(acteur);
    const contreurs: { ligne: CombatParticipantRow; label: string }[] = [];
    for (const l of p.lignes.filter((x) => estPj(x) && x.is_ally !== acteur.is_ally && (x.hp_current ?? 0) > 0)) {
      const ctx = await resolveCharacterActionContext(supabase, l.entity_id!, p.campaignId, p.locale);
      if (!ctx) continue;
      const la = position(l);
      const offres = await reactionsDuPj(supabase, {
        ctx,
        campaignId: p.campaignId,
        combat: p.combat,
        ligne: l,
        evenement: {
          event: "spell_cast",
          relation: "enemy",
          distanceM: ici && la ? distance(ici, la) : null,
        },
      });
      const contre = offres.find((o) => (o.activation.event_operations ?? []).some((op) => op.op === "cancel"));
      if (contre) contreurs.push({ ligne: l, label: contre.label });
    }
    if (contreurs.length > 0) {
      for (const c of contreurs) {
        await updateCombatParticipant(supabase, c.ligne.id, {
          turnUsage: poserOffreDeReaction(turnUsageOf(c.ligne.turn_usage), { regle: CONTRESORT, sourceId: acteur.id }, stamp) as unknown as Json,
        });
      }
      const usageLanceur = turnUsageOf(acteur.turn_usage);
      const attente = JSON.stringify({
        stamp,
        quoi: p.quoi,
        cibleIds: cibles.map((c) => c.id),
      });
      await updateCombatParticipant(supabase, acteur.id, {
        turnUsage: {
          ...usageLanceur,
          once: { ...usageLanceur.once, [SORT_DE_MONSTRE_EN_ATTENTE]: attente },
        } as unknown as Json,
      });
      faits.push(`${acteur.label} commence à lancer ${nomDuSort} : ${contreurs.map((c) => `${c.ligne.label} (${c.label})`).join(", ")} peut le contrer. Le sort attend la réponse.`);
      await journalCombatEvent(supabase, p.combat, {
        target: "participant",
        targetId: acteur.id,
        before: acteur,
        after: acteur,
        note: faits.join(" "),
        actorUserId: p.userId,
        actor: "gm",
      });
      return { ok: true, faits, enAttente: true };
    }
  }

  const jouable =
    mecanique && ((mecanique.genre === "save" && mecanique.sauvegarde !== null && incantation.dd !== null) || (mecanique.genre === "attack" && incantation.bonusAttaque !== null) || mecanique.genre === "damage");
  if (!mecanique || !jouable) {
    // Un sort que le moteur ne sait pas jouer (un charme, une téléportation) : l'usage part, le MJ en dit l'effet.
    faits.push(`${acteur.label} lance ${nomDuSort} sur ${cibles.map((c) => c.label).join(", ")}. Le moteur ne sait pas jouer ce sort : à toi d'en dire l'effet.`);
    const patch = {
      ...(usageApres ? { resourcesUsed: usageApres } : {}),
      ...(mecanique?.concentration ? { concentration: { label: nomDuSort } } : {}),
    };
    if (Object.keys(patch).length > 0)
      await patchCombatParticipant(supabase, {
        participantId: acteur.id,
        patch,
        actorUserId: p.userId,
        note: faits.join(" "),
      });
    else
      await journalCombatEvent(supabase, p.combat, {
        target: "participant",
        targetId: acteur.id,
        before: acteur,
        after: acteur,
        note: faits.join(" "),
        actorUserId: p.userId,
        actor: "gm",
      });
    return { ok: true, faits, enAttente: false };
  }

  const ciblesDuSort: CibleDeSort[] = [];
  for (const c of cibles) {
    const caracteristique = mecanique.sauvegarde?.caracteristique;
    const bonus = caracteristique ? await bonusDe(c, caracteristique) : 0;
    const profil = profilDEtats({
      conditions: etatsDe(c).map((key) => ({
        key: cleDEtat(key),
        sourceId: null,
      })),
    });
    const esquive = sauvegardesAvecAvantage(etatsDe(c));
    ciblesDuSort.push({
      id: c.id,
      label: c.label,
      ac: c.ac,
      bonusSauvegarde: () => bonus,
      selonEtats: (a) => sauvegardeSelonEtats(profil, a) ?? (esquive.includes(a) ? "advantage" : null),
    });
  }
  const lance = resoudreSortDePnj({
    lanceur: acteur.label,
    cibles: ciblesDuSort,
    incantation,
    mecanique,
    niveauLance: sort.niveauLance,
    // À la table, le MJ voit le nom du sort ; le journal le dit.
    nomVu: nomDuSort,
    modIncantation: abilityModifier(fiche.abilities[incantation.caracteristique]),
  });
  faits.push(...lance.faits);
  if (mecanique.impose) faits.push(`${nomDuSort} impose aussi un état : pose-le sur les cibles qui ont raté.`);
  const effets: ResolvedEffect[] = [...lance.degats].map(([id, montant]) => ({
    action: "deal_damage" as const,
    who: `participant:${id}`,
    amount: montant,
    ...(mecanique.typeDegats ? { damage_type: mecanique.typeDegats.toLowerCase() } : {}),
  }));
  faits.push(...(await appliquer(effets, nomDuSort, await defensesDe(lance.degats.keys(), mecanique.typeDegats))));
  const patch = {
    ...(usageApres ? { resourcesUsed: usageApres } : {}),
    ...(mecanique.concentration ? { concentration: { label: nomDuSort } } : {}),
  };
  if (Object.keys(patch).length > 0)
    await patchCombatParticipant(supabase, {
      participantId: acteur.id,
      patch,
      actorUserId: p.userId,
      note: faits.join(" "),
    });
  else
    await journalCombatEvent(supabase, p.combat, {
      target: "participant",
      targetId: acteur.id,
      before: acteur,
      after: acteur,
      note: faits.join(" "),
      actorUserId: p.userId,
      actor: "gm",
    });
  return { ok: true, faits, enAttente: false };
}

/** Un sort de monstre attend-il sur cette ligne (une offre de Contresort venue d'elle est donc celle d'un personnage) ? */
export function sortDeMonstreEnAttente(ligne: CombatParticipantRow): boolean {
  return usageDe(ligne).once[SORT_DE_MONSTRE_EN_ATTENTE] !== undefined;
}

/**
 * V4-127 — la réponse à l'offre de Contresort d'un personnage, sur le sort suspendu d'un monstre (le MJ
 * répond pour la table). Toutes les offres sur ce sort et le sort suspendu sont retirés. « Contrer » : la
 * réaction et l'emplacement du personnage, la sauvegarde de Constitution du monstre contre son DD de sorts
 * (d20 du serveur) ; un échec dissipe le sort, et son usage n'est pas dépensé (règles 2024 : l'emplacement
 * d'un sort contré ne l'est pas). Sinon, ou sur une réussite, le sort part, rejoué sans se suspendre.
 */
export async function repondreContresortDuPj(
  supabase: TypedClient,
  p: {
    campaignId: string;
    combat: CombatRow;
    lignes: CombatParticipantRow[];
    reacteur: CombatParticipantRow;
    lanceur: CombatParticipantRow;
    userId: string;
    contrer: boolean;
    locale: Locale;
  },
): Promise<{ ok: true; faits: string[] } | { ok: false; reason: "plus_en_attente" }> {
  const stamp = turnStamp(p.combat.round, p.combat.turn_index);
  const usageLanceur = usageDe(p.lanceur);
  let lu: z.infer<typeof zEnAttente> | null = null;
  try {
    const essai = zEnAttente.safeParse(JSON.parse(usageLanceur.once[SORT_DE_MONSTRE_EN_ATTENTE] ?? "null"));
    lu = essai.success ? essai.data : null;
  } catch (e) {
    console.error("Sort de monstre suspendu illisible", e);
  }
  const offre = { regle: CONTRESORT, sourceId: p.lanceur.id };
  for (const l of p.lignes) {
    if (l.id === p.lanceur.id || l.id === p.reacteur.id) continue;
    const u = usageDe(l);
    if (offresDeReaction(u.once, stamp).some((o) => o.regle === CONTRESORT && o.sourceId === p.lanceur.id)) {
      await updateCombatParticipant(supabase, l.id, {
        turnUsage: retirerOffreDeReaction(u, offre) as unknown as Json,
      });
    }
  }
  await updateCombatParticipant(supabase, p.reacteur.id, {
    turnUsage: retirerOffreDeReaction(usageDe(p.reacteur), offre) as unknown as Json,
  });
  const { [SORT_DE_MONSTRE_EN_ATTENTE]: _retire, ...reste } = usageLanceur.once;
  void _retire;
  await updateCombatParticipant(supabase, p.lanceur.id, {
    turnUsage: { ...usageLanceur, once: reste } as unknown as Json,
  });
  if (!lu || lu.stamp !== stamp) return { ok: false, reason: "plus_en_attente" };

  // Les lignes relues : les comptes de tour viennent de changer.
  const lignes = await listCombatParticipants(supabase, p.combat.id);
  const faits: string[] = [];
  if (p.contrer && p.reacteur.entity_id) {
    const ctx = await resolveCharacterActionContext(supabase, p.reacteur.entity_id, p.campaignId, p.locale);
    const fiche = await ficheDe(supabase, p.lanceur, p.campaignId, p.locale);
    const offres = ctx
      ? await reactionsDuPj(supabase, {
          ctx,
          campaignId: p.campaignId,
          combat: p.combat,
          ligne: lignes.find((l) => l.id === p.reacteur.id) ?? p.reacteur,
          evenement: {
            event: "spell_cast",
            relation: "enemy",
            distanceM: null,
          },
        })
      : [];
    const contre = offres.find((o) => (o.activation.event_operations ?? []).some((op) => op.op === "cancel"));
    if (ctx && contre) {
      await depenserReaction(supabase, lignes.find((l) => l.id === p.reacteur.id) ?? p.reacteur, p.combat, p.userId);
      const nomDuSort = lu.quoi.kind === "sort" ? lu.quoi.cle : lu.quoi.nom;
      const issue = await contrerLeSortDUnPnj(supabase, {
        ctx,
        campaignId: p.campaignId,
        callerId: p.userId,
        regle: contre.regle,
        label: contre.label,
        pnj: p.lanceur,
        sortNom: `Le sort de ${p.lanceur.label} (${nomDuSort})`,
        ...(fiche ? { bonusDuPnj: fiche.sauvegarde } : {}),
      });
      faits.push(...issue.faits);
      if (issue.annule) {
        await journalCombatEvent(supabase, p.combat, {
          target: "participant",
          targetId: p.lanceur.id,
          before: p.lanceur,
          after: p.lanceur,
          note: faits.join(" "),
          actorUserId: p.userId,
          actor: "gm",
        });
        return { ok: true, faits };
      }
    } else {
      faits.push(`${p.reacteur.label} ne peut plus contrer : le sort part.`);
    }
  } else {
    faits.push(`${p.reacteur.label} laisse ${p.lanceur.label} lancer son sort.`);
  }
  const relues = await listCombatParticipants(supabase, p.combat.id);
  const r = await jouer(supabase, {
    campaignId: p.campaignId,
    userId: p.userId,
    acteurId: p.lanceur.id,
    quoi: lu.quoi,
    cibleIds: lu.cibleIds,
    locale: p.locale,
    combat: p.combat,
    lignes: relues,
    sansContresort: true,
    avant: faits,
  });
  if (!r.ok)
    return {
      ok: true,
      faits: [...faits, `Le sort de ${p.lanceur.label} ne part pas (${r.reason}).`],
    };
  return { ok: true, faits: r.faits };
}
