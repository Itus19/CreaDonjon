import { areaTargets, type AreaPlacement } from "@/src/core/rules/geometry";
import { verifierTeleportation, type RefusDeTeleportation } from "@/src/core/rules/teleportation";
import { apercuDeLaPoussee, prisDansLesCoudes } from "@/src/core/rules/zones";
import type { CorpsDeMur } from "@/lib/ui/planCombatApi";
import type { JetonPlan } from "./jetons";
import { ajouterUnCoude } from "./murs";
import { apercuZone, ciblesAEnvoyer, etapeSuivante, etapesZone, type EtapeZone, type ZoneAPoser } from "./outilDeZone";
import { arrondiPose, caseLibre, type Point } from "./vue";
import type { ZoneDurable } from "./zonesDurables";

/**
 * V4-209 — le mode de pose du plan, le même pour tous les outils : on touche, l'aperçu dit qui est pris, on valide.
 * Ici, sans écran : ce qu'une touche change, si la pose est prête, qui elle prend et ce qu'elle envoie.
 */

/** Une rangée d'action demande une pose au plan, et reprend la main à « Valider » ou « Annuler ». */
export type DemandeDePose = {
  /** Une demande nouvelle porte une clé nouvelle : la pose repart de rien. */
  cle: string;
  lanceurId: string;
  /** La demande est partie au serveur : plus rien ne se touche. */
  envoi: boolean;
  /** Le refus du serveur, dit à côté des boutons. */
  erreur?: string | null;
  onAnnuler: () => void;
} & (
  | {
      genre: "zone";
      spec: AreaPlacement;
      portee?: number;
      /** V4-197 (esquisse A) : le jeton de l'objet de sort du lanceur (la réplique) ; une zone qui part du lanceur peut partir de lui. */
      objetDOrigine?: string;
      /** V4-167 : décocher des créatures du dedans. */
      choisir: boolean;
      onValider: (area: { point?: Point; aim?: Point; origin?: "own_object" }, ciblesRetenues: string[]) => void;
    }
  | { genre: "teleportation"; porteeM: number; onValider: (destination: Point) => void }
);

export interface PoseDeZone {
  genre: "zone";
  demande: DemandeDePose & { genre: "zone" };
  point?: Point;
  aim?: Point;
  /** L'étape qu'on reprend. */
  choix?: EtapeZone;
  retirees: string[];
  depuisObjet: boolean;
}

export interface PoseDeTeleportation {
  genre: "teleportation";
  demande: DemandeDePose & { genre: "teleportation" };
  point?: Point;
}

/** V4-143 : un mur, en deux touches. V4-181 : un mur à forme libre prend des coudes ; `retournes`, les créatures poussées de l'autre côté. */
export interface PoseDeMur {
  genre: "mur";
  zoneId: string;
  a?: Point;
  b?: Point;
  coudes: Point[];
  retournes: string[];
}

/** V4-187 (esquisse A) : une ligne de vent (Bourrasque) ou une lanterne sourde qu'une touche dirige ; `visee` suit le doigt tant que rien n'est touché. */
export interface PoseDeDirection {
  genre: "direction";
  zoneId: string;
  vers?: Point;
  visee?: Point;
}

/** V4-182 : l'arrivée d'un saut choisi dans la capsule du tour. */
export interface PoseDeSaut {
  genre: "saut";
  jetonId: string;
  vers?: Point;
}

export type PoseDuPlan = PoseDeZone | PoseDeTeleportation | PoseDeMur | PoseDeDirection | PoseDeSaut;

export interface Alentours {
  jetons: readonly JetonPlan[];
  zones: readonly ZoneDurable[];
}

const placeDe = (jetons: readonly JetonPlan[], id: string | undefined) => jetons.find((j) => j.id === id)?.pos ?? null;
/** Ce que le serveur prend dans un mur ou un vent : des créatures debout, pas les objets de sort. */
const creatures = (jetons: readonly JetonPlan[]) => jetons.filter((j) => !j.objetDeSort && !j.abattu);

/** La pose qu'ouvre une demande. */
export function poseDemandee(demande: DemandeDePose): PoseDuPlan {
  return demande.genre === "zone" ? { genre: "zone", demande, retirees: [], depuisObjet: false } : { genre: "teleportation", demande };
}

