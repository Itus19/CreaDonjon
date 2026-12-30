import { fait, ref, type FaitNarrable } from "../plume/fait";

/**
 * V4-112 (brique C20) — mettre fin à un effet qui dure. Fonction pure : le
 * service lit les effets en cours sur la cible (`entity_active_effects`) et
 * ses états ; ici, le moteur tranche ce qui tombe. Le d20 d'un test vient du
 * générateur du serveur (règle 8).
 *
 * Trois manières, qu'une règle combine :
 *  - **par niveau de sort** (Dissipation de la magie) : tout sort de niveau au
 *    plus `max_level` prend fin ; au-delà, un test d'incantation (bonus
 *    `check_bonus`) contre 10 + le niveau du sort. Un effet qui ne vient pas
 *    d'un sort (la Rage, une aptitude) n'est pas touché ;
 *  - **par étiquette** (Délivrance des malédictions : `curse`) ;
 *  - **par état** (Restauration suprême : Charmé, Pétrifié) : les effets qui
 *    imposent l'état tombent, et l'état posé sans effet (à la main) est retiré.
 *
 * `which: "one"` : un seul de ces effets (les Restaurations), celui que la
 * phrase nomme (`prefer`) d'abord, sinon le premier de la liste de la règle.
 */

/** Les étiquettes qu'un effet qui dure peut porter ; liste fermée (règle des trois). V4-187 : `open_flame`, une flamme nue (torche allumée), que la Bourrasque éteint. */
/**
 * Les étiquettes d'un effet. `disengaged` (V4-197, Rage du prédateur : Aigle) : posé sur soi, l'effet vaut l'action
 * Se désengager ce tour-ci (le budget du tour le note, comme le Repli), sans dépenser d'action.
 */
export const EFFECT_TAGS = ["curse", "open_flame", "thought_reading", "disengaged"] as const;
export type EffectTag = (typeof EFFECT_TAGS)[number];

export interface EndEffectSpec {
  spells?: { max_level: number; /** `null` : pas de test au-delà. */ check_bonus: number | null };
  tags?: readonly string[];
  conditions?: readonly string[];
  which: "all" | "one";
}

export interface EffetEnCours {
  instanceId: string;
  label: string;
  /** Le niveau du sort qui l'a posé ; `null` : pas un sort. */
  spellLevel: number | null;
  tags: readonly string[];
  conditions: readonly string[];
}

export interface CheckRoll {
  roll: number;
  total: number;
  dc: number;
}

export interface DissipationResult {
  ended: { instanceId: string; label: string; how: "level" | "check" | "tag" | "condition"; check?: CheckRoll }[];
  resisted: { instanceId: string; label: string; check: CheckRoll }[];
  /** Les états de la cible qui tombent (portés par un effet qui tombe, ou posés seuls). */
  conditionsRemoved: string[];
}

type Rng = { nextInt(max: number): number };

export function dissiper(spec: EndEffectSpec, effets: readonly EffetEnCours[], etatsDeLaCible: readonly string[], rng: Rng, prefer?: string): DissipationResult {
  const out: DissipationResult = { ended: [], resisted: [], conditionsRemoved: [] };
  const finis = new Set<string>();
  const finir = (e: EffetEnCours, how: DissipationResult["ended"][number]["how"], check?: CheckRoll) => {
    finis.add(e.instanceId);
    out.ended.push({ instanceId: e.instanceId, label: e.label, how, ...(check ? { check } : {}) });
  };

  if (spec.which === "one") {
    const choix = [...(spec.conditions ?? []).map((k) => ({ k, etat: true })), ...(spec.tags ?? []).map((k) => ({ k, etat: false }))];
    const ordonnes = prefer ? [...choix.filter((c) => c.k === prefer), ...choix.filter((c) => c.k !== prefer)] : choix;
    for (const c of ordonnes) {
      if (c.etat) {
        const tenants = effets.filter((e) => e.conditions.includes(c.k));
        if (tenants.length === 0 && !etatsDeLaCible.includes(c.k)) continue;
        for (const e of tenants) finir(e, "condition");
        out.conditionsRemoved.push(c.k);
        return out;
      }
      const marque = effets.find((e) => e.tags.includes(c.k));
      if (marque) {
        finir(marque, "tag");
        out.conditionsRemoved.push(...etatsLaches(marque, effets, finis));
        return out;
      }
    }
    return out;
  }

  for (const e of effets) {
    if (spec.tags && e.tags.some((t) => spec.tags!.includes(t))) {
      finir(e, "tag");
      continue;
    }
    if (spec.conditions && e.conditions.some((k) => spec.conditions!.includes(k))) {
      finir(e, "condition");
      continue;
    }
    if (spec.spells && e.spellLevel !== null) {
      if (e.spellLevel <= spec.spells.max_level) {
        finir(e, "level");
        continue;
      }
      if (spec.spells.check_bonus === null) continue;
      const roll = rng.nextInt(20) + 1;
      const check = { roll, total: roll + spec.spells.check_bonus, dc: 10 + e.spellLevel };
      if (check.total >= check.dc) finir(e, "check", check);
      else out.resisted.push({ instanceId: e.instanceId, label: e.label, check });
    }
  }
  for (const e of effets) if (finis.has(e.instanceId)) out.conditionsRemoved.push(...etatsLaches(e, effets, finis).filter((k) => !out.conditionsRemoved.includes(k)));
  for (const k of spec.conditions ?? []) if (etatsDeLaCible.includes(k) && !out.conditionsRemoved.includes(k) && !effets.some((e) => !finis.has(e.instanceId) && e.conditions.includes(k))) out.conditionsRemoved.push(k);
  return out;
}

