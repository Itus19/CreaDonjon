import { z } from "zod";
import donnees from "../../../data/srd/maledictions-2024.json";
import type { InventoryItem } from "../schemas/blocks/inventory";
import { zModifier } from "../schemas/rule-blocks/primitives";
import { zEffectDuration, type ActionRestriction } from "../schemas/rule-blocks/effectVocabulary";
import { cleMagique } from "./identification";
import type { ActiveDurableEffect } from "./durableEffects";
import type { EffetEnCours } from "./dissiper";
import { distance, type Point } from "./geometry";

/**
 * V4-95 — les malédictions (SRD 5.2.1, « Curses », « Cursed Items »), en
 * fonctions pures.
 *
 * Une malédiction est un effet qui dure (`ActiveDurableEffect`) étiqueté
 * `curse` : Délivrance des malédictions et Restauration suprême la lèvent déjà
 * (`dissiper.ts`, V4-112). Elle porte en plus `malediction` : l'objet maudit
 * qui l'a déclenchée, et la sauvegarde qui la finit après un Repos long.
 *
 * - **Objet maudit** : la malédiction est dans les données de l'objet
 *   (`objets_maudits`), jamais dans ce qu'Identification apprend (sauf quand la
 *   fiche le dit). Elle se déclenche à l'harmonisation (ou en enfilant l'Armure
 *   démoniaque). Tant qu'elle tient, le lien ne se rompt pas ; Délivrance des
 *   malédictions la lève et rompt le lien, l'objet garde sa malédiction.
 * - **Malédiction de créature, de lieu ou de récit** : posée par le MJ ou le
 *   moteur du monde (`zMaledictionPosee`), jamais par l'IA (règle 9). Son effet
 *   est dans le vocabulaire commun (V4-61) ; sa fin, une durée, la Délivrance,
 *   une sauvegarde après un Repos long, ou le MJ qui la lève (fin de récit).
 */

type Carac = "str" | "dex" | "con" | "int" | "wis" | "cha";
const zCarac = z.enum(["str", "dex", "con", "int", "wis", "cha"]);
const zJet = z.object({ ability: zCarac, dc: z.number().int().min(1).max(30) });

const zObjetMaudit = z.object({
  nom: z.string().min(1),
  declencheur: z.enum(["attune", "don"]),
  revelee_par: z.array(z.enum(["identify", "attune", "don"])),
  modifiers: z.array(zModifier).optional(),
  variantes: z.record(z.string(), z.object({ nom: z.string().min(1), modifiers: z.array(zModifier) })).optional(),
  garde_l_objet: z.literal(true).optional(),
  ne_s_ote_pas: z.literal(true).optional(),
  /** Hache du berserker : le JS à faire quand une autre créature blesse le porteur, sinon la fureur. */
  fureur: zJet.extend({ nom: z.string().min(1) }).optional(),
  /** Bouclier d'attraction des projectiles : un tir à distance sur une créature à ce rayon du porteur le vise à sa place. */
  attire_les_tirs: z.object({ rayon_m: z.number().positive().max(30) }).optional(),
  fait: z.string().min(1),
});
export type ObjetMaudit = z.infer<typeof zObjetMaudit>;

/** Une malédiction posée par le MJ ou par le moteur du monde. */
export const zMaledictionPosee = z.object({
  nom: z.string().trim().min(1).max(120),
  modifiers: z.array(zModifier).max(8),
  conditions: z.array(z.string().min(1).max(40)).max(6).optional(),
  /** Le JS à l'exposition (malédiction de lieu) : réussi, rien n'est posé. */
  exposition: zJet.optional(),
  fin: z.object({
    /** Délivrance des malédictions (et ce qui lève une malédiction) y met fin. `false` : une malédiction de récit. */
    delivrance: z.boolean(),
    duree: zEffectDuration.optional(),
    apres_repos_long: zJet.optional(),
  }),
});
export type MaledictionPosee = z.infer<typeof zMaledictionPosee>;

const zDonnees = z.object({
  objets_maudits: z.record(z.string(), zObjetMaudit),
  maledictions: z.record(z.string(), z.unknown()),
});
const DONNEES = zDonnees.parse(donnees);
const MALEDICTIONS_SRD: Record<string, MaledictionPosee> = Object.fromEntries(
  Object.entries(DONNEES.maledictions)
    .filter(([k]) => !k.startsWith("_"))
    .map(([k, v]) => [k, zMaledictionPosee.parse(v)]),
);

/** Les malédictions prêtes à poser (clé → définition), pour le formulaire du MJ et le moteur du monde. */
export function maledictionsDuSrd(): Readonly<Record<string, MaledictionPosee>> {
  return MALEDICTIONS_SRD;
}

export function maledictionDuSrd(cle: string): MaledictionPosee | null {
  return MALEDICTIONS_SRD[cle] ?? null;
}

