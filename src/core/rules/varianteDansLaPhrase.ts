import { appliedEffectIds } from "../schemas/rule-blocks/effectVocabulary";
import type { EffectNode } from "./triggers";

/**
 * V4-195 — la variante d'un sort que la phrase du joueur nomme, en solo.
 *
 * Avant, le solo prenait la première variante d'un sort de sauvegarde ou de
 * compétence (Cécité/Surdité, Assistance, Malédiction…) : le joueur qui
 * écrivait « je l'assourdis » l'aveuglait. Ici, chaque variante se reconnaît à
 * ses mots : son nom, son identifiant et le nom de l'effet qu'elle pose
 * (« Surdité »). Un mot long se lit par son début, pour tolérer la conjugaison
 * (« aveugle », « aveuglé ») ; un mot court se lit entier (« force », pas
 * « forcera »). Les mots que toutes les variantes partagent (« Malédiction »)
 * ne désignent aucune d'elles. Aucune nommée : `null`, l'appelant garde son choix.
 */

export interface BlocAVariantes {
  variants: readonly { id: string; label: { fr?: string; en?: string }; effects: readonly unknown[] }[] | null;
  durable_effects: readonly { id: string; label: { fr?: string; en?: string } }[];
}

const MOTS_VIDES = new Set(["les", "des", "une", "sur", "avec", "pour", "dans", "aux", "the", "and", "with"]);
const LONGUEUR_DU_DEBUT = 6;

function sansAccents(texte: string): string {
  return texte.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

function motsDe(texte: string): string[] {
  return sansAccents(texte).split(/[^\p{L}]+/u).filter((m) => m.length > 0);
}

function motsDeLaVariante(bloc: BlocAVariantes, v: NonNullable<BlocAVariantes["variants"]>[number]): Set<string> {
  // Les nœuds viennent d'un bloc déjà validé par Zod (`zEffectsBlockData`) ; un nœud sans branche ne pose rien de plus.
  const poses = appliedEffectIds(v.effects as readonly EffectNode[]);
  const noms = [v.label.fr, v.label.en, v.id, ...poses.flatMap((id) => {
    const d = bloc.durable_effects.find((e) => e.id === id);
    return d ? [d.label.fr, d.label.en] : [];
  })];
  return new Set(noms.flatMap((n) => (n ? motsDe(n) : [])).filter((m) => m.length >= 3 && !MOTS_VIDES.has(m)));
}

function motTrouve(mot: string, phrase: readonly string[]): boolean {
  if (mot.length >= LONGUEUR_DU_DEBUT) {
    const debut = mot.slice(0, LONGUEUR_DU_DEBUT);
    return phrase.some((m) => m.startsWith(debut));
  }
  return phrase.includes(mot);
}

export function varianteDansLaPhrase(bloc: BlocAVariantes, texte: string): string | null {
  const variantes = bloc.variants ?? [];
  if (variantes.length === 0 || texte.trim() === "") return null;
  const phrase = motsDe(texte);
  const mots = variantes.map((v) => motsDeLaVariante(bloc, v));
  const partages = new Set([...(mots[0] ?? [])].filter((m) => mots.every((s) => s.has(m))));
  let meilleure: string | null = null;
  let score = 0;
  variantes.forEach((v, i) => {
    const n = [...mots[i]!].filter((m) => !partages.has(m) && motTrouve(m, phrase)).length;
    if (n > score) {
      score = n;
      meilleure = v.id;
    }
  });
  return meilleure;
}
