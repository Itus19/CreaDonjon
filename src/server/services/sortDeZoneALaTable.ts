import "server-only";
import { definitionsDEtatsDeLaCampagne } from "@/src/server/services/definitionsDEtats";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

import { sauvegardesAvecAvantage } from "@/src/core/rules/actionsCommunes";
import { avecDesavantage, protegesPrudent, type MetamagieId } from "@/src/core/rules/ensorceleur";
import { ABILITY_LABELS } from "@/src/core/rules/abilities";
import { zSaveRequestEffect, type SaveRequestEffect, type TenueDEtat } from "@/src/core/rules/saveRequest";
import { tenueDe } from "@/src/server/services/tenirEtatsALaTable";
import { damageAfterSave } from "@/src/core/rules/targeting";
import { profilDEtats, sauvegardeSelonEtats } from "@/src/core/rules/etats";
import { degatsSortMineurAppuye, protegesFaconneur } from "@/src/core/rules/magicien";
import { issueAvecSituation } from "@/src/core/rules/situation";
import type { ResolvedEffect, TriggerActorState } from "@/src/core/rules/triggers";
import type { Ability } from "@/src/core/rules/abilities";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { castSpell, type CastSpellOutcome, type MetamagicRefusal } from "@/src/server/services/characterActions";
import { targetSaveBonus } from "@/src/server/services/participantSave";
import { decompterResistancesLegendaires } from "@/src/server/services/resistanceLegendaire";
import { ecrireUsages, ecrireUsagesSignes } from "@/src/server/services/ecrireUsages";
import { serverRng } from "@/src/server/services/rng";
import type { Locale } from "@/src/i18n/request";
import type { AnnonceDeDeplacement } from "@/src/core/rules/annonceDeDeplacement";
import { annonceDePoussee } from "@/src/server/services/annonceDePoussee";
import { lancerUnDeDeBonus } from "@/src/core/dice/roll";
import { retenirLaReserve, type ReserveARepartir } from "@/src/server/services/jetonDeReserve";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-144 (esquisse A) — le sort à sauvegarde d'un PJ lancé à la table sur
 * plusieurs cibles cochées (Boule de feu, Onde de choc).
 *
 * Les dégâts se lancent une seule fois (`castSpell` → `runEffectList`,
 * V4-120). Comme pour le sort d'un monstre (V4-127), chaque créature qui n'est
 * pas un personnage fait sa sauvegarde aussitôt, lancée par le serveur avec
 * l'exécuteur unique. Chaque PJ coché reçoit sa demande de sauvegarde, comme
 * à une cible seule (ADR 0044) : les dégâts figés sont ceux de tout le monde.
 * Une seule cible garde le chemin d'avant. L'état imposé est tenu par l'effet
 * qui dure que l'exécuteur construit (concentration, sauvegarde répétée) :
 * posé sur un monstre qui rate, joint à la demande d'un PJ.
 *
 * Le Façonneur de sorts et le Sort prudent protègent des cibles cochées
 * (`proteges`) : elles réussissent d'office, sans dégâts ni demande.
 */
