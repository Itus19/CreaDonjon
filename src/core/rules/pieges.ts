import { ref, type FaitNarrable, type Ref } from "../plume/fait";
import type { Skill } from "./abilities";
import type { FormulaNode } from "../formula/ast";
import { parseFormula } from "../formula/parser";
import type { DurableEffect } from "../schemas/rule-blocks/effectVocabulary";
import type { TrapInstance, TrapsBlockData } from "../schemas/blocks/traps";
import type { EffectNode } from "./triggers";
import { moitie } from "./actionsDeSauvegarde";
import { TAILLES, type Taille } from "./tailles";
import { normalizeForMatching } from "../linker/normalize";
import { PIEGES_FR } from "@/src/i18n/piegesFr";
import { premiereTournure } from "./actionsCommunes";
import { piegeSrd, type NeutralisationDePiege, type PalierDePiege, type PiegeSrd } from "./piegesSrd";

/**
 * V4-96 — Les pièges en fonctions PURES : le palier selon le niveau, l'effet
 * dans le vocabulaire commun (V4-61 : `saving_throw`, `deal_damage`,
 * `apply_effect`, `apply_condition`), ce qu'une fouille remarque, ce que
 * chaque façon de neutraliser demande, ce qui le déclenche, et ce que la
 * personne qui joue en sait.
 *
 * Les dés viennent de l'appelant (le serveur, règle 8) : ce module ne lance
 * rien. Les chiffres viennent des données (`piegesSrd.ts`), jamais d'ici.
 *
 * Ce que sait la personne qui joue : des facettes `trap:<id>--<détection>`
 * (une par chose remarquée : le fil, la dalle, le glyphe) et
 * `trap:<id>--declenche` (le piège a joué sous ses yeux). Un piège dont elle
 * ne connaît aucune facette n'existe pas pour elle (règles 5 et 6).
 */

// --- le palier ----------------------------------------------------------------

/** Le palier de la fiche qui couvre ce niveau ; `null` : le piège n'est pas prévu pour ce niveau (la pierre qui roule avant 11). */
export function palierDuPiege(piege: PiegeSrd, niveau: number): PalierDePiege | null {
  return piege.paliers.find((p) => niveau >= p.niveaux[0] && niveau <= p.niveaux[1]) ?? null;
}

/**
 * V4-195 (Glyphe de garde) — la fiche telle que l'instance la joue : posée par un sort (`sort`), le DD des sorts du
 * lanceur remplace celui de chaque détection et de chaque sauvegarde, et ses dégâts deviennent `<des>d8` du type
 * choisi. Sans `sort`, la fiche du SRD telle quelle. `null` : clé inconnue.
 */
export function piegeDeLInstance(instance: Pick<TrapInstance, "cle" | "sort">): PiegeSrd | null {
  const fiche = piegeSrd(instance.cle);
  if (!fiche || !instance.sort) return fiche;
  const s = instance.sort;
  return {
    ...fiche,
    detection: fiche.detection.map((d) => ({ ...d, dd: s.dd })),
    paliers: fiche.paliers.map((p) => ({ ...p, ...(p.sauvegarde ? { sauvegarde: { ...p.sauvegarde, dd: s.dd } } : {}), degats: [{ formule: `${s.des}d8`, type: s.type }] })),
  };
}

/** Les premiers niveaux des tranches que la fiche connaît (ce que le MJ peut choisir). */
export function paliersPossibles(piege: PiegeSrd): number[] {
  return piege.paliers.map((p) => p.niveaux[0]);
}

// --- l'effet, dans le vocabulaire commun -----------------------------------

/** La formule d'un coup : `fois` coups de `formule` (1d3 fléchettes de 1d6) deviennent `(1d3 × 1)d6`, lancés en une fois. */
function formuleDuCoup(d: PalierDePiege["degats"][number]): FormulaNode {
  const base = parseFormula(d.formule);
  if (!d.fois) return base;
  if (base.op !== "dice" || typeof base.count !== "number") throw new Error(`Coups multiples sur une formule qui n'est pas des dés : ${d.formule}`);
  return { op: "dice", count: { op: "mul", args: [parseFormula(d.fois), { op: "num", value: base.count }] }, faces: base.faces };
}

