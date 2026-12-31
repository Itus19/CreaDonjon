import type { Rng } from "../dice/rng";
import { SeededRng } from "../dice/rng";
import { deriveSeed } from "../worldgen/seed";
import type { Ability } from "./abilities";
import type { NpcSaveAction } from "./actionsDeSauvegarde";
import { attaqueDeLArme } from "./compagnonAFiche";
import { proprieteDeCompetence, type CatalogueDeCompetences } from "./competences";
import type { NpcAttack, NpcDamage } from "./npcRolls";
import { heuresPour } from "./pratique";
import { characterSheet, type EquippedItem } from "./sheet";

/**
 * V5-24 (`specs/regles-sans-classes.md` §6) — le banc de combats : deux camps
 * face à face, mille fois, à graine fixe, pour régler la classe d'armure et les
 * points de vie. Un outil de mesure, jamais joué : ni déplacement, ni tactique,
 * ni technique au-delà du nombre d'attaques. Les nombres viennent de la vraie
 * fiche (`characterSheet`) et des vrais blocs du SRD (`scripts/banc-de-combats.ts`).
 */
export interface Combattant {
  nom: string;
  pv: number;
  ca: number;
  initiative: number;
  /** Ses attaques d'un round, dans l'ordre. */
  round: readonly NpcAttack[];
  sauvegardes: Readonly<Record<Ability, number>>;
  /** Une capacité à sauvegarde (souffle) : jouée à la place du round, puis de nouveau sur un 5 ou un 6. */
  zone?: NpcSaveAction;
  /** Des sorts payés en points, joués à la place du round tant qu'il en reste. */
  sort?: { attaque: NpcAttack; cout: number; points: number };
}

export interface MesureDeCombat {
  /** La part des combats que le premier gagne. */
  victoires: number;
  /** Le nombre de rounds, en médiane. */
  rounds: number;
  /** La part des jets d'attaque de chacun qui touchent. */
  touche: { premier: number; second: number };
}

/** Au-delà, personne ne blesse l'autre : ni victoire, ni défaite. */
const ROUNDS_MAX = 60;

const des = (rng: Rng, d: NpcDamage, critique: boolean): number => {
  let total = d.bonus;
  if (d.faces > 0) for (let i = 0; i < d.count * (critique ? 2 : 1); i++) total += rng.nextInt(d.faces) + 1;
  return Math.max(0, total);
};

interface Etat {
  c: Combattant;
  pv: number;
  zonePrete: boolean;
  points: number;
  jets: number;
  touches: number;
}

function jouerSonTour(moi: Etat, autre: Etat, rng: Rng): void {
  const { zone, sort } = moi.c;
  if (zone && !moi.zonePrete) moi.zonePrete = rng.nextInt(6) >= 4;
  if (zone?.failDamage && moi.zonePrete) {
    moi.zonePrete = false;
    const reussi = rng.nextInt(20) + 1 + autre.c.sauvegardes[zone.ability] >= zone.dc;
    const degats = des(rng, zone.failDamage, false);
    autre.pv -= reussi ? (zone.halfOnSuccess ? Math.floor(degats / 2) : 0) : degats;
    return;
  }
  const lance = sort !== undefined && moi.points >= sort.cout;
  if (lance) moi.points -= sort.cout;
  for (const a of lance ? [sort.attaque] : moi.c.round) {
    if (autre.pv <= 0) return;
    const d20 = rng.nextInt(20) + 1;
    moi.jets++;
    if (d20 !== 20 && (d20 === 1 || d20 + a.attackBonus < autre.c.ca)) continue;
    moi.touches++;
    autre.pv -= a.damage.reduce((s, d) => s + des(rng, d, d20 === 20), 0);
  }
}

