import type { Rng } from "@/src/core/dice/rng";
import type { FormulaNode } from "@/src/core/formula";
import { additiveTerms, evaluate } from "@/src/core/formula";
import type { DurableEffect } from "@/src/core/schemas/rule-blocks/effectVocabulary";
import type { CreatureActionPlay, CreatureHitRider } from "@/src/core/schemas/rule-blocks/creatureBlocks";
import { instantiateDurableEffect, type ActiveDurableEffect } from "./durableEffects";
import { distance, type Point } from "./geometry";
import { CONDITION_LABELS_FR } from "@/src/i18n/fr";
import { figerZone, zonesDuPorteurADistance, type CoupFige, type EffetAZone, type ZonePosee } from "./zones";

/**
 * V4-258 — ce que portent et font les créatures convoquées en plus de leurs attaques, écrit en briques sur leur fiche :
 * `passive` sur un trait (posé sur la ligne à la convocation), `riders`, `riposte` et un soin sur une action. Fonctions
 * pures, partagées par la table et le solo.
 */

type Refs = Readonly<Record<string, number>>;

/** Le nom d'un trait ou d'une action sans ses mentions (« Corps brûlant (métal) » : « Corps brûlant »). */
export function nomSansMention(nom: string): string {
  return nom.replace(/(?:\s*\([^)]*\))+\s*$/, "").trim();
}

/** La clé de règle des effets d'un trait de convoqué : « sort/trait », sans dépendre d'une fiche précise. */
export const PREFIXE_DU_PASSIF = "trait:";

/**
 * Les effets qui durent qu'une créature porte en arrivant : ceux des traits de sa forme (déjà filtrés par
 * `entreesDeLaVariante`), zones figées avec les nombres du lanceur. `epargnes` : qui une zone `spare_chosen` laisse
 * tranquille (« autre que le lanceur »). Une formule qui cite un nombre absent lève, comme au lancer d'un sort.
 */
export function passifsDuConvoque(
  traits: readonly { name: string; passive?: readonly DurableEffect[] }[],
  p: { bearer: string; refs: Refs; epargnes: readonly string[]; round: number | null },
): { effet: ActiveDurableEffect; cle: string }[] {
  return traits.flatMap((t) =>
    (t.passive ?? []).map((def) => {
      const cle = `${PREFIXE_DU_PASSIF}${def.id}`;
      const effet = instantiateDurableEffect(def, {
        bearer: p.bearer,
        source: p.bearer,
        activationId: cle,
        round: p.round,
        currentTurn: null,
        ...(def.zone ? { zone: figerZone(def.zone, p.refs, p.epargnes) } : {}),
      });
      return { effet, cle };
    }),
  );
}

/** Les coups d'une zone portée par une créature à ce moment qui n'est pas une surface (`touched`), avec leur zone. */
export function coupsALaTouche(effets: readonly EffetAZone[], porteur: string): { zone: ZonePosee; coup: CoupFige }[] {
  return zonesDuPorteurADistance(effets, porteur).flatMap((zone) => (zone.zone.hits ?? []).filter((h) => h.when.includes("touched")).map((coup) => ({ zone, coup })));
}

/** Ne reste-t-il à cette zone que des coups sans surface permanente (à la touche, à la chute) ? Le plan ne la peint pas. */
export function zoneSansSurface(zone: { hits?: readonly { when: readonly string[] }[]; scene?: unknown; modifiers?: readonly unknown[] }): boolean {
  const coups = zone.hits ?? [];
  return coups.length > 0 && !zone.scene && (zone.modifiers ?? []).length === 0 && coups.every((h) => h.when.every((w) => w === "touched" || w === "vanish"));
}

/** Les créatures liées à celle-ci par une empoignade, dans un sens ou dans l'autre (l'effet qui tient la prise dit les deux). */
export function liesParUneEmpoignade(effets: readonly { bearer: string; source: string; conditions: readonly string[] }[], cle: string): string[] {
  const out = effets.flatMap((e) => (e.conditions.includes("grappled") && e.bearer !== e.source ? (e.bearer === cle ? [e.source] : e.source === cle ? [e.bearer] : []) : []));
  return [...new Set(out)];
}