/** L'identifiant de l'effet qui dure qu'un état du piège pose. */
export function idDeLEtatDuPiege(piege: PiegeSrd, cleDEtat: string): string {
  return `piege-${piege.cle}-${cleDEtat}`;
}

/**
 * La charge d'effets du piège à ce palier, pour `runEffectList` : `target`
 * est la créature prise. Une sauvegarde ratée inflige tout ; réussie, la
 * moitié des dégâts si la fiche le dit (les mêmes dés : `sharedDice`), rien
 * sinon. Un état chiffré (Empoisonné 1 heure) ou jusqu'à libération (le
 * filet) est un effet qui dure ; un état sans durée (À terre) se pose tel quel.
 */
export function effetsDuPiege(piege: PiegeSrd, palier: PalierDePiege): { effects: EffectNode[]; durableEffects: DurableEffect[] } {
  const coups: EffectNode[] = palier.degats.map((d) => ({ action: "deal_damage", who: "target", amount: formuleDuCoup(d), damage_type: d.type }));
  const durableEffects: DurableEffect[] = [];
  const etats: EffectNode[] = (palier.etats ?? []).map((e) => {
    if (!e.duree && !e.jusquA) return { action: "apply_condition", who: "target", key: e.cle };
    const id = idDeLEtatDuPiege(piege, e.cle);
    durableEffects.push({
      id,
      label: { fr: piege.nom },
      conditions: [e.cle],
      modifiers: [],
      duration: e.duree ? { unit: e.duree.unit, amount: e.duree.amount } : { unit: "permanent" },
      concentration: false,
      ends_on: [],
      token: null,
    });
    return { action: "apply_effect", who: "target", effect: id };
  });
  if (!palier.sauvegarde) return { effects: [...coups, ...etats], durableEffects };
  const surReussite: EffectNode[] = palier.moitieSurReussite
    ? coups.map((c) => (c.action === "deal_damage" ? { ...c, amount: moitie(c.amount) } : c))
    : [];
  return {
    effects: [{ action: "saving_throw", who: "target", ability: palier.sauvegarde.carac, dc: { op: "num", value: palier.sauvegarde.dd }, on_fail: [...coups, ...etats], on_pass: surReussite }],
    durableEffects,
  };
}

/** La créature réussit d'office sa sauvegarde par sa taille (le filet sur une créature Très grande ou plus). */
export function reussitParSaTaille(palier: PalierDePiege, taille: Taille | null): boolean {
  const seuil = palier.sauvegarde?.reussiteDesLaTaille;
  if (!seuil || !taille) return false;
  return TAILLES.indexOf(taille) >= TAILLES.indexOf(seuil);
}

// --- ce qu'on remarque -------------------------------------------------------

const SEPARATEUR = "--";

/** La facette d'une chose remarquée sur ce piège (`trap:<id>--fil`). */
export function facetteDuPiege(trapId: string, quoi: string): string {
  return `trap:${trapId}${SEPARATEUR}${quoi}`;
}

/** Les choses remarquées sur ce piège parmi les facettes connues (`fil`, `dalle`, `declenche`). */
export function connuDuPiege(trapId: string, facettes: ReadonlySet<string>): Set<string> {
  const prefixe = `trap:${trapId}${SEPARATEUR}`;
  return new Set([...facettes].filter((f) => f.startsWith(prefixe)).map((f) => f.slice(prefixe.length)));
}

/** Les deux compétences d'une fouille des lieux : le moteur fouille avec l'une ou l'autre. */
const COMPETENCES_DE_FOUILLE: readonly Skill[] = ["perception", "investigation"];

/**
 * Ce qu'un test remarque sur ce piège : chaque détection de sa fiche dont la
 * compétence est celle du test et dont le DD est atteint (ids). En solo
 * (`fouille: true`), une fouille des lieux vaut pour les deux compétences de
 * fouille, Perception (Chercher) et Investigation (Étudier) : le DD reste celui
 * de la fiche. Un savoir (Arcanes) ne vaut que pour lui-même.
 */