export async function jouerSortDeZoneALaTable(
  supabase: TypedClient,
  p: {
    castBase: Omit<Parameters<typeof castSpell>[1], "critical" | "jeu">;
    campaignId: string;
    worldId: string;
    locale: Locale;
    casterEntityId: string;
    dc: number;
    ability: Ability;
    /** Les états qu'impose le sort (pour les règles de sauvegarde « contre un sort qui charme »). */
    imposes: readonly string[];
    cibles: readonly CombatParticipantRow[];
    /** V3.1-207 / V3.1-191 : l'issue qu'une aptitude du lanceur impose à une cible (Mante de majesté, Embuscade magique), par ligne. */
    issuesImposees?: ReadonlyMap<string, "fail" | "disadvantage">;
    pcEntityIds: ReadonlySet<string>;
    /** V4-129 (Sort mineur appuyé) : la moitié d'un sort mineur, même sur une réussite. */
    appuye: boolean;
    niveauDuSort: number;
    /** Ce que vaut une sauvegarde réussie (« moitié », « aucun »), pour la demande faite à un PJ. */
    effectOnSuccess?: string;
    spellName: string;
    /**
     * Les cibles cochées que le lanceur protège (identifiants de lignes) : le Façonneur de sorts d'abord
     * (évocation, 1 + niveau du sort), puis le Sort prudent s'il est payé (modificateur de Charisme).
     * Une protégée réussit d'office et ne subit rien.
     */
    proteges?: { ids: readonly string[]; faconneur: { actif: boolean; ecole: string | undefined }; modCharisme: number };
    /**
     * V4-147 (esquisse A) : le recul d'un échec (Vague tonnante), avec toutes les lignes du combat (obstacles, source).
     * Rien ne bouge d'office : une cible qui rate est annoncée ; la demande d'un PJ porte le recul figé.
     */
    recul?: { push: NonNullable<SaveRequestEffect["push"]>; combatId: string; lignes: readonly CombatParticipantRow[] };
    /** V4-115 (F3) : le MJ lance ; il décompte les Résistances légendaires des monstres (leur ligne est à lui). */
    peutEcrireLesMonstres?: boolean;
    /** V4-197 (Esquive cavalière) : par ligne, les caractéristiques d'Esquive totale reçues d'une aura de PJ. */
    esquives?: ReadonlyMap<string, readonly string[]>;
    /** V4-247 (Cercle de pouvoir) : les lignes qu'une réussite pour moitié n'atteint pas. */
    sansDegats?: ReadonlySet<string>;
  }
): Promise<
  | { ok: true; cast: CastSpellOutcome; faits: string[]; effects: ResolvedEffect[]; demandes: DemandeDeZone[]; /** Les effets qui durent des cibles qui ont raté, à poser après les dégâts. */ tenues: { participantId: string; tenue: TenueDEtat }[]; /** V4-147 */ annonces: AnnonceDeDeplacement[]; /** V4-118 (H4) : la réserve de dégâts à répartir avant « Infliger » ; ses dégâts ne sont pas dans `effects`. */ reserve?: ReserveARepartir }
  | { ok: false; error: Exclude<Awaited<ReturnType<typeof castSpell>>, CastSpellOutcome>["error"]; refus?: MetamagicRefusal["refus"] }
