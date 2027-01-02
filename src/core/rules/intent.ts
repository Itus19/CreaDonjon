import { detectEntityReferences, type LinkableEntity } from "../linker/detect";
import { normalizeForMatching } from "../linker/normalize";
import { paroleDeRecherche } from "./atelierDeMagie";
import { paroleDEntrainement } from "./entrainement";

/**
 * V3-B1 — Lire une intention ecrite en francais, et n'en rien resoudre.
 *
 * Module PUR, et volontairement bete. Il rend une LECTURE de la phrase :
 * quelle action le joueur semble vouloir, sur qui, et sur quels mots cette
 * lecture s'appuie. Il ne lance aucun de, ne calcule aucun modificateur,
 * n'ecrit rien — `turnIntent.ts` fait tout cela ensuite, cote serveur.
 *
 * Deux principes, tous deux issus de l'ADR 0009 :
 *
 * 1. **La correspondance est deterministe.** Meme phrase, meme catalogue,
 *    meme proposition — toujours. Aucune approximation, aucun score, aucun
 *    tirage : quand deux lectures se valent, c'est l'ordre du catalogue et
 *    la position dans le texte qui tranchent, jamais le hasard. L'ecran
 *    affiche la lecture AVANT de lancer, et laisse la corriger ; c'est la
 *    correction humaine qui rattrape, pas une heuristique plus maligne.
 *
 * 2. **Ne pas comprendre est un resultat, pas un echec.** Une phrase non
 *    reconnue tombe en `free` avec sa RAISON. Deviner une action a partir
 *    d'un texte flou reintroduirait exactement ce que le ticket combat :
 *    une mecanique qu'on subit sans l'avoir vue.
 *
 * Le lexique de verbes n'est pas ici : il est en francais, donc dans
 * `src/i18n/fr.ts` (CLAUDE.md, langue). Le noyau ne connait que des termes
 * et des identifiants.
 */

export const MECHANICAL_INTENT_KINDS = ["weapon_attack", "skill_check", "ability_check", "saving_throw", "cast_spell"] as const;
export type MechanicalIntentKind = (typeof MECHANICAL_INTENT_KINDS)[number];

export interface IntentAction {
  /** Identifiant rendu tel quel a l'executeur : id d'objet d'inventaire, cle de competence, cle de caracteristique. */
  id: string;
  kind: MechanicalIntentKind;
  /** Ce que l'ecran affiche dans la proposition. */
  label: string;
  /** Ce qu'un joueur ECRIT pour la designer. Le premier terme n'a aucun privilege. */
  terms: string[];
  /**
   * V3.2-21 — les formes qui demandent le jet en toutes lettres (« jet
   * d'Histoire », « test de Persuasion »). Seules elles déclenchent un jet
   * SANS verbe au milieu d'une phrase ; un nom nu (`terms`) ne le fait que
   * s'il est toute la phrase. Absent : aucune forme explicite.
   */
  explicitTerms?: string[];
  /** Combat à deux armes : l'attaque en plus d'une arme Légère (action Bonus), proposée à part, jamais devinée d'une phrase. */
  lightExtra?: true;
}

export interface IntentTarget {
  id: string;
  label: string;
  terms: string[];
}

export interface IntentVerb {
  terms: string[];
  kind: MechanicalIntentKind;
  /**
   * Action designee sans ambiguite par ce verbe ("fouiller" -> investigation).
   * Absent : le verbe ne dit que la FAMILLE ("frapper" -> une attaque,
   * laquelle reste a choisir dans le catalogue).
   */
  actionId?: string;
  /** V4-359 : une tournure qui recouvre ce verbe sans être ce geste (« tire le levier » n'est pas un tir) ; elle ne dit rien d'autre. */
  neutral?: true;
}

export interface IntentCatalog {
  /** Ce que CE personnage peut faire, dans l'ordre ou l'ecran les propose. */
  actions: IntentAction[];
  /** Les presents de la scene, l'acteur exclu — on ne se prend jamais soi-meme pour cible. */
  targets: IntentTarget[];
  verbs: IntentVerb[];
  /** V5-29 — ce personnage progresse par la pratique : « je m'entraîne à la nage » est une journée de travail, jamais un test. */
  entrainement?: true;
  /**
   * V3.2-46 — ce qui ouvre une hypothèse (« si je », « au cas où »). Un
   * verbe placé après l'un d'eux, dans la même proposition, est ignoré :
   * « si je venais à l'attaquer » n'est pas une attaque. Termes normalisés
   * comme les verbes, en français dans `src/i18n/fr.ts`. Absent : aucun.
   */
  hypotheticalMarkers?: string[];
  /**
   * V3.2-96 — les verbes d'incantation (« lance », « jette »). Ils ne disent
   * rien seuls : un sort ne se lit que si son NOM est aussi dans la phrase,
   * d'où une liste à part plutôt qu'une famille de `verbs` (qui, elle,
   * retomberait sur la première action du catalogue). Absent : aucun.
   */
  spellVerbs?: string[];
}