// --- la touche ---

/** Un cavalier chiffré avec les nombres du lanceur. */
export type CavalierFige =
  | { kind: "condition"; condition: string; siEtat?: string }
  | { kind: "temp_hp"; count: number; faces: number; bonus: number; metres: number }
  | { kind: "teleport"; metres: number };

/** « 2d8 + niveau du sort » : ses dés et son ajout ; `null` si la formule a deux sortes de dés ou un nombre absent. */
export function desEtAjout(f: FormulaNode, refs: Refs): { count: number; faces: number; bonus: number } | null {
  const nombre = (n: number | FormulaNode): number | null => {
    if (typeof n === "number") return n;
    try {
      return evaluate(n, refs, SANS_DE, "roll").value;
    } catch {
      // catch-attendu : un nombre du lanceur manque ; l'appelant le dit en ne jouant pas la brique.
      return null;
    }
  };
  const out = { count: 0, faces: 0, bonus: 0 };
  for (const t of additiveTerms(f)) {
    if (t.op === "dice") {
      const count = nombre(t.count);
      const faces = nombre(t.faces);
      if (out.count > 0 || t.keep || count === null || faces === null) return null;
      out.count = count;
      out.faces = faces;
    } else {
      const v = nombre(t);
      if (v === null) return null;
      out.bonus += v;
    }
  }
  return out;
}

const SANS_DE: Rng = {
  nextInt() {
    throw new Error("ce nombre ne lance pas de dé");
  },
};

export function figerCavaliers(riders: readonly CreatureHitRider[] | undefined, refs: Refs): CavalierFige[] {
  return (riders ?? []).flatMap((r): CavalierFige[] => {
    if (r.kind === "condition") return [{ kind: "condition", condition: r.condition, ...(r.if_condition ? { siEtat: r.if_condition } : {}) }];
    if (r.kind === "teleport") return [{ kind: "teleport", metres: r.metres }];
    const des = desEtAjout(r.amount, refs);
    return des ? [{ kind: "temp_hp", ...des, metres: r.within }] : [];
  });
}

/** Les états que la touche pose sur cette cible, selon ceux qu'elle porte déjà avant le coup. */
export function etatsDesCavaliers(cavaliers: readonly CavalierFige[], etatsAvant: readonly string[]): string[] {
  const porte = (cle: string) => etatsAvant.some((e) => e.toLowerCase().split(":")[0] === cle);
  return cavaliers.flatMap((c) => (c.kind === "condition" && (!c.siEtat || porte(c.siEtat)) && !porte(c.condition) ? [c.condition] : []));
}

export function lancerDes(d: { count: number; faces: number; bonus: number }, rng: Rng): number {
  let n = d.bonus;
  for (let i = 0; i < d.count; i++) n += rng.nextInt(d.faces) + 1;
  return Math.max(0, n);
}

/**
 * Qui reçoit les PV temporaires d'une touche : la créature elle-même, ou un allié debout à `metres` ou moins de la
 * cible. Le moteur prend celui à qui ils profitent le plus : la plus petite part de ses PV restants, sans PV
 * temporaires déjà aussi nombreux (ils ne s'ajoutent pas). `null` : ils ne serviraient à personne.
 */
export function beneficiaireDesPvTemporaires<T extends { id: string; pv: number; pvMax: number; temp: number; distance: number | null }>(candidats: readonly T[], soiId: string, metres: number, montant: number): T | null {
  const possibles = candidats.filter((c) => c.pv > 0 && c.temp < montant && (c.id === soiId || (c.distance !== null && c.distance <= metres + 0.01)));
  const part = (c: T) => (c.pv + c.temp) / Math.max(1, c.pvMax);
  return [...possibles].sort((a, b) => part(a) - part(b) || Number(b.id === soiId) - Number(a.id === soiId))[0] ?? null;
}

// --- le soin et la riposte ---