> {
  const faits: string[] = [];
  const cochees = new Set(p.cibles.map((c) => c.id));
  const voulues = [...new Set(p.proteges?.ids ?? [])].filter((id) => cochees.has(id));
  const faconnees = new Set(p.proteges ? protegesFaconneur({ actif: p.proteges.faconneur.actif, ecole: p.proteges.faconneur.ecole, niveauDuSort: p.niveauDuSort, choisies: voulues }) : []);
  const prudentsVoulus = p.proteges ? protegesPrudent(voulues.filter((id) => !faconnees.has(id)), p.proteges.modCharisme) : [];
  /** Les protégées, une fois connue la Métamagie payée. */
  let protegees = new Set<string>(faconnees);
  const estPj = (c: CombatParticipantRow) => c.entity_id !== null && p.pcEntityIds.has(c.entity_id);
  const pjs = p.cibles.filter(estPj);
  const lues: { id: string; label: string; bonus: number; selonEtats: "fail" | "advantage" | "disadvantage" | null; legendaire?: number; esquive?: { conditions: string[]; evasion: readonly string[] }; sansDegats?: true }[] = [];
  for (const c of p.cibles) {
    if (estPj(c)) continue;
    const lu = await lireSauvegarde(supabase, { cible: c, estPj: false, ability: p.ability, imposes: p.imposes, campaignId: p.campaignId, worldId: p.worldId, locale: p.locale });
    faits.push(...lu.faits);
    const esquive = p.esquives?.get(c.id);
    lues.push({
      id: `participant:${c.id}`,
      label: c.label,
      bonus: lu.bonus,
      selonEtats: avecLImposee(lu.selonEtats, p.issuesImposees?.get(c.id)),
      ...(lu.legendaire !== undefined ? { legendaire: lu.legendaire } : {}),
      ...(esquive && esquive.length > 0 ? { esquive: { conditions: Array.isArray(c.conditions) ? c.conditions.filter((x): x is string => typeof x === "string") : [], evasion: esquive } } : {}),
      ...(p.sansDegats?.has(c.id) ? { sansDegats: true as const } : {}),
    });
  }

  // V4-134 (Sort intensifié) : la première cible cochée fait son jet avec le désavantage, si l'option est payée.
  let intensifiee: string | null = null;
  const ciblesDuJeu = (payee: readonly MetamagieId[]) => {
    protegees = new Set([...faconnees, ...(payee.includes("careful") ? prudentsVoulus : [])]);
    const premiereJouee = p.cibles.find((c) => !protegees.has(c.id))?.id ?? null;
    intensifiee = payee.includes("heightened") && premiereJouee ? `participant:${premiereJouee}` : null;
    const jouees = lues.filter((l) => !protegees.has(l.id.slice("participant:".length))).map((l) => {
      const issue = l.id === intensifiee ? avecDesavantage(l.selonEtats) : l.selonEtats;
      const etat: TriggerActorState = {
        conditions: l.esquive?.conditions ?? [],
        features: [],
        ...(l.esquive ? { evasion: l.esquive.evasion } : {}),
        ...(l.sansDegats ? { reussiteSansDegats: true } : {}),
        numbers: { [`save.${p.ability}`]: l.bonus },
        ...(issue && issue !== "normal" ? { saveOutcomes: { [p.ability]: issue } } : {}),
        ...(l.legendaire !== undefined ? { legendaryResistance: l.legendaire } : {}),
      };
      return { id: l.id, etat };
    });
    // Les PJ : l'exécuteur joue pour eux un échec, sans dé, seulement pour figer l'effet qui dure de leur demande.
    const gabarits = pjs.filter((c) => !protegees.has(c.id)).map((c) => ({ id: `participant:${c.id}`, etat: { conditions: [], features: [], numbers: {}, saveOutcomes: { [p.ability]: "fail" as const } } satisfies TriggerActorState }));
    return [...jouees, ...gabarits];
  };
  const cast = await castSpell(supabase, { ...p.castBase, critical: false, jeu: { casterId: p.casterEntityId, saveDc: p.dc, cibles: ciblesDuJeu } });
  if ("error" in cast) return { ok: false, error: cast.error, ...("refus" in cast ? { refus: cast.refus } : {}) };

  const resolus = cast.jeu?.effects ?? [];
  // V4-118 (H4, esquisse A) : une réserve de dégâts sur des créatures seulement attend les parts choisies ; avec un PJ
  // pris dans la zone, sa demande de sauvegarde fige sa part par défaut, et la répartition par défaut s'applique.
  const reserveLancee = cast.jeu?.reserve;
  // Avec un PJ pris dans la zone, sa demande de sauvegarde attend aussi « Infliger », qui l'ouvre avec sa part.
  const combatDuSort = p.cibles[0]?.combat_id ?? null;
  const retenir =
    reserveLancee !== undefined &&
    combatDuSort !== null &&
    Object.keys(reserveLancee.parts).length >= 2 &&
    Object.keys(reserveLancee.parts).every((cle) => p.cibles.some((c) => `participant:${c.id}` === cle));
  // V4-115 (F3) : les Résistances légendaires employées ; au nom d'une joueuse, par l'écriture signée du moteur.
  faits.push(
    ...(await decompterResistancesLegendaires(supabase, {
      resolus,
      ecrire: p.peutEcrireLesMonstres === true ? ecrireUsages(supabase, p.castBase.actorUserId) : ecrireUsagesSignes(supabase, p.campaignId),
      peutEcrire: true,
      note: p.spellName,
      lignes: p.cibles,
    })),
  );
  const annonces: AnnonceDeDeplacement[] = [];
  const annoncerLeRecul = (participantId: string) => {
    if (!p.recul) return;
    const r = p.recul;
    const a = annonceDePoussee({ combatId: r.combatId, lignes: r.lignes, cibleId: participantId, sourceId: r.push.source_id ?? null, ...(r.push.source_label ? { sourceLabel: r.push.source_label } : {}), metres: r.push.metres, direction: r.push.direction, cause: r.push.cause });
    if (a) annonces.push(a);
  };
  const poses = cast.jeu?.applied ?? [];
  const effects: ResolvedEffect[] = [];
  const tenues: { participantId: string; tenue: TenueDEtat }[] = [];
  const tenueDuPj = (c: CombatParticipantRow): TenueDEtat | undefined => {
    const a = poses.find((x) => x.bearer === `participant:${c.id}`);
    return a ? tenueDe(a, p.castBase.spellKey) : undefined;
  };
  const nomsProteges = (ids: readonly string[]) => p.cibles.filter((c) => ids.includes(c.id)).map((c) => c.label).join(", ");
  if (faconnees.size > 0) faits.push(`Façonneur de sorts : ${nomsProteges([...faconnees])} épargné·e·s (sauvegarde réussie d'office, aucun dégât).`);
  const prudents = prudentsVoulus.filter((id) => protegees.has(id));
  if (prudents.length > 0) faits.push(`Sort prudent : ${nomsProteges(prudents)} réussi${prudents.length > 1 ? "ssent" : "t"} d'office la sauvegarde, sans dégâts.`);
  for (const l of lues) {
    if (protegees.has(l.id.slice("participant:".length))) continue;
    const jet = resolus.find((e): e is Extract<ResolvedEffect, { action: "saving_throw" }> => e.action === "saving_throw" && e.who === l.id);
    if (!jet) {
      // L'exécuteur n'a pas pu jouer cette cible (fiche du sort illisible) : on le dit, on n'invente rien.
      faits.push(`${l.label} : sauvegarde non jouée par le moteur, la table tranche.`);
      continue;
    }
    if (l.id === intensifiee) faits.push(`Sort intensifié : ${l.label} fait sa sauvegarde avec le désavantage.`);
    const degats = resolus.filter((e): e is Extract<ResolvedEffect, { action: "deal_damage" }> => e.action === "deal_damage" && e.who === l.id && e.amount > 0 && !(retenir && e.pool));
    const plein = degats.reduce((n, e) => n + e.amount, 0);
    const appuyee = jet.passed && cast.damage && plein === 0 ? degatsSortMineurAppuye({ actif: p.appuye, niveauDuSort: p.niveauDuSort, degats: cast.damage.total }) : null;
    if (appuyee !== null && appuyee > 0) {
      effects.push({ action: "deal_damage", who: l.id, amount: appuyee, ...(cast.metamagie?.damageType ? { damage_type: cast.metamagie.damageType } : {}) });
      faits.push(`Sort mineur appuyé : ${l.label} subit quand même la moitié des dégâts.`);
    } else effects.push(...degats);
    const total = appuyee ?? plein;
    // ADR 0118 §5 : ni le dé ni le total de la cible au journal des joueurs — l'issue et les dégâts suffisent.
    faits.push(`${l.label} : sauvegarde ${jet.automatic ? "ratée d'office" : jet.passed ? "réussie" : "ratée"}` + (retenir ? ", sa part de la réserve à répartir." : cast.damage ? (total > 0 ? `, ${total} dégâts.` : ", aucun dégât.") : "."));
    // Les états de la branche ratée : posés directement, ou portés par un effet qui dure du sort (posés ici comme à une cible seule).
    const etats = new Set([...resolus.flatMap((e) => (e.action === "apply_condition" && e.who === l.id ? [e.key] : [])), ...poses.filter((a) => a.bearer === l.id).flatMap((a) => a.conditions)]);
    for (const key of etats) effects.push({ action: "apply_condition", who: l.id, key });
    if (!jet.passed) for (const a of poses.filter((x) => x.bearer === l.id)) tenues.push({ participantId: l.id.slice("participant:".length), tenue: tenueDe(a, p.castBase.spellKey) });
    if (!jet.passed) annoncerLeRecul(l.id.slice("participant:".length));
  }

  // Les PJ cochés : la demande de sauvegarde, dégâts figés (ADR 0044) ; leurs états peuvent la faire rater d'office.
  const demandes: DemandeDeZone[] = [];
  /** V4-118 (H4) : les demandes des PJ qui attendent la réserve répartie. */
  const enAttente: DemandeDeZone[] = [];
  const lances = cast.damage?.total ?? 0;
  /** V4-118 (H4) : la part par défaut d'un PJ dans une réserve de dégâts ; sans réserve, les dégâts lancés. */
  const lancesPour = (c: CombatParticipantRow) => (reserveLancee ? (reserveLancee.parts[`participant:${c.id}`] ?? 0) : lances);
  const libelle = `${p.spellName} · JS ${ABILITY_LABELS[p.ability]} DD ${p.dc}`;
  const effetPour = (degats: number) =>
    zSaveRequestEffect.parse({
      on_fail: { damage: degats, conditions: [...p.imposes] },
      on_success: { damage: damageAfterSave(degats, true, p.effectOnSuccess) || (degatsSortMineurAppuye({ actif: p.appuye, niveauDuSort: p.niveauDuSort, degats }) ?? 0), conditions: [] },
      source: { spell: true, ...(p.imposes.length > 0 ? { conditions: [...p.imposes] } : {}) },
      ...(p.recul ? { push: p.recul.push } : {}),
    });
  for (const c of pjs) {
    if (protegees.has(c.id)) continue;
    const parEtats = avecLImposee(sauvegardeSelonEtats(profilDEtats({ conditions: etatsDe(c).map((key) => ({ key, sourceId: null })), definitions: await definitionsDEtatsDeLaCampagne(supabase, p.campaignId) }), p.ability), p.issuesImposees?.get(c.id));
    const intensifie = intensifiee === `participant:${c.id}`;
    const issue = intensifie ? avecDesavantage(parEtats) : parEtats;
    const sesDegats = lancesPour(c);
    if (issue === "fail") {
      faits.push(`${c.label} : sauvegarde ratée d'office` + (retenir ? ", sa part de la réserve à répartir." : cast.damage ? `, ${sesDegats} dégâts.` : "."));
      if (sesDegats > 0 && !retenir) effects.push({ action: "deal_damage", who: `participant:${c.id}`, amount: sesDegats });
      for (const key of p.imposes) effects.push({ action: "apply_condition", who: `participant:${c.id}`, key });
      const tenue = tenueDuPj(c);
      if (tenue) tenues.push({ participantId: c.id, tenue });
      annoncerLeRecul(c.id);
      continue;
    }
    if (intensifie) faits.push(`Sort intensifié : ${c.label} fait sa sauvegarde avec le désavantage.`);
    const desavantage = issue === "disadvantage";
    const tenue = tenueDuPj(c);
    const demande = { cible: c, label: desavantage ? `${libelle} · désavantage` : libelle, ability: p.ability, dc: p.dc, effect: { ...effetPour(sesDegats), ...(desavantage ? { roll_mode: "disadvantage" as const } : {}), ...(tenue ? { hold: tenue } : {}) } };
    // V4-118 (H4) : une réserve à répartir — la demande part à « Infliger », ses dégâts pris sur la part choisie.
    if (retenir) enAttente.push(demande);
    else demandes.push(demande);
  }
  if (demandes.length > 0) faits.push(`Sauvegarde ${p.ability.toUpperCase()} DD ${p.dc} demandée à ${demandes.map((d) => d.cible.label).join(", ")}.`);
  if (enAttente.length > 0) faits.push(`Sauvegarde ${p.ability.toUpperCase()} DD ${p.dc} demandée à ${enAttente.map((d) => d.cible.label).join(", ")} une fois la réserve répartie.`);
  // V4-118 (H4, esquisse A) : la réserve retenue, signée avec l'issue de chaque créature et les demandes des PJ en attente.
  const enAttenteIds = new Set(enAttente.map((d) => d.cible.id));
  const retenue = retenir
    ? retenirLaReserve({
        reserve: reserveLancee,
        effects: resolus,
        solo: false,
        combatId: combatDuSort,
        entityId: p.casterEntityId,
        label: p.spellName,
        participants: p.cibles,
        sauvegardes: Object.fromEntries(resolus.flatMap((e) => (e.action === "saving_throw" && e.who.startsWith("participant:") && !enAttenteIds.has(e.who.slice("participant:".length)) ? [[e.who.slice("participant:".length), e.passed]] : []))),
        ...(p.effectOnSuccess ? { onSuccess: p.effectOnSuccess } : {}),
        demandes: enAttente.map((d) => ({ participantId: d.cible.id, label: d.label, ability: d.ability, dc: d.dc, effect: d.effect })),
      })
    : null;
  // La retenue n'a pas pu se faire (une cible hors du combat) : les demandes partent comme d'habitude, sur la part par défaut.
  if (retenir && !retenue?.aRepartir) demandes.push(...enAttente);
  const aRepartir = retenue?.aRepartir ?? null;
  return { ok: true, cast, faits, effects, demandes, tenues, annonces, ...(aRepartir ? { reserve: aRepartir } : {}) };
}

