import type { DelaisDeNouvelles } from "./nouvelles";
import { phraseDuTrone, phraseDuTrouble, PHRASE_DE_LA_RAISON, type Trone } from "./succession";

/**
 * V4-325 (specs/histoire-du-monde.md §31, couche `regnes`) — le trône se voit
 * en ville. La page d'une ville garde le trône dont elle dépend (V4-44) ; ce
 * module dit ce que son trouble y change, et quand on l'y apprend :
 *
 * - **La garde** : un trône disputé la rend plus zélée, une régence un peu.
 * - **Les événements** : on ferme les portes à la nuit, on recrute
 *   (`events.ts`), seulement là où le trône est en trouble.
 * - **Les nouvelles** : qui gouverne et depuis quand. Un trouble né cette
 *   année n'est su qu'une fois son délai de route écoulé depuis la capitale
 *   (`nouvelles.ts`) ; la loi, elle, est connue de longue date.
 *
 * Aucune couche nouvelle (V4-261) : tout se lit sur la page. Module PUR.
 */

/** Ce que le trouble ajoute au zèle de la garde (de 0 à 1, `loi.ts`). */
export const ZELE_DU_TROUBLE: Readonly<Record<NonNullable<Trone["trouble"]>["kind"], number>> = { crisis: 0.15, regency: 0.05 };

/** Ce que le trône ajoute au zèle de la garde : rien sans trouble, ni dans un monde sans trône. */
export function zeleDuTrone(trone: Trone | undefined | null): number {
  return trone?.trouble ? ZELE_DU_TROUBLE[trone.trouble.kind] : 0;
}

/** La raison du zèle, en fin de phrase de la garde ; `null` sans trouble. */
export function raisonDuZele(trone: Trone | undefined | null): string | null {
  if (!trone?.trouble) return null;
  return trone.trouble.kind === "crisis" ? "elle double ses rondes depuis que le trône est disputé" : "elle se tient sur ses gardes depuis qu'une régence gouverne";
}

/**
 * Ce que le trône fait aux événements de la semaine : 1 là où il est en
 * trouble, une part pour une régence, 0 ailleurs. `null` : l'événement n'est
 * pas de ceux du trône.
 */
export function facteurDuTrone(key: string, trone: Trone | undefined | null): number | null {
  const kind = trone?.trouble?.kind;
  if (key === "portes_closes") return kind === "crisis" ? 1 : kind === "regency" ? 0.3 : 0;
  if (key === "recrutement") return kind === "crisis" ? 1 : 0;
  return null;
}

/**
 * Où tombe l'année au calendrier, gardé avec les délais des nouvelles :
 * l'année du jour de scène `jour`, le jour de scène où elle a commencé, et
 * sa longueur en jours.
 */
export interface AnneeDesNouvelles {
  an: number;
  premierJour: number;
  longueur: number;
}

/** L'année au calendrier d'un jour de scène, et l'heure de scène où elle a commencé. */
export function anneeDuJour(annee: AnneeDesNouvelles, jour: number): { an: number; debutHeure: number } {
  const k = Math.floor((jour - annee.premierJour) / annee.longueur);
  return { an: annee.an + k, debutHeure: (annee.premierJour + k * annee.longueur) * 24 };
}

/**
 * Le trône tel qu'on le sait ici, à l'heure de scène `heure` : la loi
 * toujours ; le trouble seulement s'il est né une année passée, ou si son
 * délai de route depuis la capitale (`delai`, en heures) s'est écoulé depuis
 * le début de son année. `delai` `null` : rien n'arrive de la capitale, un
 * trouble de l'année ne se sait pas. Sans délai ni calendrier connus (une
 * ville hors carte, un monde plus ancien) : tout se sait, comme avant.
 */
export function troneSu(p: { trone: Trone; delai: number | null | undefined; heure: number; annee: AnneeDesNouvelles | undefined }): Trone {
  const { trone } = p;
  if (!trone.trouble || p.delai === undefined || p.annee === undefined) return trone;
  const { an, debutHeure } = anneeDuJour(p.annee, Math.floor(p.heure / 24));
  if (trone.trouble.since < an) return trone;
  const arrivee = p.delai === null ? Infinity : debutHeure + p.delai;
  if (trone.trouble.since === an && p.heure >= arrivee) return trone;
  const { trouble: _ignore, ...sansTrouble } = trone;
  return sansTrouble;
}

/** Le même, avec les délais que la scène garde pour la ville où l'on est (`cityId`) : d'autres délais ne valent pas ici. */
export function troneSuIci(trone: Trone, delais: DelaisDeNouvelles | undefined, cityId: string | null, heure: number): Trone {
  const ici = delais && delais.cityId === cityId ? delais : undefined;
  return troneSu({ trone, delai: ici?.trone, heure, annee: ici?.annee });
}

/**
 * « Demander les nouvelles » : qui gouverne, depuis quand, et la loi du
 * trône. `etat` : le nom de l'État, quand la table le connaît.
 */
export function nouvelleDuTrone(trone: Trone, etat: string | null): string {
  const de = etat ? ` de ${etat}` : "";
  const trouble = phraseDuTrouble(trone);
  if (trone.trouble?.kind === "crisis") {
    const raison = trone.trouble.reason ? ` : ${PHRASE_DE_LA_RAISON[trone.trouble.reason]}` : "";
    return `Personne ne tient vraiment le trône${de} : il est disputé depuis l'an ${trone.trouble.since}${raison}. ${phraseDuTrone(trone)}`;
  }
  if (trouble) return `Au trône${de}, ${trouble.charAt(0).toLowerCase()}${trouble.slice(1)} ${phraseDuTrone(trone)}`;
  return `Le trône${de} est tenu, et nul ne le dispute. ${phraseDuTrone(trone)}`;
}