/** Les états d'un effet qui tombe, sauf ceux qu'un autre effet qui reste tient encore. */
function etatsLaches(e: EffetEnCours, effets: readonly EffetEnCours[], finis: ReadonlySet<string>): string[] {
  return e.conditions.filter((k) => !effets.some((o) => !finis.has(o.instanceId) && o.conditions.includes(k)));
}

/** Les mots d'une phrase qui nomment un état ou une étiquette (la Restauration qui lève « la malédiction »). */
const MOTS: readonly [RegExp, string][] = [
  [/charm/i, "charmed"],
  [/p[ée]trifi/i, "petrified"],
  [/mal[ée]diction|maudit/i, "curse"],
  [/aveugl/i, "blinded"],
  [/assourdi|sourd/i, "deafened"],
  [/empoison|poison/i, "poisoned"],
  [/paralys/i, "paralyzed"],
];

/** V4-112 — ce que la phrase du joueur nomme parmi ce que la règle peut lever ; `undefined` : rien de nommé. */
export function choixNommeDansLaPhrase(texte: string, spec: Pick<EndEffectSpec, "tags" | "conditions">): string | undefined {
  const possibles = [...(spec.conditions ?? []), ...(spec.tags ?? [])];
  return MOTS.find(([re, cle]) => possibles.includes(cle) && re.test(texte))?.[1];
}

/** La phrase du moteur : ce qui prend fin, ce qui résiste (le test lu), ou rien. Le récit la raconte. */
export function faitsDeDissipation(sort: string, cible: string, r: DissipationResult, nomDEtat: (cle: string) => string, /** V4-303 : les faits typés s'y rangent. */ types: FaitNarrable[] = []): string[] {
  const faits: string[] = [];
  const moyen = { cle: "", nom: sort };
  const sur = ref("", cible);
  const finis = r.ended.map((e) => (e.check ? `${e.label} (test d'incantation : ${e.check.total} contre DD ${e.check.dc})` : e.label));
  if (finis.length > 0) faits.push(fait(types, { sorte: "effet_dissipe", moyen, cible: sur, texte: finis.join(", ") }));
  // Un état posé sans effet qui le tienne (à la main) : il est retiré seul.
  else if (r.conditionsRemoved.length > 0) faits.push(fait(types, { sorte: "etat_leve", moyen, cible: sur, texte: r.conditionsRemoved.map(nomDEtat).join(", ") }));
  for (const e of r.resisted) faits.push(fait(types, { sorte: "effet_resiste", moyen: { cle: "", nom: e.label }, mesures: { total: e.check.total, dd: e.check.dc } }));
  if (faits.length === 0) faits.push(fait(types, { sorte: "rien_a_lever", moyen, cible: sur }));
  return faits;
}

/**
 * V4-175 — l'effet de fin de la fiche du sort résolu pour un PNJ qui le lance : le niveau de l'emplacement (Dissipation
 * de la magie : tout sort de ce niveau ou moins) et le bonus de son test d'incantation (sa caractéristique d'incantation).
 */
export function finDuSortDUnPnj(
  node: { action: "end_effect"; who: string; spells?: { max_level: unknown; check_bonus?: unknown }; tags?: string[]; conditions?: string[]; which: "all" | "one" },
  niveau: number,
  bonusDIncantation: number,
): { action: "end_effect"; who: string; spells?: { max_level: number; check_bonus: number | null }; tags?: string[]; conditions?: string[]; which: "all" | "one" } {
  const { spells, ...reste } = node;
  return { ...reste, ...(spells ? { spells: { max_level: niveau, check_bonus: spells.check_bonus !== undefined ? bonusDIncantation : null } } : {}) };
}
