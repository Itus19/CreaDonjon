import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import {
  FONT_OF_MAGIC,
  SORCERY_POINTS,
  conversionDemandee,
  convertirEmplacement,
  creationDemandee,
  creerEmplacement,
} from "@/src/core/rules/ensorceleur";
import { suiteDuTour } from "@/src/core/rules/tourSolo";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import type { ActionCommuneJouee } from "@/src/server/services/actionsCommunesSolo";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { depenserGesteSolo, lireTourDuPj } from "@/src/server/services/turnBudgetWrite";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-134 — Source de magie : convertir un emplacement en points (sans action),
 * créer un emplacement (action Bonus en combat, coût et niveau minimum de la
 * table). Un emplacement créé baisse le compte des emplacements dépensés de ce
 * niveau, sous zéro au besoin : le repos long remet ce compte à zéro et
 * l'emplacement créé disparaît avec lui.
 *
 * Deux portes : la phrase du tour solo (`sourceDeMagieSolo`) et le bouton de
 * l'onglet Magie (`sourceDeMagieDeLaFiche`, route `font-of-magic`). Le même
 * cœur (`jouerSourceDeMagie`) décide et écrit.
 *
 * Coût (docs/QUOTAS.md) : une lecture et une écriture de l'état de jeu ; en
 * combat, l'action Bonus de la création lit le combat et ses lignes et écrit
 * la ligne du personnage.
 */
export type DemandeSourceDeMagie = { mode: "convertir" | "creer"; /** 0 : le plus bas qui reste (conversion), le niveau 1 (création). */ niveau: number };

export type SourceDeMagieRefus = "aucun_emplacement" | "points_au_maximum" | "niveau_trop_haut" | "niveau_insuffisant" | "points_insuffisants" | "action_bonus_interdite" | "pas_d_aptitude";

type Issue = { ok: true; fait: string; niveau: number; points: number } | { ok: false; refus: SourceDeMagieRefus; fait: string };

/** Le cœur partagé. `payerBonus` paie l'action Bonus de la création (en combat) ; il rend `false` quand un état l'interdit. */
async function jouerSourceDeMagie(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string | null; callerId: string; demande: DemandeSourceDeMagie; enCombat: boolean; payerBonus: () => Promise<boolean> }
): Promise<Issue> {
  const qui = p.ctx.entityName;
  if (!p.ctx.sheet.features.some((f) => f.key === FONT_OF_MAGIC)) return { ok: false, refus: "pas_d_aptitude", fait: `${qui} n'a pas la Source de magie.` };
  const etat = await getEntityRuntimeState(supabase, p.ctx.entityId, p.campaignId);
  const pointsMax = p.ctx.sheet.resources.find((r) => r.key === SORCERY_POINTS)?.max ?? 0;
  const pointsUtilises = etat.resources[SORCERY_POINTS] ?? 0;
  const emplacements = p.ctx.sheet.spellcasting?.slots ?? {};
  const utilisesDe = (n: number) => etat.spell_slots_used[String(n)] ?? 0;
  const ecrire = async (niveau: number, emplacementsUtilises: number, points: number, note: string) => {
    await applyRuntimeStateChange(supabase, {
      entityId: p.ctx.entityId,
      campaignId: p.campaignId,
      patch: { spell_slots_used: { ...etat.spell_slots_used, [String(niveau)]: emplacementsUtilises }, resources: { ...etat.resources, [SORCERY_POINTS]: points } },
      note,
      sessionId: p.campaignId ? await getOrOpenSessionForCampaign(supabase, p.campaignId) : null,
      actor: "player",
      actorUserId: p.callerId,
    });
  };

  if (p.demande.mode === "convertir") {
    const niveau =
      p.demande.niveau > 0 ? p.demande.niveau : (Object.keys(emplacements).map(Number).sort((a, b) => a - b).find((n) => utilisesDe(n) < (emplacements[n] ?? 0)) ?? 1);
    const r = convertirEmplacement({ niveau, emplacementsUtilises: utilisesDe(niveau), emplacementsMax: emplacements[niveau] ?? 0, pointsUtilises, pointsMax });
    if (!r.ok) {
      return {
        ok: false,
        refus: r.raison,
        fait: r.raison === "aucun_emplacement" ? `${qui} n'a plus d'emplacement de sort du niveau ${niveau} à convertir.` : `${qui} a déjà tous ses points de sorcellerie : convertir un emplacement ne servirait à rien.`,
      };
    }
    await ecrire(niveau, r.emplacementsUtilises, r.pointsUtilises, `Source de magie : emplacement du niveau ${niveau} converti en ${r.gagnes} point(s) de sorcellerie`);
    return { ok: true, niveau, points: r.gagnes, fait: `${qui} convertit un emplacement de sort du niveau ${niveau} en ${r.gagnes} point${r.gagnes > 1 ? "s" : ""} de sorcellerie (sans action).` };
  }

  const niveau = p.demande.niveau > 0 ? p.demande.niveau : 1;
  const niveauEnsorceleur = p.ctx.characterData.classes.find((c) => c.class.kind === "rule" && c.class.key === "sorcerer")?.level ?? 0;
  const r = creerEmplacement({ niveau, niveauEnsorceleur, emplacementsUtilises: utilisesDe(niveau), pointsUtilises, pointsMax });
  if (!r.ok) {
    return {
      ok: false,
      refus: r.raison,
      fait:
        r.raison === "points_insuffisants"
          ? `${qui} n'a pas assez de points de sorcellerie pour créer un emplacement du niveau ${niveau}.`
          : r.raison === "niveau_insuffisant"
            ? `${qui} n'a pas encore le niveau d'Ensorceleur pour créer un emplacement du niveau ${niveau}.`
            : "Source de magie ne crée pas d'emplacement au-delà du niveau 5.",
    };
  }
  // L'action Bonus se paie d'abord : un état qui l'interdit n'écrit rien.
  if (p.enCombat && !(await p.payerBonus())) return { ok: false, refus: "action_bonus_interdite", fait: `${qui} ne peut pas prendre d'action Bonus pour créer un emplacement.` };
  await ecrire(niveau, r.emplacementsUtilises, r.pointsUtilises, `Source de magie : emplacement du niveau ${niveau} créé pour ${r.cout} point(s) de sorcellerie`);
  return { ok: true, niveau, points: r.cout, fait: `${qui} crée un emplacement de sort du niveau ${niveau} pour ${r.cout} points de sorcellerie${p.enCombat ? " (action Bonus)" : ""} ; il disparaîtra au prochain repos long.` };
}

