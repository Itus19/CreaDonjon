import { exclureChoisies } from "./targetRestriction";
import type { FreeCast, FreeCastResolu } from "../schemas/rule-blocks/choices";

/**
 * V4-129 — le magicien complet, niveaux 1 à 20, Évocateur compris (SRD 5.2.1).
 * Ce que le moteur tranche pour les aptitudes qui touchent au lancer d'un sort.
 * Le solo et la table appellent ces fonctions ; les dés viennent du serveur
 * (règle 8). Pur.
 */

export const POTENT_CANTRIP = "evoker-potent-cantrip";
export const SCULPT_SPELLS = "evoker-sculpt-spells";
export const OVERCHANNEL = "evoker-overchannel";
export const MEMORIZE_SPELL = "wizard-memorize-spell";

/** Le compteur des Surcharges depuis le dernier repos long (`runtime_state.resources`), déclaré sur la fiche (max 1). */
export const OVERCHANNEL_RESOURCE = "surcharge";

function sansAccents(texte: string): string {
  return texte.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/**
 * Sort mineur appuyé : un sort mineur raté, ou dont la cible réussit sa
 * sauvegarde, inflige quand même la moitié de ses dégâts (arrondie à
 * l'inférieur), sans aucun autre effet. `null` : l'aptitude ne joue pas.
 */
/**
 * V4-118 (H5) — la règle s'applique-t-elle à ce sort : la fiche le dit
 * (`halfDamageOnSpellMiss`, cibles `spell_miss.half_damage[.cantrip]`).
 */
export function sortAppuye(regle: "none" | "cantrip" | "all", niveauDuSort: number | undefined): boolean {
  if (regle === "all") return niveauDuSort !== undefined;
  return regle === "cantrip" && niveauDuSort === 0;
}

export function degatsSortMineurAppuye(p: { actif: boolean; niveauDuSort: number; degats: number }): number | null {
  // V4-118 (H5) : `actif` dit déjà si la règle vaut pour ce sort (`sortAppuye`) ; une règle maison peut viser tous les sorts.
  if (!p.actif || p.degats <= 0) return null;
  return Math.floor(p.degats / 2);
}

/**
 * Façonneur de sorts : parmi les créatures choisies, au plus 1 + le niveau du
 * sort (un sort d'évocation) réussissent d'office leur sauvegarde et ne
 * subissent aucun dégât là où une réussite en coûterait la moitié. Les
 * premières choisies sont retenues.
 */
export function protegesFaconneur(p: { actif: boolean; ecole: string | undefined; niveauDuSort: number; choisies: readonly string[] }): string[] {
  if (!p.actif || (p.ecole ?? "").toLowerCase() !== "evocation") return [];
  // V4-107 (B3) : la même exclusion que toute zone ; l'appelant ne propose que des présents pris dans la zone.
  return exclureChoisies(p.choisies, p.choisies, 1 + Math.max(0, p.niveauDuSort)).epargnees;
}

const MOTS_EPARGNE = /\b(en epargnant|epargnant|j'epargne|epargne|sauf|excepte|sans toucher|en evitant)\b/;

/**
 * En solo, la phrase choisit les épargnés : les présents nommés après « en
 * épargnant », « sauf », « sans toucher »… Rendus dans l'ordre de `presents`.
 */
export function epargnesDansLaPhrase(texte: string, presents: readonly string[]): string[] {
  const t = sansAccents(texte);
  const m = MOTS_EPARGNE.exec(t);
  if (!m) return [];
  const suite = t.slice(m.index + m[0].length);
  // V4-134 : un nom entier (bordé par autre chose qu'une lettre ou un chiffre), et pas seulement
  // dans un nom plus long qui est aussi présent (« Gobelin 2 » n'épargne pas « Gobelin »).
  const occurrences = (nom: string): [number, number][] => {
    const cle = sansAccents(nom);
    const res: [number, number][] = [];
    if (cle.length === 0) return res;
    for (let i = suite.indexOf(cle); i >= 0; i = suite.indexOf(cle, i + 1)) {
      const avant = suite[i - 1] ?? " ";
      const apres = suite[i + cle.length] ?? " ";
      if (!/[\p{L}\p{N}]/u.test(avant) && !/[\p{L}\p{N}]/u.test(apres)) res.push([i, i + cle.length]);
    }
    return res;
  };
  const spans = new Map(presents.map((nom) => [nom, occurrences(nom)] as const));
  return presents.filter((nom) => {
    const miennes = spans.get(nom) ?? [];
    return miennes.some(([d, f]) => !presents.some((autre) => autre !== nom && autre.length > nom.length && (spans.get(autre) ?? []).some(([d2, f2]) => d2 <= d && f <= f2)));
  });
}

/** La phrase demande-t-elle la Surcharge ? « je surcharge », « en surcharge », « à pleine puissance ». */
export function surchargeDemandee(texte: string): boolean {
  return /\bsurcharg|\bpleine puissance\b|\bpuissance maximale\b|\boverchannel/.test(sansAccents(texte));
}

/** Surcharge : un sort de magicien qui inflige des dégâts, lancé avec un emplacement de niveau 1 à 5. */
export function surchargePermise(p: { actif: boolean; sortDeMagicien: boolean; aDesDegats: boolean; niveauEmplacement: number }): boolean {
  return p.actif && p.sortDeMagicien && p.aDesDegats && p.niveauEmplacement >= 1 && p.niveauEmplacement <= 5;
}

/**
 * Le contrecoup de la Surcharge, juste après le lancer : rien la première fois
 * depuis le dernier repos long ; puis 2d12 nécrotiques par niveau
 * d'emplacement, un d12 de plus par niveau à chaque fois suivante. Ignore
 * Résistance et Immunité.
 */
export function contrecoupSurcharge(usagesAvant: number, niveauEmplacement: number): { count: number; faces: 12 } | null {
  if (usagesAvant < 1) return null;
  return { count: (usagesAvant + 1) * niveauEmplacement, faces: 12 };
}

/** La clé d'un usage gratuit dans `runtime_state.resources` (Sorts de prédilection, Initié à la magie…). */
export const FREE_CAST_PREFIX = "free-cast:";
export function freeCastKey(spellKey: string, freeCast?: Pick<FreeCast, "pool">): string {
  // V4-167 : un compteur partagé (Ressourcement) porte le nom de sa réserve, pas celui du sort.
  return `${FREE_CAST_PREFIX}${freeCast?.pool ?? spellKey}`;
}

/**
 * V4-197 (Échappatoire brumeuse) — les usages gratuits comme ressources d'activation (`free-cast:<sort>`, leur nombre
 * en maximum) : une aptitude peut lancer le sort en dépensant l'un d'eux (« lancer foulée brumeuse en Réaction »,
 * sans emplacement, sur le quota de la Foulée des fées). L'à-volonté n'en donne aucune.
 */
export function ressourcesDesLancersGratuits(accordes: readonly { key: string; freeCast?: FreeCastResolu }[]): { key: string; max: number }[] {
  const out = accordes.flatMap((g) => (g.freeCast && typeof g.freeCast.uses === "number" ? [{ key: freeCastKey(g.key, g.freeCast), max: g.freeCast.uses }] : []));
  return out.filter((t, i) => out.findIndex((x) => x.key === t.key) === i);
}

/** Les usages gratuits que le repos recharge ; l'à-volonté (Maîtrise des sorts) n'en compte aucun. Une réserve partagée ne compte qu'une fois. */
export function freeCastTrackers(accordes: readonly { key: string; freeCast?: FreeCastResolu }[]): { key: string; recharge: "short_rest" | "long_rest" }[] {
  const out = accordes.flatMap((g) => (g.freeCast && g.freeCast.uses !== "at_will" ? [{ key: freeCastKey(g.key, g.freeCast), recharge: g.freeCast.refresh }] : []));
  return out.filter((t, i) => out.findIndex((x) => x.key === t.key) === i);
}

/** La phrase demande-t-elle de dépenser un emplacement plutôt que l'usage gratuit ? */
export function emplacementDemande(texte: string): boolean {
  return /\b(avec|en depensant|en utilisant) un emplacement\b/.test(sansAccents(texte));
}

/**
 * Un sort accordé avec un lancer gratuit part-il sans emplacement ? Seulement
 * à son propre niveau (« au niveau le plus bas », « au niveau 3 ») ; au-dessus,
 * l'emplacement se dépense. L'à-volonté ne compte rien ; un usage compté part
 * d'abord, sauf si le joueur demande l'emplacement. `ressource` : la clé à
 * incrémenter.
 */
export function lancerSansEmplacement(p: {
  accorde: { key: string; freeCast?: FreeCastResolu } | undefined;
  utilises: number;
  niveauDuSort: number;
  niveauEmplacement: number;
  emplacementDemande: boolean;
  maitrise: number;
  /** V4-110 : la lumière à la place du lanceur, quand le lancer gratuit en dépend (Maître des ombres). Inconnue : pas de condition lue. */
  lumiere?: "bright" | "dim" | "dark" | null;
}): { gratuit: boolean; ressource: string | null } {
  const fc = p.accorde?.freeCast;
  if (!fc || !p.accorde || p.niveauDuSort < 1 || p.niveauEmplacement !== p.niveauDuSort) return { gratuit: false, ressource: null };
  if (fc.in_lighting && p.lumiere && !fc.in_lighting.includes(p.lumiere)) return { gratuit: false, ressource: null };
  if (fc.uses === "at_will") return { gratuit: true, ressource: null };
  if (p.emplacementDemande) return { gratuit: false, ressource: null };
  const max = fc.uses === "proficiency" ? p.maitrise : fc.uses;
  return p.utilises < max ? { gratuit: true, ressource: freeCastKey(p.accorde.key, fc) } : { gratuit: false, ressource: null };
}
