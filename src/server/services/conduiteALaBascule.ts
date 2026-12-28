import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { bandeauDeConduite, conduiteTenue, faitDeConduite, pointDErrance, tirerALaBascule, type ConduiteDuTour } from "@/src/core/rules/conduite";
import { effectFromRow, effectToRow, type ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import { CONTACT_METRES, distance } from "@/src/core/rules/geometry";
import { walkPath } from "@/src/core/rules/planPaths";
import type { TriggerZone } from "@/src/core/rules/triggers";
import type { ResolvedEffect } from "@/src/core/rules/triggers";
import type { SpacePlan } from "@/src/core/worldgen/spacePlan";
import { opportunitesContreLePj } from "@/src/server/services/opportunite";
import { pasDuPjEnCombat } from "@/src/server/services/scenePlan";
import { lireTourDuPj } from "@/src/server/services/turnBudgetWrite";
import { deleteFeatureEffect, listFeatureEffectsForBearers, updateFeatureEffect } from "@/src/server/repos/activeEffects";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { insertSessionEvent, nextEventSeq } from "@/src/server/repos/sessions";
import { serverRng } from "@/src/server/services/rng";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-114 (C18, esquisses solo A + table A, choix de l'auteur) — la conduite
 * imposée à la bascule d'un tour : le serveur tire le dé d'une table
 * (Confusion) au moment où le tour passe à la créature, le range sur son
 * effet (`tirage`, valable ce tour-ci seulement) et l'écrit au Journal. La
 * ligne de l'écran de bataille, le bandeau du personnage en solo et le moteur
 * qui joue le geste relisent ce tirage : le dé ne tombe qu'une fois.
 * Coût : une lecture des effets du porteur à chaque bascule ; une écriture
 * (et une ligne de Journal) seulement s'il porte une table.
 */

const pos = (l: CombatParticipantRow) => (l.pos_x !== null && l.pos_y !== null ? { x: l.pos_x, y: l.pos_y } : null);

/** Qui est au contact du porteur : sur le plan, à 1,5 m ; sans positions, tous les autres debout (le MJ tranche le reste). */
export function aSonContact(porteur: CombatParticipantRow, lignes: readonly CombatParticipantRow[]): string[] {
  const ici = pos(porteur);
  return lignes
    .filter((l) => l.id !== porteur.id && (l.hp_current === null || l.hp_current > 0))
    .filter((l) => {
      const la = pos(l);
      return !ici || !la || distance(ici, la) <= CONTACT_METRES + 0.01;
    })
    .map((l) => l.id);
}

/** V4-95 (fureur du berserker) : la portée où l'on cherche une proie, et la marque de la conduite (`order`). */
export const PORTEE_DE_LA_FUREUR_M = 18;

/**
 * Les créatures les plus proches du porteur, à égalité, dans la portée de la fureur ; sans positions, tous les
 * autres debout (le MJ tranche le reste). Vide : personne, la fureur retombe.
 */
export function lesPlusProches(porteur: CombatParticipantRow, lignes: readonly CombatParticipantRow[]): string[] {
  const ici = pos(porteur);
  const debout = lignes.filter((l) => l.id !== porteur.id && (l.hp_current === null || l.hp_current > 0));
  if (!ici) return debout.map((l) => l.id);
  const distances = debout.flatMap((l) => {
    const la = pos(l);
    return la ? [{ id: l.id, d: distance(ici, la) }] : [];
  });
  const dansLaPortee = distances.filter((x) => x.d <= PORTEE_DE_LA_FUREUR_M + 0.01);
  if (dansLaPortee.length === 0) return [];
  const min = Math.min(...dansLaPortee.map((x) => x.d));
  return dansLaPortee.filter((x) => x.d <= min + 0.01).map((x) => x.id);
}

/**
 * V4-247 (Couronne du dément) : celles au contact que la source désigne au porteur, choisies par le moteur pour elle
 * (règle 8) : le camp opposé au sien, jamais elle-même. Sans source en combat, personne : le porteur agit à sa guise.
 */
export function lesDesignables(aPortee: readonly string[], source: CombatParticipantRow | null, lignes: readonly CombatParticipantRow[]): string[] {
  if (!source) return [];
  return aPortee.filter((id) => {
    const l = lignes.find((x) => x.id === id);
    return l !== undefined && l.id !== source.id && l.is_ally !== source.is_ally;
  });
}

/** La source d'une conduite (sa ligne), portée par son entité ou par sa ligne. */
export function sourceDe(e: Pick<ActiveDurableEffect, "source">, lignes: readonly CombatParticipantRow[]): CombatParticipantRow | null {
  return lignes.find((l) => l.entity_id === e.source || `participant:${l.id}` === e.source) ?? null;
}

/** Les effets de conduite d'un porteur : son entité (un personnage) ou sa ligne. */
async function conduitesDu(supabase: TypedClient, p: { campaignId: string; ligne: CombatParticipantRow; isPc: boolean }) {
  const porteur = p.isPc && p.ligne.entity_id ? p.ligne.entity_id : `participant:${p.ligne.id}`;
  const rows = await listFeatureEffectsForBearers(supabase, {
    campaignId: p.campaignId,
    entityIds: p.isPc && p.ligne.entity_id ? [p.ligne.entity_id] : [],
    participantIds: p.isPc ? [] : [p.ligne.id],
  });
  return rows.flatMap((r) => {
    if ((r.payload as { conduct?: unknown } | null)?.conduct === undefined) return [];
    const e = effectFromRow(r, porteur);
    return e?.conduct ? [e] : [];
  });
}

/**
 * Le tour passe à `entrant` : tire la table de chaque conduite qu'il porte, la range, et rend les phrases
 * (« Gobelin 1, sous Confusion (d10 : 4), ne bouge pas et ne fait rien de son tour. »). `journal` : les écrit au
 * Journal de la séance (la table) ; sinon l'appelant les place (le tour des PNJ en solo).
 */
export async function tirerLaConduiteALaBascule(
  supabase: TypedClient,
  /** `stamp` : la marque du tour qui commence (`ownTurnStamp`), celle que relit `lireTourDuPj`. */
  p: { campaignId: string; stamp: string; lignes: readonly CombatParticipantRow[]; entrant: CombatParticipantRow; isPc: boolean; callerId: string; journal: boolean },
): Promise<string[]> {
  const effets = await conduitesDu(supabase, { campaignId: p.campaignId, ligne: p.entrant, isPc: p.isPc });
  const stamp = p.stamp;
  const faits: string[] = [];
  for (const e of effets) {
    const fureur = e.conduct?.order === "berserk";
    const designee = e.conduct?.order === "attack_chosen";
    if (!e.conduct || (!e.conduct.table && !fureur && !designee) || e.tirage?.stamp === stamp) continue;
    const plusProches = fureur ? lesPlusProches(p.entrant, p.lignes) : [];
    // V4-95 : personne à 18 m au début de son tour, la fureur retombe.
    if (fureur && plusProches.length === 0) {
      await deleteFeatureEffect(supabase, e.instanceId);
      faits.push(`${p.entrant.label} : personne à portée, ${e.label.toLowerCase()} retombe.`);
      continue;
    }
    const aPortee = aSonContact(p.entrant, p.lignes);
    const choisies = designee ? lesDesignables(aPortee, sourceDe(e, p.lignes), p.lignes) : [];
    const tirage = tirerALaBascule(e.conduct, stamp, serverRng, { aPortee, plusProches, choisies });
    if (!tirage) continue;
    const row = effectToRow({ ...e, tirage }, e.ruleKey ?? "");
    await updateFeatureEffect(supabase, e.instanceId, { payload: row.payload as unknown as Json });
    const conduite = conduiteTenue({ conduct: e.conduct, tirage }, stamp)!;
    const g = conduite.geste;
    const cible = (g.kind === "attack_random" || g.kind === "berserk") && g.targetId ? p.lignes.find((l) => l.id === g.targetId) : undefined;
    faits.push(faitDeConduite({ nom: p.entrant.label, sourceNom: sourceDe(e, p.lignes)?.label ?? "sa source", conduite, libelle: e.label, cibleNom: cible?.label ?? null }));
  }
  if (p.journal && faits.length > 0) {
    const sessionId = await getOrOpenSessionForCampaign(supabase, p.campaignId);
    if (sessionId) {
      await insertSessionEvent(supabase, {
        sessionId,
        seq: await nextEventSeq(supabase, sessionId),
        kind: "rule_application",
        actor: "gm",
        actorUserId: p.callerId,
        payload: { note: faits.join(" ") } as unknown as Json,
      });
    }
  }
  return faits;
}

/** Ce que le personnage suit ce tour-ci, avec son bandeau (solo A) ; `null` sans conduite à suivre. */
export interface ConduiteDuPj {
  effetId: string;
  libelle: string;
  conduite: ConduiteDuTour;
  source: CombatParticipantRow | null;
  cible: CombatParticipantRow | null;
  /** Un ordre d'un seul tour (Injonction) : retiré une fois suivi. */
  unTour: boolean;
  bandeau: { titre: string; consigne: string };
}

/** La conduite que suit le personnage pendant son tour (`stamp` : la marque de son tour, `lireTourDuPj`). Une lecture de ses effets. */
export async function lireConduiteDuPj(
  supabase: TypedClient,
  p: { campaignId: string; ligne: CombatParticipantRow; lignes: readonly CombatParticipantRow[]; stamp: string },
): Promise<ConduiteDuPj | null> {
  for (const e of await conduitesDu(supabase, { campaignId: p.campaignId, ligne: p.ligne, isPc: true })) {
    const conduite = conduiteTenue(e, p.stamp);
    if (!conduite) continue;
    const source = sourceDe(e, p.lignes);
    const g = conduite.geste;
    const cible = (g.kind === "attack_random" || g.kind === "berserk") && g.targetId ? (p.lignes.find((l) => l.id === g.targetId) ?? null) : null;
    return {
      effetId: e.instanceId,
      libelle: e.label,
      conduite,
      source,
      cible,
      unTour: e.untilTurnEnd !== null,
      bandeau: bandeauDeConduite({ libelle: e.label, conduite, sourceNom: source?.label ?? "ta source", cibleNom: cible?.label ?? null }),
    };
  }
  return null;
}

/** Les gestes qui prennent tout le tour du personnage : le moteur les joue, la phrase ne fait que colorer le récit. */
const GESTES_QUI_PRENNENT_LE_TOUR = new Set(["approach", "drop", "flee", "grovel", "halt", "wander"]);

/**
 * Ce que fait « Obéir » (solo A) : l'ordre qui prend le tour se joue sur n'importe quelle phrase (`jouer`) ; Confusion
 * 7-8 pose dans le champ l'attaque de la créature tirée ; un ordre qui laisse le tour libre n'a pas de bouton (`null`).
 */
export function phraseObeir(c: ConduiteDuPj): { phrase: string; jouer: boolean } | null {
  const g = c.conduite.geste;
  // L'attaque se pose dans le champ : la barre la lit (arme, cible), et le dé se lance comme d'habitude.
  if ((g.kind === "attack_random" || (g.kind === "berserk" && g.auContact)) && c.cible) return { phrase: `J'attaque ${c.cible.label}`, jouer: false };
  return prendLeTour(c) ? { phrase: "J'obéis.", jouer: true } : null;
}

/** L'ordre prend-il tout le tour (le moteur joue le geste) ? Sinon la phrase se lit comme d'habitude. */
export function prendLeTour(c: ConduiteDuPj): boolean {
  const g = c.conduite.geste;
  return GESTES_QUI_PRENNENT_LE_TOUR.has(g.kind) || (g.kind === "attack_random" && !g.targetId) || (g.kind === "berserk" && (!g.targetId || !g.auContact));
}

/**
 * V4-114 (esquisse solo A) — le tour du personnage sous un ordre qui prend son tour (« À terre », « Fuis »,
 * Confusion 1 à 6…) : les phrases du geste, ses effets (À terre) et, sur le plan, son jeton déplacé ; sans plan,
 * la zone de sa source vue de lui. `null` : l'ordre laisse le tour libre (« Cesse le combat », Domination,
 * Confusion 7 à 10), et la phrase se lit comme d'habitude (`attaqueInterditeParLaConduite` veille aux attaques).
 */
export async function gesteImposeDuPj(
  supabase: TypedClient,
  p: {
    campaignId: string;
    combatId: string;
    callerId: string;
    locale: "fr" | "en";
    nom: string;
    conduite: ConduiteDuPj;
    ligne: CombatParticipantRow;
    lignes: readonly CombatParticipantRow[];
    vitesseMetres: number;
    /** Le plan de la pièce, quand les jetons y sont posés ; `null` : le combat se joue par zones. */
    plan: SpacePlan | null;
    /** V4-180 : les zones des présents vues du personnage (sans plan), pour les attaques d'opportunité de la fuite. */
    zones?: ReadonlyMap<string, TriggerZone>;
    /** V4-180 : ce qu'il tient en main (`objetsTenus`), que « Lâche » lui fait lâcher. */
    tenus?: readonly { id: string; nom: string }[];
  },
): Promise<{ facts: string[]; effects: ResolvedEffect[]; zonesForcees?: Record<string, "engaged" | "near" | "far">; /** V4-180 : les objets lâchés, que l'appelant déséquipe et pose au sol après la résolution (l'annulation du tour les relève avant). */ lache?: { id: string; nom: string }[] } | null> {
  const c = p.conduite.conduite;
  const g = c.geste;
  if (!prendLeTour(p.conduite)) return null;
  const source = p.conduite.source;
  const fait = faitDeConduite({ nom: p.nom, sourceNom: source?.label ?? "sa source", conduite: c, libelle: p.conduite.libelle, cibleNom: p.conduite.cible?.label ?? null });
  const facts = [fait];
  const effects: ResolvedEffect[] = [];
  const ici = pos(p.ligne);
  const opportunite = { campaignId: p.campaignId, callerId: p.callerId, combatId: p.combatId, locale: p.locale };
  /**
   * V4-180 : le pas imposé est le sien (pas un déplacement forcé) : il dépense son mouvement (`pasDuPjEnCombat`, à terre il
   * rampe) et, s'il quitte l'allonge d'un ennemi, celui-ci lui porte une attaque d'opportunité (`opportunitesContreLePj`).
   */
  const deplacer = async (vers: { x: number; y: number } | null) => {
    if (!vers || !ici || !p.plan || !p.ligne.entity_id) return false;
    const at: Record<string, { x: number; y: number }> = {};
    for (const l of p.lignes) {
      const la = pos(l);
      if (la) at[l.id] = la;
    }
    const pas = await pasDuPjEnCombat(supabase, { combatId: p.combatId, rows: p.lignes, plan: p.plan, dest: vers, vitesse: p.vitesseMetres, pcId: p.ligne.entity_id, campaignId: p.campaignId });
    if (!pas || pas.metres <= 0) {
      facts.push(pas?.immobile ? `${p.nom} ne peut pas bouger (${pas.immobile.toLowerCase()}).` : `${p.nom} ne trouve aucun passage de ce côté.`);
      return true;
    }
    facts.push(`${p.nom} parcourt ${String(pas.metres).replace(".", ",")} m.`);
    facts.push(...(await opportunitesContreLePj(supabase, { ...opportunite, pcEntityId: p.ligne.entity_id, depart: { kind: "plan", avant: ici, apres: pas.point, at: { ...at, ...pas.suivent }, trajet: walkPath(p.plan, ici, pas.point) } })));
    return true;
  };
  const posSource = source ? pos(source) : null;
  if (g.kind === "berserk") {
    // V4-95 : la fureur loin de sa proie : tout son mouvement vers elle, puis son tour s'arrête.
    const proie = p.conduite.cible;
    const posProie = proie ? pos(proie) : null;
    const surLePlan = ici && posProie ? await deplacer(posProie) : false;
    if (!surLePlan && proie?.entity_id) return { facts, effects, zonesForcees: { [proie.entity_id]: "engaged" } };
    return { facts, effects };
  }
  if (g.kind === "drop") {
    const tenus = p.tenus ?? [];
    facts.push(tenus.length > 0 ? `${p.nom} lâche ${tenus.map((t) => t.nom).join(", ")}, qui ${tenus.length > 1 ? "tombent" : "tombe"} à ses pieds.` : `${p.nom} n'a rien en main à lâcher.`);
    if (tenus.length > 0) return { facts, effects, lache: [...tenus] };
  } else if (g.kind === "grovel") {
    effects.push({ action: "apply_condition", who: p.ligne.entity_id ?? `participant:${p.ligne.id}`, key: "prone" });
  } else if (g.kind === "wander" && ici) {
    await deplacer(pointDErrance(ici, g.direction, p.vitesseMetres));
  } else if ((g.kind === "flee" || g.kind === "approach") && source && source.entity_id) {
    const surLePlan = ici && posSource ? await deplacer(g.kind === "approach" ? posSource : pointLoinDe(ici, posSource, p.vitesseMetres)) : false;
    // Sans plan : la source s'éloigne d'une zone (fuite) ou vient au contact (approche), vue du personnage.
    if (!surLePlan && g.kind === "approach") return { facts, effects, zonesForcees: { [source.entity_id]: "engaged" } };
    if (!surLePlan) {
      // V4-180 : en fuyant, il quitte aussi le contact des autres ; chacun qui le peut lui porte une attaque d'opportunité.
      const zonesForcees: Record<string, "engaged" | "near" | "far"> = { [source.entity_id]: "far" };
      for (const [id, z] of p.zones ?? []) if (z === "engaged" && id !== source.entity_id) zonesForcees[id] = "near";
      if (p.zones && p.ligne.entity_id) {
        const apres = new Map(p.zones);
        for (const [id, z] of Object.entries(zonesForcees)) apres.set(id, z);
        facts.push(...(await opportunitesContreLePj(supabase, { ...opportunite, pcEntityId: p.ligne.entity_id, depart: { kind: "zones", avant: p.zones, apres } })));
      }
      return { facts, effects, zonesForcees };
    }
  }
  return { facts, effects };
}

/** Le point à `metres` de `depuis`, à l'opposé de `menace` (la fuite, à vol d'oiseau ; le pas réel suit le plan). */
function pointLoinDe(depuis: { x: number; y: number }, menace: { x: number; y: number }, metres: number) {
  const dx = depuis.x - menace.x;
  const dy = depuis.y - menace.y;
  const d = Math.hypot(dx, dy) || 1;
  return { x: depuis.x + (dx / d) * metres, y: depuis.y + (dy / d) * metres };
}

/**
 * V4-114 — une attaque que la conduite du personnage interdit : sous « Cesse le combat » (Suggestion) ou une
 * Domination, toute cible du camp de la source ; sous Confusion 7-8, toute autre cible que celle tirée.
 * `null` : permise. `cible` : la ligne visée (son id de participant ou son entité).
 */
export function attaqueInterditeParLaConduite(conduite: ConduiteDuPj, cible: CombatParticipantRow | null): string | null {
  const g = conduite.conduite.geste;
  if (!cible) return null;
  if ((g.kind === "no_attack" || g.kind === "serve") && conduite.source && cible.is_ally === conduite.source.is_ally) {
    return `${conduite.libelle} : tu n'attaques ni ${conduite.source.label} ni ses alliés.`;
  }
  if ((g.kind === "attack_random" || g.kind === "berserk") && conduite.cible && cible.id !== conduite.cible.id) {
    return `${conduite.libelle} : ce tour, tu ne peux frapper que ${conduite.cible.label}.`;
  }
  return null;
}

/** La conduite que suit le personnage pendant son tour de combat, avec la lecture du tour ; `null` hors combat ou sans ordre. */
export async function conduiteDuTourDuPj(supabase: TypedClient, p: { campaignId: string; entityId: string }) {
  const lu = await lireTourDuPj(supabase, p);
  if (!lu) return null;
  const conduite = await lireConduiteDuPj(supabase, { campaignId: p.campaignId, ligne: lu.ligne, lignes: lu.lignes, stamp: lu.stamp });
  return conduite ? { lu, conduite } : null;
}
