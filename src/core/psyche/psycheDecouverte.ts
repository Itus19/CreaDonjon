import { PERSONALITY_POLES_FR, WORLDVIEW_POLES_FR } from "@/src/i18n/fr";
import type { FaconDePrononcer } from "../plume/voix";
import { texteDeParole } from "../rules/observations";
import { bandTierFor } from "./bands";
import { PERSONALITY_POLE_KEYS, WORLDVIEW_POLE_KEYS, type PersonalityPoleKey, type WorldviewPoleKey } from "./keys";
import { poleBandLabel } from "./poles";

/**
 * V3.2-63 (ADR 0120 §7) — La psyché d'un PNJ telle que le personnage la
 * connaît : seulement ce qui est découvert, chaque élément avec « comment tu
 * le sais ».
 *
 * Les facettes de psyché vivent dans la même table que celles de la fiche
 * (`entity_facet_discoveries`) : `pole:<clé>` (tempérament),
 * `worldview:<clé>` (convictions), `aspiration:<id>`, `line:<rang>`,
 * `limit:<rang>`, `speech` (façon de parler, V3.2-64).
 *
 * Un bloc que la personne qui joue peut lire (visibilité du wiki) compte
 * comme connu, sauf ses aspirations réservées au MJ : celles-là ne se
 * montrent qu'une fois découvertes (Perspicacité, `psycheRevealedByInsight`).
 *
 * Module PUR.
 */

export type PsycheSource = string;

/** « Comment tu le sais » d'un élément lu sur la page elle-même. */
export const SOURCE_PAGE = "Sa page le dit";
/** Repli, quand la découverte n'a pas laissé de trace lisible. */
export const SOURCE_INCONNUE = "Découvert en jouant";

const PSYCHE_FACET = new RegExp(
  `^(?:speech|pole:(?:${PERSONALITY_POLE_KEYS.join("|")})|worldview:(?:${WORLDVIEW_POLE_KEYS.join("|")})|aspiration:[A-Za-z0-9_-]{1,64}|(?:line|limit):\\d{1,3})$`
);

export function isPsycheFacet(value: string): boolean {
  return PSYCHE_FACET.test(value);
}

type Visibilite = { level: string };

export interface PsychePersonnalite {
  poles: readonly { key: PersonalityPoleKey; value: number }[];
  aspirations: readonly { id: string; text: string; intensity: number; visibility: Visibilite }[];
  lines: readonly string[];
  limits: readonly string[];
  speech: { register: string; tics: readonly string[]; voice?: FaconDePrononcer | null };
}

export interface PsycheConvictions {
  poles: readonly { key: WorldviewPoleKey; value: number }[];
}

/** Le pôle non neutre le plus marqué qu'on ne connaît pas encore. */
function plusMarque<K extends string>(poles: readonly { key: K; value: number }[], prefixe: string, known: ReadonlySet<string>): string | null {
  const p = [...poles]
    .filter((x) => bandTierFor(x.value) !== "neutral" && !known.has(`${prefixe}:${x.key}`))
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))[0];
  return p ? `${prefixe}:${p.key}` : null;
}

/**
 * Ce qu'un jet de Perspicacité réussi fait percevoir, selon la marge (total
 * moins DD) : à 0, le trait de tempérament le plus marqué ; à 5, en plus,
 * l'aspiration la plus forte qu'il cache ; à 10, en plus, une conviction et
 * une ligne qu'il ne franchit pas. Le moteur choisit, jamais l'IA.
 */
export function psycheRevealedByInsight(p: { margin: number; personality: PsychePersonnalite | null; worldview: PsycheConvictions | null; known: ReadonlySet<string> }): string[] {
  if (p.margin < 0) return [];
  const out: string[] = [];
  const pole = p.personality ? plusMarque(p.personality.poles, "pole", p.known) : null;
  if (pole) out.push(pole);
  if (p.margin >= 5 && p.personality) {
    const aspiration = [...p.personality.aspirations].filter((a) => !p.known.has(`aspiration:${a.id}`)).sort((a, b) => b.intensity - a.intensity)[0];
    if (aspiration) out.push(`aspiration:${aspiration.id}`);
  }
  if (p.margin >= 10) {
    const conviction = p.worldview ? plusMarque(p.worldview.poles, "worldview", p.known) : null;
    if (conviction) out.push(conviction);
    if (p.personality) {
      const ligne = p.personality.lines.findIndex((_, i) => !p.known.has(`line:${i}`));
      const limite = p.personality.limits.findIndex((_, i) => !p.known.has(`limit:${i}`));
      if (ligne >= 0) out.push(`line:${ligne}`);
      else if (limite >= 0) out.push(`limit:${limite}`);
    }
  }
  return out;
}

