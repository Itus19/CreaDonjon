import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { activationNommee, partsDansLaPhrase } from "@/src/core/rules/aptitudeParLaPhrase";
import { nommeDansLaPhrase } from "@/src/core/rules/clerc";
import { suiteDuTour } from "@/src/core/rules/tourSolo";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import type { PaladinJoue } from "@/src/server/services/paladinSolo";
import { activateFeature } from "@/src/server/services/featureActivation";
import { lireTourDuPj } from "@/src/server/services/turnBudgetWrite";
import { isWorldAdmin } from "@/src/server/services/permissions";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-197 — une aptitude de SOUS-CLASSE qui se joue d'un clic à la table
 * (Vœu de gloire, Châtiment d'exaltation, Champion…) se dit aussi au solo,
 * nommée en entier dans la phrase. Les cibles : les présents du combat que la
 * phrase nomme, et « moi ». Un partage de PV choisi (Exaltation) se joue en
 * deux temps : le serveur tire le total, puis la phrase le répartit
 * (« 8 à Mira, le reste à moi ») ; sans partage dit, à parts égales.
 *
 * Coût (docs/QUOTAS.md) : rien si la phrase ne nomme aucune activation de
 * sous-classe ; sinon le tour du personnage (une lecture, en combat) et une
 * activation (deux pour un partage choisi).
 */
export async function aptitudeParLaPhraseSolo(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; callerId: string; locale: Locale; text: string; enCombat: boolean },
): Promise<PaladinJoue | null> {
  const activations = p.ctx.sheet.features
    .filter((f) => f.source.startsWith("subclass:") && f.activation)
    .flatMap((f) => (f.activation?.activations ?? []).map((a) => ({ cle: f.key, id: a.id, label: a.label.fr ?? f.label, cible: a.targets?.kind ?? "self" })));
  const dite = activationNommee(p.text, activations);
  if (!dite) return null;
  const nom = p.ctx.entityName;
  const lu = p.enCombat ? await lireTourDuPj(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId }) : null;
  const tel = lu ? { budget: lu.budget, over: false, neuf: !suiteDuTour(lu.budget, lu.stamp), lu } : null;

  // Les cibles nommées parmi les lignes du combat ; « moi » vise sa propre ligne.
  const presents = lu ? lu.lignes.filter((l) => !l.hidden_from_players && (l.hp_current === null || l.hp_current > 0)) : [];
  const nommees = presents.filter((l) => l.id !== lu?.ligne.id && nommeDansLaPhrase(p.text, [l.label]) !== null).map((l) => l.id);
  const moiDit = lu !== null && /\bmoi\b/i.test(p.text);
  const cibles = dite.cible === "self" || !lu ? [] : [...nommees, ...(moiDit || nommees.length === 0 ? [lu.ligne.id] : [])];

  const callerIsGm = await isWorldAdmin(supabase, { worldId: p.ctx.worldId, userId: p.callerId });
  const jouer = (parts?: Record<string, number>) =>
    activateFeature(supabase, {
      entityId: p.ctx.entityId,
      campaignId: p.campaignId,
      ruleKey: dite.cle,
      activationId: dite.id,
      variantId: null,
      targetParticipantIds: cibles,
      callerId: p.callerId,
      callerIsGm,
      locale: p.locale,
      // V4-197 (Arme occulte) : la phrase nomme l'arme à lier ou à convoquer ; elle répartit aussi une réserve de dégâts.
      phrase: p.text,
      ...(parts ? { partage: { parts } } : {}),
    });
  let r = await jouer();
  if (r.ok && r.partage) {
    // Le total est tiré et gardé pour le tour : la phrase le répartit, sinon les parts égales du moteur.
    const noms = cibles.map((id) => ({ id, nom: presents.find((l) => l.id === id)?.label ?? "" }));
    const dites = partsDansLaPhrase(p.text, noms, lu?.ligne.id ?? null, r.partage.total);
    r = await jouer(dites ?? r.partage.parts);
  }
  if (!r.ok) return { geste: tel, fait: `${dite.label} n'a pas pu être joué (${r.reason}).` };
  const apres = lu ? await lireTourDuPj(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId }) : null;
  const geste = apres ? { budget: apres.budget, over: r.overBudget, neuf: !suiteDuTour(apres.budget, apres.stamp), lu: apres } : null;
  return { geste, fait: `${nom} : ${dite.label}. ${r.changes.join(" ")}`.trim() };
}
