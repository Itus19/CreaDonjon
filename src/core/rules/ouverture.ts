import type { Rng } from "../dice/rng";
import { deriveSeed } from "../worldgen/seed";
import { GAME_SEED_NONE } from "../worldgen/gameSeed";

/**
 * V3.2-93 — La scène d'ouverture d'une partie solo : un lieu du monde, une
 * heure et une accroche, fixés par le moteur avant que l'IA écrive quoi que
 * ce soit (règle 8). L'IA raconte ces faits ; elle n'invente ni le lieu ni
 * l'heure.
 *
 * L'accroche par défaut se tire de la graine de la partie (V3.2-90) : même
 * graine, même ouverture. Sans graine, le dé du serveur. Les accroches ne
 * nomment personne et ne fixent ni météo ni objet : la narration reste libre
 * d'esquisser les présents, le moteur garde le reste.
 */

/** La source du journal : le premier tour d'une partie, que la chronique, la narration et le fil relisent. */
export const OPENING_SOURCE = "opening";

export interface Accroche {
  id: string;
  titre: string;
  /** Le fait donné à la narration ; `{lieu}` y prend le nom du lieu de départ. */
  fait: string;
  /** L'heure que l'accroche appelle, quand la personne qui joue la laisse choisir. */
  heure: number;
  /**
   * V3.2-213 — le même fait, raconté à la personne qui joue (« tu »), sans
   * accord genré : la mise en contexte que le fil montre toujours, même quand
   * le modèle ne raconte rien. `{lieu}` y prend le nom du lieu.
   */
  recit: string;
}

export const ACCROCHES: readonly Accroche[] = [
  { id: "arrivee", titre: "Arrivée en ville", heure: 17, fait: "Le personnage arrive à {lieu} après des jours de route, fourbu, avec l'idée d'y trouver du travail.", recit: "Tu arrives à {lieu} après des jours de route, les jambes lourdes et la bourse presque vide. Il te faut du travail, et vite." },
  { id: "reveil", titre: "Réveil à l'auberge", heure: 8, fait: "Le personnage se réveille dans une chambre louée à {lieu}, la tête lourde, sans souvenir clair de la soirée de la veille.", recit: "Tu te réveilles dans une chambre louée à {lieu}, la tête lourde. De la soirée d'hier, il ne te reste que des bribes." },
  { id: "embauche", titre: "Une embauche", heure: 10, fait: "Le personnage vient d'être engagé pour une besogne à {lieu} et attend qu'on lui dise ce qu'on attend de lui.", recit: "On vient de t'engager pour une besogne à {lieu}. Reste à apprendre ce qu'on attend de toi." },
  { id: "dette", titre: "Une dette", heure: 11, fait: "Le personnage doit de l'argent à quelqu'un de {lieu}, et l'échéance tombe aujourd'hui.", recit: "Tu dois de l'argent à quelqu'un de {lieu}, et l'échéance tombe aujourd'hui." },
  { id: "lettre", titre: "Une lettre à remettre", heure: 14, fait: "Le personnage arrive à {lieu} avec une lettre cachetée à remettre en main propre, sans savoir encore à qui exactement.", recit: "Tu arrives à {lieu} avec une lettre cachetée à remettre en main propre. Reste à savoir à qui, exactement." },
  { id: "marche", titre: "Jour de marché", heure: 9, fait: "C'est jour de marché à {lieu} : la foule, les cris des marchands, et le personnage au milieu, la bourse légère.", recit: "C'est jour de marché à {lieu} : la foule se presse, les marchands crient leurs prix, et ta bourse est bien légère." },
  { id: "enterrement", titre: "Un enterrement", heure: 15, fait: "Le personnage vient à {lieu} pour l'enterrement d'une connaissance, morte dans des circonstances qu'on évite d'évoquer.", recit: "Tu viens à {lieu} pour l'enterrement d'une connaissance, morte dans des circonstances que personne n'ose évoquer." },
  { id: "rumeur", titre: "Une rumeur", heure: 16, fait: "Le personnage arrive à {lieu} parce qu'une rumeur parle d'un travail bien payé, et que personne n'a voulu dire lequel.", recit: "Une rumeur parle d'un travail bien payé à {lieu}, et c'est elle qui t'amène ici. Personne n'a voulu te dire de quel travail il s'agit." },
  { id: "retour", titre: "Le retour", heure: 12, fait: "Le personnage revient à {lieu} après des années d'absence ; les lieux ont changé, et les gens aussi.", recit: "Tu reviens à {lieu} après des années d'absence. Les rues ont changé, les gens aussi." },
  { id: "veille", titre: "Une nuit à veiller", heure: 21, fait: "Le personnage a accepté de veiller sur quelque chose à {lieu} cette nuit, contre un repas et un lit.", recit: "Tu as accepté de veiller sur quelque chose à {lieu} cette nuit, contre un repas et un lit." },
];

/** Les moments qu'on peut choisir ; « accroche » prend l'heure de l'accroche. */
export const MOMENTS = { matin: 8, midi: 12, soir: 19, nuit: 23 } as const;
export type Moment = keyof typeof MOMENTS | "accroche";

