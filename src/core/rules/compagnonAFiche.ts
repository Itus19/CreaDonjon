import type { Ability } from "@/src/core/rules/abilities";
import { weaponAttackAbility } from "@/src/core/rules/action";
import type { IncantationPnj, SortDePnj } from "@/src/core/rules/npcSpells";
import type { NpcAttack } from "@/src/core/rules/npcRolls";
import { rollBonus, type DerivedSheet, type ResolvedFeature } from "@/src/core/rules/sheet";
import { weaponRollProperties, type WeaponData } from "@/src/core/rules/srdMapping";
import type { Multiattack } from "@/src/core/schemas/rule-blocks/creatureBlocks";
import type { StatblockBlockData } from "@/src/core/schemas/blocks/statblock";

/**
 * V4-177 — un compagnon bâti comme un personnage (classe, niveaux), joué par
 * le moteur au tour des PNJ du solo. Sa fiche dérivée (`characterSheet()`)
 * est lue à chaque passage et traduite dans la forme qu'emploie déjà le tour
 * des PNJ : une fiche allégée (caractéristiques, sauvegardes, Médecine,
 * vitesse), ses attaques d'arme, sa multiattaque (Attaque supplémentaire) et
 * son incantation. Rien n'est stocké (règle 16) : la vue se refait au tour.
 *
 * Ses emplacements se comptent par niveau (`cleUsage` `emplacement:<n>`, ou
 * `emplacement:pacte`) sur sa ligne de combat, comme les usages d'un PNJ ;
 * le service les recopie dans l'état de jeu de sa fiche. Un sort de niveau
 * se lance avec le plus petit emplacement qui reste : au-dessus de son
 * niveau quand les petits sont épuisés.
 */

/** La clé où se comptent, sur la ligne de combat, les emplacements d'un niveau (ou de pacte). */
export function cleDEmplacement(niveau: number | "pacte"): string {
  return `emplacement:${niveau}`;
}

/**
 * Ce qui reste de chaque emplacement pour ce passage, ce que la ligne a déjà
 * dépensé dans ce combat compris : `max − (dépensés sur la fiche − dépensés
 * sur la ligne)`, puisque la ligne recopie ses dépenses sur la fiche.
 */
export function emplacementsDuPassage(p: {
  slots: Readonly<Record<number, number>>;
  pacte: { count: number; slotLevel: number } | null;
  usesFiche: Readonly<Record<string, number>>;
  pacteFiche: number;
  usesLigne: Readonly<Record<string, number>>;
}): { slots: Record<number, number>; pacte: number } {
  const slots: Record<number, number> = {};
  for (const [n, max] of Object.entries(p.slots)) {
    const surLaFiche = p.usesFiche[n] ?? 0;
    const surLaLigne = p.usesLigne[cleDEmplacement(Number(n))] ?? 0;
    slots[Number(n)] = Math.max(0, max - Math.max(0, surLaFiche - surLaLigne));
  }
  const pacte = p.pacte ? Math.max(0, p.pacte.count - Math.max(0, p.pacteFiche - (p.usesLigne[cleDEmplacement("pacte")] ?? 0))) : 0;
  return { slots, pacte };
}

export interface ArmeTenue {
  id: string;
  label: string;
  weapon: WeaponData;
}

export interface SortPrepare {
  key: string;
  label: string;
  level: number;
  /** Le coût d'incantation lu sur la fiche du sort. */
  cost: "action" | "bonus" | "reaction" | "other";
}

export interface ProfilDeCompagnon {
  statblock: StatblockBlockData;
  attaques: NpcAttack[];
  multiattaque: Multiattack | null;
  incantation: IncantationPnj | null;
  vitesse: number;
  medecine: number;
  /** Ses activations de soin (Second souffle, Survivance), jouées par le tour des PNJ. */
  soins: ActivationDeSoin[];
}

type FicheLue = Pick<DerivedSheet, "abilities" | "ac" | "hitPoints" | "speed" | "savingThrows" | "skills" | "proficiencyBonus" | "attacksPerAction" | "spellcasting" | "rollModifiers" | "size" | "features"> &
  Partial<Pick<DerivedSheet, "situationalModifiers">>;

/** « 1d8 » → { count: 1, faces: 8 } ; une arme sans dé (frappe sans Arts martiaux) : aucun dé. */
function desDeLArme(formule: string): { count: number; faces: number } {
  const m = /^\s*(\d+)d(\d+)\s*$/i.exec(formule);
  return m ? { count: Number(m[1]), faces: Number(m[2]) } : { count: 0, faces: 0 };
}

/** L'attaque d'une arme tenue, avec les bonus de la fiche (caractéristique, maîtrise, règles du personnage). */
export function attaqueDeLArme(sheet: FicheLue, arme: ArmeTenue): NpcAttack {
  const w = arme.weapon;
  const ability = weaponAttackAbility(w.properties, w.isRanged, sheet.abilities.str.mod, sheet.abilities.dex.mod);
  const mod = sheet.abilities[ability].mod;
  const properties = weaponRollProperties(w);
  const jet = rollBonus(sheet, { roll: "attack", kind: "weapon", properties, ability, item: `item:${arme.id}` });
  const degats = rollBonus(sheet, { roll: "damage", kind: "weapon", ability, properties, item: `item:${arme.id}`, ...(w.damageType ? { damageType: w.damageType } : {}) });
  const des = desDeLArme(w.damageDice);
  const lancer = w.properties.includes("thrown");
  return {
    name: arme.label,
    melee: !w.isRanged,
    ranged: w.isRanged || lancer,
    attackBonus: mod + sheet.proficiencyBonus + jet.value,
    damage: [{ ...des, bonus: Math.max(des.count === 0 ? 1 : 0, mod + degats.value), type: w.damageType ?? "bludgeoning" }],
  };
}

