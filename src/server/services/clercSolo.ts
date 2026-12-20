import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { CONDUIT_DU_CLERC, ciblesDeSurvivance, etincelleDemandee, nommeDansLaPhrase, renvoiDemande, survivanceDemandee } from "@/src/core/rules/clerc";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import type { ActionCommuneJouee } from "@/src/server/services/actionsCommunesSolo";
import { activateFeature } from "@/src/server/services/featureActivation";
import { depenserGesteSolo, lireTourDuPj } from "@/src/server/services/turnBudgetWrite";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { suiteDuTour } from "@/src/core/rules/tourSolo";

type TypedClient = SupabaseClient<Database>;

const SURVIVANCE = "life-preserve-life";

/**
 * V4-171 — le Conduit divin du clerc au tour solo, par la phrase, en combat :
 * « je renvoie les morts-vivants » (« en les calcinant » au niveau 5),
 * « étincelle divine sur Brann » ou « étincelle divine radiante sur le
 * zombie », « Survivance » (Domaine de la Vie). Chaque geste paie l'action
 * Magie sur le compte du tour, puis l'activation de la fiche joue le reste
 * (coût en Conduit divin, sauvegardes, dés, états).
 *
 * Les cibles : le Renvoi prend les adversaires vivants (sur le plan, la zone et
 * le filtre « mort-vivant » trient ; sans plan, le filtre seul) ; l'Étincelle
 * qui soigne, l'allié nommé ou soi-même ; celle qui blesse, l'adversaire nommé,
 * ou le seul qui reste ; Survivance, les alliés en péril (soi compris), les
 * plus blessés d'abord, le moteur répartit la réserve (choix de l'auteur à
 * venir pour la table, esquisse 1 A).
 *
 * Hors combat, rien : la phrase suit son chemin.
 *
 * Coût (docs/QUOTAS.md) : rien pour une autre phrase ni pour une fiche sans
 * Conduit divin ; sinon le tour du personnage (une lecture), le geste payé
 * (une écriture), une activation.
 */
export type ClercJoue = { geste: ActionCommuneJouee["geste"]; fait: string };