/**
 * `aucun_verbe_reconnu` : rien dans la phrase ne designe une mecanique.
 * `aucune_action_disponible` : la famille etait comprise, mais ce
 * personnage n'a rien pour l'incarner (aucune arme equipee, competence
 * absente de la fiche). Distinguer les deux est ce qui permet a l'ecran de
 * dire POURQUOI il n'a pas propose de jet.
 */
export type FreeIntentReason = "aucun_verbe_reconnu" | "aucune_action_disponible";

export interface FreeIntent {
  kind: "free";
  text: string;
  reason: FreeIntentReason;
  /** Renseigne seulement pour `aucune_action_disponible`. */
  wantedKind?: MechanicalIntentKind;
}

export interface MechanicalIntent {
  kind: "mechanical";
  actionKind: MechanicalIntentKind;
  action: IntentAction;
  target: IntentTarget | null;
  /**
   * Les mots du texte qui ont produit cette lecture, tels qu'ecrits. C'est
   * ce que l'ecran montre pour que le joueur voie ce que le moteur a
   * compris — le point qui, d'apres le ticket, supprime la frustration du
   * « ce n'est pas ce que je voulais faire ».
   */
  matched: { verb: string | null; action: string | null; target: string | null };
  /**
   * V3.2-97 — pour un sort seulement : TOUS les présents nommés dans la
   * phrase, dans l'ordre du texte (« les gobelins » en désigne plusieurs).
   * Une zone touche ceux-là ; un sort à une cible ne garde que `target`.
   */
  targets?: IntentTarget[];
}

export type IntentProposal = FreeIntent | MechanicalIntent;

function linkable(items: readonly { id: string; terms: string[] }[]): LinkableEntity[] {
  return items
    .filter((item) => item.terms.length > 0)
    .map((item) => ({ id: item.id, name: item.terms[0], aliases: item.terms.slice(1) }));
}

/**
 * Premiere occurrence, dans le TEXTE, d'un des candidats retenus par
 * `predicate`. `detectEntityReferences` rend deja ses correspondances dans
 * l'ordre du texte, la plus longue d'abord a position egale (V0-05) : on
 * herite donc de « épée longue » plutot que « épée » sans rien recoder.
 */
export function firstMatch<T extends { id: string; terms: string[] }>(
  text: string,
  items: readonly T[],
  predicate: (item: T) => boolean = () => true
): { item: T; matchedText: string; start: number } | null {
  if (!items.some(predicate)) return null;

  // La detection porte sur TOUS les items, pas seulement les eligibles :
  // un terme non eligible qui en recouvre un eligible doit continuer de le
  // masquer, sinon le filtre changerait le decoupage de la phrase.
  const byId = new Map(items.map((item) => [item.id, item]));
  for (const reference of detectEntityReferences(text, linkable(items))) {
    for (const candidate of reference.candidates) {
      const item = byId.get(candidate.entityId);
      if (item && predicate(item)) return { item, matchedText: reference.matchedText, start: reference.start };
    }
  }
  return null;
}

/** V3.2-97 — chaque présent nommé, une fois, dans l'ordre du texte ; un terme partagé (« les gobelins ») les désigne tous. */
function allTargetsNamed(text: string, targets: readonly IntentTarget[]): IntentTarget[] {
  const byId = new Map(targets.map((t) => [t.id, t]));
  const seen = new Set<string>();
  const out: IntentTarget[] = [];
  for (const reference of detectEntityReferences(text, linkable(targets))) {
    for (const candidate of reference.candidates) {
      const t = byId.get(candidate.entityId);
      if (t && !seen.has(t.id)) {
        seen.add(t.id);
        out.push(t);
      }
    }
  }
  return out;
}

/** Les verbes n'ont pas d'identifiant propre : leur rang dans le lexique en tient lieu. */
function indexedVerbs(verbs: readonly IntentVerb[]): (IntentVerb & { id: string })[] {
  return verbs.map((verb, index) => ({ ...verb, id: String(index) }));
}

