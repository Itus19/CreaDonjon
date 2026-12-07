/**
 * V3.2-154 — L'aveu d'un PNJ, et ce qui a changé son attitude.
 *
 * **L'aveu.** Les secrets du MJ donnés à la narration (ADR 0117) listent ce
 * qu'un présent pourrait confier : ses aspirations, ses lignes et ses
 * limites encore inconnues du personnage, chacune avec un repère, qui est sa
 * facette de psyché (`aspiration:<id>`, `line:<rang>`, `limit:<rang>`). Quand
 * la narration le fait confier, elle cite le repère (`npc_confide`) ; le
 * moteur le juge contre la fiche (`jugerAveu`) : un repère inventé est
 * refusé, jamais deviné d'après un texte. L'IA propose, le moteur décide.
 *
 * **Ce qui a changé son attitude.** Seuls les souvenirs du PNJ envers le
 * personnage dont il connaît la cause : ceux qu'un tour a écrits pendant que
 * ce PNJ était là (`session_event_id`, origine `ai` ou `player` : ces
 * auteurs n'écrivent que pour un présent), et qui changent ce qu'il ressent.
 * Le MJ, une intrigue, un héritage (`gm`, `system`) en sont exclus, comme une
 * façade seule, qui trahirait qu'il feint (ADR 0111). Ni axe ni chiffre :
 * la cause seule.
 *
 * Module PUR.
 */

import { SOUVENIR_ANNULE_PREFIXE } from "./ressentiDuGeste";

export interface PersonnaliteAvouable {
  aspirations: readonly { id: string; text: string; visibility: { level: string } }[];
  lines: readonly string[];
  limits: readonly string[];
}

export interface Confidence {
  repere: string;
  texte: string;
}

const lisibleDesJoueurs = (level: string) => level === "public" || level === "players";

/**
 * Ce que le PNJ pourrait encore confier : ni découvert (`known`), ni lisible
 * sur sa page (`lisibles.bloc` : le bloc `personality` est lisible de la
 * personne qui joue ; une aspiration l'est alors si la sienne l'est aussi).
 */
export function confidencesPossibles(p: { personality: PersonnaliteAvouable; known: ReadonlySet<string>; lisibles: { bloc: boolean } }): Confidence[] {
  const out: Confidence[] = [];
  for (const a of p.personality.aspirations) {
    const repere = `aspiration:${a.id}`;
    if (!p.known.has(repere) && !(p.lisibles.bloc && lisibleDesJoueurs(a.visibility.level))) out.push({ repere, texte: a.text });
  }
  if (!p.lisibles.bloc) {
    p.personality.lines.forEach((texte, i) => {
      if (!p.known.has(`line:${i}`)) out.push({ repere: `line:${i}`, texte });
    });
    p.personality.limits.forEach((texte, i) => {
      if (!p.known.has(`limit:${i}`)) out.push({ repere: `limit:${i}`, texte });
    });
  }
  return out;
}

/** La phrase des secrets du MJ : chaque élément entre crochets, et la consigne de citer le repère. `null` sans élément. */
export function texteDesConfidences(confidences: readonly Confidence[]): string | null {
  if (confidences.length === 0) return null;
  const liste = confidences.map((c) => `[${c.repere}] ${c.texte}`).join(" ; ");
  return `Ce qu'il garde pour lui et pourrait confier à qui a gagné sa confiance : ${liste}. S'il en confie un, signale-le dans npc_confide avec son repère exact, entre crochets ici.`;
}

export type RefusAveu = "repere_inconnu" | "deja_connu";

/** Le moteur juge un aveu : le repère doit nommer un élément de SA fiche, encore inconnu. */
export function jugerAveu(p: { repere: string; personality: PersonnaliteAvouable | null; known: ReadonlySet<string> }): { ok: true; facette: string } | { ok: false; raison: RefusAveu } {
  const repere = p.repere.trim();
  const pers = p.personality;
  const m = /^(aspiration|line|limit):(.+)$/.exec(repere);
  if (!pers || !m) return { ok: false, raison: "repere_inconnu" };
  const [, genre, cle] = m;
  const rang = /^\d{1,3}$/.test(cle!) ? Number(cle) : -1;
  const existe =
    genre === "aspiration" ? pers.aspirations.some((a) => a.id === cle) : genre === "line" ? rang >= 0 && rang < pers.lines.length : rang >= 0 && rang < pers.limits.length;
  if (!existe) return { ok: false, raison: "repere_inconnu" };
  if (p.known.has(repere)) return { ok: false, raison: "deja_connu" };
  return { ok: true, facette: repere };
}

/** « Comment tu le sais » d'un souvenir montré : le personnage était là. */
export const SOURCE_SOUVENIR = "Tu étais là, sous ses yeux";

export interface SouvenirBrut {
  summary: string;
  origin: string;
  session_event_id: string | null;
  deltas: unknown;
}

function ressentiChange(deltas: unknown): boolean {
  if (typeof deltas !== "object" || deltas === null) return false;
  return Object.values(deltas).some((v) => typeof v === "number" && v !== 0);
}

/**
 * « Ce qui a changé son attitude » : la cause des souvenirs qu'il tient d'un geste du personnage fait devant lui.
 *
 * V3.2-157 : un tour annulé laisse son souvenir (le journal est en ajout seul)
 * et en ajoute un compensatoire, d'origine `system`, lié au même tour et dont
 * le résumé commence par `SOUVENIR_ANNULE_PREFIXE`. Les gestes de ce tour ne
 * se montrent plus.
 */
export function souvenirsVusParLui(souvenirs: readonly SouvenirBrut[]): { texte: string; source: string }[] {
  const annules = new Set(
    souvenirs.filter((s) => s.origin === "system" && s.session_event_id !== null && s.summary.startsWith(SOUVENIR_ANNULE_PREFIXE)).map((s) => s.session_event_id)
  );
  return souvenirs
    .filter((s) => s.session_event_id !== null && !annules.has(s.session_event_id) && (s.origin === "ai" || s.origin === "player") && ressentiChange(s.deltas))
    .map((s) => ({ texte: s.summary, source: SOURCE_SOUVENIR }));
}