export function remarquer(piege: PiegeSrd, test: { competence: Skill; total: number; fouille?: boolean }): string[] {
  const vaut = (c: Skill) => c === test.competence || (test.fouille === true && COMPETENCES_DE_FOUILLE.includes(c) && COMPETENCES_DE_FOUILLE.includes(test.competence));
  return piege.detection.filter((d) => vaut(d.competence) && test.total >= d.dd).map((d) => d.id);
}

/** Le plus petit DD des choses encore cachées de ce piège, pour cette compétence (une fouille : les deux) ; `null` : rien. */
export function ddDuPiegeCache(piege: PiegeSrd, connu: ReadonlySet<string>, competence: Skill | null): number | null {
  const dds = piege.detection.filter((d) => !connu.has(d.id) && (competence === null || d.competence === competence || COMPETENCES_DE_FOUILLE.includes(d.competence))).map((d) => d.dd);
  return dds.length > 0 ? Math.min(...dds) : null;
}

// --- neutraliser ------------------------------------------------------------

export type IssueDeNeutralisation =
  | { kind: "neutralise" | "declenche" | "rate"; fait: Omit<FaitNarrable, "id"> }
  | { kind: "impossible"; raison: string };

/** Les façons de neutraliser que la personne peut tenter : celles dont elle a remarqué ce qu'elles demandent. */
export function neutralisationsPossibles(piege: PiegeSrd, connu: ReadonlySet<string>): NeutralisationDePiege[] {
  return piege.neutralisation.filter((n) => connu.has(n.requiert));
}

/**
 * Tenter une façon de neutraliser : il faut avoir remarqué ce qu'elle
 * demande ; l'objet doit être dans le sac (la pointe de fer) ; un test se juge
 * sur le total lancé par le serveur, et un échec déclenche le piège si la
 * fiche le dit (l'aiguille). Un sort se lance ailleurs : ici, il réussit.
 */
export function tenterDeNeutraliser(
  piege: PiegeSrd,
  n: NeutralisationDePiege,
  p: { qui: Ref; connu: ReadonlySet<string>; objets?: readonly string[]; total?: number },
): IssueDeNeutralisation {
  if (!p.connu.has(n.requiert)) return { kind: "impossible", raison: `${p.qui.nom} n'a rien remarqué qui permette de ${n.texte}` };
  const geste = { sorte: "desamorcage" as const, acteur: p.qui, cible: ref(piege.cle, piege.nom.toLowerCase()), moyen: { cle: n.id, nom: n.texte } };
  switch (n.facon) {
    case "auto":
    case "sort":
      return { kind: "neutralise", fait: { ...geste, issue: "reussite" } };
    case "objet":
      if (!(p.objets ?? []).includes(n.objet)) return { kind: "impossible", raison: `${p.qui.nom} n'a pas ce qu'il faut pour ${n.texte}` };
      return { kind: "neutralise", fait: { ...geste, issue: "reussite" } };
    case "test":
      if (p.total === undefined) return { kind: "impossible", raison: "aucun jet" };
      if (p.total >= n.dd) return { kind: "neutralise", fait: { ...geste, issue: "reussite", mesures: { total: p.total, dd: n.dd } } };
      return n.echecDeclenche
        ? { kind: "declenche", fait: { ...geste, issue: "echec", mesures: { total: p.total, dd: n.dd }, circonstances: ["piege_declenche"] } }
        : { kind: "rate", fait: { ...geste, issue: "echec", mesures: { total: p.total, dd: n.dd } } };
  }
}

// --- ce qui le déclenche ------------------------------------------------------

/**
 * Le geste d'une créature près du piège : `passer` (elle se déplace sur la
 * zone piégée : le fil, la dalle, le couvercle), `ouvrir` (elle ouvre l'objet
 * piégé ; `proprement` : avec la bonne clef ou le sort Déblocage).
 */
export type GesteDevantLePiege = { kind: "passer"; connu: ReadonlySet<string> } | { kind: "ouvrir"; proprement: boolean };