export interface SoinDuConvoque {
  nom: string;
  cle: string;
  count: number;
  faces: number;
  bonus: number;
  portee: number;
}

type ActionAPlay = { id?: string; name: string; play?: CreatureActionPlay };

/** Le soin au contact qu'une action donne, une fois par jour (`play.effects` : `heal`) ; `null` : aucun, ou un nombre manque. */
export function soinDuConvoque(actions: readonly ActionAPlay[], refs: Refs): SoinDuConvoque | null {
  for (const a of actions) {
    if (a.play?.cost !== "action" || a.play.usage?.kind !== "per_day") continue;
    const soin = a.play.effects?.find((e) => e.action === "heal");
    if (soin?.action !== "heal") continue;
    const des = desEtAjout(soin.amount, refs);
    if (des) return { nom: nomSansMention(a.name), cle: `convoque:${a.id ?? nomSansMention(a.name).toLowerCase()}`, ...des, portee: a.play.reach?.value ?? 1.5 };
  }
  return null;
}

/** La règle sous laquelle la riposte d'une créature convoquée s'offre à la table (`reaction:<règle>:<ligne>`). */
export const RIPOSTE_DU_CONVOQUE = "riposte-de-convoque";

export interface RiposteDuConvoque {
  nom: string;
  /** Le nom de l'attaque qu'elle porte à qui l'a blessée. */
  attaque: string;
  /** La part de sa Vitesse qu'elle parcourt vers l'auteur des dégâts, hors de portée. */
  part: number;
}

export function riposteDuConvoque(actions: readonly ActionAPlay[]): RiposteDuConvoque | null {
  for (const a of actions) if (a.play?.riposte) return { nom: nomSansMention(a.name), attaque: a.play.riposte.attack, part: a.play.moves?.speed_fraction ?? 0.5 };
  return null;
}

/** Les dégâts de force d'une créature éjectée de la matière : 1d10 par tranche de 1,50 m parcourue, entamée comprise. */
export function desDEjection(de: Point, vers: Point): { count: number; faces: number; bonus: number } {
  return { count: Math.max(1, Math.ceil((distance(de, vers) - 1e-9) / 1.5)), faces: 10, bonus: 0 };
}

/** Le modificateur d'un effet qui dure : le porteur traverse aussi les objets, comme un terrain difficile. */
export const CIBLE_TRAVERSE_LES_OBJETS = "move.through_objects";
export function traverseLesObjets(effets: readonly { modifiers: readonly { target: string }[] }[]): boolean {
  return effets.some((e) => e.modifiers.some((m) => m.target === CIBLE_TRAVERSE_LES_OBJETS));
}
/** La portée à laquelle les traits d'une créature lui font voir dans les ténèbres, même magiques (`sight.darkness`, mètres). */
export function porteeDansLeNoirDesTraits(traits: readonly { passive?: readonly DurableEffect[] }[]): number | undefined {
  const portees = traits.flatMap((t) => (t.passive ?? []).flatMap((e) => (e.modifiers ?? []).flatMap((m) => (m.target === "sight.darkness" && typeof m.value === "number" ? [m.value] : []))));
  return portees.length > 0 ? Math.max(...portees) : undefined;
}

/** Le modificateur d'un effet qui dure : une ouverture étroite (2,50 cm) ne le ralentit ni ne l'arrête. */
export const CIBLE_PASSE_PARTOUT = "move.narrow_openings";

/** Le début de la clé des effets qui tiennent les états d'un coup de zone (`tenueDuCoup`). */
export const PREFIXE_DE_TENUE = "zone_hold:";

/** Une créature est-elle immunisée contre cet état ? Ses immunités se lisent en clés, en anglais ou en français (« Effrayé », « Frightened »). */
export function immuniseALEtat(immunites: readonly string[], etat: string): boolean {
  const net = (x: string) => x.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
  const noms = [etat, CONDITION_LABELS_FR[etat.charAt(0).toUpperCase() + etat.slice(1)] ?? etat].map(net);
  return immunites.some((i) => noms.includes(net(i)));
}
