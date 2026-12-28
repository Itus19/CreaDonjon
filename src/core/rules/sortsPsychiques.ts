import { canonicalSchool } from "./afterSpell";
import { ecolesDuSort } from "./porteeDeLEcole";

/**
 * V4-197 (Sorts psychiques) — deux libertés qu'une aptitude donne sur les sorts d'une liste de classe, déclarées
 * par des modificateurs de la fiche d'aptitude (rien n'est stocké, la fiche les relit) :
 *
 * - `spell_damage_to.<type>.<liste>` : un sort de cette liste qui inflige des dégâts peut les infliger dans ce type
 *   (tous ses dégâts, ceux d'une variante choisie compris) ;
 * - `spell_no_vs.<liste>.<école>` : un sort de cette liste et de cette école (clé anglaise en minuscules :
 *   `enchantment`) se lance sans composante verbale ni somatique (la matérielle reste).
 *
 * Pur : les trois lanceurs (fiche, table, solo) lisent ici ce que la fiche permet.
 */
export interface SortVu {
  /** Les listes de classes du sort (`spell_casting.classes`). */
  classLists?: readonly string[];
  /** L'école, en anglais ou en français ; `null` si inconnue. */
  school?: string | null;
  /** Le sort inflige des dégâts (sa formule, ou une variante). */
  inflige?: boolean;
  /** V4-197 (Créatures fantasmagoriques) : sa clé, pour les écoles qu'une aptitude lui permet de prendre. */
  cle?: string;
}

/** Une fiche partielle (un test, un PNJ) peut n'avoir aucun modificateur. */
type AvecModificateurs = { modifiers?: readonly { target: string; value?: unknown }[] };

const actif = (v: unknown) => v === undefined || (typeof v === "number" ? v > 0 : true);

/** Les types de dégâts que la fiche permet de donner à ce sort ; vide s'il n'inflige rien ou n'est d'aucune liste visée. */
export function typesDeConversion(features: readonly AvecModificateurs[], sort: SortVu): string[] {
  if (!sort.inflige) return [];
  const listes = sort.classLists ?? [];
  const out = new Set<string>();
  for (const f of features)
    for (const m of f.modifiers ?? []) {
      const lu = /^spell_damage_to\.([a-z]+)\.([a-z0-9_-]+)$/.exec(m.target);
      if (lu && actif(m.value) && listes.includes(lu[2]!)) out.add(lu[1]!);
    }
  return [...out];
}

/** Ce sort se lance-t-il sans composante verbale ni somatique, par une aptitude de la fiche ? */
export function sansComposantesVS(features: readonly AvecModificateurs[], sort: SortVu): boolean {
  const ecole = canonicalSchool(sort.school ?? null)?.toLowerCase();
  if (!ecole) return false;
  const listes = sort.classLists ?? [];
  return features.some((f) =>
    (f.modifiers ?? []).some((m) => {
      const lu = /^spell_no_vs\.([a-z0-9_-]+)\.([a-z]+)$/.exec(m.target);
      return lu !== null && actif(m.value) && listes.includes(lu[1]!) && lu[2] === ecole;
    }),
  );
}

/**
 * V4-197 (Illusions améliorées) : `spell_no_v.<liste>.<école>` ôte la seule composante verbale (la somatique reste) ;
 * la liste `any` : tout sort de l'école, de quelque liste qu'il vienne.
 * Vrai aussi quand la fiche ôte les deux (`spell_no_vs`).
 */
export function sansComposanteVerbale(features: readonly AvecModificateurs[], sort: SortVu): boolean {
  if (sansComposantesVS(features, sort)) return true;
  const ecoles = ecolesDuSort(features, sort.cle, sort.school);
  if (ecoles.length === 0) return false;
  const listes = sort.classLists ?? [];
  return features.some((f) =>
    (f.modifiers ?? []).some((m) => {
      const lu = /^spell_no_v\.([a-z0-9_-]+)\.([a-z]+)$/.exec(m.target);
      return lu !== null && actif(m.value) && (lu[1] === "any" || listes.includes(lu[1]!)) && ecoles.includes(lu[2]!);
    }),
  );
}

const sansAccents = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Les mots du solo qui demandent un type de dégâts (« en dégâts psychiques », « psychique »), parmi ceux permis. */
const MOTS: Readonly<Record<string, RegExp>> = {
  psychic: /\bpsychiques?\b/,
};

/** Le type nommé dans la phrase du joueur parmi `permis`, ou `null`. */
export function conversionDansLaPhrase(texte: string, permis: readonly string[]): string | null {
  const t = sansAccents(texte);
  return permis.find((type) => MOTS[type]?.test(t)) ?? null;
}