/**
 * Le geste déclenche-t-il ce piège ? Il doit être armé. Un piège au sol joue
 * quand on passe dessus sans l'avoir remarqué (remarqué, on l'enjambe ou on le
 * contourne : choix de l'auteur, la table tranche autrement si elle veut) ; un
 * piège de serrure joue quand on ouvre l'objet autrement qu'avec sa clef ou
 * Déblocage, remarqué ou non.
 */
export function declenche(piege: PiegeSrd, instance: TrapInstance, geste: GesteDevantLePiege): boolean {
  if (instance.etat !== "arme") return false;
  if (piege.declencheur === "serrure") return geste.kind === "ouvrir" && !geste.proprement;
  return geste.kind === "passer" && !piege.detection.some((d) => geste.connu.has(d.id));
}

/** La pierre qui roule : déclenchée et pas encore arrêtée, elle frappe encore à chaque round (`course` de sa fiche). */
export function roulEncore(piege: PiegeSrd, instance: TrapInstance): boolean {
  return piege.course !== undefined && instance.declenchements > 0 && instance.arrete !== true;
}

/** L'état du piège après avoir joué : il se réarme si sa fiche le dit (et tant qu'il n'a pas atteint son maximum), sinon il est inerte. */
export function apresLeDeclenchement(piege: PiegeSrd, instance: TrapInstance): TrapInstance {
  const declenchements = instance.declenchements + 1;
  const seRearme = piege.reArme !== null && (piege.reArme.max === null || declenchements < piege.reArme.max);
  return { ...instance, declenchements, etat: seRearme ? "arme" : "inerte" };
}

// --- ce que sait la personne qui joue ----------------------------------------

export interface PiegeConnu {
  id: string;
  nom: string;
  piece: string | null;
  objet: string | null;
  /** Ce qu'elle a remarqué, en mots. */
  remarque: string[];
  /** Ce qu'elle sait faire pour le neutraliser, en mots. */
  neutraliser: string[];
  etat: "arme" | "neutralise" | "inerte";
}

/**
 * La vue joueuse des pièges d'un lieu, CONSTRUITE à partir des facettes
 * connues : un piège dont elle ne connaît rien n'y figure pas, pas même par
 * son nombre (règle 5). Aucun DD, aucun chiffre d'effet.
 */
export function piegesConnus(bloc: TrapsBlockData, facettes: ReadonlySet<string>): PiegeConnu[] {
  return bloc.traps.flatMap((t): PiegeConnu[] => {
    const connu = connuDuPiege(t.id, facettes);
    const piege = piegeDeLInstance(t);
    if (connu.size === 0 || !piege) return [];
    return [
      {
        id: t.id,
        nom: piege.nom,
        piece: t.piece,
        objet: t.objet,
        remarque: [...piege.detection.filter((d) => connu.has(d.id)).map((d) => d.quoi), ...(connu.has("declenche") ? ["il s'est déclenché"] : [])],
        neutraliser: neutralisationsPossibles(piege, connu).map((n) => n.texte),
        etat: t.etat,
      },
    ];
  });
}

const memePiece = (a: string | null, b: string | null) => (a === null || b === null ? a === b : normalizeForMatching(a).trim() === normalizeForMatching(b).trim());

/** Les pièges d'un lieu dans une pièce (son nom ; `null` : l'espace principal), avec leur fiche. Une fiche inconnue est écartée. */
export function piegesDeLaPiece(bloc: TrapsBlockData, piece: string | null): { instance: TrapInstance; piege: PiegeSrd }[] {
  return bloc.traps.flatMap((instance) => {
    const piege = piegeDeLInstance(instance);
    return piege && memePiece(instance.piece, piece) ? [{ instance, piege }] : [];
  });
}

/**
 * V4-242 — La phrase tente un geste que le moteur des pièges joue seul, son dé
 * compris : désarmer, couper le fil, effacer un glyphe, se dégager d'un filet.
 * Aucun autre jet ne se demande pour elle. Les tournures plus larges (« je
 * coince la porte », « je bouche ») gardent leur lecture ordinaire.
 */
export function gesteDePiege(texte: string): boolean {
  const lue = premiereTournure(texte, PIEGES_FR, ["desarmer", "couper", "effacer", "liberer"]);
  return lue !== null && (lue.cle !== "liberer" || normalizeForMatching(texte).includes("filet"));
}
