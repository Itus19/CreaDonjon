import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

import { sauvegardesAvecAvantage } from "@/src/core/rules/actionsCommunes";
import { avecDesavantage, type MetamagieId } from "@/src/core/rules/ensorceleur";
import { ABILITY_LABELS } from "@/src/core/rules/abilities";
import { zSaveRequestEffect, type SaveRequestEffect } from "@/src/core/rules/saveRequest";
import { damageAfterSave } from "@/src/core/rules/targeting";
import { profilDEtats, sauvegardeSelonEtats } from "@/src/core/rules/etats";
import { degatsSortMineurAppuye } from "@/src/core/rules/magicien";
import { issueAvecSituation } from "@/src/core/rules/situation";
import type { ResolvedEffect, TriggerActorState } from "@/src/core/rules/triggers";
import type { Ability } from "@/src/core/rules/abilities";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { castSpell, type CastSpellOutcome, type MetamagicRefusal } from "@/src/server/services/characterActions";
import { targetSaveBonus } from "@/src/server/services/participantSave";
import { serverRng } from "@/src/server/services/rng";
import type { Locale } from "@/src/i18n/request";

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
 * Une seule cible garde le chemin d'avant.
 *
 * Le Façonneur de sorts et le Sort prudent, à plusieurs cibles, se jouent en
 * décochant les créatures épargnées : elles ne sont pas dans le sort.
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
    pcEntityIds: ReadonlySet<string>;
    /** V4-129 (Sort mineur appuyé) : la moitié d'un sort mineur, même sur une réussite. */
    appuye: boolean;
    niveauDuSort: number;
    /** Ce que vaut une sauvegarde réussie (« moitié », « aucun »), pour la demande faite à un PJ. */
    effectOnSuccess?: string;
    spellName: string;
  }
): Promise<
  | { ok: true; cast: CastSpellOutcome; faits: string[]; effects: ResolvedEffect[]; demandes: DemandeDeZone[] }
  | { ok: false; error: Exclude<Awaited<ReturnType<typeof castSpell>>, CastSpellOutcome>["error"]; refus?: MetamagicRefusal["refus"] }
