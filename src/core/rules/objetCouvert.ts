import { CONTACT_METRES, distance, type Point } from "./geometry";
import { normalizeForMatching } from "../linker/normalize";
import type { ActiveDurableEffect } from "./durableEffects";

/**
 * V4-195 — Ténèbres, Lumière du jour, et Lumière ou Flamme éternelle posées (SRD 5.2.1) : « si vous lancez le sort sur un objet […] et que vous le
 * recouvrez entièrement d'un objet opaque, comme un bol ou un heaume, l'effet est bloqué ». L'objet est l'objet
 * du sort posé sur le plan (son jeton) : le recouvrir y pose la marque `couvert`, et sa zone n'est plus nulle part
 * (`zonesDesLignes`) tant qu'on ne le découvre pas. C'est une interaction avec un objet, au contact. Fonctions PURES.
 */
export const MARQUE_COUVERT = "couvert";

/** Les sorts dont l'objet se recouvre pour bloquer l'effet. */
export const SORTS_A_COUVRIR: ReadonlySet<string> = new Set(["darkness", "daylight", "light", "continual-flame"]);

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

/**
 * V4-195 — Lumière et Flamme éternelle : « recouvrir entièrement l'objet d'un objet opaque bloque la lumière ». La
 * lumière du sort est un effet sur la créature qui tient l'objet ; recouvert, il n'éclaire plus (sans `light.*`),
 * découvert, il reprend ses 6 m de Lumière vive et 6 m de faible au-delà (SRD 5.2.1).
 */
export const LUMIERES_DE_SORT: Readonly<Record<string, { vive: number; faible: number }>> = {
  light: { vive: 6, faible: 6 },
  "continual-flame": { vive: 6, faible: 6 },
};

const eclaire = (e: Pick<ActiveDurableEffect, "modifiers">) => e.modifiers.some((m) => m.target === "light.bright" || m.target === "light.dim");

/** La lumière du sort portée par qui tient l'objet ; posé, l'objet du sort porte sa zone (`zone`) et se recouvre comme les Ténèbres. */
export function estLumiereDeSort(e: Pick<ActiveDurableEffect, "ruleKey" | "zone">): boolean {
  return e.ruleKey !== undefined && e.ruleKey in LUMIERES_DE_SORT && !e.zone;
}

export function lumiereDeSortCouverte(e: Pick<ActiveDurableEffect, "ruleKey" | "modifiers" | "zone">): boolean {
  return estLumiereDeSort(e) && !eclaire(e);
}

export function couvrirLaLumiereDuSort<E extends Pick<ActiveDurableEffect, "ruleKey" | "modifiers">>(e: E, couvrir: boolean): E {
  const l = e.ruleKey ? LUMIERES_DE_SORT[e.ruleKey] : undefined;
  if (!l) return e;
  const autres = e.modifiers.filter((m) => m.target !== "light.bright" && m.target !== "light.dim");
  return {
    ...e,
    modifiers: couvrir ? autres : [...autres, { target: "light.bright", op: "max" as const, value: l.vive }, { target: "light.dim", op: "max" as const, value: l.faible }],
  };
}

/**
 * V4-195 — en solo, la phrase pose l'objet de la Lumière ou de la Flamme éternelle là où personne ne le tient
 * (« sur une pierre que je pose au sol », « sur la table ») : le sort devient l'objet du sort sur le plan.
 */
export function poseLObjetDuSort(spellKey: string, phrase: string): boolean {
  if (!(spellKey in LUMIERES_DE_SORT)) return false;
  const t = ` ${normalizeForMatching(phrase)} `;
  return /\b(je (la |le |l )?pose|je (la |le |l )?depose|posee?s? (au|sur|par)|au sol|sur le sol|par terre|sur la table|sur le mur|sur la porte)\b/.test(t);
}