export function maledictionDeLObjet(cle: string | null): ObjetMaudit | null {
  return cle ? (DONNEES.objets_maudits[cle] ?? null) : null;
}

/** La malédiction d'une ligne du sac, si sa fiche magique en porte une. */
export function maledictionDeLaLigne(item: InventoryItem): ObjetMaudit | null {
  return maledictionDeLObjet(cleMagique(item));
}

function effetDeMalediction(p: {
  id: string;
  nom: string;
  porteur: string;
  source: string;
  modifiers: ActiveDurableEffect["modifiers"];
  conditions?: readonly string[];
  restrictions?: readonly ActionRestriction[];
  remainingRounds?: number | null;
  delivrance: boolean;
  malediction: NonNullable<ActiveDurableEffect["malediction"]>;
}): ActiveDurableEffect {
  return {
    instanceId: `malediction:${p.id}:${p.porteur}`,
    effectId: "malediction",
    activationId: `malediction:${p.id}`,
    label: p.nom,
    bearer: p.porteur,
    source: p.source,
    conditions: [...(p.conditions ?? [])],
    modifiers: [...p.modifiers],
    ...(p.restrictions && p.restrictions.length > 0 ? { restrictions: [...p.restrictions] } : {}),
    concentration: false,
    endsOn: [],
    remainingRounds: p.remainingRounds ?? null,
    untilTurnEnd: null,
    untilRest: false,
    tokenGrants: null,
    tokenUsesLeft: 0,
    startedRound: null,
    ...(p.delivrance ? { tags: ["curse" as const] } : {}),
    malediction: p.malediction,
  };
}

/**
 * Le geste déclenche-t-il la malédiction de cet objet ? `attune` (s'harmoniser) ou `don` (l'enfiler). `tirage` :
 * un entier du générateur du serveur (règle 8), pour la variante (Armure de vulnérabilité : la Résistance).
 */
export function declencherLaMalediction(
  item: InventoryItem,
  geste: "attune" | "don",
  p: { porteur: string; tirage: number; source?: string },
): { effet: ActiveDurableEffect; fait: string; revelee: boolean } | null {
  const cle = cleMagique(item);
  const m = maledictionDeLObjet(cle);
  if (!m || m.declencheur !== geste) return null;
  const variantes = m.variantes ? Object.values(m.variantes) : [];
  const variante = variantes.length > 0 ? variantes[Math.abs(p.tirage) % variantes.length] : undefined;
  const effet = effetDeMalediction({
    id: item.id,
    nom: m.nom,
    porteur: p.porteur,
    source: p.source ?? p.porteur,
    modifiers: variante?.modifiers ?? m.modifiers ?? [],
    ...(m.garde_l_objet ? { restrictions: ["keep_item" as const] } : {}),
    delivrance: true,
    malediction: { ...(cle ? { cle } : {}), objet: item.id },
  });
  return { effet, fait: m.fait, revelee: m.revelee_par.includes(geste) };
}

/**
 * Un monstre sans fiche du wiki (aucun sac) qui tient un objet maudit : le MJ le dit, la malédiction se pose sur sa
 * ligne de combat comme s'il s'y était lié. L'objet est noté `tenu:<clé>` : il ne quitte pas sa main (aucune ligne de
 * sac à libérer). `tirage` : un entier du serveur, pour la variante.
 */
export const PREFIXE_OBJET_TENU = "tenu:";

export function objetsMauditsATenir(): readonly { cle: string; nom: string }[] {
  return Object.entries(DONNEES.objets_maudits).map(([cle, m]) => ({ cle, nom: m.nom }));
}

export function tenirUnObjetMaudit(cle: string, p: { porteur: string; source: string; tirage: number }): { effet: ActiveDurableEffect; fait: string } | null {
  const m = maledictionDeLObjet(cle);
  if (!m) return null;
  const variantes = m.variantes ? Object.values(m.variantes) : [];
  const variante = variantes.length > 0 ? variantes[Math.abs(p.tirage) % variantes.length] : undefined;
  const objet = `${PREFIXE_OBJET_TENU}${cle}`;
  const effet = effetDeMalediction({
    id: objet,
    nom: m.nom,
    porteur: p.porteur,
    source: p.source,
    modifiers: variante?.modifiers ?? m.modifiers ?? [],
    ...(m.garde_l_objet ? { restrictions: ["keep_item" as const] } : {}),
    delivrance: true,
    malediction: { cle, objet },
  });
  return { effet, fait: m.fait };
}

/** La malédiction d'objet qui retient le lien à cette ligne ; `null` : le lien se rompt. */
export function refusDeRompreLeLien(itemId: string, effets: readonly ActiveDurableEffect[]): ActiveDurableEffect | null {
  return effets.find((e) => e.malediction?.objet === itemId) ?? null;
}

