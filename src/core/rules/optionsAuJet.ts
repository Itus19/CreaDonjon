import { zRollOptionsBlockData, type RollGesture, type RollOption, type RollOptionRoll } from "../schemas/rule-blocks/rollOptions";

/**
 * V4-211 (brique A14) — les options au jet d'un personnage, déduites des fiches de ses règles. Pur : l'écran
 * les montre, le serveur les relit pour vérifier ce qu'on lui demande.
 */

/** Une option au jet et la règle qui la porte. */
export interface OptionAuJet extends RollOption {
  rule: string;
}

export interface FicheAvecOptions {
  key: string;
  rollOptions?: readonly RollOption[];
}

/** Les options d'un bloc `roll_options` ; absent ou illisible : aucune (l'appelant journalise s'il le veut). */
export function optionsDuBloc(data: unknown): RollOption[] {
  if (data === undefined || data === null) return [];
  const lu = zRollOptionsBlockData.safeParse(data);
  return lu.success ? lu.data.options : [];
}

/**
 * Une réponse aux choix de cette fiche. La clé d'un choix est `<fiche>.<choix>`, parfois précédée de l'origine
 * (`hunter.hunter-hunters-prey.option`).
 */
function reponseChoisie(choices: Readonly<Record<string, unknown>> | undefined, regle: string, option: string): boolean {
  return Object.entries(choices ?? {}).some(([cle, valeur]) => {
    const choix = cle.lastIndexOf(".");
    if (choix < 0) return false;
    const fiche = cle.slice(0, choix);
    if (fiche !== regle && !fiche.endsWith(`.${regle}`)) return false;
    return Array.isArray(valeur) ? valeur.includes(option) : valeur === option;
  });
}

/** Les options que ces fiches offrent, compte tenu des choix du personnage. Une même fiche citée deux fois ne compte qu'une fois. */
export function optionsAuJet(fiches: readonly FicheAvecOptions[], choices?: Readonly<Record<string, unknown>>): OptionAuJet[] {
  const vues = new Set<string>();
  return fiches.flatMap((f) => {
    if (!f.rollOptions || vues.has(f.key)) return [];
    vues.add(f.key);
    return f.rollOptions.filter((o) => o.if_option === undefined || reponseChoisie(choices, f.key, o.if_option)).map((o) => ({ ...o, rule: f.key }));
  });
}

/** Le sort du jet, pour les options qui n'en prennent que certains. */
export interface SortDuJet {
  key: string;
  level: number;
  school?: string | undefined;
}

function sortPermis(o: RollOption, sort: SortDuJet | undefined): boolean {
  const f = o.spell;
  if (!f) return true;
  if (!sort) return false;
  if (f.min_level !== undefined && sort.level < f.min_level) return false;
  if (f.max_level !== undefined && sort.level > f.max_level) return false;
  if (f.keys && !f.keys.includes(sort.key)) return false;
  return !f.schools || f.schools.some((e) => e.toLowerCase() === (sort.school ?? "").toLowerCase());
}

/** Les options offertes à ce jet. `rolls` : les noms du jet (une attaque à mains nues est aussi une attaque d'arme). */
export function optionsDuJet<T extends RollOption>(options: readonly T[], rolls: readonly RollOptionRoll[], sort?: SortDuJet): T[] {
  return options.filter((o) => o.rolls.some((r) => rolls.includes(r)) && sortPermis(o, sort));
}

/** Les noms d'un jet d'arme selon qu'il est à mains nues. */
export function jetsDArme(moment: "attack" | "damage", mainsNues: boolean): RollOptionRoll[] {
  return moment === "attack" ? ["weapon_attack", ...(mainsNues ? (["unarmed_attack"] as const) : [])] : ["weapon_damage", ...(mainsNues ? (["unarmed_damage"] as const) : [])];
}

/** Le personnage a-t-il une option qui demande ce geste ? */
export function proposeLeGeste(options: readonly RollOption[], geste: RollGesture): boolean {
  return options.some((o) => o.asks.kind === "gesture" && o.asks.gesture === geste);
}

/**
 * Côté serveur : l'activation que demande une option cochée. `null` quand la fiche ne la porte pas, que le
 * choix qui l'ouvre n'est pas fait, qu'elle ne vaut pas pour ce jet, ou que l'attaque n'a pas pris le geste voulu.
 */
export function activationDemandee(p: {
  options: readonly OptionAuJet[];
  rule: string;
  option: string;
  rolls: readonly RollOptionRoll[];
  sort?: SortDuJet;
  gestesPris?: readonly RollGesture[];
}): { rule: string; activation: string; label: Readonly<Record<string, string>> } | null {
  const o = optionsDuJet(p.options, p.rolls, p.sort).find((x) => x.rule === p.rule && x.id === p.option);
  if (!o || o.asks.kind !== "activation") return null;
  if (o.after !== undefined && !(p.gestesPris ?? []).includes(o.after)) return null;
  return { rule: o.rule, activation: o.asks.activation, label: o.label };
}

/** Les gestes déjà pris par l'action d'un jet d'arme, dont dépendent les options `after` des dégâts. */
export function gestesPrisParLAction(action: {
  reckless?: boolean | undefined;
  brutal?: boolean | undefined;
  sacred?: boolean | undefined;
  trueStrike?: boolean | undefined;
  hordeBreaker?: boolean | undefined;
  monkStrike?: "bonus" | "flurry" | undefined;
}): RollGesture[] {
  return [
    ...(action.reckless ? (["reckless"] as const) : []),
    ...(action.brutal ? (["brutal_strike"] as const) : []),
    ...(action.sacred ? (["sacred_weapon"] as const) : []),
    ...(action.trueStrike ? (["true_strike"] as const) : []),
    ...(action.hordeBreaker ? (["horde_breaker"] as const) : []),
    ...(action.monkStrike === "bonus" ? (["martial_arts_bonus"] as const) : []),
    ...(action.monkStrike === "flurry" ? (["flurry_of_blows"] as const) : []),
  ];
}
