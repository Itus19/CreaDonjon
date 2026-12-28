import "server-only";
import { niveauDEmplacementDansLaPhrase } from "@/src/core/rules/emplacementsOfferts";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { activationNommee, partsDansLaPhrase, quantiteDansLaPhrase } from "@/src/core/rules/aptitudeParLaPhrase";
import { nommeDansLaPhrase } from "@/src/core/rules/clerc";
import { varianteDansLaPhrase } from "@/src/core/rules/varianteDansLaPhrase";
import { suiteDuTour } from "@/src/core/rules/tourSolo";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import type { PaladinJoue } from "@/src/server/services/paladinSolo";
import { activateFeature } from "@/src/server/services/featureActivation";
import { lireTourDuPj } from "@/src/server/services/turnBudgetWrite";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { butDeTeleportation } from "@/src/core/rules/teleportation";
import type { Point } from "@/src/core/rules/geometry";
import type { Activation } from "@/src/core/schemas/rule-blocks/playable";
import type { ZoneDeCombat } from "@/src/core/rules/deplacementForce";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { getCombatById } from "@/src/server/repos/combats";
import { lecteurDeLumiere } from "@/src/server/services/combatPerception";
import { choisirArriveeSolo } from "@/src/server/services/teleportationSolo";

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
    .flatMap((f) => (f.activation?.activations ?? []).map((a) => ({ cle: f.key, id: a.id, label: a.label.fr ?? f.label, cible: a.targets?.kind ?? "self", activation: a, effetsDurables: f.activation?.durable_effects ?? [] })));
  const dite = activationNommee(p.text, activations);
  if (!dite) return null;
  // V4-197 (Foulée d'ombre améliorée) : refusée faute de lumière, la version qui paie pour s'en passer — celle dont le nom
  // prolonge celui qui est dit (« Foulée d'ombre (Credo) »).
  const prolongees = activations.filter((a) => a !== dite && a.label.length > dite.label.length && a.label.toLowerCase().startsWith(dite.label.toLowerCase()));
  const nom = p.ctx.entityName;
  const lu = p.enCombat ? await lireTourDuPj(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId }) : null;
  const tel = lu ? { budget: lu.budget, over: false, neuf: !suiteDuTour(lu.budget, lu.stamp), lu } : null;

  // Les cibles nommées parmi les lignes du combat ; « moi » vise sa propre ligne.
  const presents = lu ? lu.lignes.filter((l) => !l.hidden_from_players && (l.hp_current === null || l.hp_current > 0)) : [];
  const nommees = presents.filter((l) => l.id !== lu?.ligne.id && nommeDansLaPhrase(p.text, [l.label]) !== null).map((l) => l.id);
  const moiDit = lu !== null && /\bmoi\b/i.test(p.text);
  const cibles = dite.cible === "self" || !lu ? [] : [...nommees, ...(moiDit || nommees.length === 0 ? [lu.ligne.id] : [])];

  const callerIsGm = await isWorldAdmin(supabase, { worldId: p.ctx.worldId, userId: p.callerId });
  // V4-197 (Foulée d'ombre) : une téléportation de soi — le moteur choisit la place d'après la phrase, dans la lumière demandée.
  const arrivee = async (a: Activation): Promise<{ destination?: Point; zones: Record<string, ZoneDeCombat> } | "aucune" | null> => {
    const tp = a.effects.find((e) => e.action === "teleport" && e.who === "self");
    if (!tp || tp.action !== "teleport" || !lu) return null;
    const scene = await getSceneState(supabase, p.campaignId);
    if (!scene) return null;
    const combat = tp.to_lighting ? await getCombatById(supabase, lu.ligne.combat_id) : null;
    const lire = combat ? await lecteurDeLumiere(supabase, { combat, rows: lu.lignes, campaignId: p.campaignId, locale: p.locale, loaded: [p.ctx], callerIsGm, regne: true }) : null;
    const autres = lu.lignes.filter((l) => l.id !== lu.ligne.id && (l.hp_current ?? 1) > 0).map((l) => ({ id: l.id, nom: l.label }));
    const choix = await choisirArriveeSolo(supabase, {
      lu,
      scene,
      but: butDeTeleportation(p.text, autres),
      text: p.text,
      porteeM: tp.range_m,
      compagnonsMax: 0,
      ...(lire && tp.to_lighting ? { admise: (q: Point) => tp.to_lighting!.includes(lire(q)) } : {}),
    });
    return "refus" in choix ? "aucune" : { ...(choix.destination ? { destination: choix.destination } : {}), zones: choix.zones };
  };
  let choisie = dite;
  let place = await arrivee(dite.activation);
  const jouer = (parts?: Record<string, number>) =>
    activateFeature(supabase, {
      entityId: p.ctx.entityId,
      campaignId: p.campaignId,
      ruleKey: choisie.cle,
      activationId: choisie.id,
      // V4-197 (Bouffée domptée) : une activation à variantes joue celle que la phrase nomme (« … : Résistance à tous les dégâts »).
      variantId: choisie.activation.variants?.length ? varianteDansLaPhrase({ variants: choisie.activation.variants, durable_effects: choisie.effetsDurables }, p.text) : null,
      targetParticipantIds: cibles,
      callerId: p.callerId,
      callerIsGm,
      locale: p.locale,
      // V4-197 (Arme occulte) : la phrase nomme l'arme à lier ou à convoquer ; elle répartit aussi une réserve de dégâts.
      phrase: p.text,
      ...(parts ? { partage: { parts } } : {}),
      // V4-197 (Bastion de loi) : une quantité à choisir se dit (« avec 3 points ») ; rien de dit, la plus petite.
      ...(choisie.activation.amount ? { amount: quantiteDansLaPhrase(p.text) ?? 1 } : {}),
      // V4-197 (Égide arcanique) : l'emplacement au choix se dit (« de niveau 3 ») ; rien de dit, le plus bas qui reste.
      ...(choisie.activation.cost.any_slot && niveauDEmplacementDansLaPhrase(p.text) !== null ? { emplacement: niveauDEmplacementDansLaPhrase(p.text)! } : {}),
      ...(place && place !== "aucune" && place.destination ? { destination: place.destination } : {}),
    });
  let r = place === "aucune" ? null : await jouer();
  // Refusée faute de lumière (au départ ou à l'arrivée), ou sans place admise : la version qui s'en passe, s'il y en a une.
  for (const autre of prolongees) {
    if (r && (r.ok || (r.reason !== "requires_not_met" && r.reason !== "teleport_unlit"))) break;
    choisie = autre;
    place = await arrivee(autre.activation);
    r = place === "aucune" ? null : await jouer();
  }
  if (!r) return { geste: tel, fait: `${nom} ne voit aucun espace libre où arriver, dans la lumière que demande ${dite.label} : rien ne se joue.` };
  if (r.ok && r.partage) {
    // Le total est tiré et gardé pour le tour : la phrase le répartit, sinon les parts égales du moteur.
    const noms = cibles.map((id) => ({ id, nom: presents.find((l) => l.id === id)?.label ?? "" }));
    const dites = partsDansLaPhrase(p.text, noms, lu?.ligne.id ?? null, r.partage.total);
    r = await jouer(dites ?? r.partage.parts);
  }
  if (!r.ok) return { geste: tel, fait: `${choisie.label} n'a pas pu être joué (${r.reason}).` };
  const apres = lu ? await lireTourDuPj(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId }) : null;
  const geste = apres ? { budget: apres.budget, over: r.overBudget, neuf: !suiteDuTour(apres.budget, apres.stamp), lu: apres } : null;
  return { geste, fait: `${nom} : ${choisie.label}. ${r.changes.join(" ")}`.trim(), ...(place && place !== "aucune" && Object.keys(place.zones).length > 0 ? { zones: place.zones } : {}) };
}
