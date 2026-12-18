import type { CreatureActionCost, CreatureActionPlay, CreatureCommonAction, CreatureMove, CreatureSpellcasting, CreatureUsage } from "../schemas/rule-blocks/creatureBlocks";
import { moitie, npcSaveActionFromText } from "./actionsDeSauvegarde";
import { idDeCreature, usageDuNom } from "./creatureRecharge";

export { idDeCreature };
import { readMultiattack, readMultiattackFr, type Multiattack } from "./multiattaque";
import { effetDAttaque, formuleDeDegats, npcAttackFromText, porteeDuTexte, type ActionDeFiche } from "./npcRolls";
import { estIncantation, incantationEnBriques, sortsLancesDuTexte } from "./npcSpells";
import type { EffectNode } from "./triggers";
import { statBlockV1ToV2 as statBlockEnV2Brut } from "./vitessesCreature";

const statBlockEnV2 = (d: Record<string, unknown>) => statBlockEnV2Brut(d) as Record<string, unknown>;

/**
 * V4-60 (ADR 0160) — la fiche de créature standard : ses actions en briques.
 *
 * L'import du SRD lit une fois le texte anglais de chaque action (attaque,
 * sauvegarde, zone, recharge, usages, multiattaque) et l'écrit en briques
 * communes (`play`, `creatureBlocks.ts`). Le moteur joue `play` ; une fiche
 * d'avant, ou saisie à la main, se lit dans son texte (anglais ou français)
 * par la même fonction (`jeuDe`), lecture tolérante de `specs/editeur-de-fiche.md`
 * §3. La traduction ne porte que les mots (`fusionnerTraduction`).
 *
 * Module PUR (règle 19).
 */

/** « Wing Attack (Costs 2 Actions) », « (coûte 2 actions) » : le coût en utilisations légendaires (absent : 1). */
export function coutLegendaireDuNom(name: string): number | undefined {
  const m = /\((?:costs|coûte)\s+(\d)\s+actions?\)/i.exec(name);
  const n = m ? Number(m[1]) : NaN;
  return n >= 2 && n <= 3 ? n : undefined;
}

/** Les noms d'une multiattaque (tels que le texte les cite) en `id` d'actions de la fiche ; `null` si l'un manque. */
function multiattaqueEnIds(m: Multiattack, voisines: readonly { id?: string; name: string }[]): Multiattack | null {
  const id = (nom: string): string | null => {
    const v = voisines.find((x) => x.name.toLowerCase() === nom.toLowerCase());
    return v ? (v.id ?? idDeCreature(v.name)) : null;
  };
  const ids = (noms: readonly string[]): string[] | null => {
    const out = noms.map(id);
    return out.every((x): x is string => x !== null) ? out : null;
  };
  const options: Multiattack["options"] = [];
  for (const o of m.options) {
    const steps: Multiattack["options"][number]["steps"] = [];
    for (const p of o.steps) {
      const attacks = ids(p.attacks);
      if (!attacks) return null;
      steps.push({ attacks, count: p.count });
    }
    options.push({ steps });
  }
  const remplacants = m.replace ? ids(m.replace.with) : null;
  if (m.replace && !remplacants) return null;
  const uses = m.uses?.map((u) => id(u) ?? u);
  return { options, ...(m.replace && remplacants ? { replace: { count: m.replace.count, with: remplacants } } : {}), ...(uses?.length ? { uses } : {}) };
}

/**
 * Ce que le texte d'une action dit qu'elle fait, en briques. Toujours son coût ;
 * le reste seulement s'il se lit sans doute (les mêmes lecteurs que le tour de
 * PNJ : `npcAttackFromText`, `npcSaveActionFromText`, `readMultiattack`).
 */
const ACTION_COMMUNE = "(Dash|Disengage|Hide|Dodge)";
const ACTIONS_COMMUNES_RE = new RegExp(`takes? the (${ACTION_COMMUNE}(?:(?:,\\s*(?:or\\s+|and\\s+)?|\\s+or\\s+|\\s+and\\s+)${ACTION_COMMUNE})*) actions?`, "i");