/** Ce qui clôt une proposition : au-delà, une hypothèse ne porte plus. */
const CLAUSE_END = /[.!?;:…]/u;

/** Où commencent les marqueurs d'hypothèse du texte (« si je », « au cas où »). */
function hypothesisStarts(text: string, catalog: IntentCatalog): number[] {
  const markers = (catalog.hypotheticalMarkers ?? []).map((term, index) => ({ id: String(index), terms: [term] }));
  return markers.length === 0 ? [] : detectEntityReferences(text, linkable(markers)).map((reference) => reference.start);
}

/** Un mot est « sous hypothèse » quand un marqueur le précède sans fin de proposition entre les deux. */
function isUnderHypothesis(text: string, markerStarts: readonly number[], start: number): boolean {
  return markerStarts.some((m) => m < start && !CLAUSE_END.test(text.slice(m, start)));
}

/**
 * V3.2-46 — le premier verbe du texte qui n'est pas sous une hypothèse. Le
 * verbe ignoré est retiré, la phrase est relue : le verbe suivant, s'il y en
 * a un, décide à sa place. V3.2-96 : la même lecture sert aux verbes
 * d'incantation, d'où la liste de verbes en paramètre.
 */
function firstVerbOutsideHypothesis(text: string, catalog: IntentCatalog, verbList: readonly IntentVerb[] = catalog.verbs) {
  const verbs = indexedVerbs(verbList);
  const markerStarts = hypothesisStarts(text, catalog);

  let searchFrom = 0;
  while (searchFrom < text.length) {
    const hit = firstMatch(text.slice(searchFrom), verbs, (v) => !v.neutral);
    if (!hit) return null;
    const start = searchFrom + hit.start;
    if (!isUnderHypothesis(text, markerStarts, start)) return { ...hit, start };
    searchFrom = start + hit.matchedText.length;
  }
  return null;
}

/**
 * V3.2-96 — un sort que le personnage peut lancer, nommé dans la phrase.
 *
 * Un nom de sort est souvent un mot courant (« Lumière », « Soins ») : le nom
 * seul au milieu d'une phrase ne lance rien. Trois chemins, et seulement eux :
 * une forme explicite (« avec Soins », « le sort Soins », `explicitTerms`) ;
 * le nom avec un verbe d'incantation (« je lance Lumière ») ; le nom pour
 * toute phrase (« Trait de feu ! »). Un sort lu ainsi l'emporte sur le verbe
 * ordinaire : « je soigne Mira avec Soins » est le sort, pas la Médecine.
 */
function readSpell(text: string, catalog: IntentCatalog): { action: IntentAction; actionText: string; verb: string | null } | null {
  const spells = catalog.actions.filter((a) => a.kind === "cast_spell");
  if (spells.length === 0) return null;
  const markerStarts = hypothesisStarts(text, catalog);
  const nameHit = firstMatch(text, spells);
  const nameOutsideHypothesis = nameHit !== null && !isUnderHypothesis(text, markerStarts, nameHit.start) ? nameHit : null;

  const explicitHit = firstMatch(
    text,
    spells.map((a) => ({ ...a, terms: a.explicitTerms ?? [] }))
  );
  if (explicitHit && !isUnderHypothesis(text, markerStarts, explicitHit.start)) {
    const actionText = nameOutsideHypothesis?.item.id === explicitHit.item.id ? nameOutsideHypothesis.matchedText : explicitHit.matchedText;
    return { action: explicitHit.item, actionText, verb: null };
  }

  if (!nameOutsideHypothesis) return null;
  const castVerb = (catalog.spellVerbs ?? []).length > 0 ? firstVerbOutsideHypothesis(text, catalog, [{ terms: catalog.spellVerbs ?? [], kind: "cast_spell" }]) : null;
  if (castVerb) return { action: nameOutsideHypothesis.item, actionText: nameOutsideHypothesis.matchedText, verb: castVerb.matchedText };

  const isWholeSentence = normalizeForMatching(nameOutsideHypothesis.matchedText) === normalizeForMatching(withoutEndPunctuation(text));
  return isWholeSentence ? { action: nameOutsideHypothesis.item, actionText: nameOutsideHypothesis.matchedText, verb: null } : null;
}

/** « Persuasion ! » ou « Histoire ? » se lisent comme « Persuasion », « Histoire ». */
function withoutEndPunctuation(text: string): string {
  return text.replace(/[\s.!?…]+$/u, "").trim();
}

