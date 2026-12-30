import { CONTACT_METRES, distance, type Point } from "./geometry";
import { normalizeForMatching } from "../linker/normalize";

/**
 * V4-195 — Ténèbres et Lumière du jour (SRD 5.2.1) : « si vous lancez le sort sur un objet […] et que vous le
 * recouvrez entièrement d'un objet opaque, comme un bol ou un heaume, l'effet est bloqué ». L'objet est l'objet
 * du sort posé sur le plan (son jeton) : le recouvrir y pose la marque `couvert`, et sa zone n'est plus nulle part
 * (`zonesDesLignes`) tant qu'on ne le découvre pas. C'est une interaction avec un objet, au contact. Fonctions PURES.
 */
export const MARQUE_COUVERT = "couvert";

/** Les sorts dont l'objet se recouvre pour bloquer l'effet. */
export const SORTS_A_COUVRIR: ReadonlySet<string> = new Set(["darkness", "daylight"]);

export function estCouvert(conditions: readonly string[]): boolean {
  return conditions.includes(MARQUE_COUVERT);
}

export function basculerLaCouverture(conditions: readonly string[], couvrir: boolean): string[] {
  const sans = conditions.filter((c) => c !== MARQUE_COUVERT);
  return couvrir ? [...sans, MARQUE_COUVERT] : sans;
}

export interface CouvertureOfferte {
  /** L'effet du sort (sa zone). */
  zoneId: string;
  /** La ligne de l'objet du sort. */
  objetId: string;
  objet: string;
  couvert: boolean;
}

/** Les objets de sort à recouvrir (ou à découvrir) au contact de `qui`. */
export function couverturesPossibles(
  effets: readonly { instanceId: string; label: string; ruleKey?: string | null; zone?: { anchor: string } | null }[],
  objetDe: (e: { instanceId: string; ruleKey?: string | null }) => { id: string; pos: Point | null; conditions: readonly string[] } | null,
  qui: { id: string; pos: Point | null },
): CouvertureOfferte[] {
  if (!qui.pos) return [];
  const ici = qui.pos;
  return effets.flatMap((e) => {
    if (e.zone?.anchor !== "spell_object" || !e.ruleKey || !SORTS_A_COUVRIR.has(e.ruleKey)) return [];
    const o = objetDe(e);
    if (!o?.pos || o.id === qui.id || distance(o.pos, ici) > CONTACT_METRES + 1e-6) return [];
    return [{ zoneId: e.instanceId, objetId: o.id, objet: e.label, couvert: estCouvert(o.conditions) }];
  });
}

/** En solo, la phrase qui recouvre (« je couvre », « je recouvre », « je cache sous ») ou découvre l'objet. */
export function gesteDeCouverture(phrase: string): "couvrir" | "decouvrir" | null {
  const t = ` ${normalizeForMatching(phrase)} `;
  if (/\b(je |j )?(decouvre|decouvrir|retire (le|la|l) (bol|heaume|casque|cape|couvercle))\b/.test(t)) return "decouvrir";
  if (/\b(je |j )?(couvre|couvrir|recouvre|recouvrir|cache sous|pose (un|le|mon|ma) (bol|heaume|casque|cape) sur)\b/.test(t)) return "couvrir";
  return null;
}
