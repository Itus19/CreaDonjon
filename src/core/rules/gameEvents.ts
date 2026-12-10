import type { AttackRollResult } from "./action";
import type { FiredEvent } from "./triggers";
import { attackVerdict } from "./targeting";

/**
 * V3-A2 — Ce que la resolution mecanique EMET, en evenements du vocabulaire
 * ferme de `triggers.ts`.
 *
 * Module pur, et deliberement passif : les resolveurs (`resolveAttackRoll`,
 * `resolveDamageRoll`, `advanceTurn`) restent des fonctions sans effet de
 * bord qui rendent un resultat. Ce fichier TRADUIT ce resultat en
 * evenements, il ne le produit pas. Donner un effet de bord a un resolveur
 * pur pour qu'il « emette » aurait casse ce qui fait leur valeur : on peut
 * les appeler sans moteur de declencheurs du tout.
 *
 * Les cles de donnees sont prefixees `event.` parce que c'est ainsi qu'un
 * `ref` de formule les lit dans une condition — `{ op: "ref", name:
 * "event.damage" }`. Le prefixe n'est pas decoratif : il separe les donnees
 * de l'evenement des valeurs de l'acteur (`save.con`, `hp.current`), qui
 * partagent le meme espace de noms a l'evaluation.
 *
 * Il n'y a ici QUE les chemins de resolution qui existent reellement
 * aujourd'hui. Les douze autres evenements du vocabulaire n'ont pas encore
 * de producteur : leur ecrire un constructeur maintenant serait de
 * l'echafaudage pour un besoin suppose.
 */

/** Une attaque : touche ou rate, et si elle touche et inflige des degats, les deux faces de l'echange. */
export function eventsForAttack(params: {
  attacker: string;
  target: string;
  result: AttackRollResult;
  ac: number;
  damage?: number;
  /** V3.1-168 (ADR 0077) : l'arme du jet, pour les étiquettes `weapon:<clé>` et `property:<propriété>` (ADR 0028). */
  weapon?: { key: string; properties: readonly string[] };
}): FiredEvent[] {
  // Regles 2024 (`attackVerdict`) : un 20 naturel touche, un 1 naturel rate,
  // quelle que soit la CA — le meme verdict que la table et le solo.
  const hit = attackVerdict(params.result, params.ac) === "hit";
  const base = {
    "event.roll": params.result.total,
    "event.ac": params.ac,
    "event.critical": params.result.isCritical ? 1 : 0,
  };

  const tags = params.weapon ? [`weapon:${params.weapon.key}`, ...params.weapon.properties.map((x) => `property:${x.toLowerCase()}`)] : undefined;
  if (!hit) {
    return [{ event: "attack_miss", subject: params.attacker, data: base, ...(tags ? { tags } : {}) }];
  }

  const events: FiredEvent[] = [{ event: "attack_hit", subject: params.attacker, data: base, ...(tags ? { tags } : {}) }];
  if (params.damage !== undefined) {
    const withDamage = { ...base, "event.damage": params.damage };
    // Les deux faces sont emises : une regle peut s'accrocher a « j'inflige »
    // (vol de vie) comme a « je subis » (concentration). Le meme coup, deux
    // sujets — c'est pour ca que `subject` existe.
    events.push({ event: "damage_dealt", subject: params.attacker, data: withDamage });
    events.push({ event: "damage_taken", subject: params.target, data: withDamage });
  }
  return events;
}

/**
 * V3.1-105 — des degats lances A PART de l'attaque (la table lance d'abord
 * l'attaque, puis les degats si elle touche) : les deux faces de l'echange,
 * comme `eventsForAttack` quand il les connait d'un coup. Zero degat : rien.
 */
export function eventsForDamage(params: { attacker: string; target: string; damage: number; critical: boolean }): FiredEvent[] {
  if (params.damage <= 0) return [];
  const data = { "event.damage": params.damage, "event.critical": params.critical ? 1 : 0 };
  return [
    { event: "damage_dealt", subject: params.attacker, data },
    { event: "damage_taken", subject: params.target, data },
  ];
}

/**
 * V4-109 (brique A10) — une créature tombe à 0 PV sans être tuée sur le coup :
 * les deux faces, celui qui tombe (`drops_to_zero`) et celui qui l'y a fait
 * tomber (`reduces_to_zero`, Bénédiction du ténébreux). Distinct de `dies`.
 */
export function eventsForDropToZero(params: { by: string; who: string }): FiredEvent[] {
  return [
    { event: "reduces_to_zero", subject: params.by },
    { event: "drops_to_zero", subject: params.who },
  ];
}

/** Un jet de sauvegarde deja resolu. `save_passed` et `save_failed` sont deux evenements distincts du vocabulaire, pas un drapeau. */
export function eventsForSave(params: {
  who: string;
  passed: boolean;
  total: number;
  dc: number;
}): FiredEvent[] {
  return [
    {
      event: params.passed ? "save_passed" : "save_failed",
      subject: params.who,
      data: { "event.total": params.total, "event.dc": params.dc },
    },
  ];
}

/**
 * Un test de caracteristique ou de competence (ADR 0028). Les etiquettes
 * disent LEQUEL : sans elles, un declencheur ne distinguerait pas un
 * Athletisme rate d'un mensonge evente. La caracteristique gouvernante est
 * etiquetee aussi, pour qu'une regle puisse viser « tout test de Charisme »
 * sans enumerer les quatre competences concernees.
 */
export function eventsForCheck(params: {
  who: string;
  kind: "ability" | "skill";
  key: string;
  ability: string;
  passed: boolean;
  total: number;
  dc: number;
}): FiredEvent[] {
  const tags =
    params.kind === "skill" ? [`skill:${params.key}`, `ability:${params.ability}`] : [`ability:${params.ability}`];
  return [
    {
      event: params.passed ? "check_passed" : "check_failed",
      subject: params.who,
      data: { "event.total": params.total, "event.dc": params.dc, "event.margin": params.total - params.dc },
      tags,
    },
  ];
}

/**
 * La bascule d'un tour. `turn_end` precede `turn_start` : c'est ce qui
 * permet a un poison de finir le tour de sa victime avant que la suivante
 * commence, sans qu'aucune regle n'ait a connaitre l'ordre d'initiative.
 * `round_start` n'est emis que quand le tour revient au premier participant.
 */
export function eventsForTurn(params: {
  ending?: string;
  starting: string;
  round: number;
  newRound: boolean;
}): FiredEvent[] {
  const events: FiredEvent[] = [];
  const data = { "event.round": params.round };
  if (params.ending) events.push({ event: "turn_end", subject: params.ending, data });
  if (params.newRound) {
    if (params.ending) events.push({ event: "round_end", subject: params.ending, data });
    events.push({ event: "round_start", subject: params.starting, data });
  }
  events.push({ event: "turn_start", subject: params.starting, data });
  return events;
}
