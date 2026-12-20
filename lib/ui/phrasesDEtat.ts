import { ABILITY_LABELS, type Ability } from "@/src/core/rules/abilities";
import { DAMAGE_TYPE_LABELS_FR } from "@/src/i18n/fr";
import type { ActionRestriction, DurableEffect } from "@/src/core/schemas/rule-blocks/effectVocabulary";

/**
 * V4-56 (esquisse A) — « Ce que fait l'état », en phrases tirées de ses
 * briques (V4-105), pour la fiche d'un état. Pur : la fiche les affiche, le
 * moteur lit les briques elles-mêmes.
 */

const RESTRICTIONS: Readonly<Record<ActionRestriction, string>> = {
  no_action: "pas d'action",
  no_bonus_action: "pas d'action Bonus",
  no_reaction: "pas de réaction",
  no_movement: "Vitesse 0",
  no_speech: "ne peut pas parler",
  no_spellcasting: "pas de sort",
  no_concentration: "pas de concentration",
  one_thing_per_turn: "une action ou une action Bonus par tour, pas les deux",
  no_attack: "pas d'attaque",
  keep_item: "ne peut pas se séparer de l'objet",
  no_stand_up: "ne peut se relever par ses propres moyens",
};

const ROLL = { advantage: "avantage", disadvantage: "désavantage" } as const;

function caracs(abilities: readonly string[]): string {
  const noms = abilities.map((a) => ABILITY_LABELS[a as Ability] ?? a);
  return noms.length <= 1 ? noms.join("") : `${noms.slice(0, -1).join(", ")} et de ${noms[noms.length - 1]}`;
}

function phraseModificateur(target: string, op: string): string | null {
  const jet = op === "advantage" || op === "disadvantage" ? ROLL[op] : null;
  if (jet) {
    const cap = jet.charAt(0).toUpperCase() + jet.slice(1);
    if (target === "attack") return `${cap} à ses jets d'attaque.`;
    if (target === "initiative") return `${cap} à l'Initiative.`;
    const save = /^save\.(\w+)$/.exec(target);
    if (save) return `${cap} aux sauvegardes de ${caracs([save[1]])}.`;
    const check = /^check\.(\w+)$/.exec(target);
    if (check) return `${cap} aux tests de ${caracs([check[1]])}.`;
  }
  const resist = /^resist\.(\w+)$/.exec(target);
  if (resist) return `résistance:${resist[1]}`;
  // V4-110 : une capacité de monde posée par l'état (Assourdi).
  if (target === "hearing.none") return "N'entend rien : rate tout test qui demande l'ouïe.";
  const immune = /^immune\.(\w+)$/.exec(target);
  if (immune) return `Immunité aux dégâts : ${(DAMAGE_TYPE_LABELS_FR[immune[1]!] ?? immune[1]!).toLowerCase()}.`;
  return null;
}

/** Les phrases de l'état ; l'appelant affiche à part les états qu'il inclut (`effect.conditions`). */
export function phrasesDEtat(effect: DurableEffect): string[] {
  const phrases: string[] = [];
  if (effect.restrictions && effect.restrictions.length > 0) {
    const r = effect.restrictions.map((x) => RESTRICTIONS[x]);
    phrases.push(`${r[0]!.charAt(0).toUpperCase()}${r[0]!.slice(1)}${r.length > 1 ? `, ${r.slice(1).join(", ")}` : ""}.`);
  }
  // Les tests des six caractéristiques ensemble : une seule phrase.
  const parTest = new Map<string, string[]>();
  const resistances: string[] = [];
  for (const m of effect.modifiers) {
    const check = /^check\.(\w+)$/.exec(m.target);
    if (check && (m.op === "advantage" || m.op === "disadvantage")) {
      parTest.set(m.op, [...(parTest.get(m.op) ?? []), check[1]!]);
      continue;
    }
    const p = phraseModificateur(m.target, m.op);
    if (p?.startsWith("résistance:")) resistances.push(p.slice("résistance:".length));
    else if (p) phrases.push(p);
  }
  for (const [op, liste] of parTest) {
    const cap = ROLL[op as "advantage" | "disadvantage"];
    phrases.push(liste.length === 6 ? `${cap.charAt(0).toUpperCase()}${cap.slice(1)} à tous les tests de caractéristique.` : `${cap.charAt(0).toUpperCase()}${cap.slice(1)} aux tests de ${caracs(liste)}.`);
  }
  if (resistances.length > 0) phrases.push(`Résistance aux dégâts : ${resistances.map((t) => (DAMAGE_TYPE_LABELS_FR[t] ?? t).toLowerCase()).join(", ")}.`);

  const rolls = effect.rolls;
  for (const s of rolls?.saves ?? []) {
    phrases.push(s.outcome === "fail" ? `Échec automatique aux sauvegardes de ${caracs(s.abilities)}.` : `Désavantage aux sauvegardes de ${caracs(s.abilities)}.`);
  }
  const contre = rolls?.attacks_against ?? [];
  if (contre.length > 0 || rolls?.critical_against) {
    const parties = contre.map((a) =>
      a.range === "any" ? `${ROLL[a.roll]} à toutes les attaques` : a.range === "contact" ? `${ROLL[a.roll]} à 1,5 m ou moins` : `${ROLL[a.roll]} au-delà`
    );
    if (rolls?.critical_against === "auto_on_contact") parties.push("un coup porté à 1,5 m ou moins est critique");
    if (rolls?.critical_against === "never") parties.push("aucun coup critique");
    phrases.push(`Contre lui : ${parties.join(" ; ")}.`);
  }

  const lien = effect.source_link;
  if (lien) {
    if (lien.no_approach) phrases.push("Ne peut pas s'approcher volontairement de la source de l'état.");
    if (lien.no_harm) phrases.push("Ne peut pas attaquer la source ni la viser d'un effet nuisible.");
    if (lien.disadvantage_in_sight?.length) phrases.push(`Désavantage ${lien.disadvantage_in_sight.map((x) => (x === "attack" ? "aux attaques" : "aux tests")).join(" et ")} tant que la source est en vue.`);
    if (lien.others_attack_disadvantage) phrases.push("Désavantage aux attaques contre toute autre cible que la source.");
    if (lien.source_attack_disadvantage) phrases.push("Désavantage aux attaques contre la source.");
    if (lien.source_social_advantage) phrases.push("La source a l'avantage à ses tests sociaux contre lui.");
    if (lien.revealed_to_source) phrases.push("Ne peut se cacher de la source, et son Invisibilité ne lui sert à rien contre elle.");
  }
  // V4-118 (H9) : un état à niveaux (l'Épuisement).
  const l = effect.levels;
  if (l) {
    const m = l.speed_ft > 0 ? `, ${(l.speed_ft * 0.3).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} m de Vitesse` : "";
    phrases.push(`Par niveau : −${l.d20_penalty} à chaque test d20${m} ; ${l.max} niveaux au plus${l.fatal !== undefined ? `, la mort au ${l.fatal}e` : ""}.`);
    if (l.long_rest_loss > 0) phrases.push(`Un repos long retire ${l.long_rest_loss === 1 ? "un niveau" : `${l.long_rest_loss} niveaux`}.`);
  }
  return phrases;
}