/** V4-139 — « takes the Dash, Disengage, or Hide action » : les actions communes, dans l'ordre du texte. */
export function actionsCommunesDuTexte(texte: string): CreatureCommonAction[] | null {
  const m = ACTIONS_COMMUNES_RE.exec(texte);
  if (!m) return null;
  const liste = [...m[1]!.matchAll(new RegExp(ACTION_COMMUNE, "gi"))].map((x) => x[1]!.toLowerCase() as CreatureCommonAction);
  return liste.length > 0 ? [...new Set(liste)] : null;
}

/**
 * V4-140 — une action sans effet sur le combat : changer de forme quand « ses
 * statistiques, hormis sa taille, restent les mêmes » (lycanthropes, vampire,
 * doppelganger), s'enflammer ou s'éteindre (magmin). Texte anglais seulement.
 */
export function sansEffetEnCombat(texte: string): boolean {
  const t = texte.replace(/\s+/g, " ");
  return (/\bshape-?shifts?\b/i.test(t) && /game statistics, other than its size, are the same/i.test(t)) || /\bsets itself ablaze or extinguishes its flames\b/i.test(t);
}

/**
 * V4-139 — le déplacement qu'une action donne : « teleports up to 60 feet »,
 * « jumps up to 30 feet », « moves up to half its Speed straight toward an
 * enemy ». Une action soumise à une condition (« If… », « Immediately
 * after… », « While… ») n'est pas lue : le moteur ne sait pas en juger.
 */
export function deplacementDuTexte(texte: string): CreatureMove | null {
  // V4-184 : « While underwater, » est la seule condition que le moteur juge (la scène dit qui est sous l'eau).
  const sousLEau = /^While underwater,\s*/i.exec(texte.trim());
  const t = sousLEau ? texte.trim().slice(sousLEau[0].length) : texte.trim();
  if (/^(If|Immediately after|While)\b/i.test(t)) return null;
  const vers = {
    ...(/straight toward an enemy/i.test(t) ? { toward_enemy: true as const } : {}),
    ...(sousLEau ? { underwater: true as const } : {}),
    ...(/without provoking Opportunity Attacks/i.test(t) ? { no_opportunity: true as const } : {}),
  };
  const tp = /\bteleports?\b[^.]*?\bup to (\d+) (?:feet|ft\.)/i.exec(t);
  if (tp) return { metres: Math.round(Number(tp[1]) * 0.3 * 10) / 10, teleport: true, ...vers };
  const saut = /\bjumps? up to (\d+) (?:feet|ft\.)/i.exec(t);
  if (saut) return { metres: Math.round(Number(saut[1]) * 0.3 * 10) / 10, ...vers };
  const pas = /\b(?:moves|swims|flies) up to (half )?its (Swim |Fly |Burrow |Climb )?Speed/i.exec(t);
  if (pas) return { speed_fraction: pas[1] ? 0.5 : 1, ...(/swim/i.test(pas[2] ?? "") ? { swim: true as const } : {}), ...vers };
  return null;
}

