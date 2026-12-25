import { DAY_MINUTES, type GameTime } from "./scene";
import { contientParole } from "../ai/npcAddressed";

/**
 * V3.2-18 — L'horloge suit l'histoire (ADR 0112).
 *
 * Deux sources de durée, et le moteur tranche toujours :
 *
 * 1. **Le joueur l'écrit** (« je fais ces trois heures de travail ») : un
 *    lexique fermé la lit, et l'horloge avance AVANT la narration. Marche
 *    sans aucune IA.
 * 2. **Sinon, la table du moteur** (`minutesDuGeste`, V4-20) : un geste, un
 *    changement de pièce, un lieu voisin, le temps de parole, une heure au
 *    plus, avant le récit (rien en combat). Une ellipse (des heures, une
 *    nuit) est une décision de la personne qui joue, jamais de l'IA :
 *    décidé par l'auteur le 26 novembre 2026 (ADR 0112, amendement).
 *
 * S'y ajoute le temps de parole : un tour où l'on parle dure au moins deux
 * minutes. Toutes ces fonctions sont pures : aucune ne lit l'heure réelle,
 * aucune n'écrit.
 */

/** Ce que le joueur a écrit : une durée en minutes, ou « jusqu'au matin » (dépend de l'heure, résolu plus tard). */
export type DureeExplicite = { kind: "minutes"; minutes: number } | { kind: "until_morning" };

/** Une journée au plus : une faute de frappe (« 300 heures ») ne fait pas vieillir la partie d'un an. */
export const MAX_EXPLICIT_MINUTES = DAY_MINUTES;

/** L'heure du « matin » : celle où la lumière redevient « plein jour » moins une heure (`lightingAt`). */
export const MORNING_HOUR = 7;

export const NOMBRES: Record<string, number> = {
  un: 1,
  une: 1,
  deux: 2,
  trois: 3,
  quatre: 4,
  cinq: 5,
  six: 6,
  sept: 7,
  huit: 8,
  neuf: 9,
  dix: 10,
  onze: 11,
  douze: 12,
  quinze: 15,
  vingt: 20,
  trente: 30,
  quarante: 40,
  "quarante-cinq": 45,
  cinquante: 50,
  soixante: 60,
};

const NOMBRE = `(\\d{1,3}|${Object.keys(NOMBRES)
  .sort((a, b) => b.length - a.length)
  .join("|")})`;