/** L'objet d'où une zone « depuis soi » peut partir, quand il est posé. */
export function objetDOrigineDe(pose: PoseDeZone, jetons: readonly JetonPlan[]): string | null {
  const { spec, objetDOrigine } = pose.demande;
  return spec.origin === "self" && objetDOrigine && placeDe(jetons, objetDOrigine) ? objetDOrigine : null;
}

export function zoneDeLaPose(pose: PoseDeZone, jetons: readonly JetonPlan[]): ZoneAPoser {
  const { spec, lanceurId, portee } = pose.demande;
  const objet = pose.depuisObjet ? objetDOrigineDe(pose, jetons) : null;
  return { spec, lanceurId: objet ?? lanceurId, ...(portee !== undefined ? { portee } : {}) };
}

/** Ce que la prochaine touche pose : l'étape reprise, celle qui manque, sinon la dernière (on ajuste). `null` : la zone part du lanceur, rien à poser. */
export function etapeDeLaPose(pose: PoseDeZone): EtapeZone | null {
  const { spec } = pose.demande;
  return pose.choix ?? etapeSuivante(spec, pose) ?? etapesZone(spec).at(-1) ?? null;
}

/** Ce qu'une touche sur le plan change à la pose. Rien ne part au serveur avant « Valider ». */
export function toucherPose(pose: PoseDuPlan, touche: Point, { jetons, zones }: Alentours): PoseDuPlan {
  const p = arrondiPose(touche);
  switch (pose.genre) {
    case "zone": {
      if (pose.demande.envoi) return pose;
      const etape = etapeDeLaPose(pose);
      return etape ? { ...pose, [etape]: p, choix: undefined } : pose;
    }
    case "teleportation":
      return pose.demande.envoi ? pose : { ...pose, point: p };
    case "direction":
      return { ...pose, vers: p };
    case "saut":
      return { ...pose, vers: caseLibre(p, jetons.flatMap((j) => (j.id !== pose.jetonId && j.pos ? [j.pos] : []))) };
    case "mur": {
      const mur = zones.find((z) => z.id === pose.zoneId)?.mur;
      if (!mur) return pose;
      if (mur.formeLibre) return { ...pose, coudes: ajouterUnCoude(pose.coudes, p, mur.tailleMax) };
      if (!pose.a) return { ...pose, a: p };
      return { ...pose, b: p, retournes: [] };
    }
  }
}

/**
 * V4-181 — toucher une créature qu'un mur repousse retourne son côté. Partout ailleurs, un jeton touché vaut son
 * emplacement : on pose une zone sur une créature.
 */
export function toucherJetonEnPose(pose: PoseDuPlan, id: string, touche: Point, ou: Alentours): PoseDuPlan {
  if (pose.genre === "mur" && poussees(pose, ou).some((x) => x.id === id)) {
    return { ...pose, retournes: pose.retournes.includes(id) ? pose.retournes.filter((r) => r !== id) : [...pose.retournes, id] };
  }
  return toucherPose(pose, touche, ou);
}

/** V4-181 : qui le mur tracé repousse, et vers où ; vide pour un mur qui ne repousse pas. */
export function poussees(pose: PoseDuPlan, { jetons, zones }: Alentours): ReturnType<typeof apercuDeLaPoussee> {
  if (pose.genre !== "mur" || !pose.a || !pose.b) return [];
  const mur = zones.find((z) => z.id === pose.zoneId)?.mur;
  return mur?.repousseALaPose ? apercuDeLaPoussee(mur, pose.a, pose.b, creatures(jetons), pose.retournes) : [];
}