export function jeuDuTexte(
  entry: { name: string; text: string },
  voisines: readonly { id?: string; name: string }[],
  cost: CreatureActionCost,
  /** V4-139 : l'incantation de la créature, dont une action « casts X, using the same spellcasting ability as Spellcasting » reprend la caractéristique et le DD. */
  incantationDeBase?: CreatureSpellcasting,
): CreatureActionPlay {
  const legendaire = cost === "legendary" ? coutLegendaireDuNom(entry.name) : undefined;
  const usage = usageDuNom(entry.name);
  const play: CreatureActionPlay = { cost, ...(legendaire ? { legendary_cost: legendaire } : {}), ...(usage ? { usage } : {}) };

  if (/^(multiattack|attaques multiples)\b/i.test(entry.name.trim())) {
    const noms = voisines.map((v) => v.name);
    const lue = readMultiattack(entry.text, noms) ?? readMultiattackFr(entry.text, noms);
    const enIds = lue ? multiattaqueEnIds(lue, voisines) : null;
    return enIds ? { ...play, multiattack: enIds } : play;
  }

  // V4-135 (brique F4) : l'incantation, ses sorts en clés de fiche.
  if (estIncantation(entry.name)) {
    const sorts = incantationEnBriques(entry.text);
    return sorts ? { ...play, spellcasting: sorts } : play;
  }
  // V4-139 : une autre action qui lance un sort (Foulée brumeuse, Aide divine, Magie protectrice).
  // V4-184 : un sort lancé sous une condition que le moteur ne juge pas (« While on the Ethereal Plane, the hag casts Dream ») n'est pas lu.
  const lance = /^(While|If)\b/i.test(entry.text.trim()) ? null : sortsLancesDuTexte(entry.text, incantationDeBase);
  if (lance) return { ...play, spellcasting: lance };
  // V4-140 : changer de forme sans changer de profil, s'allumer ou s'éteindre : sans effet en combat.
  if (sansEffetEnCombat(entry.text)) return { ...play, no_combat_effect: true };
  // V4-139 : les actions communes (Ruse, Fuite agile) et les déplacements (bond, charge, téléport), dans son tour seulement.
  const communes = cost === "reaction" ? null : actionsCommunesDuTexte(entry.text);
  const deplacement = cost === "reaction" ? null : deplacementDuTexte(entry.text);
  if (communes || deplacement) {
    const sansAttaque = !npcAttackFromText(entry) && !npcSaveActionFromText(entry);
    if (sansAttaque) return { ...play, ...(communes ? { takes: communes } : {}), ...(deplacement ? { moves: deplacement } : {}) };
  }

  const attaque = npcAttackFromText(entry);
  if (attaque) {
    const portee = porteeDuTexte(entry.text);
    const effet = effetDAttaque(attaque);
    return {
      ...play,
      ...(portee.reach !== undefined && portee.reach > 0 && attaque.melee ? { reach: { value: portee.reach, unit: "m" as const } } : {}),
      ...(portee.range && attaque.ranged
        ? { range: { normal: { value: portee.range.normal, unit: "m" as const }, ...(portee.range.long ? { long: { value: portee.range.long, unit: "m" as const } } : {}) } }
        : {}),
      effects: [effet],
    };
  }

  const sauvegarde = npcSaveActionFromText(entry);
  if (sauvegarde) {
    const formule = sauvegarde.failDamage ? formuleDeDegats(sauvegarde.failDamage) : null;
    const coup = (amount: NonNullable<typeof formule>): EffectNode => ({ action: "deal_damage", who: "target", amount, damage_type: sauvegarde.failDamage!.type });
    const effet: EffectNode = {
      action: "saving_throw",
      who: "target",
      ability: sauvegarde.ability,
      dc: { op: "num", value: sauvegarde.dc },
      on_fail: [...(formule ? [coup(formule)] : []), ...(sauvegarde.failCondition ? [{ action: "apply_condition" as const, who: "target", key: sauvegarde.failCondition }] : [])],
      on_pass: formule && sauvegarde.halfOnSuccess ? [coup(moitie(formule))] : [],
    };
    return { ...play, ...(sauvegarde.zone ? { targets: { kind: "area" as const, area: sauvegarde.zone } } : {}), effects: [effet] };
  }
  return play;
}

/** Une action de fiche telle que le moteur la joue : ses briques si elles disent ce qu'elle fait, sinon ce que son texte en dit. */
export function jeuDe(
  entry: { name: string; text: string; play?: CreatureActionPlay },
  voisines: readonly { id?: string; name: string }[],
  cost: CreatureActionCost = "action",
  /** V4-184 : l'incantation de la fiche, pour une action « using the same spellcasting ability as Spellcasting ». */
  incantationDeBase?: CreatureSpellcasting,
): CreatureActionPlay {
  if (entry.play && (entry.play.effects || entry.play.multiattack || entry.play.spellcasting || entry.play.takes || entry.play.moves)) return entry.play;
  const lu = jeuDuTexte(entry, voisines, entry.play?.cost ?? cost, incantationDeBase);
  return entry.play ? { ...lu, ...entry.play } : lu;
}

/** Ce que le moteur sait jouer d'une action : une attaque, une sauvegarde, une multiattaque, une incantation, un déplacement, une action commune. */
export function actionJouee(play: CreatureActionPlay): boolean {
  return (
    play.effects !== undefined ||
    play.multiattack !== undefined ||
    play.spellcasting !== undefined ||
    play.moves !== undefined ||
    play.no_combat_effect === true ||
    // V4-140 : « Se cacher » aussi (le tour solo la joue après son attaque).
    (play.takes ?? []).length > 0
  );
}

