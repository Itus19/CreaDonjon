/**
 * V4-132 — lancer ou poser un objet d'équipement : la fiole d'acide, le feu
 * grégeois, l'eau bénite, les chausse-trappes, les billes et le piège à
 * mâchoires (le poison s'enduit par les afflictions de V4-94). Chaque fiche porte une activation (`data/srd/objets-2024.json`)
 * dont le coût consomme l'objet lui-même ; le moteur la joue par le même
 * chemin que les aptitudes (`activateFeature`), en solo comme à la table.
 *
 * Fonctions PURES : reconnaître un objet jeté ou posé, et le geste que
 * demande une phrase du solo. Rien n'est lancé ici (règle 8).
 */
import type { ActivationBlockData } from "../schemas/rule-blocks/playable";
import { aPorteeDeMain, zoneQuiRetient, type ZonePosee } from "./zones";
import type { Point } from "./geometry";

/**
 * Les six fiches du SRD 5.2.1 qui agissent quand on les jette ou qu'on les pose,
 * puis les clés du SRD 5.1 (2014) qui en diffèrent (`data/srd/objets-2014.json` ;
 * chausse-trappes et piège y ont la même clé).
 */
export const OBJETS_JETES_OU_POSES = ["acid", "alchemists-fire", "holy-water", "caltrops", "ball-bearings", "hunting-trap", "acid-vial", "alchemists-fire-flask", "holy-water-flask", "ball-bearings-bag-of-1000"] as const;
export type CleDObjetJete = (typeof OBJETS_JETES_OU_POSES)[number];

/** V4-132 — la fiche du SRD 5.1 et celle du SRD 5.2.1 du même objet : la clé de 2024. */
const MEME_OBJET_2014: Partial<Record<CleDObjetJete, CleDObjetJete>> = {
  "acid-vial": "acid",
  "alchemists-fire-flask": "alchemists-fire",
  "holy-water-flask": "holy-water",
  "ball-bearings-bag-of-1000": "ball-bearings",
};
/** La clé commune d'un objet jeté ou posé (celle du SRD 5.2.1), quelle que soit l'édition de sa fiche ; `null` : un autre objet. */
export function objetCommun(cle: string): CleDObjetJete | null {
  if (!(OBJETS_JETES_OU_POSES as readonly string[]).includes(cle)) return null;
  return MEME_OBJET_2014[cle as CleDObjetJete] ?? (cle as CleDObjetJete);
}

/** Le feu grégeois, dans l'une ou l'autre édition. */
export const estFeuGregeois = (ruleKey: string | undefined | null): boolean => ruleKey !== undefined && ruleKey !== null && objetCommun(ruleKey) === "alchemists-fire";

/**
 * S'éteindre, selon l'édition de la fiche : en 2024, une action, À terre, et
 * les flammes s'éteignent ; en 2014 (`alchemists-fire-flask`), une action et un
 * test de Dextérité DD 10, qui seul les éteint.
 */
export type Extinction = { kind: "prone" } | { kind: "check"; ability: "dex"; dc: number };
export function extinctionDe(ruleKey: string): Extinction {
  return ruleKey === "alchemists-fire-flask" ? { kind: "check", ability: "dex", dc: 10 } : { kind: "prone" };
}

/**
 * V4-132 (SRD 5.1) — les chausse-trappes de 2014 : le dégât qu'elles font
 * retire 3 m à la Vitesse jusqu'à ce que la créature regagne au moins 1 PV.
 */
export const MARQUE_PIEDS_BLESSES = "pieds-blesses";
export const PIEDS_BLESSES_METRES = 3;

/**
 * « Vitesse 0 jusqu'au début de son prochain tour » (chausse-trappes, piège à
 * mâchoires) : une marque sur la ligne, lue par `vitesseRalentie`, qui tombe
 * au début du tour de son porteur (`expiredMasteryMarkers`).
 */
