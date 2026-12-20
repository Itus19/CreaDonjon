import { normalizeForMatching } from "../linker/normalize";
import type { Repartition } from "./effectList";

/**
 * V4-118 (H4, esquisse solo B) — la répartition d'une réserve de dégâts, lue
 * dans la phrase du solo. Le joueur écrit avant de connaître la réserve : la
 * phrase ne porte donc pas de nombre, seulement une consigne que le moteur
 * applique une fois les dés lancés :
 * - « tout sur le chef », « le plus sur le chef », « surtout sur le chef » :
 *   cette cible d'abord, le reste aux autres à parts égales ;
 * - « à parts égales », « également », « équitablement » : des parts égales.
 * Sans consigne, ou si la cible nommée n'est pas l'une des cibles, `null` :
 * la répartition par défaut s'applique.
 */

const EGAL = /\b(a parts egales|en parts egales|equitablement|egalement|de facon egale|de maniere egale)\b/;
const PRIORITE = /\b(?:tout|le plus(?: possible)?|l'essentiel|le gros|le maximum|surtout|en priorite|principalement)\s+(?:de\s+\S+\s+)?sur\s+(.+)/;
/** Ce qui clôt le nom de la cible visée : la ponctuation, ou la suite de la consigne. */
const FIN_DU_NOM = /[,.;:!?]|\s(?:et|puis|le reste|les autres|mais)\s/;
const MOTS_VIDES = new Set(["les", "des", "son", "sa", "ses", "mon", "ma", "mes", "ton", "ta", "tes", "leur", "une", "celui", "celle"]);

function motsDuNom(nom: string): string[] {
  return normalizeForMatching(nom)
    .split(/[^a-z0-9]+/)
    .filter((m) => (m.length >= 3 || /^\d+$/.test(m)) && !MOTS_VIDES.has(m));
}

export function repartitionDeLaPhrase(texte: string, cibles: readonly { id: string; nom: string }[]): Repartition | null {
  const phrase = normalizeForMatching(texte).replace(/[’`]/g, "'");
  const priorite = PRIORITE.exec(phrase);
  if (priorite) {
    const suite = priorite[1]!;
    const fin = FIN_DU_NOM.exec(suite);
    const segment = ` ${fin ? suite.slice(0, fin.index) : suite} `;
    const mots = new Set(segment.split(/[^a-z0-9]+/).filter(Boolean));
    // La cible dont le plus de mots du nom sont écrits ; deux à égalité (« gobelin » pour deux gobelins) : aucune.
    const scores = cibles.map((c) => ({ id: c.id, n: motsDuNom(c.nom).filter((m) => mots.has(m)).length })).filter((s) => s.n > 0);
    const meilleur = Math.max(0, ...scores.map((s) => s.n));
    const premieres = scores.filter((s) => s.n === meilleur);
    if (premieres.length === 1) return { priorite: premieres[0]!.id };
    return null;
  }
  return EGAL.test(phrase) ? { egal: true } : null;
}