/**
 * Le tour solo, par la phrase : « je convertis un emplacement du niveau 2 en
 * points », « je crée un emplacement du niveau 3 ». `null` quand la phrase ne
 * demande rien de tel, ou que la fiche n'a pas Source de magie. En combat,
 * rend le geste (le compte du tour) comme les actions communes ; hors combat,
 * seulement le fait (`geste: null`).
 */
export type SourceDeMagieJouee = { geste: ActionCommuneJouee["geste"] | null; fait: string };

export async function sourceDeMagieSolo(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; callerId: string; text: string; enCombat: boolean }
): Promise<SourceDeMagieJouee | null> {
  // La phrase d'abord (rien à lire pour toute autre phrase), puis l'aptitude.
  const creation = creationDemandee(p.text);
  const conversion = creation === null ? conversionDemandee(p.text) : null;
  if (creation === null && conversion === null) return null;
  if (!p.ctx.sheet.features.some((f) => f.key === FONT_OF_MAGIC)) return null;

  let geste: SourceDeMagieJouee["geste"] = null;
  const issue = await jouerSourceDeMagie(supabase, {
    ctx: p.ctx,
    campaignId: p.campaignId,
    callerId: p.callerId,
    demande: creation !== null ? { mode: "creer", niveau: creation } : { mode: "convertir", niveau: conversion ?? 0 },
    enCombat: p.enCombat,
    payerBonus: async () => {
      const paye = await depenserGesteSolo(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId, cout: { kind: "bonus" }, attacksPerAction: p.ctx.sheet.attacksPerAction });
      if (!paye) return true;
      geste = paye;
      return !("interdit" in paye && paye.interdit);
    },
  });
  if (p.enCombat && geste === null) {
    // La conversion (et un refus) ne coûte rien : le compte du tour, tel quel.
    const lu = await lireTourDuPj(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId });
    if (!lu) return null;
    geste = { budget: lu.budget, over: false, neuf: !suiteDuTour(lu.budget, lu.stamp), lu };
  }
  return { geste, fait: issue.fait };
}

/**
 * Le bouton de l'onglet Magie (esquisse A) : la même règle, l'action Bonus de
 * la création payée sur le budget de la table quand un combat tourne
 * (`payerBonus`, fourni par la route : rien hors combat).
 */
export async function sourceDeMagieDeLaFiche(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string | null; callerId: string; demande: DemandeSourceDeMagie; payerBonus: () => Promise<boolean | null> }
): Promise<Issue> {
  let enCombat = false;
  let interdit = false;
  const payer = async () => {
    const r = await p.payerBonus();
    if (r === null) return true; // hors combat
    enCombat = true;
    interdit = !r;
    return r;
  };
  // La création ne sait qu'au paiement si un combat tourne : on la joue « en combat », le paiement dit le reste.
  const issue = await jouerSourceDeMagie(supabase, { ctx: p.ctx, campaignId: p.campaignId, callerId: p.callerId, demande: p.demande, enCombat: true, payerBonus: payer });
  if (issue.ok && !enCombat && !interdit) return { ...issue, fait: issue.fait.replace(" (action Bonus)", "") };
  return issue;
}
