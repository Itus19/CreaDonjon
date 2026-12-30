import "server-only";
import type { Circonstance, FaitNarrable, Ref } from "@/src/core/plume/fait";
import { ref } from "@/src/core/plume/fait";
import type { DerivedSheet } from "@/src/core/rules/sheet";
import type { TurnActor, TurnChange } from "@/src/core/rules/turn";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { dire } from "@/src/server/services/recueilDesFaits";

/**
 * V4-313 — De quoi ranger un fait de combat à côté de sa ligne de chiffres.
 * Aucune lecture en base : tout vient de ce que le tour a déjà lu.
 */
export const refDeLigne = (l: Pick<CombatParticipantRow, "id" | "label" | "entity_id">, pcEntityId: string | null): Ref =>
  ref(`participant:${l.id}`, l.label, { estLePersonnage: l.entity_id !== null && l.entity_id === pcEntityId });

/** Un sort de PNJ ne connaît que des noms et des identifiants nus : ses faits retrouvent leur ligne de combat. */
export function surLesLignes(types: readonly FaitNarrable[], lignes: readonly CombatParticipantRow[], pcEntityId: string | null): FaitNarrable[] {
  const retrouver = (r: Ref | undefined): Ref | undefined => {
    const l = r && lignes.find((x) => r.id === x.id || r.id === `participant:${x.id}` || r.id === x.entity_id || r.nom === x.label);
    return l ? refDeLigne(l, pcEntityId) : r;
  };
  return types.map((t) => ({ ...t, ...(t.acteur ? { acteur: retrouver(t.acteur) } : {}), ...(t.cible ? { cible: retrouver(t.cible) } : {}) }));
}

/** Les créatures de chair : les autres (mort-vivant, artificiel, élémentaire, plante, vase) ne saignent pas, et un type inconnu ne se devine pas. */
const DE_CHAIR: ReadonlySet<string> = new Set(["beast", "humanoid", "giant", "monstrosity", "dragon"]);
export const saigne = (types: readonly string[] | undefined): boolean => types?.some((t) => DE_CHAIR.has(t)) === true;

/**
 * Ce qui a arrêté un coup manqué du personnage, quand le total le dit : il aurait
 * suffi sans l'abri, sans le bouclier, sans l'armure. Sinon rien : il a évité.
 */
export function ceQuiArrete(p: { total: number; ca: number; abri: number; fiche: Pick<DerivedSheet, "ac" | "abilities"> | null | undefined }): Circonstance[] {
  if (p.total >= p.ca) return [];
  if (p.abri > 0 && p.total >= p.ca - p.abri) return ["abri"];
  if (!p.fiche) return [];
  // Du confort de lecture : une fiche incomplète ne doit jamais casser un tour.
  const sources = p.fiche.ac?.sources ?? [];
  const bouclier = sources.find((s) => /bouclier/i.test(s.label) && s.value > 0)?.value ?? 0;
  if (bouclier > 0 && p.total >= p.ca - p.abri - bouclier) return ["bouclier"];
  const porteUneArmure = sources[0] !== undefined && !/base|sans armure|mage/i.test(sources[0].label);
  return porteUneArmure && p.total >= 10 + (p.fiche.abilities?.dex?.mod ?? 0) ? ["armure"] : [];
}

/** La part des points de vie que des dégâts emportent, au centième. */
export const partDesPv = (degats: number, max: number | null | undefined): number | undefined => (max && max > 0 && degats > 0 ? Math.round((100 * Math.min(degats, max)) / max) / 100 : undefined);

/** Un changement appliqué (points de vie, état posé) et sa ligne : la ligne revient telle quelle, le fait se range dans le recueil du tour. */
export function direLeChangement(c: TurnChange, ligne: string, p: { cible: Ref; allie: boolean; acteur: TurnActor | undefined }): string {
  const allie: Circonstance[] = p.allie ? ["allie"] : [];
  if (c.kind === "hp" && c.to.current !== c.from.current) {
    const perte = c.from.current - c.to.current;
    const max = c.to.max || p.acteur?.hp.max;
    const part = partDesPv(Math.abs(perte), max);
    return dire({
      sorte: "pv", cible: p.cible, texte: ligne,
      mesures: { ...(perte > 0 ? { degats: perte } : { soin: -perte }), ...(part !== undefined ? { part_pv: part } : {}) },
      circonstances: [...allie, ...(perte > 0 && c.to.current <= 0 ? (["a_zero"] as const) : [])],
    });
  }
  if (c.kind === "condition" && c.added) return dire({ sorte: "etat", cible: p.cible, moyen: { cle: c.key, nom: c.key }, texte: ligne, circonstances: [...allie, ...(c.key === "dead" ? (["mort"] as const) : [])] });
  return ligne;
}