/** Une demande de sauvegarde à ouvrir pour un PJ pris dans la zone (après le journal du jet, qui en est l'origine). */
export interface DemandeDeZone {
  cible: CombatParticipantRow;
  label: string;
  ability: Ability;
  dc: number;
  effect: SaveRequestEffect;
}

function etatsDe(c: CombatParticipantRow): string[] {
  return Array.isArray(c.conditions) ? c.conditions.filter((x): x is string => typeof x === "string") : [];
}

/**
 * La sauvegarde d'une cible contre le sort d'un PJ, pour l'exécuteur : son bonus (dés de Bénédiction lancés par
 * le serveur, règle 8), et ce qu'y font ses états (Paralysé : Dex ratée d'office ; Esquive : avantage en Dex)
 * et ses règles contre un sort (Résistance à la magie, V4-106).
 */
export async function lireSauvegarde(
  supabase: TypedClient,
  p: { cible: CombatParticipantRow; estPj: boolean; ability: Ability; imposes: readonly string[]; campaignId: string; worldId: string; locale: Locale }
): Promise<{ bonus: number; selonEtats: "fail" | "advantage" | "disadvantage" | null; faits: string[]; /** V4-115 (F3) */ legendaire?: number }> {
  const c = p.cible;
  const etats = etatsDe(c);
  const faits: string[] = [];
  const lu = await targetSaveBonus(supabase, { target: c, isPc: p.estPj, ability: p.ability, campaignId: p.campaignId, worldId: p.worldId, locale: p.locale, source: { sort: true, etats: [...p.imposes] } });
  let ajout = 0;
  for (const d of lu.dice) {
    const somme = lancerUnDeDeBonus(d, serverRng).total;
    ajout += somme;
    faits.push(somme < 0 ? `${c.label} retire ${-somme} de sa sauvegarde (${d.label}).` : `${c.label} ajoute ${somme} à sa sauvegarde (${d.label}).`);
  }
  if (lu.hint) faits.push(lu.hint);
  const profil = profilDEtats({ conditions: etats.map((key) => ({ key, sourceId: null })), definitions: await definitionsDEtatsDeLaCampagne(supabase, p.campaignId) });
  const parEtats = sauvegardeSelonEtats(profil, p.ability) ?? (sauvegardesAvecAvantage(etats).includes(p.ability) ? "advantage" : null);
  return { bonus: lu.bonus + lu.situation.bonus + ajout, selonEtats: issueAvecSituation(parEtats, lu.situation.avantage), faits, ...(lu.legendaire !== undefined ? { legendaire: lu.legendaire } : {}) };
}

/** L'issue imposée par le lanceur s'ajoute à celle des états : l'échec l'emporte, un désavantage annule un avantage. */
function avecLImposee(issue: "fail" | "advantage" | "disadvantage" | null, imposee: "fail" | "disadvantage" | undefined): "fail" | "advantage" | "disadvantage" | null {
  if (!imposee) return issue;
  if (imposee === "fail" || issue === "fail") return "fail";
  return issue === "advantage" ? null : "disadvantage";
}
