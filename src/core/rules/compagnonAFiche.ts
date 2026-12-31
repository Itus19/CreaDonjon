import { nombresDeLArme } from "./competences";
import { attaquesParActionAvec } from "./pacteDeLaLame";
import type { Ability } from "@/src/core/rules/abilities";
import { weaponAttackAbility } from "@/src/core/rules/action";
import type { IncantationPnj, SortDePnj } from "@/src/core/rules/npcSpells";
import type { NpcAttack } from "@/src/core/rules/npcRolls";
import { rollBonus, type DerivedSheet, type ResolvedFeature } from "@/src/core/rules/sheet";
import type { FaitsDuJet } from "@/src/core/rules/situation";
import { effectBranches, type EffectNode } from "@/src/core/rules/triggers";
import type { EffectArea } from "@/src/core/schemas/rule-blocks/effectVocabulary";
import { areaTargets, type Point } from "@/src/core/rules/geometry";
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
  /** Ses activations de soin (Second souffle, Survivance, Étincelle divine qui soigne), jouées par le tour des PNJ. */
  soins: ActivationDeSoin[];
  /** Ses activations contre l'ennemi (Renvoi des morts-vivants, Étincelle divine qui blesse). */
  offensives: ActivationOffensive[];
  /** Ses activations qui donnent une action de plus (Fougue). */
  relances: ActivationDeRelance[];
}

type FicheLue = Pick<DerivedSheet, "abilities" | "ac" | "hitPoints" | "speed" | "savingThrows" | "skills" | "proficiencyBonus" | "competences" | "pactAttacksPerAction" | "attaquesParCompetence" | "attacksPerAction" | "spellcasting" | "rollModifiers" | "size" | "features"> &
  Partial<Pick<DerivedSheet, "situationalModifiers">>;

/** « 1d8 » → { count: 1, faces: 8 } ; une arme sans dé (frappe sans Arts martiaux) : aucun dé. */
function desDeLArme(formule: string): { count: number; faces: number } {
  const m = /^\s*(\d+)d(\d+)\s*$/i.exec(formule);
  return m ? { count: Number(m[1]), faces: Number(m[2]) } : { count: 0, faces: 0 };
}

/**
 * L'attaque d'une arme tenue, avec les bonus de la fiche (caractéristique, maîtrise, règles du personnage).
 * Les dés de bonus de la fiche s'y lancent aussi : au jet (Bénédiction, 1d4), aux dégâts (Marque du chasseur,
 * 1d6 de force, à part, de leur type). `faits` : ceux du jet contre une cible (ses états, les marques que le
 * compagnon y a posées) ; absents, seuls les dés sans condition comptent.
 */
