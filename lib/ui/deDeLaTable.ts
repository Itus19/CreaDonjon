import type { AdvantageState } from "@/src/core/rules/action";

/**
 * V4-159 — « Dé de la table » dans l'outil de dés : la logique pure de la saisie.
 * On saisit le dé nu (jamais le total) ; le serveur ajoute bonus, avantage et dés en plus.
 * Le composant reste mince : il demande ici combien de champs afficher et ce qu'il envoie.
 */

/** Un dé saisi, tel que le serveur l'attend dans `tableDice`. */
export interface DeSaisiUi {
  faces: number;
  value: number;
}

/** Ce que le jet laisse saisir : une forme de dé, un nombre de dés. */
export interface SaisieDeLaTable {
  faces: number;
  /** Nombre de dés de la formule (dés doublés compris, pour un coup critique). */
  nombre: number;
  /** Un jet d'attaque : le d20 est exigé (un champ, deux avec l'avantage ou le désavantage). Sinon, un dé laissé vide est omis. */
  d20: boolean;
}

const FORMES = [4, 6, 8, 10, 12, 20, 100];
/** Le serveur accepte 40 dés au plus ; la formule principale en compte 20 au plus, doublés au critique. */
const MAX_DES = 40;

/**
 * Ce que le jet laisse saisir, ou `null` (sort à sauvegarde, formule inconnue : rien à saisir).
 * Une touche : un d20. Des dégâts ou des soins : les dés de la formule principale, doublés au critique.
 */
export function saisieDeLaTable(p: { touche: boolean; kind: string; formule: string | null; critique?: boolean; testDIncantation?: boolean }): SaisieDeLaTable | null {
  if (p.touche && (p.kind === "attack" || p.kind === "spell_attack")) return { faces: 20, nombre: 1, d20: true };
  // V4-175 (esquisse 2A) : le test d'incantation de Dissipation de la magie, au vrai dé ; un sort de plus, le serveur lance.
  if (p.testDIncantation && p.kind === "spell_effect") return { faces: 20, nombre: 1, d20: false };
  if (p.kind !== "damage" && p.kind !== "heal") return null;
  const m = p.formule ? /(\d+)\s*d\s*(\d+)/i.exec(p.formule) : null;
  if (!m) return null;
  const faces = Number(m[2]);
  const nombre = Math.min(20, Number(m[1])) * (p.critique ? 2 : 1);
  if (!FORMES.includes(faces) || nombre < 1) return null;
  return { faces, nombre: Math.min(MAX_DES, nombre), d20: false };
}

/** Le nombre de champs à afficher : deux d20 avec l'avantage ou le désavantage. */
export function nombreDeChamps(s: SaisieDeLaTable, avantage: AdvantageState): number {
  return s.d20 && avantage !== "normal" ? 2 : s.nombre;
}

/** Un champ : vide, ou un entier de 1 à `faces`. */
export function valeurDeChamp(texte: string, faces: number): number | null | "invalide" {
  const t = texte.trim();
  if (t === "") return null;
  if (!/^\d{1,3}$/.test(t)) return "invalide";
  const n = Number(t);
  return n >= 1 && n <= faces ? n : "invalide";
}

/**
 * Les dés à envoyer. `valide` : aucune valeur hors bornes ; un d20 d'attaque est complet ; des dégâts,
 * au moins un dé saisi (les vides sont omis, le serveur lance le reste).
 */
export function desDeLaTable(s: SaisieDeLaTable, avantage: AdvantageState, champs: readonly string[]): { des: DeSaisiUi[]; valide: boolean } {
  const total = nombreDeChamps(s, avantage);
  const des: DeSaisiUi[] = [];
  let horsBornes = false;
  for (let i = 0; i < total; i++) {
    const v = valeurDeChamp(champs[i] ?? "", s.faces);
    if (v === "invalide") horsBornes = true;
    else if (v !== null) des.push({ faces: s.faces, value: v });
  }
  const complet = s.d20 ? des.length === total : des.length >= 1;
  return { des, valide: !horsBornes && complet };
}
