import type { TraceStep } from "../formula/evaluate";
import type { GameTime } from "./scene";

/**
 * V3.2-213 — ce que les sorts du magicien de niveau 1 demandaient au moteur
 * en plus des genres de `spellCast.ts` (ADR 0059 : toute règle est jouable).
 * Module pur : `soloSpells.ts` lit la scène et les fiches, puis s'en remet ici.
 *
 * - **L'énergie de l'Orbe chromatique** : le joueur la nomme dans sa phrase ;
 *   sinon le moteur choisit pour lui, au mieux contre ce qu'il sait de la cible.
 * - **Le rebond** : deux dés de dégâts identiques, vers une autre cible.
 * - **Détection de la magie** : la phrase que le personnage apprend.
 */

/** Les noms français et anglais d'un type de dégâts, tels qu'un joueur les écrit. */
const MOTS_DES_TYPES: Record<string, readonly string[]> = {
  acid: ["acide", "acid"],
  cold: ["froid", "glace", "cold"],
  fire: ["feu", "flamme", "flammes", "fire"],
  lightning: ["foudre", "éclair", "eclair", "électricité", "electricite", "lightning"],
  poison: ["poison"],
  thunder: ["tonnerre", "thunder"],
  force: ["force"],
  necrotic: ["nécrotique", "necrotique", "necrotic"],
  radiant: ["radiant", "radiante"],
  psychic: ["psychique", "psychic"],
};

export interface KnownDefenses {
  immune: readonly string[];
  resist: readonly string[];
  vulnerable: readonly string[];
}

/** Un mot entier de la phrase, accents compris : « froid » oui, « froideur » non. */
function contientMot(texte: string, mot: string): boolean {
  return new RegExp(`(^|[^\\p{L}])${mot}($|[^\\p{L}])`, "iu").test(texte);
}

/**
 * Le type de dégâts choisi parmi `options` : nommé par le joueur, sinon celui
 * qui fait le plus de mal d'après les défenses connues de la cible (une
 * faiblesse, puis un type ni ignoré ni résisté), sinon le premier de la liste.
 * Le choix du moteur est dit au récit (`by: "engine"`) : jamais une invention muette.
 */
export function chooseDamageType(options: readonly string[], texte: string, defenses: KnownDefenses | null): { type: string; by: "player" | "engine" } {
  const nomme = options.find((o) => (MOTS_DES_TYPES[o] ?? [o]).some((m) => contientMot(texte, m)));
  if (nomme) return { type: nomme, by: "player" };
  if (defenses) {
    const faible = options.find((o) => defenses.vulnerable.includes(o) && !defenses.immune.includes(o));
    if (faible) return { type: faible, by: "engine" };
    const plein = options.find((o) => !defenses.immune.includes(o) && !defenses.resist.includes(o));
    if (plein) return { type: plein, by: "engine" };
    const resiste = options.find((o) => !defenses.immune.includes(o));
    if (resiste) return { type: resiste, by: "engine" };
  }
  return { type: options[0] ?? "force", by: "engine" };
}

/** Les dés de `faces` faces d'une trace (« 3d8 (4, 4, 2) = 10 ») : au moins deux identiques ? */
export function matchingDice(trace: readonly TraceStep[], faces: number): boolean {
  const valeurs: number[] = [];
  const motif = new RegExp(`^\\d+d${faces} \\(([\\d, ]+)\\)`);
  for (const step of trace) {
    const m = motif.exec(step.text);
    if (m) valeurs.push(...m[1]!.split(",").map((v) => Number(v.trim())));
  }
  return new Set(valeurs).size < valeurs.length;
}

export interface LeapCandidate {
  id: string;
  label: string;
  /** Position sur le plan du combat (mètres), si le jeton est posé. */
  pos: { x: number; y: number } | null;
}

