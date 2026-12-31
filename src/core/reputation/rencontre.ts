import type { LienAuPouvoir } from "../worldgen/paroleEnVille";
import type { RelationshipAxisKey, WorldviewPoleKey } from "../psyche/keys";
import { deriveSeed } from "../worldgen/seed";
import { NATURES, type DeedGravity, type DeedKind } from "./natures";
import type { RumeurDuPorteur } from "./rumeur";

/**
 * V3.2-168 (ADR 0136, specs/reputation.md §4) — Un PNJ rencontré a peut-être
 * entendu parler du personnage, et la réputation le précède parfois.
 *
 * Tout est tiré à graine fixe : le même PNJ a toujours entendu, ou non, la
 * même rumeur ; la même arrivée donne la même manifestation. La portée monte
 * avec le temps : un PNJ revu plus tard peut avoir entendu entre-temps.
 *
 * Module PUR.
 */

const unit = (seed: number): number => seed / 0x100000000;

/** Ce que chacun entend passer, selon son archétype de vie (V3.2-37). */
const BAVARDAGE: Record<string, number> = {
  personnel_de_lieu: 1.6,
  messager: 1.5,
  marchand_ambulant: 1.4,
  pilier_de_bar: 1.4,
  garde: 1.2,
  marchand_etabli: 1.2,
  malfrat: 1.2,
  revendeur: 1.4,
  joueur: 1.2,
  pretre: 1.1,
  voyageur: 1.1,
  noble: 1,
  artisan: 1,
  vieillard: 1,
  journalier: 0.9,
  pelerin: 0.9,
  saltimbanque: 1.4,
  mercenaire: 1.2,
  refugie: 0.9,
  enfant: 0.8,
};

export function bavardageDe(archetype: string | null): number {
  return archetype ? (BAVARDAGE[archetype] ?? 1) : 1;
}

/** A-t-il entendu cette rumeur ? Tirage fixe (PNJ, haut fait) contre la portée, pondérée par son bavardage. */
export function aEntendu(npcId: string, rumeur: Pick<RumeurDuPorteur, "deedId" | "portee">, bavardage: number, seed: number): boolean {
  if (rumeur.portee <= 0) return false;
  return unit(deriveSeed(seed >>> 0, "entendu", npcId, rumeur.deedId)) < Math.min(1, rumeur.portee * bavardage);
}

/**
 * Son jugement, de −1 (il réprouve) à +1 (il approuve) : les valeurs que
 * l'acte affirme (`NATURES[kind].valeurs`) contre ses propres pôles de
 * convictions (−100 au premier pôle, +100 au second). Sans convictions connues : 0, il réagit en
 * auditeur neutre.
 */
export function jugementDuHautFait(kind: DeedKind, poles: Partial<Record<WorldviewPoleKey, number>>): number {
  let score = 0;
  let poids = 0;
  for (const [pole, sens] of Object.entries(NATURES[kind].valeurs) as [WorldviewPoleKey, number][]) {
    const tenu = poles[pole];
    if (tenu === undefined) continue;
    // `NATURES` compte +1 vers le premier pôle du nom ; une fiche, de -100 (ce premier pôle) à +100 (le second).
    score -= sens * (tenu / 100);
    poids += Math.abs(sens);
  }
  return poids === 0 ? 0 : Math.max(-1, Math.min(1, score / poids));
}

/** L'ampleur d'un ouï-dire, sous celle d'un geste vu (V3.2-157) : on croit moins ce qu'on entend. */
const AMPLEUR: Record<DeedGravity, number> = { mineur: 2, notable: 5, marquant: 10, legendaire: 15 };
/** Un souvenir de rumeur ne dépasse jamais un geste marquant vu. */
const PLAFOND = 25;
/** Les axes qui jugent ; la peur et l'intérêt ne se discutent pas. */
const AXES_JUGES: readonly RelationshipAxisKey[] = ["trust_distrust", "friendship_hostility", "respect_contempt"];

/**
 * Le souvenir qu'il en garde (`attitude_events`, origine `system`) : la
 * réaction d'un auditeur neutre, déplacée par son jugement sur les axes qui
 * jugent. Une rumeur qui ne relie pas l'acte au personnage ne change rien
 * envers lui.
 */
export function souvenirDuOuiDire(rumeur: RumeurDuPorteur, jugement: number): { summary: string; deltas: Partial<Record<RelationshipAxisKey, number>> } {
  const summary = `A entendu dire : ${rumeur.version}`.slice(0, 300);
  if (!rumeur.relieAuPersonnage) return { summary, deltas: {} };
  const ampleur = AMPLEUR[rumeur.gravityRacontee];
  const axes = { ...NATURES[rumeur.deedKind].axes };
  const deltas: Partial<Record<RelationshipAxisKey, number>> = {};
  for (const axe of new Set<RelationshipAxisKey>([...(Object.keys(axes) as RelationshipAxisKey[]), ...(jugement !== 0 ? AXES_JUGES : [])])) {
    const neutre = axes[axe] ?? 0;
    const poids = AXES_JUGES.includes(axe) ? neutre + jugement : neutre;
    const v = Math.max(-PLAFOND, Math.min(PLAFOND, Math.round(poids * ampleur)));
    if (v !== 0) deltas[axe] = v;
  }
  return { summary, deltas };
}

/** Une rumeur assez répandue pour se manifester à l'arrivée (« on en parle »). */
const PORTEE_QUI_PRECEDE = 0.3;
/** V4-347 (`specs/societes.md` §9.6) : par quelle voix son nom est arrivé. */
const QUI_LE_DIT: Readonly<Record<LienAuPouvoir, string>> = {
  none: "Ta réputation t'a précédé : ici, on murmure déjà",
  serves: "Ta réputation t'a précédé : ici, le crieur a déjà annoncé",
  feared: "Ton nom ne se dit plus tout haut ici ; au marché, on murmure pourtant",
};
/** Environ une chance sur trois. */
const CHANCE_QUI_PRECEDE = 0.35;

/**
 * En entrant dans une ville, la réputation précède parfois le personnage :
 * parmi les rumeurs qui le nomment et y sont répandues, la plus répandue
 * d'abord, chacune tire sa chance (ville, haut fait, visite). Une au plus ;
 * rien quand rien n'est arrivé. `visite` change d'une arrivée à l'autre (le
 * jour d'arrivée) : revenir plus tard retente sa chance.
 */
export function reputationQuiPrecede(rumeurs: readonly RumeurDuPorteur[], p: { cityId: string; visite: number; seed: number; /** V4-347 : ce que le pouvoir d'ici pense de lui. */ lien?: LienAuPouvoir }): { deedId: string; phrase: string } | null {
  const candidates = rumeurs.filter((r) => r.relieAuPersonnage && r.portee >= PORTEE_QUI_PRECEDE).sort((a, b) => b.portee - a.portee);
  for (const r of candidates) {
    if (unit(deriveSeed(p.seed >>> 0, "precede", p.cityId, r.deedId, p.visite)) < CHANCE_QUI_PRECEDE) {
      return { deedId: r.deedId, phrase: `${QUI_LE_DIT[p.lien ?? "none"]} « ${r.version.replace(/[.\s]+$/, "")} ».`.slice(0, 300) };
    }
  }
  return null;
}
