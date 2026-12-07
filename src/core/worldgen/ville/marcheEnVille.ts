import { z } from "zod";
import type { SceneState } from "../../rules/scene";
import type { SpaceTemplate } from "../spacePlan";
import { SPACE_TEMPLATES } from "../spaceTemplates";
import type { BatimentDuPlan } from "./lieuxDuPlan";
import type { TownPlan } from "./planDeVille";
import { cheminDesRues, DIRECTIONS, entreeDeVille, porteDuLieu, tronconCourant, type GrapheDesRues, type TronconCourant } from "./ruesDeVille";

/**
 * V3.2-163 (ADR 0132) — la rue de la scène : où le personnage se tient dans la
 * ville quand il n'est dans aucun de ses lieux, et d'où il repartira.
 *
 * La scène garde le tronçon courant (`street`), assez pour en tirer le plan et
 * le raconter sans retirer la ville à chaque tour ; elle le garde aussi
 * pendant qu'on est dans un lieu, car c'est de là que partira la prochaine
 * marche. Module PUR.
 */

const zEspace = z.enum(["rue", "place"]);

export const zRueDeLaScene = z.object({
  townId: z.string().min(1),
  piece: z.string().min(1).max(40),
  template: zEspace,
  length: z.number().nonnegative().max(5000),
  neighbours: z.array(z.object({ id: z.string().min(1).max(40), template: zEspace, direction: z.enum(DIRECTIONS) })).max(24),
  doors: z.array(z.string().min(1)).max(80),
  /** L'espace d'où le personnage est arrivé sur ce tronçon : la porte d'un lieu, ou `null` (l'extérieur de la ville). */
  from: z.string().min(1).nullable(),
});

export interface RueDeLaScene extends TronconCourant {
  townId: string;
  from: string | null;
}

/** Les tronçons gardés par ville, au plus : une métropole en compte moins de deux cents. */
export const TRONCONS_PARCOURUS_MAX = 400;
export const zTronconsParcourus = z.record(z.string(), z.array(z.string().min(1).max(40)).max(TRONCONS_PARCOURUS_MAX));

export interface PassageEnVille {
  rue: RueDeLaScene;
  /** Les tronçons parcourus par ce passage, dans l'ordre, celui d'arrivée compris. */
  parcourus: string[];
  /** La longueur de la marche, en mètres : elle fait avancer l'heure. */
  metres: number;
}

/**
 * Ce que devient la rue de la scène quand le personnage change de lieu dans
 * la ville `townId`. `lieuDAvant` et `lieuDApres` sont les lieux de la ville
 * (ses enfants directs) qui contiennent le lieu quitté et le lieu rejoint ;
 * `lieuDApres` nul : on est dans la rue. `null` quand le lieu rejoint n'a pas
 * de bâtiment au plan : rien ne change alors.
 */
export function passerEnVille(p: {
  plan: TownPlan;
  graphe: GrapheDesRues;
  batiments: ReadonlyMap<string, BatimentDuPlan>;
  townId: string;
  avant: RueDeLaScene | undefined;
  lieuDAvant: string | null;
  avantEtaitLaVille: boolean;
  lieuDApres: string | null;
}): PassageEnVille | null {
  const depart = p.avant && p.avant.townId === p.townId ? p.avant : undefined;
  const sur = (piece: string, from: string | null): RueDeLaScene => ({ ...tronconCourant(p.plan, p.graphe, p.batiments, piece), townId: p.townId, from });
  const batimentDe = (id: string | null) => (id ? (p.batiments.get(id) ?? null) : null);

  if (p.lieuDApres === null) {
    const quitte = batimentDe(p.lieuDAvant);
    if (quitte) {
      const piece = porteDuLieu(p.plan, p.graphe, quitte).id;
      return { rue: sur(piece, p.lieuDAvant), parcourus: [piece], metres: 0 };
    }
    if (depart && p.avantEtaitLaVille) return { rue: depart, parcourus: [], metres: 0 };
    const piece = entreeDeVille(p.plan, p.graphe).id;
    return { rue: sur(piece, null), parcourus: [piece], metres: 0 };
  }

  const vise = batimentDe(p.lieuDApres);
  if (!vise) return null;
  const arrivee = porteDuLieu(p.plan, p.graphe, vise).id;
  if (p.lieuDApres === p.lieuDAvant && depart) return { rue: depart, parcourus: [], metres: 0 };
  const chemin = depart ? cheminDesRues(p.graphe, depart.piece, arrivee) : null;
  return {
    rue: sur(arrivee, p.lieuDApres),
    parcourus: chemin ? chemin.troncons : [arrivee],
    metres: chemin ? chemin.metres : 0,
  };
}