/** `combats` duels à graine fixe : la même graine rend toujours la même mesure. */
export function mesurerLeCombat(premier: Combattant, second: Combattant, p: { combats: number; graine: number }): MesureDeCombat {
  let gagnes = 0;
  const durees: number[] = [];
  const jets = { premier: 0, second: 0 };
  const touches = { premier: 0, second: 0 };
  for (let i = 0; i < p.combats; i++) {
    const rng = new SeededRng(deriveSeed(p.graine, `banc:${premier.nom}:${second.nom}:${i}`));
    const etat = (c: Combattant): Etat => ({ c, pv: c.pv, zonePrete: c.zone !== undefined, points: c.sort?.points ?? 0, jets: 0, touches: 0 });
    const a = etat(premier);
    const b = etat(second);
    const ordre = rng.nextInt(20) + premier.initiative >= rng.nextInt(20) + second.initiative ? [a, b] : [b, a];
    let round = 0;
    while (a.pv > 0 && b.pv > 0 && round < ROUNDS_MAX) {
      round++;
      jouerSonTour(ordre[0]!, ordre[1]!, rng);
      if (ordre[1]!.pv > 0) jouerSonTour(ordre[1]!, ordre[0]!, rng);
    }
    if (b.pv <= 0) gagnes++;
    durees.push(round);
    jets.premier += a.jets;
    jets.second += b.jets;
    touches.premier += a.touches;
    touches.second += b.touches;
  }
  durees.sort((x, y) => x - y);
  return {
    victoires: gagnes / p.combats,
    rounds: durees[Math.floor(durees.length / 2)] ?? 0,
    touche: { premier: jets.premier > 0 ? touches.premier / jets.premier : 0, second: jets.second > 0 ? touches.second / jets.second : 0 },
  };
}

// --- Les personnages types ---------------------------------------------------
// Des compétences d'essai : les vraies listes sont des données du ruleset de l'auteur, jamais du code.

export const CARACS: readonly Ability[] = ["str", "dex", "con", "int", "wis", "cha"];

const JEU: CatalogueDeCompetences = [
  { key: "vigueur", name: "Vigueur", family: "fond", core: "vigor" },
  { key: "reflexes", name: "Réflexes", family: "fond", core: "reflexes" },
  { key: "puissance", name: "Puissance", family: "fond", core: "power" },
  { key: "volonte", name: "Volonté", family: "fond", core: "will" },
  { key: "arme", name: "Arme", family: "armes", weapons: ["arme"] },
  { key: "bouclier", name: "Bouclier", family: "armes", roles: ["shield"] },
  { key: "armure", name: "Armure", family: "corps", roles: ["armor"] },
];

interface Armure {
  nom: string;
  valeur: number;
  categorie: "Light" | "Medium" | "Heavy" | null;
  bouclier?: true;
}
export interface TypeDuBanc {
  nom: string;
  arme: number;
  vigueur: number;
  reflexes: number;
  puissance: number;
  volonte: number;
  bouclier?: number;
  tenue: Armure;
  de: { count: number; faces: number };
  /** Élément, intention et Canalisation du même niveau. */
  magie?: number;
}
export const CUIR: Armure = { nom: "cuir", valeur: 11, categorie: "Light" };
export const CHEMISE: Armure = { nom: "chemise de mailles, bouclier", valeur: 13, categorie: "Medium", bouclier: true };
export const HARNOIS: Armure = { nom: "harnois", valeur: 18, categorie: "Heavy" };
export const HARNOIS_BOUCLIER: Armure = { ...HARNOIS, nom: "harnois, bouclier", bouclier: true };
export const ROBE: Armure = { nom: "robe", valeur: 10, categorie: null };