export function attaqueDeLArme(sheet: FicheLue, arme: ArmeTenue, faits?: FaitsDuJet): NpcAttack {
  const w = arme.weapon;
  const ability = weaponAttackAbility(w.properties, w.isRanged, sheet.abilities.str.mod, sheet.abilities.dex.mod);
  const { abilityMod: mod, proficiencyBonus } = nombresDeLArme(sheet, ability, w.properties);
  const properties = weaponRollProperties(w);
  const situation = faits ? { faits } : {};
  const jet = rollBonus(sheet, { roll: "attack", kind: "weapon", properties, ability, item: `item:${arme.id}`, ...situation });
  const degats = rollBonus(sheet, { roll: "damage", kind: "weapon", ability, properties, item: `item:${arme.id}`, ...(w.damageType ? { damageType: w.damageType } : {}), ...situation });
  const des = desDeLArme(w.damageDice);
  const lancer = w.properties.includes("thrown");
  const type = w.damageType ?? "bludgeoning";
  return {
    name: arme.label,
    melee: !w.isRanged,
    ranged: w.isRanged || lancer,
    attackBonus: mod + proficiencyBonus + jet.value,
    ...(jet.dice.length > 0 ? { attackDice: jet.dice.map((d) => ({ count: d.count, faces: d.faces, label: d.label, ...(d.soustrait ? { soustrait: true as const } : {}) })) } : {}),
    damage: [
      { ...des, bonus: Math.max(des.count === 0 ? 1 : 0, mod + degats.value), type },
      ...degats.dice.map((d) => ({ count: d.count, faces: d.faces, bonus: 0, type: (d.damageType ?? type).toLowerCase() })),
    ],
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
  const parAction = attaquesParActionAvec(sheet, p.armes.find((a) => a.label === meilleure?.name)?.weapon.properties);
  const multiattaque: Multiattack | null = meilleure && parAction > 1 ? { options: [{ steps: [{ attacks: [meilleure.name], count: parAction }] }] } : null;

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
  return {
    statblock,
    attaques,
    multiattaque,
    incantation,
    vitesse: sheet.speed.value,
    medecine,
    soins: activationsDeSoin(sheet.features),
    offensives: activationsOffensives(sheet.features),
    relances: activationsDeRelance(sheet.features),
  };
}

function moyenne(a: NpcAttack): number {
  return a.damage.reduce((s, d) => s + (d.count * (d.faces + 1)) / 2 + d.bonus, 0);
}

/** V4-177 — une activation de la fiche qui soigne : sur soi (Second souffle) ou sur des alliés (Survivance, Étincelle divine). */
export interface ActivationDeSoin {
  ruleKey: string;
  activationId: string;
  /** La variante qui soigne (Étincelle divine : « Soin ») ; `null` : l'activation elle-même. */
  variantId: string | null;
  label: string;
  cout: "bonus" | "action";
  surSoi: boolean;
  /** Les ressources qu'elle dépense (`channel-divinity`). */
  ressources: string[];
}

type ActivationLue = NonNullable<ResolvedFeature["activation"]>["activations"][number];
const libelle = (l: { fr?: string; en?: string }, repli: string) => l.fr ?? l.en ?? repli;

/** Le coût d'action d'une activation jouée à son tour : action Bonus, ou action (Magie comprise). Le reste : `null`. */
function coutDuTour(a: Pick<ActivationLue, "cost">, v?: { cost?: ActivationLue["cost"] }): "bonus" | "action" | null {
  const c = (v?.cost ?? a.cost).action;
  return c === "bonus" ? "bonus" : c === "action" || c === "magic" ? "action" : null;
}

/** Les clés des ressources que dépense une activation (ou sa variante, si elle a son propre coût). */
function ressourcesDe(a: Pick<ActivationLue, "cost">, v?: { cost?: ActivationLue["cost"] }): string[] {
  return (v?.cost ?? a.cost).resources.map((r) => r.key);
}

/** Tous les effets d'une liste, branches de sauvegarde comprises. */
function tousLesEffets(effects: readonly EffectNode[]): EffectNode[] {
  return effects.flatMap((e) => [e, ...effectBranches(e).flatMap((b) => tousLesEffets(b))]);
}

/**
 * Les activations de soin que le compagnon peut jouer à son tour : sans
 * déclencheur, en action Bonus ou en action (Magie comprise), dont un effet
 * `heal` est à leur premier niveau, ou dans une de leurs variantes. Les
 * ressources se vérifient au jeu (`activateFeature` refuse sans usage).
 */
export function activationsDeSoin(features: readonly Pick<ResolvedFeature, "key" | "activation">[]): ActivationDeSoin[] {
  return features.flatMap((f) =>
    (f.activation?.activations ?? []).flatMap((a): ActivationDeSoin[] => {
      if (a.trigger) return [];
      const surSoi = a.targets.kind === "self";
      const propre = a.effects.some((e) => e.action === "heal") ? [{ v: null, cout: coutDuTour(a) }] : [];
      const variantes = (a.variants ?? []).filter((v) => v.effects.some((e) => e.action === "heal")).map((v) => ({ v, cout: coutDuTour(a, v) }));
      return [...propre, ...variantes].flatMap(({ v, cout }): ActivationDeSoin[] =>
        cout ? [{ ruleKey: f.key, activationId: a.id, variantId: v?.id ?? null, label: libelle(a.label, a.id) + (v ? ` (${libelle(v.label, v.id).toLowerCase()})` : ""), cout, surSoi, ressources: ressourcesDe(a, v ?? undefined) }] : [],
      );
    }),
  );
}

/**
 * V4-177 — une activation de la fiche contre l'ennemi : un jet d'attaque, une
 * sauvegarde, des dégâts ou un état posé sur la cible (Renvoi des
 * morts-vivants, Étincelle divine qui blesse, Souffle draconique).
 */
export interface ActivationOffensive {
  ruleKey: string;
  activationId: string;
  variantId: string | null;
  label: string;
  /** Une zone autour de lui (Renvoi) : les cibles sont toutes celles qu'elle prend ; sinon une créature. */
  zone: boolean;
  /** La zone (forme, taille en mètres, origine), pour la poser sur le plan ; `null` : une créature. */
  aire: EffectArea | null;
  /** Le filtre des cibles par type de créature (`undead`), s'il y en a un. */
  typesDeCreature: string[] | null;
  /** La portée en mètres d'une activation qui vise une créature ; `null` : sans portée lue. */
  portee: number | null;
  /** Le type des dégâts qu'elle inflige, s'il y en a. */
  typeDeDegats: string | null;
  /** Les ressources qu'elle dépense (`channel-divinity`). */
  ressources: string[];
}

const HOSTILES = new Set(["attack", "saving_throw", "deal_damage", "apply_condition", "apply_effect"]);
const estHostile = (effects: readonly EffectNode[]) => tousLesEffets(effects).some((e) => HOSTILES.has(e.action) && "who" in e && e.who === "target");
const typeDes = (effects: readonly EffectNode[]) => {
  const d = tousLesEffets(effects).find((e): e is Extract<EffectNode, { action: "deal_damage" }> => e.action === "deal_damage");
  return d?.damage_type ?? null;
};

/**
 * Les activations offensives jouables à son tour : sans déclencheur ni
 * condition, en action (Magie comprise), qui visent une créature ou une zone,
 * et dont les effets (ou ceux d'une variante) frappent la cible. Une variante
 * qui soigne n'en est pas (`activationsDeSoin`).
 */
export function activationsOffensives(features: readonly Pick<ResolvedFeature, "key" | "activation">[]): ActivationOffensive[] {
  return features.flatMap((f) =>
    (f.activation?.activations ?? []).flatMap((a): ActivationOffensive[] => {
      if (a.trigger || a.requires || (a.targets.kind !== "creature" && a.targets.kind !== "area")) return [];
      const zone = a.targets.kind === "area";
      const base = {
        ruleKey: f.key,
        activationId: a.id,
        zone,
        aire: zone ? (a.targets.area ?? null) : null,
        typesDeCreature: a.targets.filter?.creature_types ?? null,
        portee: !zone && a.targets.range?.unit === "m" ? a.targets.range.value : null,
      };
      const propre = coutDuTour(a) === "action" && estHostile(a.effects) ? [{ ...base, variantId: null, label: libelle(a.label, a.id), typeDeDegats: typeDes(a.effects), ressources: ressourcesDe(a) }] : [];
      const variantes = (a.variants ?? [])
        .filter((v) => coutDuTour(a, v) === "action" && estHostile(v.effects))
        .map((v) => ({ ...base, variantId: v.id, label: `${libelle(a.label, a.id)} (${libelle(v.label, v.id).toLowerCase()})`, typeDeDegats: typeDes(v.effects), ressources: ressourcesDe(a, v) }));
      return [...propre, ...variantes];
    }),
  );
}

/** V4-177 — une activation qui donne une action de plus à son tour (Fougue). */
export interface ActivationDeRelance {
  ruleKey: string;
  activationId: string;
  label: string;
}

/** Les activations sans déclencheur qui accordent une action (`grant_budget` d'une action) : Fougue. */
export function activationsDeRelance(features: readonly Pick<ResolvedFeature, "key" | "activation">[]): ActivationDeRelance[] {
  return features.flatMap((f) =>
    (f.activation?.activations ?? []).flatMap((a): ActivationDeRelance[] =>
      !a.trigger && a.effects.some((e) => e.action === "grant_budget" && e.kind === "action") ? [{ ruleKey: f.key, activationId: a.id, label: libelle(a.label, a.id) }] : [],
    ),
  );
}

/**
 * V4-177 — garder une ressource pour soigner : une activation offensive qui
 * dépense une ressource dont un soin de la fiche a aussi besoin (l'Étincelle
 * divine qui blesse et celle qui soigne, sur le même Conduit divin) ne se
 * joue pas quand il n'en reste qu'une utilisation. `restantes` : ce qui reste
 * de chaque ressource ; une ressource inconnue compte pour rien.
 */
export function garderPourSoigner(
  o: Pick<ActivationOffensive, "ressources">,
  soins: readonly Pick<ActivationDeSoin, "ressources">[],
  restantes: Readonly<Record<string, number>>,
  /** Combien d'utilisations garder : une par allié qui pourrait tomber (`reserveDeSoin`). */
  reserve = 1,
): boolean {
  return o.ressources.some((k) => soins.some((s) => s.ressources.includes(k)) && (restantes[k] ?? 0) <= reserve);
}

/** V4-177 — la réserve de soin : une utilisation par allié debout à ses côtés (le personnage compris, lui-même non), au moins une. */
export function reserveDeSoin(alliesDebout: number): number {
  return Math.max(1, alliesDebout);
}

/**
 * V4-177 — où poser une zone sans filtre de créature (un souffle) sur le plan.
 * Le moteur essaie de viser chaque ennemi, puis le milieu de chaque paire
 * d'ennemis (un angle qui les prendrait tous les deux), et garde la visée qui
 * prend le plus d'ennemis sans aucun allié ni le lanceur ; à égalité, la
 * première essayée (la cible du tour d'abord). `null` : aucune ne va.
 * Module pur : les positions viennent du plan ; la portée d'une zone posée à
 * un point est vérifiée au jeu (`activateFeature`).
 */
export function meilleureVisee(p: {
  aire: EffectArea;
  lanceur: { id: string; pos: Point };
  /** Les autres debout, placés ; `ennemi` : du lanceur. */
  autres: readonly { id: string; pos: Point; ennemi: boolean }[];
  /** La cible que la tactique a choisie, essayée en premier. */
  cibleDuTour: string | null;
}): { viseeId: string; point: Point; ids: string[] } | null {
  const directionnelle = p.aire.shape === "cone" || p.aire.shape === "line";
  const depuisLui = directionnelle || p.aire.origin === "self";
  const ennemis = [...p.autres.filter((o) => o.ennemi)].sort((a, b) => (a.id === p.cibleDuTour ? -1 : b.id === p.cibleDuTour ? 1 : 0));
  const visees: Point[] = [
    ...ennemis.map((e) => e.pos),
    ...ennemis.flatMap((e, i) => ennemis.slice(i + 1).map((f) => ({ x: (e.pos.x + f.pos.x) / 2, y: (e.pos.y + f.pos.y) / 2 }))),
  ];
  let meilleure: { viseeId: string; point: Point; ids: string[] } | null = null;
  for (const point of visees) {
    const lu = areaTargets({
      area: { ...p.aire, origin: depuisLui ? "self" : "point" },
      caster: p.lanceur,
      point,
      aim: point,
      others: [...p.autres.map((o) => ({ id: o.id, pos: o.pos })), ...(depuisLui ? [] : [p.lanceur])],
    });
    if (!lu.ok || lu.ids.includes(p.lanceur.id)) continue;
    const pris = ennemis.filter((o) => lu.ids.includes(o.id));
    if (pris.length === 0 || p.autres.some((o) => !o.ennemi && lu.ids.includes(o.id))) continue;
    if (!meilleure || pris.length > meilleure.ids.length) meilleure = { viseeId: pris[0]!.id, point, ids: pris.map((o) => o.id) };
  }
  return meilleure;
}
