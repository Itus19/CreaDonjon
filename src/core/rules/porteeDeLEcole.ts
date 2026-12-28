import { canonicalSchool } from "./afterSpell";
import type { ActivationBlockData } from "../schemas/rule-blocks/playable";

/**
 * V4-197 (Illusions améliorées) — « si un sort d'Illusion que vous lancez a une portée de 3 m ou plus, sa portée
 * augmente de 18 m ». Déclaré par un modificateur de la fiche d'aptitude, `spell_range.school.<école>` (clé anglaise
 * en minuscules : `illusion`), dont la valeur est les mètres ajoutés. Rien n'est stocké : la portée se recalcule à
 * chaque lecture (règle 16). Pur : la fiche, la table et les fenêtres de réaction lisent ici la même portée.
 */
type AvecModificateurs = { modifiers?: readonly { target: string; value?: unknown }[] };

/**
 * V4-197 (Créatures fantasmagoriques) — les écoles d'un sort pour la fiche : la sienne (clé anglaise en minuscules), et
 * celles qu'une aptitude lui permet de prendre (`spell_school_also.<clé du sort>.<école>` : « vous pouvez changer son
 * école en Illusion »). Le changement ne retire rien au sort : il le fait seulement compter aussi dans l'autre école.
 */
export function ecolesDuSort(features: readonly AvecModificateurs[], cle: string | null | undefined, school: string | null | undefined): string[] {
  const out = new Set<string>();
  const propre = canonicalSchool(school ?? null)?.toLowerCase();
  if (propre) out.add(propre);
  if (cle)
    for (const f of features)
      for (const m of f.modifiers ?? []) {
        const lu = /^spell_school_also\.([a-z0-9-]+)\.([a-z]+)$/.exec(m.target);
        if (lu && lu[1] === cle && m.value !== 0 && m.value !== false) out.add(lu[2]!);
      }
  return [...out];
}

/** Les mètres que la fiche ajoute à la portée des sorts de cette école (ou des écoles que le sort peut prendre) ; 0 sans école connue. */
export function bonusDePorteeDeLEcole(features: readonly AvecModificateurs[], school: string | null | undefined, cle?: string | null): number {
  const ecoles = ecolesDuSort(features, cle, school);
  let meilleur = 0;
  for (const ecole of ecoles) {
    let total = 0;
    for (const f of features)
      for (const m of f.modifiers ?? []) if (m.target === `spell_range.school.${ecole}` && typeof m.value === "number") total += m.value;
    meilleur = Math.max(meilleur, total);
  }
  return meilleur;
}

/** Une portée d'au moins 3 m s'allonge du bonus ; le contact et la portée personnelle ne changent pas. */
export function porteeAllongee(base: number, bonus: number): number {
  return bonus > 0 && base >= 3 ? base + bonus : base;
}

/** Le bloc d'activation d'un sort, ses portées allongées (une copie : le bloc lu reste intact). */
export function avecLaPorteeDeLEcole(bloc: ActivationBlockData, bonus: number): ActivationBlockData {
  if (bonus <= 0) return bloc;
  return {
    ...bloc,
    activations: bloc.activations.map((a) =>
      a.targets.range ? { ...a, targets: { ...a.targets, range: { ...a.targets.range, value: porteeAllongee(a.targets.range.value, bonus) } } } : a,
    ),
  };
}
