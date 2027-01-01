import type { PratiqueVue } from "@/src/core/rules/fichePratique";
import { cleDeLangue, heuresPour, niveauDe } from "@/src/core/rules/pratique";

/**
 * V5-42 — l'écran de fin de séance : le MJ répartit des heures de pratique,
 * à toute la table et à chaque personne. Logique pure ; le serveur recompte
 * et écrit (`/actions/practice`).
 */

/** Une compétence, ou une langue déjà entamée, qu'on peut faire progresser. */
export interface CompetenceAFaireProgresser {
  /** La clé qu'attend le serveur. */
  key: string;
  name: string;
  family: string;
  hours: number;
}
export function competencesAFaireProgresser(vue: PratiqueVue): CompetenceAFaireProgresser[] {
  return [
    ...vue.familles.flatMap((f) => f.competences.map((c) => ({ key: c.fiche ? c.key : cleDeLangue(c.key), name: c.name, family: c.family, hours: c.hours }))),
    ...vue.dormantes.map((c) => ({ key: c.key, name: c.name, family: c.family, hours: 0 })),
  ];
}

/** Ce que toutes ces personnes peuvent travailler ensemble : une langue n'y est que si chacune l'a entamée. */
export function competencesCommunes(vues: readonly PratiqueVue[]): Omit<CompetenceAFaireProgresser, "hours">[] {
  const [premiere, ...autres] = vues.map(competencesAFaireProgresser);
  return (premiere ?? []).filter((c) => autres.every((l) => l.some((x) => x.key === c.key))).map(({ key, name, family }) => ({ key, name, family }));
}

export interface LigneDHeures {
  key: string;
  texte: string;
}
/** À qui vont les lignes : `TOUTE_LA_TABLE`, ou l'identifiant d'une personne. */
export const TOUTE_LA_TABLE = "table";
export type SaisieDHeures = Readonly<Record<string, readonly LigneDHeures[]>>;

/** Des heures, demi-heures comprises ; le signe moins en retire. `null` : pas un nombre utilisable. */
export function lireHeures(texte: string): number | null {
  const net = texte.trim().replace(",", ".");
  if (!/^[+-]?\d+(\.\d{1,2})?$/.test(net)) return null;
  const h = Number(net);
  return h !== 0 && Math.abs(h) <= 100_000 ? h : null;
}

export interface OctroiVu {
  key: string;
  name: string;
  hours: number;
  avant: number;
  apres: number;
  /** Les heures qui manqueront encore avant le niveau d'après. */
  reste: number;
}
/** Ce que reçoit cette personne : les lignes de toute la table et les siennes, ajoutées par compétence. */
export function octroisDe(vue: PratiqueVue, saisie: SaisieDHeures, entityId: string): OctroiVu[] {
  const total = new Map<string, number>();
  for (const l of [...(saisie[TOUTE_LA_TABLE] ?? []), ...(saisie[entityId] ?? [])]) total.set(l.key, (total.get(l.key) ?? 0) + (lireHeures(l.texte) ?? 0));
  return competencesAFaireProgresser(vue).flatMap((c): OctroiVu[] => {
    const hours = total.get(c.key) ?? 0;
    if (hours === 0) return [];
    const heures = Math.max(0, c.hours + hours);
    const apres = niveauDe(heures);
    return [{ key: c.key, name: c.name, hours, avant: niveauDe(c.hours), apres, reste: Math.round((heuresPour(apres + 1) - heures) * 10) / 10 }];
  });
}

/** Une ligne au nombre illisible retient l'envoi. */
export const saisieLisible = (saisie: SaisieDHeures, qui: readonly string[]): boolean => [TOUTE_LA_TABLE, ...qui].every((x) => (saisie[x] ?? []).every((l) => lireHeures(l.texte) !== null));