export const MARQUE_IMMOBILISE = "immobilise";
/** L'effet « En feu » que pose le feu grégeois (fiche `alchemists-fire`) ; s'éteindre est son activation `extinguish`. */
export const EN_FEU = "burning";
/** Pris dans un piège à mâchoires : Vitesse 0 jusqu'à s'en libérer (le test de la zone, `escape`). */
export const MARQUE_PRIS_AU_PIEGE = "pris-au-piege";

/**
 * Un objet qui se joue en se consommant : une activation sans déclencheur dont
 * le coût retire l'objet lui-même du sac, et qui ne lance pas de sort (ceux-là
 * passent par `objetQuiLance.ts`).
 */
export function estObjetJete(block: ActivationBlockData, itemKey: string): boolean {
  return block.activations.some((a) => !a.trigger && a.cost.consume_item?.key === itemKey && !a.effects.some((e) => e.action === "cast_spell"));
}

const plat = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

const LANCER = /\b(je (lance|jette|balance|projette|envoie|fracasse|brise)|j'(asperge|arrose|envoie)|lancer|jeter|asperger)\b/;
const POSER = /\b(je (pose|repands|seme|eparpille|disperse|tends|installe|place|deverse)|j'(eparpille|installe)|poser|repandre|semer|eparpiller|tendre)\b/;

/** Ce qui nomme chaque objet dans une phrase, et le geste qu'il demande. */
const LEXIQUE: Record<CleDObjetJete, { mots: RegExp; verbe: RegExp; activationId: string }> = {
  acid: { mots: /\b(fiole d'acide|acide)\b|\bacid\b/, verbe: LANCER, activationId: "throw" },
  "alchemists-fire": { mots: /\bfeu gregeois\b|\balchemist/, verbe: LANCER, activationId: "throw" },
  "holy-water": { mots: /\beau benite\b|\bholy water\b/, verbe: LANCER, activationId: "throw" },
  caltrops: { mots: /\bchausse-?trap+es?\b|\bcaltrops\b/, verbe: POSER, activationId: "spread" },
  "ball-bearings": { mots: /\bbilles\b|\bball bearings\b/, verbe: POSER, activationId: "spill" },
  "hunting-trap": { mots: /\bpiege( a machoires)?\b|\bhunting trap\b/, verbe: POSER, activationId: "set" },
  "acid-vial": { mots: /\b(fiole d'acide|acide)\b|\bacid\b/, verbe: LANCER, activationId: "throw" },
  "alchemists-fire-flask": { mots: /\bfeu gregeois\b|\balchemist/, verbe: LANCER, activationId: "throw" },
  "holy-water-flask": { mots: /\beau benite\b|\bholy water\b/, verbe: LANCER, activationId: "throw" },
  "ball-bearings-bag-of-1000": { mots: /\bbilles\b|\bball bearings\b/, verbe: POSER, activationId: "spill" },
};

/**
 * Le geste d'objet que demande une phrase du solo, parmi les objets jetés ou
 * posés que le personnage porte (`sac` : leurs clés) : « je lance une fiole
 * d'acide sur le gobelin », « je répands mes chausse-trappes ». `null` : une autre phrase, ou un objet absent du sac.
 */
export function gesteDObjet(texte: string, sac: readonly { key: string }[]): { key: string; activationId: string } | null {
  const t = plat(texte);
  const portes = new Set(sac.map((o) => o.key));
  for (const key of OBJETS_JETES_OU_POSES) {
    const l = LEXIQUE[key];
    if (!portes.has(key) || !l.mots.test(t) || !l.verbe.test(t)) continue;
    return { key, activationId: l.activationId };
  }
  return null;
}

/**
 * Le secours que demande une phrase du solo : s'éteindre quand on est en feu
 * (« je me roule par terre », « j'éteins les flammes »), ou se libérer d'un
 * piège à mâchoires, ou retendre un piège refermé. `null` : une autre phrase. Le service vérifie que le
 * personnage brûle ou est pris avant de jouer quoi que ce soit.
 */
export function secoursDemande(texte: string): "extinguish" | "escape_trap" | "escape_hold" | "reset_trap" | "pick_up" | null {
  const t = plat(texte);
  if (/\b(je ramasse|ramasser|je recupere|recuperer|je reprends|reprendre)\b/.test(t) && /\bchausse-?trappes?\b|\bbilles\b|\bpiege\b|\bmachoires\b/.test(t)) return "pick_up";
  if (/\bpiege\b|\bmachoires\b/.test(t) && /\b(je retends|retendre|je rearme|rearmer|je retend|je remets en place|remettre en place)\b/.test(t)) return "reset_trap";
  if (/\b(je me roule|me rouler)\b.*\b(sol|terre)\b|\b(j'eteins|eteindre|etouffer|j'etouffe)\b.*\b(flammes?|feu)\b/.test(t)) return "extinguish";
  if (/\bpiege\b|\bmachoires\b/.test(t) && /\b(je me libere|me liberer|je me degage|me degager|je m'extirpe|ouvrir|j'ouvre|je force|forcer|je tire)\b/.test(t)) return "escape_trap";
  // V4-193 : se libérer d'une prise qui dure (lianes de la Frappe piégeuse, Toile) : le moteur cherche ce qui le retient.
  if (/\b(je me libere|me liberer|je libere|liberer|je me degage|me degager|je degage|degager|je m'extirpe|m'extirper|j'arrache|arracher|je dechire|dechirer)\b/.test(t)) return "escape_hold";
  return null;
}

/** Une ligne du sac telle que l'enduit la lit : son identifiant, la fiche d'arme qu'elle désigne, si elle est en main. */
export interface ArmeDuSac {
  id: string;
  arme: { damageType: string | null } | null;
  equipped: boolean;
}

const ENDUISABLES = new Set(["piercing", "slashing"]);

/**
 * V4-132 — les armes qu'un poison peut enduire : tenues en main, à dégâts
 * perforants ou tranchants (le poison n'agit que par eux), à distance comprises
 * (« une arme ou jusqu'à trois munitions »).
 */
export function armesAEnduire(sac: readonly ArmeDuSac[]): ArmeDuSac[] {
  return sac.filter((o) => o.equipped && o.arme !== null && o.arme.damageType !== null && ENDUISABLES.has(o.arme.damageType));
}

/** V4-132 — les objets qu'on pose et qu'on peut ramasser : leur zone disparaît, l'objet revient au sac. */
export const OBJETS_POSES = ["caltrops", "ball-bearings", "hunting-trap", "ball-bearings-bag-of-1000"] as const;

export interface Ramassage {
  zoneId: string;
  label: string;
  ruleKey: string;
}

/**
 * V4-132 — les objets posés qu'une créature peut ramasser (une action,
 * l'action Utiliser) : à portée de main, et qui ne retiennent personne (ni
 * elle, ni une autre créature : `prises`). Le SRD ne dit rien du ramassage ;
 * il se joue comme la pose, une action.
 */
export function ramassagesPossibles(
  zones: readonly ZonePosee[],
  creature: { pos: Point | null; conditions: readonly string[] },
  prises: readonly { pos: Point | null; conditions: readonly string[] }[],
): Ramassage[] {
  const out: Ramassage[] = [];
  if (!creature.pos) return out;
  const poses = new Set<string>(OBJETS_POSES);
  for (const z of zones) {
    if (!z.ruleKey || !poses.has(z.ruleKey)) continue;
    if (!aPorteeDeMain(z, creature.pos)) continue;
    if (zoneQuiRetient(z, [creature, ...prises])) continue;
    out.push({ zoneId: z.instanceId, label: z.label, ruleKey: z.ruleKey });
  }
  return out;
}

/** V4-132 — l'objet posé qu'une phrase nomme (« je ramasse les billes »), en clé commune (`objetCommun`) ; `null` : aucun, ou plusieurs. */
export function objetPoseNomme(texte: string): CleDObjetJete | null {
  const t = plat(texte);
  const nommes = [...new Set(OBJETS_POSES.filter((k) => LEXIQUE[k].mots.test(t)).map((k) => objetCommun(k)!))];
  return nommes.length === 1 ? nommes[0]! : null;
}