> {
  const faits: string[] = [];
  const estPj = (c: CombatParticipantRow) => c.entity_id !== null && p.pcEntityIds.has(c.entity_id);
  // L'ordre coché compte : la première cible est celle du Sort intensifié.
  const premiere = p.cibles[0]?.id ?? null;
  const pjs = p.cibles.filter(estPj);
  const lues: { id: string; label: string; bonus: number; selonEtats: "fail" | "advantage" | "disadvantage" | null }[] = [];
  for (const c of p.cibles) {
    if (estPj(c)) continue;
    const etats = etatsDe(c);
    const lu = await targetSaveBonus(supabase, { target: c, isPc: false, ability: p.ability, campaignId: p.campaignId, worldId: p.worldId, locale: p.locale, source: { sort: true, etats: [...p.imposes] } });
    // Les dés ajoutés à une sauvegarde (le 1d4 de Bénédiction, ADR 0074), lancés par le serveur avec elle (règle 8).
    let ajout = 0;
    for (const d of lu.dice) {
      let somme = 0;
      for (let i = 0; i < d.count; i++) somme += serverRng.nextInt(d.faces) + 1;
      ajout += somme;
      faits.push(`${c.label} ajoute ${somme} à sa sauvegarde (${d.label}).`);
    }
    if (lu.hint) faits.push(lu.hint);
    // V4-105 (D9) : ses états (Paralysé : Dex ratée d'office) ; Esquive : avantage en Dex ; V4-106 : ses règles contre un sort.
    const profil = profilDEtats({ conditions: etats.map((key) => ({ key, sourceId: null })) });
    const parEtats = sauvegardeSelonEtats(profil, p.ability) ?? (sauvegardesAvecAvantage(etats).includes(p.ability) ? "advantage" : null);
    lues.push({ id: `participant:${c.id}`, label: c.label, bonus: lu.bonus + lu.situation.bonus + ajout, selonEtats: issueAvecSituation(parEtats, lu.situation.avantage) });
  }

  // V4-134 (Sort intensifié) : la première cible cochée fait son jet avec le désavantage, si l'option est payée.
  let intensifiee: string | null = null;
  const ciblesDuJeu = (payee: readonly MetamagieId[]) => {
    intensifiee = payee.includes("heightened") && premiere ? `participant:${premiere}` : null;
    return lues.map((l) => {
      const issue = l.id === intensifiee ? avecDesavantage(l.selonEtats) : l.selonEtats;
      const etat: TriggerActorState = { conditions: [], features: [], numbers: { [`save.${p.ability}`]: l.bonus }, ...(issue && issue !== "normal" ? { saveOutcomes: { [p.ability]: issue } } : {}) };
      return { id: l.id, etat };
    });
  };
  const cast = await castSpell(supabase, { ...p.castBase, critical: false, jeu: { casterId: p.casterEntityId, saveDc: p.dc, cibles: ciblesDuJeu } });
  if ("error" in cast) return { ok: false, error: cast.error, ...("refus" in cast ? { refus: cast.refus } : {}) };

  const resolus = cast.jeu?.effects ?? [];
  const poses = cast.jeu?.applied ?? [];
  const effects: ResolvedEffect[] = [];
  for (const l of lues) {
    const jet = resolus.find((e): e is Extract<ResolvedEffect, { action: "saving_throw" }> => e.action === "saving_throw" && e.who === l.id);
    if (!jet) {
      // L'exécuteur n'a pas pu jouer cette cible (fiche du sort illisible) : on le dit, on n'invente rien.
      faits.push(`${l.label} : sauvegarde non jouée par le moteur, la table tranche.`);
      continue;
    }
    if (l.id === intensifiee) faits.push(`Sort intensifié : ${l.label} fait sa sauvegarde avec le désavantage.`);
    const degats = resolus.filter((e): e is Extract<ResolvedEffect, { action: "deal_damage" }> => e.action === "deal_damage" && e.who === l.id && e.amount > 0);
    const plein = degats.reduce((n, e) => n + e.amount, 0);
    const appuyee = jet.passed && cast.damage && plein === 0 ? degatsSortMineurAppuye({ actif: p.appuye, niveauDuSort: p.niveauDuSort, degats: cast.damage.total }) : null;
    if (appuyee !== null && appuyee > 0) {
      effects.push({ action: "deal_damage", who: l.id, amount: appuyee, ...(cast.metamagie?.damageType ? { damage_type: cast.metamagie.damageType } : {}) });
      faits.push(`Sort mineur appuyé : ${l.label} subit quand même la moitié des dégâts.`);
    } else effects.push(...degats);
    const total = appuyee ?? plein;
    // ADR 0118 §5 : ni le dé ni le total de la cible au journal des joueurs — l'issue et les dégâts suffisent.
    faits.push(`${l.label} : sauvegarde ${jet.automatic ? "ratée d'office (ses états)" : jet.passed ? "réussie" : "ratée"}` + (cast.damage ? (total > 0 ? `, ${total} dégâts.` : ", aucun dégât.") : "."));
    // Les états de la branche ratée : posés directement, ou portés par un effet qui dure du sort (posés ici comme à une cible seule).
    const etats = new Set([...resolus.flatMap((e) => (e.action === "apply_condition" && e.who === l.id ? [e.key] : [])), ...poses.filter((a) => a.bearer === l.id).flatMap((a) => a.conditions)]);
    for (const key of etats) effects.push({ action: "apply_condition", who: l.id, key });
  }

  // Les PJ cochés : la demande de sauvegarde, dégâts figés (ADR 0044) ; leurs états peuvent la faire rater d'office.
  const demandes: DemandeDeZone[] = [];
  const lances = cast.damage?.total ?? 0;
  const libelle = `${p.spellName} · JS ${ABILITY_LABELS[p.ability]} DD ${p.dc}`;
  const effet = zSaveRequestEffect.parse({
    on_fail: { damage: lances, conditions: [...p.imposes] },
    on_success: { damage: damageAfterSave(lances, true, p.effectOnSuccess) || (degatsSortMineurAppuye({ actif: p.appuye, niveauDuSort: p.niveauDuSort, degats: lances }) ?? 0), conditions: [] },
    source: { spell: true, ...(p.imposes.length > 0 ? { conditions: [...p.imposes] } : {}) },
  });
  for (const c of pjs) {
    const parEtats = sauvegardeSelonEtats(profilDEtats({ conditions: etatsDe(c).map((key) => ({ key, sourceId: null })) }), p.ability);
    const intensifie = intensifiee === `participant:${c.id}`;
    const issue = intensifie ? avecDesavantage(parEtats) : parEtats;
    if (issue === "fail") {
      faits.push(`${c.label} : sauvegarde ratée d'office (ses états)` + (cast.damage ? `, ${lances} dégâts.` : "."));
      if (lances > 0) effects.push({ action: "deal_damage", who: `participant:${c.id}`, amount: lances });
      for (const key of p.imposes) effects.push({ action: "apply_condition", who: `participant:${c.id}`, key });
      continue;
    }
    if (intensifie) faits.push(`Sort intensifié : ${c.label} fait sa sauvegarde avec le désavantage.`);
    const desavantage = issue === "disadvantage";
    demandes.push({ cible: c, label: desavantage ? `${libelle} · désavantage` : libelle, ability: p.ability, dc: p.dc, effect: desavantage ? { ...effet, roll_mode: "disadvantage" } : effet });
  }
  if (demandes.length > 0) faits.push(`Sauvegarde ${p.ability.toUpperCase()} DD ${p.dc} demandée à ${demandes.map((d) => d.cible.label).join(", ")}.`);
  return { ok: true, cast, faits, effects, demandes };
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