/**
 * La cible suivante d'un rebond : « une autre cible de votre choix dans un
 * rayon de 9 m de la cible ». Le choix du joueur, ce sont les cibles qu'il a
 * nommées, dans l'ordre ; sinon un adversaire du combat. Jamais une créature
 * déjà visée par ce lancer. La distance se mesure quand les deux jetons sont
 * posés ; sans plan, la scène tient lieu de portée (ADR 0059 §5, lecture en zones).
 */
export function nextLeapTarget(p: {
  from: LeapCandidate;
  named: readonly LeapCandidate[];
  candidates: readonly LeapCandidate[];
  already: ReadonlySet<string>;
  rangeM: number;
}): LeapCandidate | null {
  const aPortee = (c: LeapCandidate) => !p.from.pos || !c.pos || Math.hypot(c.pos.x - p.from.pos.x, c.pos.y - p.from.pos.y) <= p.rangeM;
  const libre = (c: LeapCandidate) => !p.already.has(c.id) && aPortee(c);
  return p.named.find(libre) ?? p.candidates.find(libre) ?? null;
}

export interface MagicAura {
  /** Le nom du porteur tel que le personnage le voit (créature, objet posé). */
  bearer: string;
  /** `item` : un objet magique porté ; `spell` : un sort en cours sur le porteur. */
  kind: "item" | "spell";
  /** L'école du sort (index SRD), seulement pour `spell`. */
  school?: string;
}

const ECOLES_FR: Record<string, string> = {
  abjuration: "d'abjuration",
  conjuration: "d'invocation",
  divination: "de divination",
  enchantment: "d'enchantement",
  evocation: "d'évocation",
  illusion: "d'illusion",
  necromancy: "de nécromancie",
  transmutation: "de transmutation",
};

const NOMBRES = ["", "un", "deux", "trois", "quatre", "cinq"];

/**
 * La phrase du moteur : qui porte une aura, et l'école d'un sort en cours
 * (« vous apprenez l'école de magie correspondante dans le cas d'un effet
 * produit par un sort »). Le nom d'un objet magique n'est jamais dit : le
 * sort ne l'apprend pas (Identification le fera).
 */
export function magicAurasFact(caster: string, auras: readonly MagicAura[]): string {
  if (auras.length === 0) return `Détection de la magie : ${caster} ne perçoit aucune magie à 9 m ou moins.`;
  const parPorteur = new Map<string, MagicAura[]>();
  for (const a of auras) parPorteur.set(a.bearer, [...(parPorteur.get(a.bearer) ?? []), a]);
  const morceaux = [...parPorteur].map(([porteur, liste]) => {
    const objets = liste.filter((a) => a.kind === "item").length;
    const sorts = liste.filter((a) => a.kind === "spell");
    const details = [
      ...(objets > 0 ? [objets === 1 ? "un objet magique" : `${NOMBRES[objets] ?? objets} objets magiques`] : []),
      ...sorts.map((s) => `un sort ${ECOLES_FR[s.school ?? ""] ?? "d'une école inconnue"} en cours`),
    ];
    return `autour de ${porteur} (${details.join(", ")})`;
  });
  const liste = morceaux.length === 1 ? morceaux[0] : `${morceaux.slice(0, -1).join(", ")} et ${morceaux[morceaux.length - 1]}`;
  const objets = auras.some((a) => a.kind === "item") ? " Le nom des objets reste inconnu." : "";
  return `Détection de la magie : ${caster} perçoit une faible aura ${liste}.${objets}`;
}

const enMinutes = (t: GameTime): number => t.day * 1440 + t.hour * 60 + t.minute;

/** L'heure où cesse un sort qui dure `rounds` rounds (dix par minute), posé à `now`. */
export function detectionUntil(now: GameTime, rounds: number): GameTime {
  const total = enMinutes(now) + Math.ceil(rounds / 10);
  return { day: Math.floor(total / 1440), hour: Math.floor((total % 1440) / 60), minute: total % 60 };
}

/** Le sort tient-il encore à `now` ? Il cesse à l'heure dite. */
export function detectionHolds(until: GameTime, now: GameTime): boolean {
  return enMinutes(now) < enMinutes(until);
}