const D8 = { count: 1, faces: 8 };
const D2D6 = { count: 2, faces: 6 };
export const TYPES_DU_BANC: TypeDuBanc[] = [
  { nom: "Débutante", arme: 3, vigueur: 2, reflexes: 2, puissance: 2, volonte: 1, tenue: CUIR, de: D8 },
  { nom: "Soldat", arme: 7, vigueur: 5, reflexes: 4, puissance: 5, volonte: 3, bouclier: 5, tenue: CHEMISE, de: D8 },
  { nom: "Maîtresse d'armes", arme: 12, vigueur: 9, reflexes: 9, puissance: 9, volonte: 7, tenue: HARNOIS, de: D2D6 },
  { nom: "Championne", arme: 16, vigueur: 12, reflexes: 12, puissance: 12, volonte: 10, bouclier: 14, tenue: HARNOIS_BOUCLIER, de: D8 },
  { nom: "Légende", arme: 20, vigueur: 15, reflexes: 15, puissance: 15, volonte: 13, bouclier: 18, tenue: HARNOIS_BOUCLIER, de: D8 },
  { nom: "Mage débutant·e", arme: 1, vigueur: 2, reflexes: 2, puissance: 1, volonte: 3, tenue: ROBE, de: { count: 1, faces: 6 }, magie: 3 },
  { nom: "Mage", arme: 2, vigueur: 4, reflexes: 5, puissance: 2, volonte: 7, tenue: ROBE, de: { count: 1, faces: 6 }, magie: 7 },
  { nom: "Archimage", arme: 3, vigueur: 7, reflexes: 8, puissance: 3, volonte: 12, tenue: ROBE, de: { count: 1, faces: 6 }, magie: 12 },
];
/** Deux attaques au niveau 7 de l'arme (§2.6), puis trois et quatre : les aptitudes de guerrier aux paliers 13 et 18. */
const attaquesParRound = (arme: number) => (arme >= 18 ? 4 : arme >= 13 ? 3 : arme >= 7 ? 2 : 1);

export function personnageDuBanc(t: TypeDuBanc): Combattant & { type: TypeDuBanc } {
  const heures = Object.fromEntries(
    Object.entries({ vigueur: t.vigueur, reflexes: t.reflexes, puissance: t.puissance, volonte: t.volonte, arme: t.arme, bouclier: t.bouclier ?? 0, armure: 8 }).map(([k, n]) => [k, heuresPour(n)])
  );
  const piece = (key: string, plus: Partial<EquippedItem>): EquippedItem => ({ key, label: key, equipped: true, requiresAttunement: false, attuned: false, modifiers: [], ...plus });
  const equipement: EquippedItem[] = [
    piece("arme", { weaponKey: "arme" }),
    ...(t.tenue.categorie ? [piece("tenue", { armorCategory: t.tenue.categorie, modifiers: [{ target: "ac", op: "set", value: t.tenue.valeur, layer: 6, source: "item:tenue", label: t.tenue.nom }] })] : []),
    ...(t.tenue.bouclier ? [piece("bouclier", { armorCategory: "Shield", modifiers: [{ target: "ac", op: "add", value: 2, layer: 6, source: "item:bouclier", label: "Bouclier" }] })] : []),
  ];
  const fiche = characterSheet(
    { species: "", classes: [], abilities: { assigned: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 } }, featureKeys: [], heures },
    { classes: {}, features: {}, competences: JEU },
    equipement,
    []
  );
  const coup = attaqueDeLArme(fiche, {
    id: "arme",
    label: "Arme",
    weapon: { damageDice: `${t.de.count}d${t.de.faces}`, versatileDamageDice: null, damageType: "slashing", properties: [proprieteDeCompetence("arme")], isRanged: false } as unknown as Parameters<typeof attaqueDeLArme>[1]["weapon"],
  });
  const m = t.magie;
  // Un sort de force : 2d6 par point, plafonné par la plus faible compétence (§7.3, §7.4) ; 6 points par niveau de Canalisation.
  // À mi-plafond, de quoi tenir plusieurs combats par jour.
  const cout = m ? Math.max(1, Math.floor(m / 2)) : 0;
  return {
    type: t,
    nom: t.nom,
    pv: fiche.hitPoints.max,
    ca: fiche.ac.value,
    initiative: fiche.initiative.mod,
    round: Array.from({ length: attaquesParRound(t.arme) }, () => coup),
    sauvegardes: Object.fromEntries(CARACS.map((a) => [a, fiche.savingThrows[a].mod])) as Record<Ability, number>,
    ...(m ? { sort: { cout, points: 6 * m, attaque: { name: "Sort", melee: false, ranged: true, attackBonus: m, damage: [{ count: 2 * cout, faces: 6, bonus: 0, type: "fire" }] } } } : {}),
  };
}