export function interpretIntent(rawText: string, catalog: IntentCatalog): IntentProposal {
  const text = rawText.trim();
  const free = (reason: FreeIntentReason, wantedKind?: MechanicalIntentKind): FreeIntent =>
    wantedKind ? { kind: "free", text, reason, wantedKind } : { kind: "free", text, reason };

  if (text.length === 0) return free("aucun_verbe_reconnu");

  const targetHit = firstMatch(text, catalog.targets);
  const target = targetHit ? { target: targetHit.item, matchedText: targetHit.matchedText } : null;

  // V3.2-96 : un sort nommé passe avant le verbe ordinaire.
  const spell = readSpell(text, catalog);
  if (spell) {
    return {
      kind: "mechanical",
      actionKind: "cast_spell",
      action: spell.action,
      target: target?.target ?? null,
      matched: { verb: spell.verb, action: spell.actionText, target: target?.matchedText ?? null },
      targets: allTargetsNamed(text, catalog.targets),
    };
  }
  if (catalog.entrainement && (paroleDEntrainement(text) || paroleDeRecherche(text))) return free("aucun_verbe_reconnu");
  // Au-delà, un sort ne se lit plus : `readSpell` a déjà dit non (hypothèse, nom au milieu d'une phrase).
  const actions = catalog.actions.filter((a) => a.kind !== "cast_spell");

  const verbHit = firstVerbOutsideHypothesis(text, catalog);

  // Aucun verbe (V3.2-21) : une action ne se lit que si elle est demandée en
  // toutes lettres (« jet d'Histoire », où qu'il soit dans la phrase) ou si
  // son nom EST toute la phrase (« Persuasion ? »). Un nom pris au milieu
  // d'une phrase (« je me raconte une histoire », « je range mon épée ») ne
  // lance rien : ces mots sont trop courants pour valoir une demande de jet.
  if (!verbHit) {
    const explicitHit = firstMatch(
      text,
      actions.map((a) => ({ ...a, terms: a.explicitTerms ?? [] }))
    );
    const nameHit = explicitHit ? null : firstMatch(text, actions);
    const isWholeSentence = nameHit !== null && normalizeForMatching(nameHit.matchedText) === normalizeForMatching(withoutEndPunctuation(text));
    const actionHit = explicitHit ?? (isWholeSentence ? nameHit : null);
    if (!actionHit) return free("aucun_verbe_reconnu");
    return {
      kind: "mechanical",
      actionKind: actionHit.item.kind,
      action: actionHit.item,
      target: target?.target ?? null,
      matched: { verb: null, action: actionHit.matchedText, target: target?.matchedText ?? null },
    };
  }

  const wantedKind = verbHit.item.kind;
  const mechanical = (action: IntentAction, actionText: string | null): MechanicalIntent => ({
    kind: "mechanical",
    actionKind: action.kind,
    action,
    target: target?.target ?? null,
    matched: { verb: verbHit.matchedText, action: actionText, target: target?.matchedText ?? null },
  });

  // Un verbe qui designe SA competence l'impose : « fouiller » est
  // Investigation, meme si l'inventaire contient une loupe. Absente de la
  // fiche, l'intention tombe en action libre en le DISANT — c'est la
  // reponse honnete, pas un jet approchant.
  if (verbHit.item.actionId !== undefined) {
    const action = actions.find((a) => a.id === verbHit.item.actionId && a.kind === wantedKind);
    return action ? mechanical(action, null) : free("aucune_action_disponible", wantedKind);
  }

  // Le verbe ne dit que la famille : une action nommee de CETTE famille
  // l'emporte, sinon la premiere du catalogue — l'ordre du catalogue est la
  // decision, et l'ecran laisse en changer d'un clic.
  const namedAction = firstMatch(text, actions, (a) => a.kind === wantedKind);
  if (namedAction) return mechanical(namedAction.item, namedAction.matchedText);

  const fallback = actions.find((a) => a.kind === wantedKind);
  return fallback ? mechanical(fallback, null) : free("aucune_action_disponible", wantedKind);
}

/**
 * V3-D4 — « Le moteur devine une question, et le montre. » Une tournure
 * interrogative FERMEE en tête (`markers`, `src/i18n/fr.ts`), ou un point
 * d'interrogation en fin de phrase — jamais une heuristique plus maligne.
 * Purement indicatif : l'écran garde les DEUX boutons cliquables quoi que
 * cette fonction réponde, jamais un reroutage silencieux.
 *
 * V3.2-267 — **Le « ? » seul ne décide de rien.** Une question posée DANS la
 * fiction (« Je dis : "y a-t-il un responsable ?" », « je demande à Mabelle
 * si… », ou une réplique entre guillemets) s'adresse au monde, pas au MJ :
 * c'est une action de jeu. On la reconnaît avant tout le reste, par une
 * parole rapportée (`speechStarters` : verbes de parole à la première
 * personne) ou une réplique ouverte par un guillemet, sauf si elle est
 * adressée au MJ (« je demande au MJ si… »), qui reste hors fiction.
 */