/** Ajoute des tronçons parcourus à ceux de la ville, sans doublon et dans les bornes. */
export function retenirLesTroncons(avant: Record<string, string[]> | undefined, townId: string, parcourus: readonly string[]): Record<string, string[]> | undefined {
  if (parcourus.length === 0) return avant;
  const deja = avant?.[townId] ?? [];
  const neufs = parcourus.filter((t, i) => !deja.includes(t) && parcourus.indexOf(t) === i);
  if (neufs.length === 0) return avant;
  return { ...avant, [townId]: [...deja, ...neufs].slice(-TRONCONS_PARCOURUS_MAX) };
}

/** Le tronçon tient lieu de pièce quand la scène est sur la ville elle-même, hors de toute pièce. */
export function rueDuPlanCourant(scene: SceneState): RueDeLaScene | null {
  const rue = scene.street;
  if (!rue || rue.townId !== scene.locationId) return null;
  if (scene.room && scene.room.locationId === scene.locationId) return null;
  return rue;
}

/** La largeur d'une rue est son tronçon (6 à 40 m) ; la place garde le gabarit de la place. */
export function gabaritDuTroncon(rue: RueDeLaScene): SpaceTemplate {
  const base = SPACE_TEMPLATES.find((t) => t.key === rue.template);
  if (!base) throw new Error(`Gabarit absent : ${rue.template}`);
  if (rue.template === "place") return base;
  const l = Math.min(40, Math.max(6, rue.length));
  return { ...base, width: [l, l] };
}

/** Les portes dessinées sur un tronçon, au plus : au-delà, le plan d'une rue de 40 m n'a plus de mur libre. */
const PORTES_MAX = 8;

/**
 * Les sorties du tronçon : ses voisins, puis les portes des lieux qui y
 * donnent. Une porte se voit de la rue, que le lieu soit connu ou non : seul
 * son nom est un savoir, et le récit ne nomme que les lieux connus.
 */
export function sortiesDuTroncon(rue: RueDeLaScene): { to: string }[] {
  return [...rue.neighbours.map((n) => ({ to: n.id })), ...rue.doors.slice(0, PORTES_MAX).map((to) => ({ to }))];
}

/**
 * Le tronçon dit au récit, comme une pièce (`piece-actuelle`) : sa longueur,
 * les lieux connus dont la porte y donne, les rues voisines. `nomsConnus` : les
 * lieux que la personne qui joue a découverts ; une porte inconnue reste une
 * porte sans nom (règle absolue 5 vaut aussi pour le récit, ADR 0117).
 */
export function rueDuRecit(
  rue: RueDeLaScene,
  p: { townName: string; nomsConnus: ReadonlyMap<string, string> },
): { piece: { name: string; description: string }; nomDeSortie: (to: string) => string | null } {
  const portes = rue.doors.flatMap((d) => {
    const nom = p.nomsConnus.get(d);
    return nom ? [nom] : [];
  });
  // V3.2-171 : l'identifiant de chaque rue voisine, pour que le récit puisse y emmener le personnage (`walk_street`).
  const voisins = rue.neighbours.map((n) => `${n.template === "place" ? `la place, vers le ${n.direction}` : `la rue continue vers le ${n.direction}`} (id : ${n.id})`);
  const phrases = [
    rue.template === "place" ? "Une place ouverte, au cœur de la ville." : `Un tronçon de rue d'environ ${Math.round(rue.length)} m.`,
    portes.length > 0 ? `Y donnent : ${portes.join(", ")}.` : null,
    voisins.length > 0 ? `D'ici, ${voisins.join(" ; ")}.` : null,
  ];
  const voisinsParId = new Map(rue.neighbours.map((n) => [n.id, n]));
  return {
    piece: {
      name: rue.template === "place" ? `La place de ${p.townName}` : `Une rue de ${p.townName}`,
      description: phrases.filter((x): x is string => x !== null).join(" "),
    },
    nomDeSortie: (to) => {
      const v = voisinsParId.get(to);
      if (v) return v.template === "place" ? "la place" : "la suite de la rue";
      return rue.doors.includes(to) ? (p.nomsConnus.get(to) ?? null) : null;
    },
  };
}
