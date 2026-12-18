import { abilityKey } from "./creatureRecharge";
import type { ActionDeFiche } from "./npcRolls";

/**
 * V4-139 — l'action bonus d'une créature dans son tour, telle que le moteur
 * la joue en solo (ADR 0160) :
 *
 * - **rejoindre sa cible** : un déplacement en plus (Foncer de la Ruse, bond,
 *   charge, téléport, Foulée brumeuse), seulement s'il suffit à atteindre le
 *   contact ce tour ; on préfère ce qui ne coûte aucun usage, puis le plus
 *   court ;
 * - **se désengager avant de fuir** (Ruse, Fuite agile, Agilité immortelle) :
 *   la fuite ne provoque plus d'attaque d'opportunité.
 *
 * Une créature n'a qu'une action bonus par tour : le tour en joue une au plus.
 * Module PUR : les usages restants sont donnés par l'appelant.
 */

/** Les sorts qui déplacent leur lanceur, faute de brique de téléportation (C12, V4-113) : Foulée brumeuse, 9 m. */
const SORTS_DE_DEPLACEMENT: Readonly<Record<string, { metres: number; teleport: boolean }>> = {
  "misty-step": { metres: 9, teleport: true },
};

export interface DeplacementBonus {
  /** Le nom de l'action, pour le fil. */
  nom: string;
  /** La clé de son usage borné (`creatureResourcesFrom`), ou `null` : sans limite. */
  usage: string | null;
  metres: number;
  /** Foncer (la Vitesse une seconde fois), se téléporter, bondir, charger (une part de sa Vitesse). */
  genre: "foncer" | "teleport" | "bond" | "charge" | "nage";
}

/** V4-184 — le milieu du PNJ : sous l'eau ou non, et sa Vitesse de nage en mètres (`null` : il ne nage pas). */
export interface MilieuDuPnj {
  sousLEau: boolean;
  nage: number | null;
}

const bonusDe = (actions: readonly ActionDeFiche[]) => actions.filter((a) => a.play?.cost === "bonus");
const usageDe = (a: ActionDeFiche) => (a.play?.usage ? abilityKey(a.name) : null);

/** Les déplacements que ses actions bonus lui donnent, avec sa Vitesse du tour (en mètres). */
export function deplacementsBonus(actions: readonly ActionDeFiche[], vitesse: number, milieu?: MilieuDuPnj): DeplacementBonus[] {
  return bonusDe(actions).flatMap((a): DeplacementBonus[] => {
    const p = a.play!;
    const out: DeplacementBonus[] = [];
    // V4-184 : la Ruée de bulles ne joue que sous l'eau, sur sa Vitesse de nage.
    if (p.moves && (!p.moves.underwater || milieu?.sousLEau)) {
      const base = p.moves.swim ? (milieu?.nage ?? 0) : vitesse;
      const metres = p.moves.metres ?? (p.moves.speed_fraction ?? 1) * base;
      const genre = p.moves.teleport ? "teleport" : p.moves.metres !== undefined ? "bond" : p.moves.swim ? "nage" : "charge";
      if (metres > 0) out.push({ nom: a.name, usage: usageDe(a), metres, genre });
    } else if (!p.moves && p.takes?.includes("dash") && vitesse > 0) {
      out.push({ nom: a.name, usage: usageDe(a), metres: vitesse, genre: "foncer" });
    }
    for (const s of p.spellcasting?.spells ?? []) {
      const d = SORTS_DE_DEPLACEMENT[s.key];
      if (d) out.push({ nom: a.name, usage: usageDe(a), metres: d.metres, genre: d.teleport ? "teleport" : "bond" });
    }
    return out;
  });
}

/**
 * Le déplacement bonus qui lui fait atteindre sa cible : `manque`, les mètres
 * qu'il lui reste à parcourir après sa Vitesse. Seulement ceux qui suffisent,
 * dont l'usage reste ; sans limite d'abord, puis le plus court. `null` : aucun.
 */
export function choisirDeplacementBonus(options: readonly DeplacementBonus[], manque: number, disponible: (usage: string) => boolean): DeplacementBonus | null {
  return deplacementsParPreference(options, disponible).find((o) => o.metres + 0.01 >= manque) ?? null;
}

/** Ceux dont l'usage reste, dans l'ordre où le moteur les essaie : sans limite d'abord, puis le plus court (sur le plan, le premier qui atteint le contact). */
export function deplacementsParPreference(options: readonly DeplacementBonus[], disponible: (usage: string) => boolean): DeplacementBonus[] {
  return options
    .filter((o) => o.usage === null || disponible(o.usage))
    .sort((a, b) => Number(a.usage !== null) - Number(b.usage !== null) || a.metres - b.metres);
}

/** La phrase du fil : « utilise Ruse (action bonus) : il fonce », « … : il se téléporte ». */
export function phraseDeDeplacement(o: DeplacementBonus): string {
  const geste = { foncer: "il fonce", teleport: "il se téléporte", bond: "il bondit", charge: "il charge", nage: "il file dans l'eau" }[o.genre];
  return `${o.nom.replace(/\s*\([^)]*\)\s*$/, "")} (action bonus) : ${geste}`;
}

/**
 * V4-140 — l'action bonus qui le cache (Ruse des gobelins, Discrétion de l'ombre « en lumière faible ou dans
 * les ténèbres »), dont l'usage reste ; `null` : aucune. `lumiere` : celle de la scène.
 */
export function cacheBonus(actions: readonly ActionDeFiche[], disponible: (usage: string) => boolean, lumiere: "bright" | "dim" | "dark"): { nom: string; usage: string | null } | null {
  const a = bonusDe(actions).find(
    (x) => x.play?.takes?.includes("hide") && (lumiere !== "bright" || !/\b(Dim Light|Lumière faible)\b/i.test(x.text)) && (usageDe(x) === null || disponible(usageDe(x)!)),
  );
  return a ? { nom: a.name, usage: usageDe(a) } : null;
}

/**
 * V4-140 — le changement de forme d'un lycanthrope (« shape-shifts into a … hybrid », « hybride » dans sa traduction) : au premier tour où il se
 * bat, il prend sa forme hybride, sans changer de profil. `null` : aucun.
 */
export function changementDeFormeBonus(actions: readonly ActionDeFiche[]): { nom: string; cle: string } | null {
  const a = bonusDe(actions).find((x) => x.play?.no_combat_effect && /\bhybride?\b/i.test(x.text));
  return a ? { nom: a.name, cle: abilityKey(a.name) } : null;
}

/**
 * L'action bonus qui le désengage (« takes the Disengage action »), dont l'usage reste ; `null` : aucune.
 * V4-184 : aussi un déplacement « sans provoquer d'attaque d'opportunité » (Ruée de bulles, sous l'eau seulement).
 */
export function desengagementBonus(actions: readonly ActionDeFiche[], disponible: (usage: string) => boolean, milieu?: MilieuDuPnj): { nom: string; usage: string | null } | null {
  const libre = (x: ActionDeFiche) => usageDe(x) === null || disponible(usageDe(x)!);
  const sansOpportunite = (x: ActionDeFiche) => x.play?.moves?.no_opportunity === true && (!x.play.moves.underwater || milieu?.sousLEau === true);
  const a = bonusDe(actions).find((x) => (x.play?.takes?.includes("disengage") || sansOpportunite(x)) && libre(x));
  return a ? { nom: a.name, usage: usageDe(a) } : null;
}