export function looksLikeQuestion(
  rawText: string,
  markers: readonly string[],
  speechStarters: readonly string[] = [],
): boolean {
  const text = rawText.trim();
  if (text.length === 0) return false;
  const lower = text.toLowerCase();
  if (!isAddressedToGm(lower) && isSpokenInFiction(lower, speechStarters)) return false;
  if (text.endsWith("?")) return true;
  return markers.some((marker) => lower.startsWith(marker));
}

const OPENING_QUOTES = ['"', "«", "“", "”"];

/** « au MJ », « au maître du jeu », « au meneur » : la parole sort de la fiction. */
function isAddressedToGm(lower: string): boolean {
  return /\b(?:au|à)\s+(?:mj|ma[iî]tre\s+du\s+jeu|meneu[rs]e?|mj)\b/.test(lower);
}

function isSpokenInFiction(lower: string, speechStarters: readonly string[]): boolean {
  if (OPENING_QUOTES.some((quote) => lower.startsWith(quote))) return true;
  return speechStarters.some((starter) => lower.startsWith(starter));
}

/**
 * V3.2-272 (ADR 0145) — la lecture dont le lexique est SÛR, sans modèle.
 *
 * Un test est sûr quand la phrase le désigne sans doute possible :
 * - un verbe qui désigne SA compétence (« fouiller », Investigation), hors
 *   hypothèse, et aucun autre verbe d'action hors hypothèse qui en désigne
 *   un autre (« je fouille et je mens » : deux tests possibles, ambigu) ;
 * - ou, sans verbe, une demande en toutes lettres (« jet d'Histoire ») ou le
 *   nom du test pour toute la phrase (« Persuasion ? ») : la personne qui
 *   joue a choisi.
 *
 * `null` dans tous les autres cas : aucune lecture, un verbe qui ne dit que
 * la famille, une attaque, un sort. C'est alors au modèle de classer.
 */
export function lectureSure(rawText: string, catalog: IntentCatalog): { kind: MechanicalIntentKind; id: string } | null {
  const text = rawText.trim();
  const proposal = interpretIntent(text, catalog);
  if (proposal.kind !== "mechanical") return null;
  if (proposal.actionKind === "weapon_attack" || proposal.actionKind === "cast_spell") return null;
  const lue = { kind: proposal.actionKind, id: proposal.action.id };
  if (proposal.matched.verb === null) return lue;

  // Tous les verbes hors hypothèse : chacun doit désigner ce même test.
  const lus = verbesHorsHypothese(text, catalog);
  return lus.length > 0 && lus.every((v) => v.kind === lue.kind && v.actionId === lue.id) ? lue : null;
}

/** V4-25 — ce mot du texte est-il sous une hypothèse (« si je tentais… ») ? */
export function estSousHypothese(text: string, start: number, catalog: IntentCatalog): boolean {
  return isUnderHypothesis(text, hypothesisStarts(text, catalog), start);
}

function verbesHorsHypothese(text: string, catalog: IntentCatalog): IntentVerb[] {
  const markerStarts = hypothesisStarts(text, catalog);
  const verbs = indexedVerbs(catalog.verbs);
  const byId = new Map(verbs.map((v) => [v.id, v]));
  return detectEntityReferences(text, linkable(verbs))
    .filter((reference) => !isUnderHypothesis(text, markerStarts, reference.start))
    .flatMap((reference) => reference.candidates.flatMap((c) => byId.get(c.entityId) ?? []).slice(0, 1));
}

/** V4-25 — les tests que les verbes de la phrase désignent, chacun une fois, dans l'ordre du texte ; les attaques n'en sont pas. */
export function testsNommes(text: string, catalog: IntentCatalog): { kind: MechanicalIntentKind; id: string }[] {
  const vus = new Map<string, { kind: MechanicalIntentKind; id: string }>();
  for (const v of verbesHorsHypothese(text, catalog)) if (v.actionId !== undefined) vus.set(`${v.kind}:${v.actionId}`, { kind: v.kind, id: v.actionId });
  return [...vus.values()];
}