export async function clercSolo(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; callerId: string; locale: Locale; text: string; enCombat: boolean },
): Promise<ClercJoue | null> {
  if (!p.enCombat) return null;
  const renvoi = renvoiDemande(p.text);
  const etincelle = renvoi ? null : etincelleDemandee(p.text);
  const survivance = renvoi || etincelle ? false : survivanceDemandee(p.text);
  if (!renvoi && !etincelle && !survivance) return null;
  const cles = new Set(p.ctx.sheet.features.map((f) => f.key));
  if (survivance ? !cles.has(SURVIVANCE) : !cles.has(CONDUIT_DU_CLERC)) return null;

  const lu = await lireTourDuPj(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId });
  if (!lu) return null;
  const nom = p.ctx.entityName;
  const pj = lu.ligne;
  // Une phrase refusée avant le geste ne coûte rien : le compte du tour tel quel.
  const tel = { budget: lu.budget, over: false, neuf: !suiteDuTour(lu.budget, lu.stamp), lu };
  const debout = (l: CombatParticipantRow) => l.hp_current === null || l.hp_current > 0;
  const adversaires = lu.lignes.filter((l) => l.is_ally !== pj.is_ally && debout(l));
  const allies = lu.lignes.filter((l) => l.is_ally === pj.is_ally && l.id !== pj.id && debout(l));

  // Les cibles d'abord : une phrase qu'on ne peut jouer ne coûte rien.
  let cibles: string[];
  let ruleKey = CONDUIT_DU_CLERC;
  let activationId: string;
  let variantId: string | null = null;
  if (renvoi) {
    if (adversaires.length === 0) return { geste: tel, fait: `${nom} brandit son symbole sacré, mais aucun adversaire ne se tient là.` };
    activationId = "turn-undead";
    variantId = renvoi.calcination && cles.has("cleric-sear-undead") ? "sear" : null;
    // Sur le plan, la zone choisit (lui passer des cibles hors zone serait un refus) ; sans plan, les adversaires, triés par le filtre.
    const surLePlan = lu.lignes.filter((l) => l.pos_x !== null && l.pos_y !== null).length >= 2;
    cibles = surLePlan ? [] : adversaires.map((l) => l.id);
  } else if (etincelle) {
    activationId = "divine-spark";
    if (etincelle === "heal") {
      variantId = "heal";
      const i = nommeDansLaPhrase(p.text, allies.map((l) => l.label));
      cibles = [i === null ? pj.id : allies[i]!.id];
    } else {
      const i = nommeDansLaPhrase(p.text, adversaires.map((l) => l.label));
      const cible = i !== null ? adversaires[i] : adversaires.length === 1 ? adversaires[0] : undefined;
      if (!cible) return { geste: tel, fait: `Étincelle divine : ${nom} doit nommer l'adversaire visé.` };
      // Sans type nommé, le radiant (l'auteur peut dire « nécrotique »).
      variantId = etincelle === "degats" ? "radiant" : etincelle;
      cibles = [cible.id];
    }
  } else {
    ruleKey = SURVIVANCE;
    activationId = "preserve-life";
    // Les PV du personnage vivent sur sa fiche quand sa ligne ne les porte pas.
    const soi = pj.hp_current !== null && pj.hp_max !== null ? null : await getEntityRuntimeState(supabase, p.ctx.entityId, p.campaignId);
    const pvDe = (l: CombatParticipantRow) =>
      l.id === pj.id && soi ? { current: soi.hp.current, max: p.ctx.sheet.hitPoints.max } : l.hp_current !== null && l.hp_max !== null ? { current: l.hp_current, max: l.hp_max } : null;
    const enPeril = ciblesDeSurvivance(
      [pj, ...allies].flatMap((l) => {
        const pv = pvDe(l);
        return pv && pv.max > 0 ? [{ id: l.id, ...pv }] : [];
      }),
    );
    if (enPeril.length === 0) return { geste: tel, fait: `Survivance : personne n'est en péril autour de ${nom}.` };
    cibles = enPeril.slice(0, 12).map((c) => c.id);
  }

  const paye = await depenserGesteSolo(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId, cout: { kind: "magic" }, attacksPerAction: p.ctx.sheet.attacksPerAction, callerId: p.callerId });
  if (paye && "interdit" in paye && paye.interdit) return { geste: paye, fait: `${nom} ne peut pas canaliser sa divinité : ${paye.interdit}.` };
  const callerIsGm = await isWorldAdmin(supabase, { worldId: p.ctx.worldId, userId: p.callerId });
  const r = await activateFeature(supabase, {
    entityId: p.ctx.entityId,
    campaignId: p.campaignId,
    ruleKey,
    activationId,
    variantId,
    targetParticipantIds: cibles,
    // V4-118 (H4) : la consigne de la phrase répartit une réserve de dégâts entre les cibles.
    phrase: p.text,
    callerId: p.callerId,
    callerIsGm,
    locale: p.locale,
    skipBudget: true,
  });
  const titre = renvoi ? `Renvoi des morts-vivants${variantId === "sear" ? " (Calcination)" : ""}` : etincelle ? "Étincelle divine" : "Survivance";
  const fait = r.ok ? `${nom} canalise sa divinité : ${titre}. ${r.changes.join(" ")}`.trim() : refus(nom, titre, r.reason);
  return { geste: paye ?? tel, fait };
}

function refus(nom: string, titre: string, reason: string): string {
  if (reason === "not_enough_resource") return `${nom} n'a plus de Conduit divin avant un repos.`;
  if (reason === "target_filtered") return `${titre} : une des cibles ne s'y prête pas.`;
  if (reason === "out_of_range") return `${titre} : la cible est hors de portée.`;
  return `${titre} n'a pas pu être joué (${reason}).`;
}