export { apparierTraduction, fusionnerTraduction } from "./traductionCreature";

/** Une entrée du bloc `actions` (ou `legendary_actions`) telle que la lisent les tours de PNJ : nom, texte, `id` et briques. */
export function actionDeFiche(a: { name: string; description?: string; id?: string; play?: CreatureActionPlay }): ActionDeFiche {
  return { name: a.name, text: a.description ?? "", ...(a.id ? { id: a.id } : {}), ...(a.play ? { play: a.play } : {}) };
}

// ---------------------------------------------------------------------------
// SRD 2014 : les champs structurés de la donnée source
// ---------------------------------------------------------------------------

type Champs = Record<string, unknown>;
const champ = (o: unknown, k: string): unknown => (o && typeof o === "object" ? (o as Champs)[k] : undefined);
const CARAC_INDEX: Readonly<Record<string, "str" | "dex" | "con" | "int" | "wis" | "cha">> = { str: "str", dex: "dex", con: "con", int: "int", wis: "wis", cha: "cha" };

/** `usage` du SRD 2014 (« recharge on roll » 5, « per day » 3) en usage de créature ; `null` sinon (« recharge after rest » : une lacune). */
export function usageDesChamps(raw: unknown): CreatureUsage | null {
  const u = champ(raw, "usage");
  const type = champ(u, "type");
  const min = champ(u, "min_value");
  const times = champ(u, "times");
  if (type === "recharge on roll" && typeof min === "number" && min >= 1 && min <= 6) return { kind: "recharge", min, max: 6 };
  if (type === "per day" && typeof times === "number" && times >= 1) return { kind: "per_day", times };
  return null;
}

/** Les dégâts structurés du SRD 2014 (`damage_dice`, `damage_type.index`) en effets `deal_damage`. */
function degatsDesChamps(raw: unknown): EffectNode[] {
  const liste = champ(raw, "damage");
  if (!Array.isArray(liste)) return [];
  return liste.flatMap((d): EffectNode[] => {
    const des = champ(d, "damage_dice");
    const type = champ(champ(d, "damage_type"), "index");
    const m = typeof des === "string" ? /^(\d+)d(\d+)(?:\s*([+-])\s*(\d+))?$/.exec(des.replace(/\s/g, "")) : null;
    if (!m || typeof type !== "string") return [];
    const bonus = m[4] ? (m[3] === "-" ? -1 : 1) * Number(m[4]) : 0;
    return [{ action: "deal_damage", who: "target", amount: formuleDeDegats({ count: Number(m[1]), faces: Number(m[2]), bonus, type }), damage_type: type }];
  });
}

/**
 * Les briques d'une action du SRD 2014, dont le texte (« Melee Weapon Attack:
 * +4 to hit ») n'a pas la forme 2024 : bonus d'attaque, dégâts, DD et usage
 * sont des champs de la donnée source. `base` : ce que le texte a déjà donné
 * (le coût, l'usage du nom).
 */
export function jeuDesChamps(raw: unknown, base: CreatureActionPlay): CreatureActionPlay {
  const desc = typeof champ(raw, "desc") === "string" ? (champ(raw, "desc") as string) : "";
  const usage = base.usage ?? usageDesChamps(raw) ?? undefined;
  const play: CreatureActionPlay = { ...base, ...(usage ? { usage } : {}) };
  const bonus = champ(raw, "attack_bonus");
  const degats = degatsDesChamps(raw);
  if (typeof bonus === "number") {
    const distance = /^Ranged/i.test(desc.trim());
    const portee = porteeDuTexte(desc);
    return {
      ...play,
      ...(portee.reach !== undefined && portee.reach > 0 && !distance ? { reach: { value: portee.reach, unit: "m" as const } } : {}),
      ...(portee.range ? { range: { normal: { value: portee.range.normal, unit: "m" as const }, ...(portee.range.long ? { long: { value: portee.range.long, unit: "m" as const } } : {}) } } : {}),
      effects: [{ action: "attack", who: "target", reach: distance ? "ranged" : "melee", source: "weapon", bonus: { op: "num", value: bonus }, ...(degats.length > 0 ? { on_hit: degats } : {}) }],
    };
  }
  const dc = champ(raw, "dc");
  const valeur = champ(dc, "dc_value");
  const carac = champ(champ(dc, "dc_type"), "index");
  const ability = typeof carac === "string" ? CARAC_INDEX[carac] : undefined;
  if (typeof valeur === "number" && ability && degats.length > 0) {
    const moitieAuSucces = champ(dc, "success_type") === "half" || /half as much damage/i.test(desc);
    const coups = degats.filter((d): d is Extract<EffectNode, { action: "deal_damage" }> => d.action === "deal_damage");
    return {
      ...play,
      effects: [
        {
          action: "saving_throw",
          who: "target",
          ability,
          dc: { op: "num", value: valeur },
          on_fail: degats,
          on_pass: moitieAuSucces ? coups.map((d) => ({ ...d, amount: moitie(d.amount) })) : [],
        },
      ],
    };
  }
  return play;
}