/** L'objet ne s'ôte pas tant que sa malédiction tient (Armure démoniaque) ; `null` : il s'ôte (la malédiction reste). */
export function refusDOter(itemId: string, effets: readonly ActiveDurableEffect[]): ActiveDurableEffect | null {
  return effets.find((e) => e.malediction?.objet === itemId && e.malediction.cle !== undefined && maledictionDeLObjet(e.malediction.cle)?.ne_s_ote_pas === true) ?? null;
}

/** La ligne du sac que nomme un effet : celle de sa malédiction, sinon son objet source (`item:<id>`). */
export function objetDeLEffet(e: ActiveDurableEffect): string | null {
  if (e.malediction?.objet) return e.malediction.objet;
  return e.source.startsWith("item:") ? e.source.slice("item:".length) : null;
}

/**
 * V4-118 (H12) — l'effet qui interdit de se séparer de cet objet (restriction `keep_item`) ; `null` : permis.
 * Une règle maison la pose sur n'importe quel effet qui dure ; la Hache du berserker la reçoit de `garde_l_objet`.
 */
export function refusDeSeSeparer(itemId: string, effets: readonly ActiveDurableEffect[]): ActiveDurableEffect | null {
  return effets.find((e) => (e.restrictions ?? []).includes("keep_item") && objetDeLEffet(e) === itemId) ?? null;
}

/** Les lignes qui quittent le sac, ou qu'on ôte, entre deux états du sac (ce qu'H12 refuse quand un effet les retient). */
export function lignesQuiSeSeparent(avant: readonly { id: string; equipped?: boolean }[], apres: readonly { id: string; equipped?: boolean }[]): string[] {
  return avant.filter((a) => {
    const b = apres.find((x) => x.id === a.id);
    return !b || (a.equipped === true && b.equipped !== true);
  }).map((a) => a.id);
}

/** Les lignes du sac dont le lien se rompt quand ces effets prennent fin (Délivrance des malédictions). */
export function liensALiberer(effets: readonly ActiveDurableEffect[], finis: readonly string[]): string[] {
  return effets.filter((e) => finis.includes(e.instanceId) && e.malediction?.objet && !e.malediction.objet.startsWith(PREFIXE_OBJET_TENU)).map((e) => e.malediction!.objet!);
}

const ROUNDS: Record<string, number> = { round: 1, minute: 10, hour: 600, day: 14400 };

/** Pose une malédiction du MJ ou du monde sur `porteur`. `id` : unique pour ce porteur (le service en tire un). */
export function poserUneMalediction(def: MaledictionPosee, p: { porteur: string; source: string; id: string; cle?: string }): ActiveDurableEffect {
  const d = def.fin.duree;
  const rounds = d && "amount" in d ? Math.round(d.amount * (ROUNDS[d.unit] ?? 1)) : null;
  return effetDeMalediction({
    id: p.id,
    nom: def.nom,
    porteur: p.porteur,
    source: p.source,
    modifiers: def.modifiers,
    conditions: def.conditions ?? [],
    remainingRounds: rounds,
    delivrance: def.fin.delivrance,
    malediction: { ...(p.cle ? { cle: p.cle } : {}), ...(def.fin.apres_repos_long ? { apresReposLong: def.fin.apres_repos_long } : {}) },
  });
}

/** Après un Repos long : le JS que la malédiction demande, et s'il la finit. `null` : aucun JS (elle reste). `total` : le jet du serveur. */
export function apresUnReposLong(effet: ActiveDurableEffect, total: number): { jet: { ability: Carac; dc: number }; fin: boolean } | null {
  const jet = effet.malediction?.apresReposLong;
  if (!jet) return null;
  return { jet, fin: total >= jet.dc };
}

/** L'effet tel que `dissiper` le lit. */
export function enEffetEnCours(e: ActiveDurableEffect): EffetEnCours {
  return { instanceId: e.instanceId, label: e.label, spellLevel: e.spellLevel ?? null, tags: e.tags ?? [], conditions: e.conditions };
}

/** Le fait d'une malédiction posée, en mots (ADR 0148). */
export function faitDeMalediction(qui: string, e: ActiveDurableEffect): string {
  const fin = e.tags?.includes("curse") ? "jusqu'à Délivrance des malédictions" : "jusqu'à ce que sa faute soit réparée";
  return `${qui} porte la ${e.label.charAt(0).toLowerCase()}${e.label.slice(1)}, ${fin}.`;
}

// ---------------------------------------------------------------------------
// « Compléter d'abord » (17 décembre) : la fureur de la Hache du berserker et
// les tirs qu'attire le Bouclier d'attraction des projectiles.
// ---------------------------------------------------------------------------

/**
 * Une autre créature vient de blesser le porteur : faut-il un JS contre la fureur ? Oui si une malédiction d'objet
 * qui la porte tient, que l'objet est encore dans le sac et que la fureur ne tient pas déjà. Rend le JS et son nom.
 */
