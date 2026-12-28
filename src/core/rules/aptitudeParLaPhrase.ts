import { nommeDansLaPhrase } from "./clerc";
import { NOMBRES } from "./quantite";

/**
 * V4-197 — une aptitude de sous-classe qui se joue d'un clic à la table se dit
 * aussi au solo, par la phrase : « j'use de mon Châtiment d'exaltation, 8 à
 * Mira, le reste à moi ». Le moteur reconnaît l'activation à son nom ENTIER
 * (jamais un mot seul : « châtiment divin » n'est pas l'Exaltation), puis lit
 * le partage que la phrase dit, s'il y en a un.
 */

function plat(s: string): string {
  return ` ${s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()} `;
}

export type ActivationDite = { cle: string; id: string; label: string };

/** L'activation que la phrase nomme en entier ; le nom le plus long gagne. `null` : aucune. */
export function activationNommee<T extends ActivationDite>(texte: string, activations: readonly T[]): T | null {
  const t = plat(texte);
  const nommees = activations.filter((a) => plat(a.label).trim().length > 0 && t.includes(plat(a.label))).sort((a, b) => b.label.length - a.label.length);
  return nommees[0] ?? null;
}

const MOI = /\bmoi\b/;
const RESTE = /\b(le reste|tout le reste|tout|la totalite)\b/;

/**
 * Le partage dit dans la phrase, par cible : « N à X » (ou « pour X », « sur
 * X ») dans l'ordre de la phrase, borné par ce qui reste du total, puis « le
 * reste à X » ou « tout à X ». `moi` : l'identifiant du personnage, pour « à
 * moi ». `null` : la phrase ne dit aucun partage (le moteur partage à parts
 * égales).
 */
export function partsDansLaPhrase(
  texte: string,
  cibles: readonly { id: string; nom: string }[],
  moi: string | null,
  total: number,
): Record<string, number> | null {
  // Découpé sur la phrase d'origine : `plat` efface la ponctuation.
  const morceaux = texte.split(/[,;:]| et /).map((s) => plat(s)).filter((s) => s.trim().length > 0);
  const parts: Record<string, number> = {};
  let reste = Math.max(0, Math.floor(total));
  let pourLeReste: string | null = null;
  let dit = false;
  const qui = (m: string): string | null => {
    const i = nommeDansLaPhrase(m, cibles.map((c) => c.nom));
    if (i !== null) return cibles[i]!.id;
    return moi !== null && MOI.test(m) ? moi : null;
  };
  for (const m of morceaux) {
    const nombre = /\b(\d+)\b/.exec(m);
    const cible = qui(m);
    if (!cible) continue;
    if (nombre && / (a|pour|sur) /.test(m)) {
      const part = Math.min(reste, Number(nombre[1]));
      parts[cible] = (parts[cible] ?? 0) + part;
      reste -= part;
      dit = true;
    } else if (RESTE.test(m)) {
      pourLeReste = cible;
      dit = true;
    }
  }
  if (!dit) return null;
  if (pourLeReste !== null && reste > 0) parts[pourLeReste] = (parts[pourLeReste] ?? 0) + reste;
  return parts;
}

/**
 * V4-197 (Bastion de loi, Soldat des dieux) — la quantité qu'une activation fait choisir (`amount`), dite dans la phrase :
 * un nombre, en chiffres ou en lettres, devant « point(s) », « dé(s) » ou un dé (« d8 »). Rien de dit : `null`.
 */
export function quantiteDansLaPhrase(texte: string): number | null {
  const mots = Object.keys(NOMBRES).sort((a, b) => b.length - a.length).join("|");
  const m = new RegExp(`(?:^|[^\\p{L}\\d])(\\d{1,2}|${mots})\\s+(?:de\\s+(?:mes\\s+|ses\\s+)?)?(?:points?|dés?|d\\d{1,2})(?![\\p{L}\\d])`, "iu").exec(texte);
  if (!m) return null;
  const brut = m[1]!.toLowerCase();
  return /^\d+$/.test(brut) ? Number(brut) : (NOMBRES[brut] ?? null);
}