/** Une heure du jour (« à 8 h », « vers huit heures ») n'est pas une durée. */
const PREFIXE_HEURE_DU_JOUR = /(?:\b(?:a|vers|des|avant|apres|jusqu'a)\s+)$/;

function normaliser(texte: string): string {
  return texte
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[’]/g, "'")
    .toLowerCase();
}

function valeur(mot: string): number {
  return /^\d+$/.test(mot) ? Number(mot) : (NOMBRES[mot] ?? 0);
}

/** La durée écrite par le joueur, ou `null`. La première trouvée l'emporte. */
export function dureeExplicite(texte: string): DureeExplicite | null {
  const t = normaliser(texte);
  if (/\b(jusqu'au matin|toute la nuit|jusqu'a l'aube|jusqu'au lever du jour|jusqu'au lendemain)\b/.test(t)) return { kind: "until_morning" };
  if (/\bdemi-heure\b/.test(t)) return { kind: "minutes", minutes: 30 };
  if (/\bquart d'heure\b/.test(t)) return { kind: "minutes", minutes: 15 };

  const heures = new RegExp(`(?<![\\p{L}\\d])${NOMBRE}\\s*(?:heures?|h)(?![\\p{L}])(\\s+et\\s+demie)?`, "u");
  const h = heures.exec(t);
  if (h && !PREFIXE_HEURE_DU_JOUR.test(t.slice(0, h.index))) {
    const minutes = valeur(h[1]!) * 60 + (h[2] ? 30 : 0);
    if (minutes > 0) return { kind: "minutes", minutes: Math.min(minutes, MAX_EXPLICIT_MINUTES) };
  }
  const minutesRe = new RegExp(`(?<![\\p{L}\\d])${NOMBRE}\\s*(?:minutes?|min)(?![\\p{L}])`, "u");
  const m = minutesRe.exec(t);
  if (m && !PREFIXE_HEURE_DU_JOUR.test(t.slice(0, m.index))) {
    const minutes = valeur(m[1]!);
    if (minutes > 0) return { kind: "minutes", minutes: Math.min(minutes, MAX_EXPLICIT_MINUTES) };
  }
  return null;
}

/** Minutes jusqu'au prochain `MORNING_HOUR` h 00 : avant l'aube, c'est le jour même ; sinon le lendemain. */
export function minutesJusquAuMatin(time: GameTime): number {
  const maintenant = time.hour * 60 + time.minute;
  const matin = MORNING_HOUR * 60;
  return maintenant < matin ? matin - maintenant : DAY_MINUTES - maintenant + matin;
}

/** Résout une durée explicite en minutes, à l'heure donnée. */
export function minutesExplicites(duree: DureeExplicite, time: GameTime): number {
  return duree.kind === "until_morning" ? minutesJusquAuMatin(time) : duree.minutes;
}

/**
 * V4-20 — La durée d'un geste, par type : la table du moteur, à la place de
 * la durée que l'IA proposait (`elapsed`). La marche dans les rues d'une
 * ville s'ajoute à part (`marcherEnVille`), comme la fouille de toute la
 * pièce (`searchMinutes`).
 */
export const MINUTES_PAR_GESTE = {
  /** Un geste simple, un regard, une fouille « ici ». */
  geste: 1,
  /** Passer d'une pièce à l'autre du lieu. */
  piece: 1,
  /** Aller à un lieu voisin (la forge d'à côté, l'écurie). */
  lieu: 2,
} as const;

/** Une heure au plus : une ellipse est toujours le choix de la personne qui joue (ADR 0112). */
export const MAX_MINUTES_DU_GESTE = 60;

/** Le temps que prend le geste du tour, hors combat : le plus long du trajet et de la parole, borné. */
export function minutesDuGeste(p: { texte: string; deplacement: "piece" | "lieu" | null; enCombat: boolean }): number {
  if (p.enCombat) return 0;
  const trajet = p.deplacement ? MINUTES_PAR_GESTE[p.deplacement] : MINUTES_PAR_GESTE.geste;
  const parole = contientParole(p.texte) ? minutesDeParole(compterMots(p.texte)) : 0;
  return Math.min(MAX_MINUTES_DU_GESTE, Math.max(trajet, parole));
}

/** Un tour où l'on parle : deux minutes au moins, plus une par tranche de cent mots échangés. */
export function minutesDeParole(motsEchanges: number): number {
  return 2 + Math.floor(Math.max(0, motsEchanges) / 100);
}

/** Le nombre de mots d'un texte, pour `minutesDeParole`. */
export function compterMots(texte: string): number {
  return texte.split(/\s+/).filter((m) => /[\p{L}\p{N}]/u.test(m)).length;
}

/** Une durée lisible : « 8 h », « 3 h 05 », « 12 min ». */
export function libelleDuree(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, "0")}`;
}

/** Le fait que la narration reçoit quand le moteur a fait passer le temps : la durée et l'heure atteinte, jamais à recalculer. */
export function phraseDuree(minutes: number, apres: GameTime): string {
  return `${libelleDuree(minutes)} passent. Il est maintenant ${String(apres.hour).padStart(2, "0")}h${String(apres.minute).padStart(2, "0")} (jour ${apres.day}).`;
}

/** La phrase de `phraseDuree`, reconnue : la ligne du tour montre déjà l'heure, elle ne la répète pas. */
export function estPhraseDuree(ligne: string): boolean {
  return /^.+ passent\. Il est maintenant \d{2}h\d{2} \(jour \d+\)\.$/.test(ligne);
}

/** Règles 2024 : un round de combat dure 6 secondes. */
export const SECONDES_PAR_ROUND = 6;

/** Le temps qu'un combat a pris, en minutes entières (arrondi au-dessus) : dix rounds font une minute. */
export function minutesDeCombat(rounds: number): number {
  if (!Number.isFinite(rounds) || rounds <= 0) return 0;
  return Math.ceil((rounds * SECONDES_PAR_ROUND) / 60);
}