/** L'accroche que la graine de la partie désigne, ou `null` sans graine. */
export function accrocheDeLaGraine(graine: number): string | null {
  if (graine === GAME_SEED_NONE) return null;
  return ACCROCHES[deriveSeed(graine, "ouverture") % ACCROCHES.length]!.id;
}

export interface Ouverture {
  lieu: { id: string; name: string };
  heure: number;
  accroche: Accroche;
}

/**
 * Fixe l'ouverture : le lieu choisi (ou tiré parmi ceux du monde), l'accroche
 * choisie (ou celle de la graine, ou tirée), l'heure du moment choisi (ou
 * celle de l'accroche). `null` : le monde n'a aucun lieu, ou le lieu demandé
 * n'en fait pas partie.
 */
export function choisirOuverture(params: {
  lieux: readonly { id: string; name: string }[];
  lieuId: string | null;
  moment: Moment;
  accrocheId: string | null;
  graine: number;
  rng: Rng;
}): Ouverture | null {
  if (params.lieux.length === 0) return null;
  const lieu = params.lieuId ? params.lieux.find((l) => l.id === params.lieuId) : params.lieux[params.rng.nextInt(params.lieux.length)];
  if (!lieu) return null;
  const voulue = params.accrocheId ?? accrocheDeLaGraine(params.graine);
  const accroche = ACCROCHES.find((a) => a.id === voulue) ?? ACCROCHES[params.rng.nextInt(ACCROCHES.length)]!;
  const heure = params.moment === "accroche" ? accroche.heure : MOMENTS[params.moment];
  return { lieu, heure, accroche };
}

/** Les faits du premier tour : le lieu, l'heure et l'accroche, que la narration d'ouverture cite. */
export function faitsDOuverture(o: Ouverture): string[] {
  return [
    `Ouverture de la partie à ${o.lieu.name}, jour 1, ${o.heure} h.`,
    `Accroche (${o.accroche.titre}) : ${o.accroche.fait.replaceAll("{lieu}", o.lieu.name)}`,
  ];
}

/** V3.2-213 — le moment de la journée qu'une heure évoque, pour la première phrase de l'ouverture. */
export function momentDuJour(heure: number): string {
  if (heure >= 5 && heure < 12) return "le matin";
  if (heure >= 12 && heure < 14) return "à midi";
  if (heure >= 14 && heure < 18) return "l'après-midi";
  if (heure >= 18 && heure < 22) return "le soir";
  return "la nuit";
}

/**
 * V3.2-213 — la mise en contexte de l'ouverture, écrite par le moteur : le
 * lieu et le moment, l'accroche racontée, puis la main rendue. Elle ne dépend
 * d'aucun modèle (specs/cible-locale-et-ia.md §4) : le fil la montre
 * toujours, et la narration de l'IA, quand elle vient, s'écrit dessous.
 */
export function texteDOuverture(o: { lieuNom: string; heure: number; accroche: Accroche }): string {
  return `${o.lieuNom}, ${momentDuJour(o.heure)}, vers ${o.heure} h. ${o.accroche.recit.replaceAll("{lieu}", o.lieuNom)} Que fais-tu ?`;
}

/** Le premier fait d'une ouverture (`faitsDOuverture`), pour relire le lieu d'un journal écrit avant V3.2-213. */
const PREMIER_FAIT = /^Ouverture de la partie à (.+), jour \d+, \d+ h\.$/;

/**
 * V3.2-213 — relit une ouverture dans le payload de son événement de journal
 * (`source: "opening"`). Le nom du lieu y est depuis ce ticket ; avant, il se
 * relit dans le premier fait, que le moteur a écrit lui-même. `null` : ce
 * n'est pas une ouverture, ou son accroche n'existe plus.
 */
export function lireOuverture(payload: Record<string, unknown>): { lieuNom: string; heure: number; accroche: Accroche } | null {
  if (payload.source !== OPENING_SOURCE) return null;
  const o = payload.opening as { location_name?: unknown; hour?: unknown; hook?: unknown } | undefined;
  const accroche = ACCROCHES.find((a) => a.id === o?.hook);
  if (!accroche || typeof o?.hour !== "number") return null;
  const faits = Array.isArray(payload.changes_text) ? payload.changes_text : [];
  const premier = faits.find((f): f is string => typeof f === "string" && PREMIER_FAIT.test(f));
  const lieuNom = typeof o.location_name === "string" && o.location_name !== "" ? o.location_name : (premier?.match(PREMIER_FAIT)?.[1] ?? null);
  if (lieuNom === null) return null;
  return { lieuNom, heure: o.hour, accroche };
}

/**
 * La consigne de la narration d'ouverture (V3.2-93), ici pour que « Raconter
 * l'ouverture » (V3.2-213) la redemande à l'identique. `apresAbsence` : des
 * années ont passé depuis une mort (V3.2-158), la narration les dit d'abord.
 */
export function consigneDOuverture(apresAbsence: boolean): string {
  return apresAbsence
    ? "Ouverture de la partie : dis d'abord, en quelques phrases, le temps passé et ce qui a changé d'après les faits ci-dessus (rien d'autre), puis raconte la première scène, au lieu, à l'heure et d'après l'accroche, et laisse la main au personnage."
    : "Ouverture de la partie : raconte la première scène, au lieu, à l'heure et d'après l'accroche ci-dessus, puis laisse la main au personnage.";
}
