import { NATURES, type DeedGravity, type DeedKind } from "./natures";

/**
 * V3.2-166 (ADR 0136, specs/reputation.md §2.2) — Les hauts faits du personnage.
 *
 * Deux sources, toutes deux du moteur : les coups qui mettent quelqu'un à terre
 * (ici), et les gestes que la phrase annonce (V4-23, `gestesDuTour.ts`). Le haut
 * fait lui-même (témoins, lieu, heure) s'écrit côté serveur.
 *
 * Module PUR.
 */

export interface CoupDuTour {
  /** La clé de l'acteur touché (`participant:<id>`, ou l'entité). */
  who: string;
  from: number;
  to: number;
}

export interface LigneTouchee {
  entityId: string | null;
  label: string;
  /** Une fiche du wiki (une personne) ; sinon une créature tirée d'un bloc de statistiques. */
  fiche: boolean;
}

export interface HautFaitDuMoteur {
  kind: DeedKind;
  gravity: DeedGravity;
  victimId: string | null;
  victimLabel: string;
}

/**
 * Les coups du PERSONNAGE pendant son tour (l'appelant ne passe que ceux-là)
 * qui font tomber quelqu'un à 0 PV. Une personne à fiche : un meurtre si le
 * personnage a ouvert le combat (`agresseurId`), une victoire s'il se
 * défendait. Une créature sans fiche : un monstre vaincu. Épargner ensuite un
 * vaincu à terre est une autre nature (`clemence`), lue sur la phrase (V4-23).
 */
export function hautsFaitsDesCoups(
  coups: readonly CoupDuTour[],
  ctx: { lignes: ReadonlyMap<string, LigneTouchee>; pcEntityId: string; agresseurId: string | null }
): HautFaitDuMoteur[] {
  const out: HautFaitDuMoteur[] = [];
  for (const c of coups) {
    if (!(c.from > 0 && c.to <= 0)) continue;
    const ligne = ctx.lignes.get(c.who);
    if (!ligne || ligne.entityId === ctx.pcEntityId) continue;
    const kind: DeedKind = !ligne.fiche ? "monstre_vaincu" : ctx.agresseurId === ctx.pcEntityId ? "meurtre" : "victoire";
    out.push({ kind, gravity: NATURES[kind].gravite, victimId: ligne.fiche ? ligne.entityId : null, victimLabel: ligne.label });
  }
  return out;
}