// ---------------------------------------------------------------------------
// Remettre une fiche écrite hors de l'import dans la forme standard
// ---------------------------------------------------------------------------

type LigneDeBloc = { block_type: string; schema_version: number; data: unknown };

/**
 * V4-60 — la conversion d'une fiche de créature écrite hors de l'import SRD
 * (fiches personnelles, variantes) : vitesses typées (`stat_block` v2), `id`
 * et briques de chaque action (lues dans son texte, anglais ou français),
 * usage borné de chaque trait. Rend les lignes à réécrire, avec leur nouvelle
 * version ; une ligne déjà dans la forme ne change pas. Idempotente.
 */
export function creatureEnFormeStandard(rows: readonly LigneDeBloc[]): { index: number; schema_version: number; data: unknown }[] {
  const out: { index: number; schema_version: number; data: unknown }[] = [];
  const objet = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
  const actions = rows.find((r) => r.block_type === "actions");
  const listeActions = (objet(actions?.data)?.actions as unknown[] | undefined) ?? [];
  const voisinesDe = (l: unknown[]) =>
    l.flatMap((a) => {
      const o = objet(a);
      return o && typeof o.name === "string" ? [{ id: typeof o.id === "string" ? o.id : idDeCreature(o.name), name: o.name }] : [];
    });
  const voisines = voisinesDe(listeActions);
  rows.forEach((r, index) => {
    const d = objet(r.data);
    if (!d) return;
    if (r.block_type === "stat_block") {
      const v2 = statBlockEnV2(d);
      if (JSON.stringify(v2) !== JSON.stringify(d) || r.schema_version !== 2) out.push({ index, schema_version: 2, data: v2 });
      return;
    }
    if (r.block_type === "actions" || r.block_type === "legendary_actions") {
      const cost: CreatureActionCost = r.block_type === "actions" ? "action" : "legendary";
      const liste = (d.actions as unknown[] | undefined) ?? [];
      const autour = r.block_type === "actions" ? voisines : [...voisines, ...voisinesDe(liste)];
      let change = false;
      const nouvelles = liste.map((a) => {
        const o = objet(a);
        if (!o || typeof o.name !== "string") return a;
        const id = typeof o.id === "string" ? o.id : idDeCreature(o.name);
        const play = o.play ?? jeuDuTexte({ name: o.name, text: typeof o.description === "string" ? o.description : "" }, autour, cost);
        if (o.id === id && o.play !== undefined) return a;
        change = true;
        return { ...o, id, play };
      });
      if (change) out.push({ index, schema_version: r.schema_version, data: { ...d, actions: nouvelles } });
      return;
    }
    if (r.block_type === "traits") {
      const liste = (d.traits as unknown[] | undefined) ?? [];
      let change = false;
      const nouveaux = liste.map((t) => {
        const o = objet(t);
        if (!o || typeof o.name !== "string") return t;
        const id = typeof o.id === "string" ? o.id : idDeCreature(o.name);
        const usage = o.usage ?? usageDuNom(o.name) ?? undefined;
        if (o.id === id && (o.usage !== undefined || usage === undefined)) return t;
        change = true;
        return { ...o, id, ...(usage ? { usage } : {}) };
      });
      if (change) out.push({ index, schema_version: r.schema_version, data: { ...d, traits: nouveaux } });
    }
  });
  return out;
}
