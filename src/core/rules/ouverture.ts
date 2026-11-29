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

export interface Accroche {
  id: string;
  titre: string;
  /** Le fait donné à la narration ; `{lieu}` y prend le nom du lieu de départ. */
  fait: string;
  /** L'heure que l'accroche appelle, quand la personne qui joue la laisse choisir. */
  heure: number;
}

export const ACCROCHES: readonly Accroche[] = [
  { id: "arrivee", titre: "Arrivée en ville", heure: 17, fait: "Le personnage arrive à {lieu} après des jours de route, fourbu, avec l'idée d'y trouver du travail." },
  { id: "reveil", titre: "Réveil à l'auberge", heure: 8, fait: "Le personnage se réveille dans une chambre louée à {lieu}, la tête lourde, sans souvenir clair de la soirée de la veille." },
  { id: "embauche", titre: "Une embauche", heure: 10, fait: "Le personnage vient d'être engagé pour une besogne à {lieu} et attend qu'on lui dise ce qu'on attend de lui." },
  { id: "dette", titre: "Une dette", heure: 11, fait: "Le personnage doit de l'argent à quelqu'un de {lieu}, et l'échéance tombe aujourd'hui." },
  { id: "lettre", titre: "Une lettre à remettre", heure: 14, fait: "Le personnage arrive à {lieu} avec une lettre cachetée à remettre en main propre, sans savoir encore à qui exactement." },
  { id: "marche", titre: "Jour de marché", heure: 9, fait: "C'est jour de marché à {lieu} : la foule, les cris des marchands, et le personnage au milieu, la bourse légère." },
  { id: "enterrement", titre: "Un enterrement", heure: 15, fait: "Le personnage vient à {lieu} pour l'enterrement d'une connaissance, morte dans des circonstances qu'on évite d'évoquer." },
  { id: "rumeur", titre: "Une rumeur", heure: 16, fait: "Le personnage arrive à {lieu} parce qu'une rumeur parle d'un travail bien payé, et que personne n'a voulu dire lequel." },
  { id: "retour", titre: "Le retour", heure: 12, fait: "Le personnage revient à {lieu} après des années d'absence ; les lieux ont changé, et les gens aussi." },
  { id: "veille", titre: "Une nuit à veiller", heure: 21, fait: "Le personnage a accepté de veiller sur quelque chose à {lieu} cette nuit, contre un repas et un lit." },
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
