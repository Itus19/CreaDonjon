import type { OccupantPlaceType } from "../worldgen/occupants";

/**
 * V4-20 (ADR 0148, point 2) — Le moteur lit seul le déplacement dans la
 * phrase de la personne qui joue, AVANT le récit : un verbe de mouvement,
 * puis un nom pris dans une liste fermée (les lieux accessibles, les pièces
 * du lieu, « dehors »). Un seul candidat : le moteur déplace, et le récit
 * reçoit l'arrivée comme un fait établi. Plusieurs : il ne devine pas, il dit
 * lesquels (la question elle-même attend V4-25). Aucun : rien ne bouge.
 *
 * Avant ce ticket, c'était le récit qui proposait `move_to`, `enter_room`,
 * `leave_room` : un petit modèle ne les remplissait pas, et le personnage ne
 * bougeait plus. Module PUR : l'appelant passe les cibles déjà filtrées par
 * ce que la personne qui joue peut voir (règle absolue 5).
 */

/** Les mots du déplacement (`DEPLACEMENT_FR`), sans accents ni majuscules. */
export interface LexiqueDeDeplacement {
  /** Les verbes de mouvement, avec leur sujet (« je vais », « on sort », « entrer »). */
  verbes: readonly string[];
  /** Ceux qui, suivis d'un infinitif, font un futur proche (« je vais demander ») : pas un trajet. */
  allers: readonly string[];
  /** Les infinitifs qui restent un trajet après un `allers` (« je vais voir », « je vais rejoindre »). */
  infinitifsDeTrajet: readonly string[];
  /** Les verbes qui quittent (« je sors », « je quitte ») : sans autre but, la pièce, sinon le lieu. */
  sortir: readonly string[];
  /** Les mots du dehors (« dans la rue », « dehors ») : le lieu qui contient celui-ci. */
  dehors: readonly string[];
  /** Ce qui précède les présents emmenés (« avec », « j'emmène »). */
  avec: readonly string[];
  /** Ce qui invite un présent nommé n'importe où dans la phrase (« suis-moi », « m'accompagner »). */
  invitations: readonly string[];
}

/** Une pièce que le type de lieu peut avoir, tirée de son plan (ADR 0132) quand le wiki ne l'a pas encore. */
export interface PieceDuPlan {
  name: string;
  description: string;
  /** Les mots qui la nomment dans une phrase (« chambre », « dortoir »). */
  mots: readonly string[];
}

export interface CiblesDuDeplacement {
  /** Le lieu de la scène : le nommer avec un verbe qui quitte, c'est sortir. */
  ici: { id: string; name: string };
  /** Les lieux accessibles (`lieuxVoisins`), déjà filtrés par ce que la personne voit. */
  lieux: readonly { id: string; name: string }[];
  /** Le lieu qui contient celui-ci (la ville autour de l'auberge), où mène « dehors » ; `null` s'il n'y en a pas ou qu'on est déjà dehors. */
  parentId: string | null;
  /** Les pièces connues du lieu : celles du wiki, puis les esquisses déjà vues. */
  pieces: readonly { name: string }[];
  /** Les pièces que le type de lieu peut avoir (`piecesDuPlanDuLieu`). */
  piecesDuPlan: readonly PieceDuPlan[];
  /** La pièce où se trouve le personnage, `null` dans le lieu lui-même. */
  pieceCourante: string | null;
}

export type DeplacementLu =
  | { kind: "lieu"; id: string; name: string }
  | { kind: "piece"; name: string; nouvelle?: true }
  | { kind: "sortir_piece" }
  | { kind: "ambigu"; noms: string[] }
  | null;