/**
 * Le profil de jeu du compagnon. `niveau` : son niveau de personnage, porté
 * comme indice de dangerosité pour que la maîtrise lue par le tour des PNJ
 * (`maitriseDuFp`) soit la sienne.
 */
export function profilDuCompagnon(p: {
  sheet: FicheLue;
  niveau: number;
  armes: readonly ArmeTenue[];
  sorts: readonly SortPrepare[];
  /** La capacité de chaque emplacement pour ce passage (`emplacementsDuPassage`) ; absente : la fiche pleine. */
  capacite?: { slots: Readonly<Record<number, number>>; pacte: number };
}): ProfilDeCompagnon {
  const { sheet } = p;
  const attaques = p.armes.map((a) => attaqueDeLArme(sheet, a));
  // Attaque supplémentaire : la meilleure arme, autant de fois que l'action Attaque le permet.
  const meilleure = [...attaques].sort((a, b) => moyenne(b) - moyenne(a))[0];
  const multiattaque: Multiattack | null =
    meilleure && sheet.attacksPerAction > 1 ? { options: [{ steps: [{ attacks: [meilleure.name], count: sheet.attacksPerAction }] }] } : null;

  const sc = sheet.spellcasting;
  const capacite = p.capacite ?? { slots: sc?.slots ?? {}, pacte: sc?.pactSlots?.count ?? 0 };
  /** Le plus petit emplacement qui reste pour un sort de ce niveau, ordinaire ou de pacte. */
  const emplacementPour = (niveau: number): { niveau: number; cle: string; reste: number } | null => {
    const ordinaires = Object.entries(capacite.slots)
      .map(([n, reste]) => ({ niveau: Number(n), cle: cleDEmplacement(Number(n)), reste }))
      .filter((x) => x.niveau >= niveau && x.reste > 0);
    const pacte = sc?.pactSlots && sc.pactSlots.slotLevel >= niveau && capacite.pacte > 0 ? [{ niveau: sc.pactSlots.slotLevel, cle: cleDEmplacement("pacte"), reste: capacite.pacte }] : [];
    return [...ordinaires, ...pacte].sort((a, b) => a.niveau - b.niveau)[0] ?? null;
  };
  const sorts: SortDePnj[] = sc
    ? p.sorts.flatMap((s): SortDePnj[] => {
        if (s.cost === "other") return [];
        const cout = s.cost === "bonus" || s.cost === "reaction" ? { cout: s.cost } : {};
        if (s.level === 0) return [{ key: s.key, nom: s.label, usages: null, niveauLance: null, ...cout }];
        const e = emplacementPour(s.level);
        return e ? [{ key: s.key, nom: s.label, usages: e.reste, niveauLance: e.niveau, cleUsage: e.cle, ...cout }] : [];
      })
    : [];
  const incantation: IncantationPnj | null = sc && sorts.length > 0 ? { caracteristique: sc.ability, dd: sc.saveDc, bonusAttaque: sc.attackBonus, sorts } : null;

  const abilities = Object.fromEntries((Object.keys(sheet.abilities) as Ability[]).map((a) => [a, sheet.abilities[a].score])) as StatblockBlockData["abilities"];
  const saving_throws = Object.fromEntries((Object.keys(sheet.savingThrows) as Ability[]).map((a) => [a, sheet.savingThrows[a].mod]));
  const medecine = sheet.skills.medicine?.mod ?? sheet.abilities.wis.mod;
  const statblock: StatblockBlockData = {
    __v: 1,
    size: sheet.size.value.charAt(0).toUpperCase() + sheet.size.value.slice(1),
    creature_type: "Humanoid",
    ac: { value: sheet.ac.value },
    hp: { value: sheet.hitPoints.max },
    speed: `${sheet.speed.value} m`,
    abilities,
    saving_throws,
    skills: { medicine: medecine },
    challenge_rating: String(Math.max(1, p.niveau)),
    traits: [],
    actions: [],
    reactions: [],
    legendary_actions: [],
  };
  return { statblock, attaques, multiattaque, incantation, vitesse: sheet.speed.value, medecine, soins: activationsDeSoin(sheet.features) };
}

function moyenne(a: NpcAttack): number {
  return a.damage.reduce((s, d) => s + (d.count * (d.faces + 1)) / 2 + d.bonus, 0);
}

/** V4-177 — une activation de la fiche qui soigne : sur soi (Second souffle) ou sur des alliés (Survivance). */
export interface ActivationDeSoin {
  ruleKey: string;
  activationId: string;
  label: string;
  cout: "bonus" | "action";
  surSoi: boolean;
}

/**
 * Les activations de soin que le compagnon peut jouer à son tour : sans
 * déclencheur, en action Bonus ou en action (Magie comprise), dont un effet
 * `heal` est à leur premier niveau. Les ressources se vérifient au jeu
 * (`activateFeature` refuse sans usage).
 */
export function activationsDeSoin(features: readonly Pick<ResolvedFeature, "key" | "activation">[]): ActivationDeSoin[] {
  return features.flatMap((f) =>
    (f.activation?.activations ?? []).flatMap((a): ActivationDeSoin[] => {
      if (a.trigger || !a.effects.some((e) => e.action === "heal")) return [];
      const cout = a.cost.action === "bonus" ? "bonus" : a.cost.action === "action" || a.cost.action === "magic" ? "action" : null;
      if (!cout) return [];
      return [{ ruleKey: f.key, activationId: a.id, label: a.label.fr ?? a.label.en ?? a.id, cout, surSoi: a.targets.kind === "self" }];
    }),
  );
}