/** Qui la pose prend : la même liste que le serveur, vue avant de valider. `null` : pas encore assez de touches, ou la question ne se pose pas. */
export function prisParLaPose(pose: PoseDuPlan, { jetons, zones }: Alentours): string[] | null {
  switch (pose.genre) {
    case "zone": {
      const apercu = apercuZone({ zone: zoneDeLaPose(pose, jetons), jetons, point: pose.point, aim: pose.aim });
      return apercu.etat === "ok" ? apercu.ids : null;
    }
    case "mur": {
      const mur = zones.find((z) => z.id === pose.zoneId)?.mur;
      if (!mur) return null;
      if (mur.formeLibre) return pose.coudes.length >= 2 ? prisDansLesCoudes(mur, pose.coudes, creatures(jetons)) : null;
      return pose.a && pose.b ? apercuDeLaPoussee(mur, pose.a, pose.b, creatures(jetons), []).map((x) => x.id) : null;
    }
    case "direction": {
      const zone = zones.find((z) => z.id === pose.zoneId);
      const vers = pose.vers ?? pose.visee;
      if (!zone || !vers) return null;
      const area: AreaPlacement | null = zone.ligne
        ? { shape: "line", size: zone.ligne.longueur, width: zone.ligne.largeur, origin: "self" }
        : zone.faisceau
          ? { shape: "cone", size: zone.faisceau.vive + zone.faisceau.faible, origin: "self" }
          : null;
      if (!area) return null;
      const r = areaTargets({ area, caster: { id: zone.ancreId, pos: placeDe(jetons, zone.ancreId) }, aim: vers, others: creatures(jetons).filter((j) => j.id !== zone.ancreId) });
      return r.ok ? r.ids : null;
    }
    default:
      return null;
  }
}

/** Pourquoi l'arrivée d'une téléportation ne va pas ; la vue se vérifie au serveur. */
export function refusDArrivee(pose: PoseDeTeleportation, jetons: readonly JetonPlan[]): RefusDeTeleportation | "no_position" | null {
  const { lanceurId, porteeM } = pose.demande;
  const depuis = placeDe(jetons, lanceurId);
  if (!depuis) return "no_position";
  if (!pose.point) return null;
  return verifierTeleportation({ depuis, vers: pose.point, porteeM, autres: jetons.flatMap((j) => (j.id !== lanceurId && j.pos ? [j.pos] : [])), voit: true });
}

/** « Valider » s'éclaire : tout est touché, et rien ne le refuse d'avance. */
export function posePrete(pose: PoseDuPlan, ou: Alentours): boolean {
  switch (pose.genre) {
    case "zone": {
      const pris = prisParLaPose(pose, ou);
      return !pose.demande.envoi && pris !== null && ciblesAEnvoyer(pris, gardees(pose, pris)).valide;
    }
    case "teleportation":
      return !pose.demande.envoi && pose.point !== undefined && refusDArrivee(pose, ou.jetons) === null;
    case "mur":
      return pose.coudes.length >= 2 || (pose.a !== undefined && pose.b !== undefined);
    case "direction":
    case "saut":
      return pose.vers !== undefined;
  }
}

const gardees = (pose: PoseDeZone, pris: readonly string[]) => (pose.demande.choisir ? pris.filter((id) => !pose.retirees.includes(id)) : pris);

/** « Valider » une pose demandée : la rangée reprend la main avec ce qui a été posé. */
export function rendreALaRangee(pose: PoseDeZone | PoseDeTeleportation, ou: Alentours): void {
  if (!posePrete(pose, ou)) return;
  if (pose.genre === "teleportation") {
    if (pose.point) pose.demande.onValider(pose.point);
    return;
  }
  const pris = prisParLaPose(pose, ou) ?? [];
  pose.demande.onValider(
    { ...(pose.point ? { point: pose.point } : {}), ...(pose.aim ? { aim: pose.aim } : {}), ...(pose.depuisObjet && objetDOrigineDe(pose, ou.jetons) ? { origin: "own_object" as const } : {}) },
    ciblesAEnvoyer(pris, gardees(pose, pris)).ids
  );
}

/** « Valider » un mur ou une direction : le corps de la route. */
export function corpsDeLaPose(pose: PoseDeMur | PoseDeDirection, zones: readonly ZoneDurable[]): CorpsDeMur | null {
  const zoneId = pose.zoneId;
  if (pose.genre === "direction") {
    if (!pose.vers) return null;
    const lanterneDe = zones.find((z) => z.id === zoneId)?.faisceau?.entityId;
    return lanterneDe ? { lanterneDe, vers: pose.vers } : { zoneId, vers: pose.vers };
  }
  if (pose.coudes.length >= 2) return { zoneId, points: pose.coudes };
  if (!pose.a || !pose.b) return null;
  return { zoneId, a: pose.a, b: pose.b, ...(pose.retournes.length > 0 ? { retournes: pose.retournes } : {}) };
}

/** Un jeton se glisse : on peut l'envoyer, c'est le sien, et AUCUNE pose n'est en cours. */
export function jetonSeGlisse(p: { envoyable: boolean; pose: PoseDuPlan | null; sien: boolean }): boolean {
  return p.envoyable && p.pose === null && p.sien;
}
