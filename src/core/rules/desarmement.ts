/**
 * V4-197 (Désarmement, esquisse A du 20 décembre) — « l'arme de l'attaque
 * tombe ». Une créature qui rate sa sauvegarde lâche l'arme qu'elle tient :
 *
 * - un PNJ porte la marque `desarme` sur sa ligne ; il perd l'attaque de son
 *   arme (la première attaque de son bloc qui n'est pas naturelle) jusqu'à ce
 *   qu'il la ramasse d'une action ; son tour le fait d'office s'il n'a pas
 *   d'autre attaque. Une créature qui n'a que des attaques naturelles (morsure,
 *   griffes…) ne peut pas être désarmée : la marque ne prend pas.
 * - un PJ ne porte pas de marque : son arme tenue (la première arme équipée
 *   du sac) passe de la main au sol (déséquipée) ; il la reprend en l'équipant.
 */
export const MARQUE_DESARME = "desarme";

/** Les mots des attaques naturelles, en anglais et en français (noms des blocs du SRD). */
const NATURELLES = [
  "bite", "claw", "claws", "slam", "tentacle", "tentacles", "sting", "gore", "tail", "talon", "talons", "hoof", "hooves", "horn", "horns",
  "fist", "beak", "tusk", "tusks", "ram", "touch", "pseudopod", "tendril", "constrict", "unarmed", "rend", "trunk", "pincer", "pincers", "headbutt",
  "morsure", "griffe", "griffes", "coup", "tentacule", "tentacules", "dard", "aiguillon", "encorner", "coup de corne", "queue", "serre", "serres",
  "sabot", "sabots", "corne", "cornes", "poing", "bec", "defense", "defenses", "contact", "pseudopode", "vrille", "constriction", "mains nues",
  "trompe", "pince", "pinces", "coup de tete", "toucher",
];

const sansAccent = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** L'attaque est-elle naturelle ? Le premier mot ou groupe de son nom le dit (« Griffes », « Bite », « Coup de corne »). */
export function estAttaqueNaturelle(nom: string): boolean {
  const n = sansAccent(nom).replace(/\(.*?\)/g, " ").replace(/[^a-z' ]/g, " ").replace(/\s+/g, " ").trim();
  return NATURELLES.some((m) => n === m || n.startsWith(`${m} `));
}

export interface AttaqueDeBloc {
  name: string;
  attack_bonus?: number;
}

/** L'attaque que la marque fait perdre : la première attaque d'arme du bloc ; `null` s'il n'a que des attaques naturelles. */
export function attaqueDesarmee(actions: readonly AttaqueDeBloc[]): string | null {
  return actions.find((a) => a.attack_bonus !== undefined && !estAttaqueNaturelle(a.name))?.name ?? null;
}

/** Les autres attaques qu'il garde ; aucune : son tour ramasse l'arme. */
export function attaquesGardees(actions: readonly AttaqueDeBloc[], etats: readonly string[]): string[] {
  const perdue = etats.includes(MARQUE_DESARME) ? attaqueDesarmee(actions) : null;
  return actions.filter((a) => a.attack_bonus !== undefined && a.name !== perdue).map((a) => a.name);
}

/** L'attaque choisie est-elle celle de l'arme tombée ? */
export function attaqueRefuseeParLeDesarmement(actions: readonly AttaqueDeBloc[], etats: readonly string[], nom: string): boolean {
  return etats.includes(MARQUE_DESARME) && attaqueDesarmee(actions) === nom;
}

/** L'arme tenue d'un PJ : la première arme équipée du sac (une ligne d'arme, d'après l'appelant). */
export function armeTenueDuSac<T extends { id: string; equipped?: boolean }>(items: readonly T[], estUneArme: (i: T) => boolean): T | null {
  return items.find((i) => i.equipped === true && estUneArme(i)) ?? null;
}

/**
 * V4-197 (Carte stellaire) — ce qu'un PJ désarmé lâche (« un objet qu'elle tient ») : son arme équipée d'abord ;
 * sans arme, un objet tenu à la main (une carte, une torche, un focaliseur). `null` : les mains vides.
 */
export function objetALacherDuSac<T extends { id: string; equipped?: boolean; slot?: string }>(items: readonly T[], estUneArme: (i: T) => boolean): T | null {
  return armeTenueDuSac(items, estUneArme) ?? items.find((i) => i.equipped === true && i.slot !== undefined && /hand/.test(i.slot)) ?? null;
}

/** Les états qui rendent Neutralisé (règles 2024 : il l'est lui-même, ou l'un de ceux qui l'incluent). */
const NEUTRALISANTS = ["incapacitated", "paralyzed", "petrified", "stunned", "unconscious"];

/**
 * V4-197 (Arme occulte) — le porteur de `disarm.immune` garde face à un désarmement l'arme qui lui est liée
 * (`bonded_to`, brique `bond_weapon`), tant qu'il n'est pas Neutralisé (ni par un état qui l'inclut).
 */
export function gardeSonArme(fiche: { disarmImmune?: true | boolean }, etats: readonly string[], arme: { bonded_to?: string }, moi: string): boolean {
  return fiche.disarmImmune === true && arme.bonded_to === moi && !etats.some((e) => NEUTRALISANTS.includes(e));
}

/**
 * V4-195 (Terreur) — les états qu'un sort tient par sa concentration ou sa durée : tous sauf la marque de l'arme
 * lâchée, qui reste au sol quand le sort finit (il faut la ramasser).
 */
export function etatsTenusParLeSort(etats: readonly string[]): string[] {
  return etats.filter((e) => e !== MARQUE_DESARME);
}
