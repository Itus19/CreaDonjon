import { z } from "zod";
import donnees from "../../../data/srd/maledictions-2024.json";
import type { InventoryItem } from "../schemas/blocks/inventory";
import { zModifier } from "../schemas/rule-blocks/primitives";
import { zEffectDuration } from "../schemas/rule-blocks/effectVocabulary";
import { cleMagique } from "./identification";
import type { ActiveDurableEffect } from "./durableEffects";
import type { EffetEnCours } from "./dissiper";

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
    delivrance: true,
    malediction: { ...(cle ? { cle } : {}), objet: item.id },
  });
  return { effet, fait: m.fait, revelee: m.revelee_par.includes(geste) };
}

/** La malédiction d'objet qui retient le lien à cette ligne ; `null` : le lien se rompt. */
export function refusDeRompreLeLien(itemId: string, effets: readonly ActiveDurableEffect[]): ActiveDurableEffect | null {
  return effets.find((e) => e.malediction?.objet === itemId) ?? null;
}

/** L'objet ne s'ôte pas tant que sa malédiction tient (Armure démoniaque) ; `null` : il s'ôte (la malédiction reste). */
export function refusDOter(itemId: string, effets: readonly ActiveDurableEffect[]): ActiveDurableEffect | null {
  return effets.find((e) => e.malediction?.objet === itemId && e.malediction.cle !== undefined && maledictionDeLObjet(e.malediction.cle)?.ne_s_ote_pas === true) ?? null;
}

/** Les lignes du sac dont le lien se rompt quand ces effets prennent fin (Délivrance des malédictions). */
export function liensALiberer(effets: readonly ActiveDurableEffect[], finis: readonly string[]): string[] {
  return effets.filter((e) => finis.includes(e.instanceId) && e.malediction?.objet).map((e) => e.malediction!.objet!);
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