export interface ElementPsyche {
  texte: string;
  source: PsycheSource;
}

export interface PsycheDecouverte {
  temperament: (ElementPsyche & { key: PersonalityPoleKey })[];
  convictions: (ElementPsyche & { key: WorldviewPoleKey })[];
  aspirations: (ElementPsyche & { id: string })[];
  lignes: ElementPsyche[];
  limites: ElementPsyche[];
  parle: ElementPsyche | null;
  /** V3.2-154 — « Ce qui a changé son attitude » : la cause des souvenirs nés d'un geste du personnage vu par ce PNJ (`souvenirsVusParLui`). */
  attitude: ElementPsyche[];
}

/**
 * La vue envoyée à l'écran : rien qui ne soit découvert ou lisible sur la
 * page (règle 5). `null` quand le personnage ne sait rien de sa psyché.
 * `sources` : « comment tu le sais » de chaque facette découverte.
 */
export function vuePsyche(p: {
  personality: PsychePersonnalite | null;
  worldview: PsycheConvictions | null;
  known: ReadonlySet<string>;
  /** Les blocs `personality` et `worldview` sont lisibles de la personne qui joue (visibilité du wiki). */
  blocsVisibles: boolean;
  sources: ReadonlyMap<string, PsycheSource>;
  /** V3.2-154 — déjà filtrés par `souvenirsVusParLui` (src/core/psyche/aveux.ts). */
  souvenirs?: readonly ElementPsyche[];
}): PsycheDecouverte | null {
  const connu = (facette: string, lisible: boolean): PsycheSource | null =>
    p.known.has(facette) ? (p.sources.get(facette) ?? SOURCE_INCONNUE) : lisible ? SOURCE_PAGE : null;
  const vue: PsycheDecouverte = { temperament: [], convictions: [], aspirations: [], lignes: [], limites: [], parle: null, attitude: [...(p.souvenirs ?? [])] };
  const pers = p.personality;
  if (pers) {
    for (const pole of [...pers.poles].sort((a, b) => Math.abs(b.value) - Math.abs(a.value))) {
      const neutre = bandTierFor(pole.value) === "neutral";
      const source = connu(`pole:${pole.key}`, p.blocsVisibles && !neutre);
      if (source) vue.temperament.push({ key: pole.key, texte: poleBandLabel(PERSONALITY_POLES_FR[pole.key], pole.value), source });
    }
    for (const a of pers.aspirations) {
      const source = connu(`aspiration:${a.id}`, p.blocsVisibles && (a.visibility.level === "public" || a.visibility.level === "players"));
      if (source) vue.aspirations.push({ id: a.id, texte: a.text, source });
    }
    pers.lines.forEach((texte, i) => {
      const source = connu(`line:${i}`, p.blocsVisibles);
      if (source) vue.lignes.push({ texte, source });
    });
    pers.limits.forEach((texte, i) => {
      const source = connu(`limit:${i}`, p.blocsVisibles);
      if (source) vue.limites.push({ texte, source });
    });
    const parole = texteDeParole(pers.speech);
    const source = parole !== null ? connu("speech", p.blocsVisibles) : null;
    if (parole !== null && source) vue.parle = { texte: parole, source };
  }
  for (const pole of [...(p.worldview?.poles ?? [])].sort((a, b) => Math.abs(b.value) - Math.abs(a.value))) {
    const neutre = bandTierFor(pole.value) === "neutral";
    const source = connu(`worldview:${pole.key}`, p.blocsVisibles && !neutre);
    if (source) vue.convictions.push({ key: pole.key, texte: poleBandLabel(WORLDVIEW_POLES_FR[pole.key], pole.value), source });
  }
  const vide = vue.temperament.length + vue.convictions.length + vue.aspirations.length + vue.lignes.length + vue.limites.length + vue.attitude.length === 0 && vue.parle === null;
  return vide ? null : vue;
}