const ARTICLE_DE_TETE = /^(?:(?:le|la|les|un|une|des|du|ma|mon|mes|ta|ton|tes|sa|son|ses|notre|nos|votre|vos)\s+|l')/;
const LIAISON = /\s+(?:de la|de l'|du|des|de|d'|a la|a l'|au|aux)\s*/;
const NEGATION = /\b(?:ne|n')\s*\S+(?:\s+\S+)?\s+(?:pas|plus|jamais|point)\b|\bsans (?:aller|sortir|entrer|bouger)\b/;
const PRONOM = /^(?:me|m'|te|t'|se|s'|lui|leur|nous|vous|en|y|le|la|les)$/;

function normaliser(texte: string): string {
  return texte
    .replace(/«[^»]*»/g, " ")
    .replace(/"[^"]*"/g, " ")
    .replace(/“[^”]*”/g, " ")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[’]/g, "'")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const echapper = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Un mot ou une tournure entière, au pluriel en -s près. */
const motEntier = (cle: string, pluriel = false) => new RegExp(`(?<![\\p{L}\\p{N}])${echapper(cle)}${pluriel ? "s?" : ""}(?![\\p{L}\\p{N}])`, "gu");

/** Les positions où un mot ou une tournure apparaît. */
function occurrences(t: string, cle: string, pluriel = false): { debut: number; fin: number }[] {
  const out: { debut: number; fin: number }[] = [];
  for (const m of t.matchAll(motEntier(cle, pluriel))) out.push({ debut: m.index, fin: m.index + m[0].length });
  return out;
}

const contient = (t: string, mots: readonly string[]) => mots.some((m) => occurrences(t, m).length > 0);

/**
 * Le verbe de mouvement de la phrase, ou `null`. « Je vais » suivi d'un
 * infinitif (« je vais demander ») ou d'un pronom (« je vais me coucher »)
 * est un futur proche, pas un trajet, sauf les infinitifs de trajet.
 */
function verbeLu(t: string, lex: LexiqueDeDeplacement): { sortie: boolean } | null {
  if (NEGATION.test(t)) return null;
  let trouve = false;
  for (const v of lex.verbes) {
    for (const o of occurrences(t, v)) {
      if (lex.allers.includes(v)) {
        const suivant = t.slice(o.fin).trim().split(/[\s,.;!?]+|(?<=')/)[0] ?? "";
        const infinitif = /^\p{L}{2,}(?:er|ir|re|oir)$/u.test(suivant) && !lex.infinitifsDeTrajet.includes(suivant);
        if (infinitif || PRONOM.test(suivant)) continue;
      }
      trouve = true;
    }
  }
  if (!trouve) return null;
  return { sortie: contient(t, lex.sortir) };
}

/** Le tri rapide : la phrase dit-elle un mouvement ? Sert à ne lire les cibles en base que pour ces phrases. */
export function verbeDeDeplacement(texte: string, lex: LexiqueDeDeplacement): boolean {
  return verbeLu(normaliser(texte), lex) !== null;
}

/** Les clés d'un nom : le nom entier, puis sa tête et sa fin (« temple », « lathandre » pour « Temple de Lathandre »). */
function clesDuNom(nom: string): { entier: string; parties: string[] } {
  const entier = normaliser(nom).replace(ARTICLE_DE_TETE, "");
  const parties = entier.split(LIAISON).map((p) => p.replace(ARTICLE_DE_TETE, "").trim()).filter((p) => p.length >= 3 && p !== entier);
  return { entier, parties };
}

interface Candidat {
  cle: string;
  name: string;
  resultat: Exclude<DeplacementLu, null | { kind: "ambigu" } | { kind: "sortir_piece" }>;
  entiers: { debut: number; fin: number }[];
  parties: { debut: number; fin: number }[];
}

function candidatDe(t: string, nom: string, cle: string, resultat: Candidat["resultat"]): Candidat | null {
  const k = clesDuNom(nom);
  if (k.entier.length < 3) return null;
  const entiers = occurrences(t, k.entier, true);
  const parties = k.parties.flatMap((p) => occurrences(t, p, true));
  return entiers.length > 0 || parties.length > 0 ? { cle, name: nom, resultat, entiers, parties } : null;
}

/** Un nom entier l'emporte sur la partie d'un autre qu'il contient (« temple de Tymora » contre « temple »). */
function sansLesEnglobes(candidats: Candidat[]): Candidat[] {
  return candidats.filter((c) => {
    const spans = [...c.entiers, ...c.parties];
    return !candidats.some((autre) => autre !== c && autre.entiers.some((e) => spans.every((s) => s.debut >= e.debut && s.fin <= e.fin && e.fin - e.debut > s.fin - s.debut)));
  });
}

/**
 * Ce que la phrase dit du déplacement, décidé par le moteur seul. Les lieux
 * et les pièces connues d'abord ; une pièce du plan seulement si rien
 * d'autre n'est nommé. Un lieu ou une pièce où l'on est déjà ne compte pas.
 */
export function lireDeplacement(texte: string, cibles: CiblesDuDeplacement, lex: LexiqueDeDeplacement): DeplacementLu {
  const t = normaliser(texte);
  const verbe = verbeLu(t, lex);
  if (!verbe) return null;
  const courante = cibles.pieceCourante ? clesDuNom(cibles.pieceCourante).entier : null;

  const connus: Candidat[] = [];
  for (const l of cibles.lieux) {
    if (l.id === cibles.ici.id) continue;
    const c = candidatDe(t, l.name, `lieu:${l.id}`, { kind: "lieu", id: l.id, name: l.name });
    if (c) connus.push(c);
  }
  for (const p of cibles.pieces) {
    if (clesDuNom(p.name).entier === courante) continue;
    const c = candidatDe(t, p.name, `piece:${clesDuNom(p.name).entier}`, { kind: "piece", name: p.name });
    if (c) connus.push(c);
  }
  const retenus = sansLesEnglobes(connus);
  if (retenus.length === 1) return retenus[0]!.resultat;
  if (retenus.length > 1) return { kind: "ambigu", noms: retenus.map((c) => c.name) };

  // « Dans la rue », « dehors » : le lieu qui contient celui-ci.
  const parent = cibles.parentId ? cibles.lieux.find((l) => l.id === cibles.parentId) : undefined;
  if (contient(t, lex.dehors)) return parent ? { kind: "lieu", id: parent.id, name: parent.name } : null;

  // Une pièce que le wiki n'a pas encore : tirée des espaces de ce type de lieu, jamais du récit.
  const duPlan = cibles.piecesDuPlan.filter((p) => clesDuNom(p.name).entier !== courante && p.mots.some((m) => occurrences(t, m, true).length > 0));
  if (duPlan.length === 1) return { kind: "piece", name: duPlan[0]!.name, nouvelle: true };
  if (duPlan.length > 1) return { kind: "ambigu", noms: duPlan.map((p) => p.name) };

  // Un verbe qui quitte, sans autre but : la pièce d'abord, sinon le lieu.
  if (verbe.sortie) {
    if (cibles.pieceCourante) return { kind: "sortir_piece" };
    return parent ? { kind: "lieu", id: parent.id, name: parent.name } : null;
  }
  return null;
}

/**
 * Les présents que la phrase emmène : nommés après « avec » ou « j'emmène »,
 * ou nommés n'importe où quand la phrase les invite (« Ysolde, suis-moi »,
 * « je demande à Bran de m'accompagner »). Un nom seul n'emmène personne.
 */
export function invitesAuDeplacement(texte: string, presents: readonly { id: string; nom: string }[], lex: LexiqueDeDeplacement): string[] {
  const t = normaliser(texte);
  const marques = lex.avec.flatMap((m) => occurrences(t, m)).sort((a, b) => a.debut - b.debut);
  const invite = contient(t, lex.invitations);
  if (marques.length === 0 && !invite) return [];
  const zone = invite ? t : t.slice(marques[0]!.debut);
  const mots = new Set(zone.split(/[^\p{L}\p{N}]+/u));
  return presents.filter((p) => normaliser(p.nom).split(/[^\p{L}\p{N}]+/u).some((w) => w.length > 3 && mots.has(w))).map((p) => p.id);
}

/** L'amitié (axe `friendship_hostility`, de -100 à 100) à partir de laquelle un présent invité suit le personnage. */
export const SEUIL_POUR_SUIVRE = 20;

/** Le présent invité suit-il ? S'il est assez amical, ou s'il défend le personnage (son but de combat). */
export function consentASuivre(p: { amitie: number | null; defendLePj?: boolean }): boolean {
  if (p.defendLePj) return true;
  return p.amitie !== null && p.amitie >= SEUIL_POUR_SUIVRE;
}

const CHAMBRE: PieceDuPlan = { name: "La chambre", description: "Une chambre : un lit, un coffre, une fenêtre étroite.", mots: ["chambre", "dortoir"] };
const CUISINE: PieceDuPlan = { name: "La cuisine", description: "Une cuisine : l'âtre, la table de travail, des marmites.", mots: ["cuisine"] };
const CAVE: PieceDuPlan = { name: "La cave", description: "Une cave basse et fraîche, des tonneaux contre les murs.", mots: ["cave", "cellier"] };
const COUR: PieceDuPlan = { name: "La cour", description: "Une cour à ciel ouvert, pavée ou en terre battue.", mots: ["cour", "jardin"] };
const ECURIE: PieceDuPlan = { name: "L'écurie", description: "Une écurie : des stalles, de la paille, l'odeur des chevaux.", mots: ["ecurie", "etable"] };
const ENTREPOT: PieceDuPlan = { name: "La réserve", description: "Une réserve où s'entassent caisses et sacs.", mots: ["reserve", "entrepot"] };
const BOUTIQUE: PieceDuPlan = { name: "La boutique", description: "La boutique : un comptoir, des étagères, la marchandise.", mots: ["boutique", "echoppe"] };

/**
 * ADR 0132 — Les espaces qu'un type de lieu peut avoir en plus de l'espace
 * principal : chacun a son gabarit de plan (`spaceTemplateFor` le reconnaît
 * à son nom). C'est la seule source d'une pièce que le wiki n'a pas encore.
 */
const PIECES_PAR_TYPE: Record<OccupantPlaceType, readonly PieceDuPlan[]> = {
  inn: [CHAMBRE, CUISINE, CAVE, COUR, ECURIE],
  tavern: [CUISINE, CAVE, COUR],
  temple: [COUR, CHAMBRE],
  market: [],
  barracks: [CHAMBRE, CUISINE, COUR, ENTREPOT],
  workshop: [BOUTIQUE, ENTREPOT, COUR],
  hermitage: [COUR, CAVE],
  embassy: [CHAMBRE, CUISINE, COUR],
  bathhouse: [CHAMBRE, COUR],
  burial_ground: [],
  street: [],
  smoking_den: [CHAMBRE, CAVE],
  gambling_house: [CAVE, COUR],
  brothel: [CHAMBRE, CUISINE, COUR],
  fighting_pit: [CAVE, COUR],
};

export function piecesDuPlanDuLieu(type: OccupantPlaceType | null): readonly PieceDuPlan[] {
  return type ? PIECES_PAR_TYPE[type] : [];
}
