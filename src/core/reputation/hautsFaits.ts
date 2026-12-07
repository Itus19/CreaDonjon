import { NATURES, rangDeGravite, type DeedGravity, type DeedKind } from "./natures";

/**
 * V3.2-166 (ADR 0136, specs/reputation.md §2.2) — Les hauts faits du personnage.
 *
 * Deux sources : la narration propose (`pc_deed`), le moteur juge ici ; le
 * moteur relève seul les coups qui mettent quelqu'un à terre. Le haut fait
 * lui-même (témoins, lieu, heure) s'écrit côté serveur.
 *
 * Module PUR.
 */

export interface HautFaitPropose {
  kind: DeedKind;
  /** `null` : la gravité par défaut de la nature. */
  gravity: Exclude<DeedGravity, "legendaire"> | null;
  /** Qui l'a subi, parmi les présents ; `null` : personne en particulier. */
  victimId: string | null;
}

export type VerdictHautFait = { ok: true; kind: DeedKind; gravity: DeedGravity; victimId: string | null } | { ok: false; raison: "victime_absente" | "trop_grave" };

export function jugerHautFaitPropose(p: HautFaitPropose, ctx: { presentIds: readonly string[] }): VerdictHautFait {
  if (p.victimId !== null && !ctx.presentIds.includes(p.victimId)) return { ok: false, raison: "victime_absente" };
  const nature = NATURES[p.kind];
  const gravity = p.gravity ?? nature.gravite;
  if (rangDeGravite(gravity) > rangDeGravite(nature.plafondIa)) return { ok: false, raison: "trop_grave" };
  return { ok: true, kind: p.kind, gravity, victimId: p.victimId };
}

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
 * vaincu à terre est une autre nature (`clemence`), que la narration propose.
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