export function fureurAuxDegats(p: {
  maledictions: readonly Pick<ActiveDurableEffect, "malediction">[];
  objetsDuSac: readonly string[];
  dejaEnFureur: boolean;
}): { ability: Carac; dc: number; nom: string } | null {
  if (p.dejaEnFureur) return null;
  for (const e of p.maledictions) {
    const m = maledictionDeLObjet(e.malediction?.cle ?? null);
    if (m?.fureur && e.malediction?.objet && p.objetsDuSac.includes(e.malediction.objet)) return m.fureur;
  }
  return null;
}

/** L'effet de la fureur : une conduite tirée à chaque tour (la créature la plus proche), sans fin de temps. */
export function effetDeFureur(p: { porteur: string; nom: string; id: string }): ActiveDurableEffect {
  return {
    instanceId: `fureur:${p.id}:${p.porteur}`,
    effectId: "fureur",
    activationId: `fureur:${p.id}`,
    label: p.nom,
    bearer: p.porteur,
    source: p.porteur,
    conditions: [],
    modifiers: [],
    concentration: false,
    endsOn: [],
    remainingRounds: null,
    untilTurnEnd: null,
    untilRest: false,
    tokenGrants: null,
    tokenUsesLeft: 0,
    startedRound: null,
    conduct: { order: "berserk" },
  };
}

/**
 * Un tir à distance vise `cible` : un porteur du Bouclier d'attraction des projectiles (malédiction qui tient) à
 * son rayon de la cible devient la cible à sa place ; le plus proche s'il y en a plusieurs. Le tireur lui-même et
 * la cible ne sont jamais attirés. Positions inconnues : rien ne change (on ne détourne pas sans savoir).
 */
export function cibleAttireeParUnBouclier(p: {
  cible: { id: string; pos: Point | null };
  tireurId: string;
  porteurs: readonly { id: string; pos: Point | null; maledictions: readonly Pick<ActiveDurableEffect, "malediction">[] }[];
}): string | null {
  if (!p.cible.pos) return null;
  let meilleur: { id: string; d: number } | null = null;
  for (const porteur of p.porteurs) {
    if (porteur.id === p.cible.id || porteur.id === p.tireurId || !porteur.pos) continue;
    const rayon = Math.max(0, ...porteur.maledictions.map((e) => maledictionDeLObjet(e.malediction?.cle ?? null)?.attire_les_tirs?.rayon_m ?? 0));
    if (rayon === 0) continue;
    const d = distance(porteur.pos, p.cible.pos);
    if (d <= rayon + 0.01 && (!meilleur || d < meilleur.d)) meilleur = { id: porteur.id, d };
  }
  return meilleur?.id ?? null;
}

/**
 * Sans plan (combat en zones, solo) : la cible d'un tir est-elle à portée du bouclier de son porteur ? Les zones se
 * comptent depuis le porteur (le personnage) : « engagé », c'est au contact, donc dans un rayon d'au moins 1,5 m.
 * « Proche » ou « loin » restent hors d'atteinte (on ne détourne pas sans savoir).
 */
export function attireeEnZones(p: {
  zoneDeLaCible: "engaged" | "near" | "far";
  maledictions: readonly Pick<ActiveDurableEffect, "malediction">[];
}): boolean {
  const rayon = Math.max(0, ...p.maledictions.map((e) => maledictionDeLObjet(e.malediction?.cle ?? null)?.attire_les_tirs?.rayon_m ?? 0));
  return p.zoneDeLaCible === "engaged" && rayon >= 1.5;
}

/** Le rayon (m) où le porteur attire les tirs, `null` s'il n'en attire aucun. */
export function rayonDAttraction(maledictions: readonly Pick<ActiveDurableEffect, "malediction">[]): number | null {
  const rayon = Math.max(0, ...maledictions.map((e) => maledictionDeLObjet(e.malediction?.cle ?? null)?.attire_les_tirs?.rayon_m ?? 0));
  return rayon > 0 ? rayon : null;
}

/** À la table sans positions : la phrase qui dit au MJ de rejouer le tir contre le porteur s'il est assez près. */
export function bouclierSansPositions(porteur: string, cible: string, rayon: number): string {
  return `Le bouclier maudit que porte ${porteur} attire les tirs : si ${porteur} est à ${String(rayon).replace(".", ",")} m de la cible (${cible}), rejouez ce tir contre ${porteur}.`;
}

/** La malédiction attire-t-elle les tirs ? (Pour ne lire les positions que s'il le faut.) */
export function attireLesTirs(e: Pick<ActiveDurableEffect, "malediction">): boolean {
  return maledictionDeLObjet(e.malediction?.cle ?? null)?.attire_les_tirs !== undefined;
}
