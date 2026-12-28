import type { Ability } from "./abilities";
import type { Rng } from "../dice/rng";
import { rollDice } from "../dice/roll";
import { typeDeDegatsFr, type ActionDeFiche, type NpcDamage } from "./npcRolls";
import { TAILLES, tailleDe, type Taille } from "./tailles";
import { abilityKey, abilityName } from "./creatureRecharge";
import { lycanthropieDe, nomSansForme } from "./formesDeMonstre";
import { morsuresParTete } from "./tetesMultiples";
import { leveeDe } from "./creationDeSpectre";
import { npcSaveActionFromText, petrificationALaTouche, type NpcSaveAction } from "./actionsDeSauvegarde";
import type { ZoneFigee } from "./zones";
import type { ActiveDurableEffect } from "./durableEffects";
import { actionBonusDeMonture } from "./convocation";
import type { Modifier } from "../schemas/rule-blocks/primitives";
import type { ActionRestriction } from "../schemas/rule-blocks/effectVocabulary";

/**
 * V4-142 — les actions de monstres à déclencheur que la fiche de créature
 * (ADR 0160) laissait « décrites » : l'empoignade à la touche sous condition
 * de taille, engloutir (ver pourpre, béhir, remorhaz, tarasque) et se
 * fractionner (pouding noir, gelée ocre).
 *
 * Module PUR : il lit le texte de l'action (anglais du SRD 2024, ou sa
 * traduction officielle française), dit quand la règle joue et ce qu'elle
 * fait ; le tour solo des PNJ (`soloNpcTurns.ts`) la joue, les dés venant du
 * serveur (règle 8).
 */

// ---------------------------------------------------------------------------
// L'empoignade à la touche
// ---------------------------------------------------------------------------

export interface PriseALaTouche {
  /** La plus grande taille empoignée (« Large or smaller ») ; `null` : sans condition de taille. */
  tailleMax: Taille | null;
  /** Le DD d'évasion écrit sur la fiche. */
  dd: number;
  /** « and it has the Restrained condition until the grapple ends » : Entravé tant que dure la prise. */
  entrave: boolean;
}

/** La marque d'une cible Entravée par la prise elle-même : quand la prise cesse, l'entrave tombe avec elle. */
export const MARQUE_ENTRAVE_PAR_PRISE = "entrave_par_prise";

const PRISE_EN = /(?:If the target is an? (\w+) or smaller creature, it|The target) has the Grappled condition \(escape DC (\d+)\)([^.]*)\./i;
const PRISE_FR = /(?:Si la cible est une créature de taille (\S+) ou inférieure, elle|La cible) subit l[’'‘]état Agrippé \(évasion DD (\d+)\)([^.]*)\./i;
const ENTRAVE_DANS_LA_PHRASE = /Restrained condition until the grapple ends|état Entravé tant qu/i;
const ENTRAVE_PHRASE_SUIVANTE = /^\s*(?:While Grappled, the target has the Restrained condition|Tant qu[’']elle est Agrippée, la cible subit l[’']état Entravé)/i;

/**
 * La prise que pose une attaque qui touche (« If the target is a Large or
 * smaller creature, it has the Grappled condition (escape DC 19), and it has
 * the Restrained condition until the grapple ends. »). `null` : la touche
 * n'empoigne pas. Le nombre de membres (« from one of two claws ») n'est pas
 * suivi : une prise par créature.
 */
export function priseALaTouche(text: string): PriseALaTouche | null {
  const touche = text.split(/Hit:|Touché\s*:/i).slice(1).join(" ");
  if (!touche) return null;
  const m = PRISE_EN.exec(touche) ?? PRISE_FR.exec(touche);
  if (!m) return null;
  const apres = touche.slice((m.index ?? 0) + m[0].length);
  return {
    tailleMax: m[1] ? tailleDe(m[1]) : null,
    dd: Number(m[2]),
    entrave: ENTRAVE_DANS_LA_PHRASE.test(m[3] ?? "") || ENTRAVE_PHRASE_SUIVANTE.test(apres),
  };
}

/** Le DD d'évasion d'une fiche (« escape DC 19 », « évasion DD 19 ») : le plus haut que ses actions écrivent ; `null` : aucun. */
export function ddDEvasion(actions: readonly { name?: string; text: string }[]): number | null {
  const dds = actions.flatMap((a) => [...a.text.matchAll(/(?:escape DC|évasion DD) (\d+)/gi)].map((m) => Number(m[1])));
  return dds.length > 0 ? Math.max(...dds) : null;
}

/**
 * V4-196 — la prise se défait mal (l'Engluage de la mimique) : « Ability checks
 * made to escape this grapple have Disadvantage », ou sa traduction, dans
 * l'un de ses traits ou actions.
 */
export function evasionAuDesavantage(entrees: readonly { name?: string; text: string }[]): boolean {
  return entrees.some((e) => /checks? made to escape (?:this|the) grapple ha(?:ve|s) disadvantage|(?:se (?:dégager|libérer)|s['’](?:échapper|extraire))[^.]{0,40}(?:prise|empoignade)[^.]{0,40}désavantage/i.test(e.text));
}

// ---------------------------------------------------------------------------
// Engloutir
// ---------------------------------------------------------------------------

export interface ProfilDEngloutissement {
  nom: string;
  /** La sauvegarde de la créature agrippée (Force pour le ver, Dextérité pour le béhir). */
  ability: Ability;
  dd: number;
  tailleMax: Taille;
  /** Combien de créatures englouties à la fois. */
  max: number;
  /** Ce que subit chaque engloutie au début de chacun des tours de la créature. */
  degats: NpcDamage[];
  /** Les dégâts subis en un tour depuis l'intérieur qui la font régurgiter (sur une sauvegarde ratée). */
  seuil: number;
  /** Le DD de sa sauvegarde de Constitution pour garder ce qu'elle a englouti. */
  ddRegurgiter: number;
  /**
   * V4-184 — la grenouille et le crapaud géants : l'engloutissement prend son action, sans sauvegarde (`ability`/`dd`
   * sans objet), ne régurgite pas sur des dégâts ; les sucs rongent à la FIN de ses tours (`degatsEnFinDeTour`), la
   * grenouille une seule fois, au tour d'après, puis recrache ce qui a survécu (`recrache`) ; tant qu'elle a englouti,
   * pas de Morsure (`sansAttaque`).
   */
  parAction?: { degatsEnFinDeTour: true; recrache: boolean; sansAttaque: string | null };
  /**
   * V4-184 — le kraken : l'engloutissement est l'une des capacités que sa multiattaque utilise ; la sauvegarde ratée
   * coûte d'abord des dégâts (`degatsALEchec`), puis engloutit si la cible est assez petite. L'engloutie n'est pas
   * Aveuglée (`aveugle` faux), seulement Entravée.
   */
  parLaMultiattaque?: { degatsALEchec: NpcDamage[]; aveugle: boolean };
}

const CARACS: Readonly<Record<string, Ability>> = {
  strength: "str",
  dexterity: "dex",
  constitution: "con",
  intelligence: "int",
  wisdom: "wis",
  charisma: "cha",
  force: "str",
  dextérité: "dex",
  sagesse: "wis",
  charisme: "cha",
};
const NOMBRES: Readonly<Record<string, number>> = { one: 1, une: 1, un: 1, two: 2, deux: 2, three: 3, trois: 3, four: 4, quatre: 4, five: 5, cinq: 5, six: 6 };
const EST_ENGLOUTIR = /\bswallow|\bengloutiss|\bengloutie?\b/i;

/**
 * L'action bonus qui engloutit une créature agrippée, lue dans son texte ;
 * `null` : la fiche n'en a pas. L'action bonus à sauvegarde du SRD 2024 (ver
 * pourpre, béhir, remorhaz, tarasque) et, depuis V4-184, l'action sans
 * sauvegarde de la grenouille et du crapaud géants (`parAction`) ; celle du
 * kraken (des dégâts d'abord) reste décrite.
 */
export function engloutissementDe(actions: readonly ActionDeFiche[]): ProfilDEngloutissement | null {
  for (const a of actions) {
    const parAction = engloutissementParActionDe(a);
    if (parAction) return parAction;
    if (a.play?.cost !== "bonus" || !(a.id === "swallow" || EST_ENGLOUTIR.test(a.name))) continue;
    const t = a.text;
    const sauvegarde = /(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) Saving Throw: DC (\d+)/i.exec(t) ?? /JS (Force|Dextérité|Constitution|Intelligence|Sagesse|Charisme)\s*:\s*DD (\d+)/i.exec(t);
    const taille = /one (\w+) or smaller creature/i.exec(t) ?? /créature de taille (\S+) ou inférieure/i.exec(t);
    const regurgiter = /(\d+) damage or more[^.]*?DC (\d+) Constitution/i.exec(t) ?? /(\d+) dégâts ou plus[^.]*?Constitution DD (\d+)/i.exec(t);
    if (!sauvegarde || !taille || !regurgiter) continue;
    const tailleMax = tailleDe(taille[1]!);
    const ability = CARACS[sauvegarde[1]!.toLowerCase()];
    if (!tailleMax || !ability) continue;
    const combien = /up to (\w+) creatures|only (\w+) creature|maximum de (\w+) créatures|qu[’']une (seule) créature/i.exec(t);
    const mot = combien ? (combien[1] ?? combien[2] ?? combien[3] ?? (combien[4] ? "une" : "")) : "";
    // Les dégâts de chaque début de tour : la phrase qui les dit (« at the start of each », « au début de chacun »).
    const phrase = t.split(/(?<=\.)\s+/).find((p) => /start of each|au début de chacun/i.test(p)) ?? "";
    const degats: NpcDamage[] = [];
    for (const m of phrase.matchAll(/\((\d+)d(\d+)\)\s+([A-Za-z]+) damage/gi)) degats.push({ count: Number(m[1]), faces: Number(m[2]), bonus: 0, type: m[3]!.toLowerCase() });
    for (const m of phrase.matchAll(/\((\d+)d(\d+)\)\s+dégâts\s+((?:de |d['’])?[a-zà-ÿ]+)/gi)) {
      const type = typeDeDegatsFr(m[3]!);
      if (type) degats.push({ count: Number(m[1]), faces: Number(m[2]), bonus: 0, type });
    }
    return {
      nom: a.name,
      ability,
      dd: Number(sauvegarde[2]),
      tailleMax,
      max: NOMBRES[mot.toLowerCase()] ?? 1,
      degats,
      seuil: Number(regurgiter[1]),
      ddRegurgiter: Number(regurgiter[2]),
    };
  }
  return engloutissementParLaMultiattaqueDe(actions);
}

/**
 * V4-184 — « Swallow. Dexterity Saving Throw: DC 25, one creature Grappled by the kraken … Failure: 23 (3d8 + 10)
 * Piercing damage. If the target is Large or smaller, it is swallowed » : une action que la multiattaque utilise
 * (« and uses Fling, Lightning Strike, or Swallow »), pas une action bonus.
 */
function engloutissementParLaMultiattaqueDe(actions: readonly ActionDeFiche[]): ProfilDEngloutissement | null {
  const multi = actions.find((a) => /^multiattack\b/i.test(a.name.trim()));
  if (!multi) return null;
  for (const a of actions) {
    if (a.play?.cost === "bonus" || a.play?.cost === "reaction" || !EST_ENGLOUTIR.test(a.name)) continue;
    const cite = /\buses\b([^.]*)/i.exec(multi.text)?.[1]?.toLowerCase() ?? "";
    if (!cite.includes(abilityName(a.name).toLowerCase())) continue;
    const t = a.text.replace(/\s+/g, " ");
    const sauvegarde = /(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) Saving Throw: DC (\d+), one creature Grappled by/i.exec(t);
    const taille = /If the target is (\w+) or smaller, it is swallowed/i.exec(t);
    const regurgiter = /(\d+) damage or more[^.]*?DC (\d+) Constitution/i.exec(t);
    const ability = sauvegarde ? CARACS[sauvegarde[1]!.toLowerCase()] : undefined;
    const tailleMax = taille ? tailleDe(taille[1]!) : null;
    if (!sauvegarde || !ability || !tailleMax || !regurgiter) continue;
    const echec = /Failure: ([^.]*)\./i.exec(t)?.[1] ?? "";
    const degatsALEchec: NpcDamage[] = [...echec.matchAll(/\((\d+)d(\d+)(?:\s*\+\s*(\d+))?\)\s+([A-Za-z]+) damage/gi)].map((m) => ({ count: Number(m[1]), faces: Number(m[2]), bonus: Number(m[3] ?? 0), type: m[4]!.toLowerCase() }));
    const phrase = t.split(/(?<=\.)\s+/).find((x) => /start of each/i.test(x)) ?? "";
    const degats: NpcDamage[] = [...phrase.matchAll(/\((\d+)d(\d+)\)\s+([A-Za-z]+) damage/gi)].map((m) => ({ count: Number(m[1]), faces: Number(m[2]), bonus: 0, type: m[3]!.toLowerCase() }));
    const combien = /up to (\w+) creatures/i.exec(t);
    return {
      nom: a.name,
      ability,
      dd: Number(sauvegarde[2]),
      tailleMax,
      max: combien ? (NOMBRES[combien[1]!.toLowerCase()] ?? 1) : 1,
      degats,
      seuil: Number(regurgiter[1]),
      ddRegurgiter: Number(regurgiter[2]),
      parLaMultiattaque: { degatsALEchec, aveugle: /Blinded/i.test(t) },
    };
  }
  return null;
}

/** V4-184 — la Projection du kraken : qui il lance, jusqu'où, la sauvegarde et les dégâts de la chute. */
export interface ProfilDeProjection {
  nom: string;
  tailleMax: Taille;
  /** La distance du lancer, en mètres. */
  metres: number;
  ability: Ability;
  dd: number;
  degats: NpcDamage[];
  /** Ratée : À terre. */
  etat: string | null;
  moitieSiReussie: boolean;
}

/**
 * V4-184 — « Fling. The kraken throws a Large or smaller creature Grappled by it to a space it can see within 60 feet of
 * itself … Dexterity Saving Throw: DC 25, the creature thrown … Failure: 18 (4d8) Bludgeoning damage, and the target has
 * the Prone condition. Success: Half damage only. » Une capacité que la multiattaque utilise.
 */
export function projectionDe(actions: readonly ActionDeFiche[]): ProfilDeProjection | null {
  for (const a of actions) {
    const t = a.text.replace(/\s+/g, " ");
    const lance = /throws a (\w+) or smaller creature Grappled by it to a space[^.]*?within (\d+) feet/i.exec(t);
    const sauvegarde = /(Strength|Dexterity|Constitution) Saving Throw: DC (\d+)/i.exec(t);
    const tailleMax = lance ? tailleDe(lance[1]!) : null;
    const ability = sauvegarde ? CARACS[sauvegarde[1]!.toLowerCase()] : undefined;
    if (!lance || !tailleMax || !sauvegarde || !ability) continue;
    const echec = /Failure: ([^.]*)\./i.exec(t)?.[1] ?? "";
    const degats: NpcDamage[] = [...echec.matchAll(/\((\d+)d(\d+)(?:\s*\+\s*(\d+))?\)\s+([A-Za-z]+) damage/gi)].map((m) => ({ count: Number(m[1]), faces: Number(m[2]), bonus: Number(m[3] ?? 0), type: m[4]!.toLowerCase() }));
    return {
      nom: a.name,
      tailleMax,
      metres: pieds(Number(lance[2])),
      ability,
      dd: Number(sauvegarde[2]),
      degats,
      etat: /has the Prone condition/i.test(echec) ? "prone" : null,
      moitieSiReussie: /Success: Half damage/i.test(t),
    };
  }
  return null;
}

/**
 * V4-184 — « The frog swallows a Small or smaller target it is grappling » : l'engloutissement en action, sans
 * sauvegarde (grenouille et crapaud géants). Les sucs : « at the end of each of the toad's turns », ou « At the end of
 * the frog's next turn … the frog disgorges it ». « can't use Bite » : l'attaque qu'il ne fait plus.
 */
function engloutissementParActionDe(a: ActionDeFiche): ProfilDEngloutissement | null {
  if (a.play?.cost === "bonus" || a.play?.cost === "reaction" || !EST_ENGLOUTIR.test(a.name)) return null;
  const t = a.text.replace(/\s+/g, " ");
  const taille = /swallows a (\w+) or smaller (?:target|creature) it is grappling/i.exec(t);
  const tailleMax = taille ? tailleDe(taille[1]!) : null;
  if (!tailleMax || /Saving Throw/i.test(t)) return null;
  const phrase = t.split(/(?<=\.)\s+/).find((p) => /at the end of (?:each of )?the \w+'s (?:next )?turns?/i.test(p)) ?? "";
  const degats: NpcDamage[] = [];
  for (const m of phrase.matchAll(/\((\d+)d(\d+)\)\s+([A-Za-z]+) damage/gi)) degats.push({ count: Number(m[1]), faces: Number(m[2]), bonus: 0, type: m[3]!.toLowerCase() });
  if (degats.length === 0) return null;
  const morsure = /can't use (\w[\w ]*?)(?: while|,|\.)/i.exec(t);
  return {
    nom: a.name,
    ability: "str",
    dd: 0,
    tailleMax,
    max: 1,
    degats,
    seuil: Number.POSITIVE_INFINITY,
    ddRegurgiter: 0,
    parAction: { degatsEnFinDeTour: true, recrache: /disgorges it/i.test(t), sansAttaque: morsure ? morsure[1]!.trim() : null },
  };
}

const PREFIXE_ENGLOUTI = "englouti_par:";

/**
 * La clé, dans les usages de la créature (`resources_used`), des PV qu'elle avait à la fin du passage des PNJ
 * pendant qu'elle garde le personnage englouti : la fin du tour du personnage y lit les dégâts portés de l'intérieur.
 */
export const MARQUE_PV_ENGLOUTISSEMENT = "engloutissement:pv";

/** Les états d'une créature engloutie par la ligne `sourceId` : Aveuglée, Entravée, et la marque qui dit par qui (l'abri total). */
export function etatsDeLEngloutie(sourceId: string, aveugle = true): string[] {
  return [...(aveugle ? ["blinded"] : []), "restrained", `${PREFIXE_ENGLOUTI}${sourceId}`];
}

/** La ligne qui a englouti celle qui porte ces états ; `null` : elle n'est pas engloutie. */
export function engloutiPar(conditions: readonly string[]): string | null {
  const m = conditions.find((c) => c.startsWith(PREFIXE_ENGLOUTI));
  return m ? m.slice(PREFIXE_ENGLOUTI.length) : null;
}

/** Ce que la sortie (régurgitée, ou le monstre mort) lève de ses états : l'aveuglement, l'entrave et les marques. */
export function etatsLevesParLaRegurgitation(conditions: readonly string[]): string[] {
  return conditions.filter((c) => c === "blinded" || c === "restrained" || c === MARQUE_ENTRAVE_PAR_PRISE || c.startsWith(PREFIXE_ENGLOUTI));
}

/**
 * L'abri total de l'engloutissement : une créature engloutie ne peut être visée que par celle qui l'a
 * engloutie, et ne vise qu'elle. `true` : l'attaque ou l'effet ne passe pas.
 */
export function abriTotalDEngloutissement(attaquant: { id: string; conditions: readonly string[] }, cible: { id: string; conditions: readonly string[] }): boolean {
  // V4-184 : le plan éthéré (Saut éthéré de l'araignée de phase) sépare de même ceux qui n'y sont pas.
  if (attaquant.conditions.includes(MARQUE_ETHEREE) !== cible.conditions.includes(MARQUE_ETHEREE)) return true;
  // V4-247 (Châtiment du ban) : la bannie est seule dans son demi-plan.
  if (attaquant.id !== cible.id && (attaquant.conditions.includes(MARQUE_DEMI_PLAN) || cible.conditions.includes(MARQUE_DEMI_PLAN))) return true;
  const dedansA = engloutiPar(attaquant.conditions);
  const dedansC = engloutiPar(cible.conditions);
  if (dedansA !== null && dedansA !== cible.id) return true;
  return dedansC !== null && dedansC !== attaquant.id;
}

/** A-t-elle subi, ce tour, assez de dégâts depuis l'intérieur pour devoir tenter de garder ses proies ? */
export function doitRegurgiter(p: { pvAvant: number; pvApres: number; seuil: number }): boolean {
  return p.pvAvant - p.pvApres >= p.seuil;
}

/** Les dés de dégâts lancés par le générateur donné (le serveur), un montant par type. */
export function lancerLesDegats(degats: readonly NpcDamage[], rng: Rng): { type: string; montant: number }[] {
  return degats.map((d) => ({ type: d.type, montant: (d.count > 0 ? rollDice(d.count, d.faces, rng).total : 0) + d.bonus }));
}

// ---------------------------------------------------------------------------
// Se fractionner
// ---------------------------------------------------------------------------

export interface ProfilDeDivision {
  nom: string;
  /** « has 10+ Hit Points » */
  pvMin: number;
  /** Les tailles où elle se divise encore (« Large or Medium »). */
  tailles: Taille[];
  /** Les types de dégâts qui la divisent (« Lightning or Slashing »). */
  types: string[];
  /** « it becomes Bloodied » : passer en péril la divise aussi. */
  enPeril: boolean;
}

const TYPES_FR: Readonly<Record<string, string>> = { foudre: "lightning", tranchants: "slashing", tranchant: "slashing", feu: "fire", froid: "cold", acide: "acid" };

/** La réaction qui la fractionne (« splits into two new … »), lue dans son texte ; `null` : aucune. */
export function divisionDe(reactions: readonly ActionDeFiche[]): ProfilDeDivision | null {
  for (const a of reactions) {
    const t = a.text;
    const en = /While the \w+ is (\w+) or (\w+) and has (\d+)\+ Hit Points, it (becomes Bloodied or )?is subjected to (\w+) or (\w+) damage\.\s*Response: [^.]*splits into two/i.exec(t);
    if (en) {
      return {
        nom: a.name,
        pvMin: Number(en[3]),
        tailles: [tailleDe(en[1]!), tailleDe(en[2]!)].filter((x): x is Taille => x !== null),
        types: [en[5]!.toLowerCase(), en[6]!.toLowerCase()],
        enPeril: en[4] !== undefined,
      };
    }
    const fr = /de taille (\S+) ou (\S+) et dispose d[’']au moins (\d+) points de vie, (?:il|elle) se retrouve (En péril ou )?subit des dégâts de (\S+) ou (\S+)\.\s*Conséquences : [^.]*(?:scinde|divise) en deux/i.exec(t);
    if (fr) {
      return {
        nom: a.name,
        pvMin: Number(fr[3]),
        tailles: [tailleDe(fr[1]!), tailleDe(fr[2]!)].filter((x): x is Taille => x !== null),
        types: [fr[5]!, fr[6]!].map((m) => TYPES_FR[m.toLowerCase()] ?? m.toLowerCase()),
        enPeril: fr[4] !== undefined,
      };
    }
  }
  return null;
}

const PREFIXE_TAILLE = "taille:";

/** La marque de taille d'une créature née d'une division (« taille:medium »). */
export function marqueDeTaille(taille: Taille): string {
  return `${PREFIXE_TAILLE}${taille}`;
}

/** La taille d'une ligne : sa marque (une créature née d'une division), sinon celle de sa fiche. */
export function tailleDeLaLigne(conditions: readonly string[], tailleDeFiche: string | null | undefined): Taille | null {
  const m = conditions.find((c) => c.startsWith(PREFIXE_TAILLE));
  const lue = m ? (TAILLES as readonly string[]).find((t) => t === m.slice(PREFIXE_TAILLE.length)) : undefined;
  return (lue as Taille | undefined) ?? tailleDe(tailleDeFiche);
}

/** Se divise-t-elle ? Assez grande, assez de PV, et en péril (si la fiche le dit) ou touchée par l'un de ses types. */
export function divisionDeclenchee(p: ProfilDeDivision, etat: { taille: Taille | null; pv: number; pvMax: number; subis: readonly string[] }): boolean {
  if (!etat.taille || !p.tailles.includes(etat.taille) || etat.pv < p.pvMin) return false;
  return (p.enPeril && etat.pv * 2 <= etat.pvMax) || etat.subis.some((t) => p.types.includes(t.toLowerCase()));
}

/** Chacune des deux nouvelles créatures : la moitié des PV (arrondie en dessous), une taille de moins. */
export function diviser(p: { pv: number; taille: Taille }): { pv: number; taille: Taille } {
  return { pv: Math.floor(p.pv / 2), taille: TAILLES[Math.max(0, TAILLES.indexOf(p.taille) - 1)]! };
}

// ---------------------------------------------------------------------------
// Le Moulinet (V4-176)
// ---------------------------------------------------------------------------

export interface ProfilDeMoulinet {
  nom: string;
  /** La clé de son usage borné (« 1/Day »), ou `null` : sans limite. */
  usage: string | null;
  /** Le nom de l'attaque qu'il fait (« Rend », « Bite »), tel que la fiche l'écrit. */
  attaque: string;
  /** La part de sa Vitesse qu'il parcourt avant (« half its Speed »). */
  fractionDeVitesse: number;
}

const MOULINET_EN = /after dealing damage to a creature that (?:is|was) already Bloodied,[^.]*?half its Speed,? and (?:it )?makes one ([\w' -]+?) attack/i;
const MOULINET_FR = /après avoir infligé des dégâts à une créature (?:qui était )?déjà En péril,[^.]*?moitié de sa Vitesse[^.]*?(?:effectue|fait|porte) une attaque (?:de |d['’])([^.,]+?)\s*\.?$/i;

/**
 * V4-176 — le Moulinet du gnoll et de la hyène géante (« Rampage ») : juste après des dégâts portés à une
 * créature déjà En péril, en action bonus, un déplacement de la moitié de sa Vitesse et une attaque nommée.
 * `null` : la fiche n'en a pas.
 */
export function moulinetDe(actions: readonly ActionDeFiche[]): ProfilDeMoulinet | null {
  for (const a of actions) {
    if (a.play?.cost !== "bonus") continue;
    const m = MOULINET_EN.exec(a.text) ?? MOULINET_FR.exec(a.text.trim());
    if (!m) continue;
    return { nom: a.name, usage: abilityName(a.name) !== a.name.trim() ? abilityKey(a.name) : null, attaque: m[1]!.trim(), fractionDeVitesse: 0.5 };
  }
  return null;
}

/** Le coup qui le déclenche : des dégâts, sur une cible debout qui était déjà En péril avant lui (la moitié de ses PV ou moins). */
export function moulinetDeclenche(p: { pvAvant: number; pvMax: number; degats: number }): boolean {
  return p.degats > 0 && p.pvAvant > 0 && p.pvAvant * 2 <= p.pvMax;
}

// ---------------------------------------------------------------------------
// Détourner l'attaque (V4-176)
// ---------------------------------------------------------------------------

export interface ProfilDeDetournement {
  nom: string;
  /** Les tailles de l'allié qui peut prendre sa place (« Small or Medium »). */
  tailles: Taille[];
  /** La distance de cet allié (« within 5 feet »), en mètres. */
  metres: number;
}

const DETOURNER_EN = /makes an attack roll against it\.\s*Response: [^.]*chooses an? (\w+) or (\w+) ally within (\d+) feet[^.]*\.\s*[^.]*swap places[^.]*becomes the target/i;
const DETOURNER_FR = /jet d[’']attaque contre (?:lui|elle)\.\s*Conséquences : [^.]*allié de taille (\S+) ou (\S+) situé dans un rayon de ([\d,]+) m[^.]*\.\s*[^.]*échangent leur place[^.]*devient la cible/i;

/** La réaction du chef gobelin (« Redirect Attack ») : un allié prend sa place et l'attaque. `null` : aucune. */
export function detournementDe(reactions: readonly ActionDeFiche[]): ProfilDeDetournement | null {
  for (const a of reactions) {
    const en = DETOURNER_EN.exec(a.text);
    if (en) return { nom: a.name, tailles: [tailleDe(en[1]!), tailleDe(en[2]!)].filter((x): x is Taille => x !== null), metres: Math.round((Number(en[3]) / 5) * 1.5 * 100) / 100 };
    const fr = DETOURNER_FR.exec(a.text);
    if (fr) return { nom: a.name, tailles: [tailleDe(fr[1]!), tailleDe(fr[2]!)].filter((x): x is Taille => x !== null), metres: Number(fr[3]!.replace(",", ".")) };
  }
  return null;
}

/**
 * L'allié qui prend sa place : debout, d'une taille permise, à portée (`distance` en mètres ; `null` : sans plan,
 * au contact comme lui). Le plus de PV d'abord (celui qui encaisse le mieux) ; une taille inconnue passe.
 */
export function allieDuDetournement<T extends { id: string; taille: Taille | null; pv: number; distance: number | null }>(p: ProfilDeDetournement, allies: readonly T[]): T | null {
  return alliesDuDetournement(p, allies)[0] ?? null;
}

/** V4-184 (à la table, esquisse A) : tous les alliés qui peuvent prendre sa place, le plus de PV d'abord ; le MJ choisit. */
export function alliesDuDetournement<T extends { id: string; taille: Taille | null; pv: number; distance: number | null }>(p: ProfilDeDetournement, allies: readonly T[]): T[] {
  return allies.filter((a) => a.pv > 0 && (a.taille === null || p.tailles.includes(a.taille)) && (a.distance === null || a.distance <= p.metres + 0.01)).sort((a, b) => b.pv - a.pv);
}

// ---------------------------------------------------------------------------
// V4-184 : Nuage d'encre (pieuvre, pieuvre géante)
// ---------------------------------------------------------------------------

/**
 * Le Nuage d'encre lu dans la fiche : ce qui le déclenche (des dégâts subis sous l'eau, la pieuvre géante ; une
 * créature qui finit son tour à son contact, la pieuvre), le côté du Cube d'encre en mètres, l'usage borné.
 */
export interface ProfilDeNuageDEncre {
  nom: string;
  declencheur: "degats" | "fin_de_tour_au_contact";
  cote: number;
  /** La clé de son usage (« Ink Cloud (1/Day) » → `ink-cloud`) ; `null` : sans borne écrite. */
  usage: string | null;
}

const ENCRE_EN = /releases ink that fills an? (\d+)-foot Cube centered on itself, and the \w+ moves up to its Swim Speed/i;
const ENCRE_FR = /libère de l[’']encre qui remplit un Cube de ([\d,]+) m centré sur (?:elle|lui), et (?:elle|il) se déplace dans les limites de sa Vitesse de nage/i;

/** Sa réaction Nuage d'encre ; `null` : aucune. */
export function nuageDEncreDe(reactions: readonly ActionDeFiche[]): ProfilDeNuageDEncre | null {
  for (const a of reactions) {
    const en = ENCRE_EN.exec(a.text);
    const fr = en ? null : ENCRE_FR.exec(a.text);
    if (!en && !fr) continue;
    const cote = en ? Math.round((Number(en[1]) / 5) * 1.5 * 100) / 100 : Number(fr![1]!.replace(",", "."));
    const declencheur = /ends its turn within|termine son tour/i.test(a.text) ? "fin_de_tour_au_contact" : "degats";
    return { nom: a.name, declencheur, cote, usage: abilityName(a.name) !== a.name.trim() ? abilityKey(a.name) : null };
  }
  return null;
}

/**
 * Le Nuage d'encre part-il au début du passage des PNJ, juste après le tour du personnage ? Sous l'eau seulement ;
 * blessée depuis son dernier tour (`degats`), ou le personnage à son contact (`fin_de_tour_au_contact`).
 */
export function nuageDEncreDeclenche(p: ProfilDeNuageDEncre, s: { sousLEau: boolean; blessee: boolean; pjAuContact: boolean }): boolean {
  if (!s.sousLEau) return false;
  return p.declencheur === "degats" ? s.blessee : s.pjAuContact;
}

/** La zone d'encre, figée : un Cube à Visibilité nulle centré sur l'objet posé là où était la pieuvre. */
export function zoneDEncre(cote: number): ZoneFigee {
  return { area: { shape: "cube", size: cote, origin: "point" }, anchor: "spell_object", affects: "all", scene: { obscured: "heavy" } };
}

/** La durée du nuage : 1 minute, 10 rounds. */
export const ROUNDS_DU_NUAGE_D_ENCRE = 10;

// ---------------------------------------------------------------------------
// V4-184 : ce que la multiattaque fait en plus de ses attaques (« and uses Dreadful Glare »)
// ---------------------------------------------------------------------------

/**
 * Les actions qu'une multiattaque « utilise » en plus de ses attaques (« The mummy makes two Rotting Fist attacks
 * and uses Dreadful Glare »), parmi les noms des actions de la fiche (sans leur mention d'usage). Une alternative
 * (« or uses ») n'en est pas une : la créature choisit, le moteur ne la joue pas ici.
 */
export function actionsUtiliseesParLaMultiattaque(texte: string, noms: readonly string[]): string[] {
  const out: string[] = [];
  for (const m of texte.matchAll(/\band (?:it )?uses ([^.;]+)/gi)) {
    // V4-184 : « uses either Consume Memories or Dominate Mind if available » : chacune des deux.
    for (const morceau of m[1]!.trim().replace(/^either\s+/i, "").split(/\s+or\s+/i)) {
      // V4-184 : « uses Bite » cite « Bite (Bat or Vampire Form Only) ».
      const nom = noms.find((n) => morceau.toLowerCase().startsWith(nomSansForme(abilityName(n)).toLowerCase()));
      if (nom && !out.includes(nom)) out.push(nom);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// V4-184 : l'immunité de 24 heures après une sauvegarde réussie
// ---------------------------------------------------------------------------

const PREFIXE_IMMUNITE = "immunise:";

/**
 * La marque de qui a réussi sa sauvegarde contre une capacité de cette créature (« immune to this mummy's Dreadful
 * Glare for 24 hours ») : sur sa ligne de combat, elle dure le combat (24 heures le dépassent toujours).
 */
export function marqueDImmunite(cle: string, sourceId: string): string {
  return `${PREFIXE_IMMUNITE}${cle}:${sourceId}`;
}

export function estImmunise(conditions: readonly string[], cle: string, sourceId: string): boolean {
  return conditions.includes(marqueDImmunite(cle, sourceId));
}

/**
 * V4-184 — une capacité à sauvegarde « jusqu'au prochain tour » que le tour solo joue : bornée (recharge, par jour,
 * choisie comme action), en action bonus (Gémissement), ou utilisée par sa multiattaque (Regard effroyable).
 */
export function capaciteJusquAuProchainTourJouee(a: ActionDeFiche, fiches: readonly ActionDeFiche[]): boolean {
  if (npcSaveActionFromText(a, { repetee: true, tours: true })?.jusquAuProchainTour !== true) return false;
  if (a.play?.cost === "bonus" || abilityName(a.name) !== a.name.trim()) return true;
  const multi = fiches.find((f) => /^(multiattack|attaques multiples)\b/i.test(f.name.trim()));
  return multi !== undefined && actionsUtiliseesParLaMultiattaque(multi.text, fiches.map((f) => f.name)).includes(a.name);
}

// ---------------------------------------------------------------------------
// V4-184 : Regard troublant (diable des chaînes), Ramener (ettercap, enlaceur)
// ---------------------------------------------------------------------------

const CARACS_EN: Readonly<Record<string, Ability>> = { strength: "str", dexterity: "dex", constitution: "con", intelligence: "int", wisdom: "wis", charisma: "cha" };
const REGARD_EN =
  /Trigger: A creature the \w+ can see starts its turn within (\d+) feet of the \w+ and can see the \w+\.\s*Response\W+(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) Saving Throw: DC (\d+), the triggering creature\.\s*Failure: The target has the (\w+) condition until the end of its turn\.(\s*Success: The target is immune)?/i;

/** Le regard qui répond au début du tour d'une créature proche (« Unnerving Gaze ») : sa portée et sa sauvegarde. */
export interface ProfilDeRegard {
  nom: string;
  metres: number;
  sauvegarde: NpcSaveAction;
}

/**
 * Sa réaction Regard troublant ; `null` : aucune. L'état tient jusqu'à la fin du tour de la cible : en solo, il est
 * posé juste avant le tour du personnage et tombe avec la fin du round, comme un état « jusqu'à son prochain tour ».
 */
export function regardDeDebutDeTourDe(reactions: readonly ActionDeFiche[]): ProfilDeRegard | null {
  for (const a of reactions) {
    const m = REGARD_EN.exec(a.text);
    if (!m) continue;
    return {
      nom: a.name,
      metres: Math.round((Number(m[1]) / 5) * 1.5 * 100) / 100,
      sauvegarde: {
        name: a.name,
        ability: CARACS_EN[m[2]!.toLowerCase()]!,
        dc: Number(m[3]),
        zone: null,
        failDamage: null,
        failCondition: m[4]!.toLowerCase(),
        halfOnSuccess: false,
        jusquAuProchainTour: true,
        ...(m[5] ? { immunite: true as const } : {}),
      },
    };
  }
  return null;
}

/** Ramener (ettercap, enlaceur) : qui elle tire (prise par elle, ou entravée par sa toile), de combien, d'où. */
export interface ProfilDeRamener {
  nom: string;
  /** Les mètres tirés en ligne droite vers elle. */
  metres: number;
  /** L'état qui la lie à sa proie : `grappled` (ses tentacules), `restrained` (sa toile). */
  etat: "grappled" | "restrained";
  /** Une seule créature (l'ettercap) ou toutes (l'enlaceur). */
  toutes: boolean;
  /** La portée où la proie doit être, en mètres ; `null` : celles qu'elle tient. */
  portee: number | null;
  /** En action bonus (ettercap) ou dans sa multiattaque (enlaceur). */
  cout: "bonus" | "multiattaque";
}

const RAMENER_UNE = /pulls one creature within (\d+) feet of itself that is Restrained by its [\w ]+? up to (\d+) feet straight toward itself/i;
const RAMENER_TOUTES = /pulls each creature Grappled by it up to (\d+) feet straight toward it/i;

export function ramenerDe(actions: readonly ActionDeFiche[]): ProfilDeRamener | null {
  for (const a of actions) {
    const une = RAMENER_UNE.exec(a.text);
    if (une) return { nom: a.name, metres: pieds(Number(une[2])), etat: "restrained", toutes: false, portee: pieds(Number(une[1])), cout: a.play?.cost === "bonus" ? "bonus" : "multiattaque" };
    const toutes = RAMENER_TOUTES.exec(a.text);
    if (toutes) return { nom: a.name, metres: pieds(Number(toutes[1])), etat: "grappled", toutes: true, portee: null, cout: a.play?.cost === "bonus" ? "bonus" : "multiattaque" };
  }
  return null;
}

/** Des pieds aux mètres du plan (5 pieds = 1,5 m). */
function pieds(n: number): number {
  return Math.round((n / 5) * 1.5 * 100) / 100;
}

// ---------------------------------------------------------------------------
// V4-184 : Cri de guerre (géant du givre)
// ---------------------------------------------------------------------------

/** Le Cri de guerre : des PV temporaires et l'avantage aux attaques jusqu'au début de son prochain tour, sur lui ou un allié. */
export interface ProfilDeCriDeGuerre {
  nom: string;
  /** La clé de son usage (recharge) ; `null` : sans borne. */
  usage: string | null;
  pvTemporaires: { count: number; faces: number; bonus: number };
}

const CRI_EN = /The \w+ or one creature of its choice that can see or hear it gains \d+ \((\d+)d(\d+)(?:\s*\+\s*(\d+))?\) Temporary Hit Points and has Advantage on attack rolls until the start of the \w+'s next turn/i;

export function criDeGuerreDe(actions: readonly ActionDeFiche[]): ProfilDeCriDeGuerre | null {
  for (const a of actions) {
    const m = CRI_EN.exec(a.text);
    if (m) return { nom: a.name, usage: abilityName(a.name) !== a.name.trim() ? abilityKey(a.name) : null, pvTemporaires: { count: Number(m[1]), faces: Number(m[2]), bonus: m[3] ? Number(m[3]) : 0 } };
  }
  return null;
}

const PREFIXE_CRI = "cri_de_guerre:";

/** La marque de l'avantage qu'un Cri de guerre donne, au nom de qui a crié : elle tombe au début de son prochain tour. */
export function marqueDeCriDeGuerre(crieurId: string): string {
  return `${PREFIXE_CRI}${crieurId}`;
}

/** Un Cri de guerre lui donne-t-il l'avantage à ses attaques ? */
export function avantageDuCri(conditions: readonly string[]): boolean {
  return conditions.some((c) => c.startsWith(PREFIXE_CRI));
}

/**
 * À qui crier : lui-même s'il n'a pas de PV temporaires, sinon l'allié debout au contact d'un ennemi (`auContact`)
 * qui n'en a pas, le plus de PV d'abord. `null` : personne.
 */
export function cibleDuCri<T extends { id: string; pv: number; pvTemporaires: number; auContact: boolean }>(lui: T, allies: readonly T[]): T | null {
  if (lui.pvTemporaires <= 0) return lui;
  return [...allies].filter((a) => a.pv > 0 && a.pvTemporaires <= 0 && a.auContact).sort((a, b) => b.pv - a.pv)[0] ?? null;
}

// ---------------------------------------------------------------------------
// La Poursuite (nalfeshnie)
// ---------------------------------------------------------------------------

export interface ProfilDePoursuite {
  nom: string;
  /** La distance du déclencheur : la créature finit son mouvement à `portee` m au plus de lui (120 pieds). */
  portee: number;
  /** La portée de son Téléport (120 pieds), à défaut celle du déclencheur. */
  saut: number;
  /** Il arrive à `pres` m au plus de la créature qui a bougé (10 pieds). */
  pres: number;
}

const POURSUITE_EN = /ends its move within (\d+) feet of the [\w' -]+?\.\s*Response:\s*The [\w' -]+? uses (\w+), but its destination space must be within (\d+) feet of the triggering creature/i;

/**
 * V4-184 — la Poursuite du nalfeshnie (réaction) : une créature qu'il voit
 * finit son mouvement à 36 m de lui ; il se téléporte à 3 m d'elle. La portée
 * du saut vient de l'action nommée (« Teleport … up to 120 feet »). `null` : aucune.
 */
export function poursuiteDe(reactions: readonly ActionDeFiche[], actions: readonly ActionDeFiche[]): ProfilDePoursuite | null {
  for (const r of reactions) {
    const m = POURSUITE_EN.exec(r.text.replace(/\s+/g, " "));
    if (!m) continue;
    const portee = pieds(Number(m[1]));
    const nommee = actions.find((a) => abilityName(a.name).toLowerCase() === m[2]!.toLowerCase());
    const saut = nommee ? /\bup to (\d+) feet/i.exec(nommee.text) : null;
    return { nom: r.name, portee, saut: saut ? pieds(Number(saut[1])) : portee, pres: pieds(Number(m[3])) };
  }
  return null;
}

/**
 * Le nalfeshnie poursuit-il ? Il voit la créature, elle a fini son pas à sa
 * portée, et il n'est pas déjà à `pres` d'elle (il ne gaspille pas sa
 * réaction). Le point d'arrivée, une place libre qu'il voit, est choisi par
 * l'appelant (`arriveeDansLaPiece`) puis vérifié ici. PUR.
 */
export function poursuiteDeclenchee(p: ProfilDePoursuite, s: { distance: number; voit: boolean; reactionLibre: boolean }): boolean {
  return s.reactionLibre && s.voit && s.distance <= p.portee + 0.01 && s.distance > p.pres + 0.01;
}

// ---------------------------------------------------------------------------
// Dévier le projectile (géant de pierre)
// ---------------------------------------------------------------------------

export interface ProfilDeDeviation {
  nom: string;
  /** La clé de sa recharge (« Recharge 5-6 »), ou `null` : sans borne. */
  usage: string | null;
  /** Les types de dégâts qu'il dévie, en anglais minuscule (`bludgeoning`, `piercing`, `slashing`). */
  types: string[];
  /** De combien il réduit les dégâts (1d10 + 6). */
  reduction: NpcDamage;
  /** Réduits à 0, il renvoie la force du coup : une sauvegarde contre une créature qu'il voit à `metres`. */
  renvoi: { ability: Ability; dd: number; metres: number; degats: NpcDamage } | null;
}

const DE = (s: string): { count: number; faces: number; bonus: number } | null => {
  const m = /^(\d+)d(\d+)(?:\s*([+-])\s*(\d+))?$/.exec(s.trim());
  return m ? { count: Number(m[1]), faces: Number(m[2]), bonus: m[3] ? (m[3] === "-" ? -1 : 1) * Number(m[4]) : 0 } : null;
};
const DEVIER_EN = /is hit by a ranged attack roll and takes ([\w, ]+?) damage from it\.\s*Response:\s*The [\w' -]+? reduces the damage it takes from the attack by \d+ \(([^)]+)\)/i;
const RENVOI_EN = /reduced to 0, [^.]*redirect[^.]*\.\s*(\w+) Saving Throw: DC (\d+), one creature the [\w' -]+? can see within (\d+) feet\.\s*Failure: \d+ \(([^)]+)\) (\w+) damage/i;

/** V4-184 — Dévier le projectile (réaction du géant de pierre). `null` : aucune. */
export function deviationDe(reactions: readonly ActionDeFiche[]): ProfilDeDeviation | null {
  for (const r of reactions) {
    const t = r.text.replace(/\s+/g, " ");
    const m = DEVIER_EN.exec(t);
    const reduction = m ? DE(m[2]!) : null;
    if (!m || !reduction) continue;
    const types = m[1]!.split(/,\s*|\s+or\s+|\s+and\s+/i).map((x) => x.trim().toLowerCase().replace(/^(?:or|and)\s+/, "")).filter((x) => x !== "");
    const r2 = RENVOI_EN.exec(t);
    const renvoiDe = r2 ? DE(r2[4]!) : null;
    const ability = r2 ? CARACS[r2[1]!.toLowerCase()] : undefined;
    return {
      nom: r.name,
      usage: abilityName(r.name) !== r.name.trim() ? abilityKey(r.name) : null,
      types,
      reduction: { ...reduction, type: "" },
      renvoi: r2 && renvoiDe && ability ? { ability, dd: Number(r2[2]), metres: pieds(Number(r2[3])), degats: { ...renvoiDe, type: r2[5]!.toLowerCase() } } : null,
    };
  }
  return null;
}

/** Dévie-t-il ce coup ? Une attaque à distance qui touche, dans un des types qu'il dévie. */
export function deviationDeclenchee(p: ProfilDeDeviation, coup: { aDistance: boolean; type: string | null; degats: number }): boolean {
  return coup.aDistance && coup.degats > 0 && coup.type !== null && p.types.includes(coup.type.toLowerCase());
}

// ---------------------------------------------------------------------------
// Le Souffle répulsif (dragons de bronze)
// ---------------------------------------------------------------------------

export interface SouffleRepulsif {
  /** La sauvegarde, sa zone, l'état d'un échec (À terre) et la poussée en mètres. */
  cap: NpcSaveAction & { pousse: number };
  /** Il remplace une attaque de la multiattaque (« It can replace one attack with a use of Repulsion Breath ») ; sinon c'est son action. */
  dansLaMultiattaque: boolean;
}

/**
 * V4-184 — une action à sauvegarde qui repousse (Souffle répulsif des dragons de bronze), sans borne d'usage :
 * dans la multiattaque si elle la cite pour remplacer une attaque, sinon en action entière (dragonnet). `null` : aucune.
 */
export function souffleRepulsifDe(actions: readonly ActionDeFiche[]): SouffleRepulsif | null {
  const multi = actions.find((a) => /^multiattack\b/i.test(a.name.trim()));
  for (const a of actions) {
    if (abilityName(a.name) !== a.name.trim()) continue;
    const cap = npcSaveActionFromText(a, { poussee: true });
    if (!cap?.pousse) continue;
    const nom = a.name.trim().toLowerCase();
    const dansLaMultiattaque = multi !== undefined && /replace (?:one|an) attack with a use of/i.test(multi.text) && multi.text.toLowerCase().includes(nom);
    return { cap: { ...cap, pousse: cap.pousse }, dansLaMultiattaque };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Les souffles en deux temps (Sommeil, Paralysie des dragons métalliques)
// ---------------------------------------------------------------------------

const DEUX_TEMPS_EN =
  /^(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) Saving Throw: DC (\d+), each creature in a (\d+)-foot Cone\.\s*(?:First )?Failure: The target has the (\w+) condition until the end of its next turn,? (?:at which point|when) it repeats the save\.\s*Second Failure: The target has the (\w+) condition([\s\S]*)$/i;

/**
 * V4-184 — un souffle dont l'état s'aggrave à la seconde sauvegarde ratée : Souffle de sommeil (Neutralisé, puis
 * Inconscient 1 minute, réveillé par des dégâts), Souffle paralysant (Neutralisé, puis Paralysé, sauvegarde refaite à
 * chaque fin de tour, 1 minute au plus). Dans la multiattaque s'il remplace une attaque, sinon en action entière.
 */
export function souffleEnDeuxTempsDe(actions: readonly ActionDeFiche[]): { cap: NpcSaveAction; dansLaMultiattaque: boolean } | null {
  const multi = actions.find((a) => /^multiattack\b/i.test(a.name.trim()));
  for (const a of actions) {
    if (abilityName(a.name) !== a.name.trim()) continue;
    const m = DEUX_TEMPS_EN.exec(a.text.replace(/\s+/g, " ").trim());
    if (!m) continue;
    const reste = m[6]!;
    const ability = CARACS[m[1]!.toLowerCase()];
    if (!ability) continue;
    const cap: NpcSaveAction = {
      name: a.name,
      ability,
      dc: Number(m[2]),
      zone: { shape: "cone", size: pieds(Number(m[3])), origin: "self" },
      failDamage: null,
      failCondition: m[4]!.toLowerCase(),
      halfOnSuccess: false,
      repetee: true,
      aggrave: {
        conditions: [m[5]!.toLowerCase()],
        repeat: /repeats the save at the end of each of its turns/i.test(reste),
        rounds: /1 minute/i.test(reste) ? 10 : null,
        endsOnDamage: /ends for the target if it takes damage/i.test(reste),
      },
    };
    const nom = a.name.trim().toLowerCase();
    const dansLaMultiattaque = multi !== undefined && /replace (?:one|an) attack with a use of/i.test(multi.text) && multi.text.toLowerCase().includes(nom);
    return { cap, dansLaMultiattaque };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Les souffles qui gênent (Lenteur des dragons de cuivre, Affaiblissement des dragons d'or)
// ---------------------------------------------------------------------------

/** Ce qu'un souffle pose sur qui le rate : une marque (lue par le choix des cibles), des modificateurs, des restrictions, sa durée. */
export interface EffetDeSouffle {
  marque: string;
  modifiers: Modifier[];
  restrictions: ActionRestriction[];
  /** Jusqu'à la fin du prochain tour de la cible (« This effect lasts until the end of its next turn »). */
  finDeSonProchainTour: boolean;
  /** Sauvegarde refaite à la fin de chacun de ses tours ; `rounds` : réussie d'office au bout de ce nombre de rounds. */
  repete: boolean;
  rounds: number | null;
}

/** La marque du Souffle de lenteur, posée sur la ligne de qui l'a raté. */
export const MARQUE_DE_LENTEUR = "ralenti_par_souffle";

/**
 * Ralenti par un Souffle de lenteur : ni réaction, Vitesse divisée par deux, action ou action bonus. Le personnage le lit
 * par les briques de l'effet (sa fiche, son compte de tour) ; un PNJ, qui n'a pas de fiche de personnage, par la marque.
 */
export function estRalentiParSouffle(etats: readonly string[]): boolean {
  return etats.includes(MARQUE_DE_LENTEUR);
}

/** La marque du Souffle affaiblissant. */
export const MARQUE_D_AFFAIBLISSEMENT = "affaibli_par_souffle";

/**
 * V4-184 — affaibli par un Souffle affaiblissant, lu par la marque sur la ligne d'un PNJ : le désavantage à ses tests de
 * Force (sauvegardes, attaques au corps à corps) et le malus à ses dégâts, celui du souffle qui l'a posé (`malus`).
 */
export function affaiblissementDuSouffle(etats: readonly string[], malus: number): { desavantageEnForce: true; malusAuxDegats: number } | null {
  return etats.includes(MARQUE_D_AFFAIBLISSEMENT) ? { desavantageEnForce: true, malusAuxDegats: malus } : null;
}

/**
 * V4-184 — un test ou une sauvegarde de Force d'un PNJ affaibli (sa marque) prend le désavantage : combiné à l'issue que
 * ses états donnaient déjà (avantage et désavantage s'annulent ; l'échec d'office reste). Sans la marque, ou hors de la Force,
 * l'issue ne change pas.
 */
export function issueEnForceAffaiblie<T extends "fail" | "advantage" | "disadvantage" | "normal" | null | undefined>(issue: T, ability: string, etats: readonly unknown[] | null | undefined): T | "disadvantage" | "normal" {
  if (ability !== "str" || !(etats ?? []).includes(MARQUE_D_AFFAIBLISSEMENT) || issue === "fail") return issue;
  if (issue === "advantage") return "normal";
  return "disadvantage";
}

const LENTEUR = /can't take Reactions; its Speed is halved; and it can take either an action or a Bonus Action on its turn, not both\. This effect lasts until the end of its next turn/i;
const AFFAIBLISSEMENT = /has Disadvantage on Strength-based D20 Tests and subtracts (\d+) \(\d+d\d+\) from its damage rolls\. It repeats the save at the end of each of its turns, ending the effect on itself on a success\. After 1 minute, it succeeds automatically/i;
const TETE_DE_SOUFFLE = /^(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) Saving Throw: DC (\d+), each creature (?:that isn't currently affected by this breath )?in a (\d+)-foot Cone\. Failure:/i;

/** L'effet d'un souffle qui gêne, lu dans son texte ; `null` : ce n'en est pas un. */
export function effetDeSouffleDuTexte(texte: string): EffetDeSouffle | null {
  const t = texte.replace(/\s+/g, " ");
  if (LENTEUR.test(t)) {
    return { marque: MARQUE_DE_LENTEUR, modifiers: [{ target: "speed_halved", op: "set", value: 1 }], restrictions: ["no_reaction", "one_thing_per_turn"], finDeSonProchainTour: true, repete: false, rounds: null };
  }
  const a = AFFAIBLISSEMENT.exec(t);
  if (a) {
    // « subtracts 2 (1d4) » : la valeur fixe que la fiche donne, faute de dé négatif dans les modificateurs.
    return {
      marque: MARQUE_D_AFFAIBLISSEMENT,
      modifiers: [
        { target: "save.str", op: "disadvantage" },
        { target: "check.str", op: "disadvantage" },
        // Les attaques d'arme basées sur la Force (la fiche lit `attack.weapon.<car>`, comme la Témérité).
        { target: "attack.weapon.str", op: "disadvantage" },
        { target: "damage", op: "add", value: -Number(a[1]) },
      ],
      restrictions: [],
      finDeSonProchainTour: false,
      repete: true,
      rounds: 10,
    };
  }
  return null;
}

/**
 * V4-184 — Souffle de lenteur (cuivre) et Souffle affaiblissant (or) : la sauvegarde, son cône, et l'effet posé sur qui
 * la rate (sa marque sert d'état, pour ne pas reprendre qui l'a déjà). Dans la multiattaque s'il remplace une attaque.
 */
export function souffleQuiGeneDe(actions: readonly ActionDeFiche[]): { cap: NpcSaveAction; dansLaMultiattaque: boolean; effet: EffetDeSouffle } | null {
  const multi = actions.find((a) => /^multiattack\b/i.test(a.name.trim()));
  for (const a of actions) {
    if (abilityName(a.name) !== a.name.trim()) continue;
    const t = a.text.replace(/\s+/g, " ").trim();
    const tete = TETE_DE_SOUFFLE.exec(t);
    const effet = tete ? effetDeSouffleDuTexte(t) : null;
    const ability = tete ? CARACS[tete[1]!.toLowerCase()] : undefined;
    if (!tete || !effet || !ability) continue;
    const cap: NpcSaveAction = {
      name: a.name,
      ability,
      dc: Number(tete[2]),
      zone: { shape: "cone", size: pieds(Number(tete[3])), origin: "self" },
      failDamage: null,
      failCondition: effet.marque,
      halfOnSuccess: false,
    };
    const nom = a.name.trim().toLowerCase();
    const dansLaMultiattaque = multi !== undefined && /replace (?:one|an) attack with a use of/i.test(multi.text) && multi.text.toLowerCase().includes(nom);
    return { cap, dansLaMultiattaque, effet };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Les Antennes de l'oxydeur et la Protection du gardien protecteur (V4-184)
// ---------------------------------------------------------------------------

/** V4-184 — Antennes (oxydeur) : la sauvegarde du porteur de l'objet, et combien de fois la multiattaque les utilise. */
export interface ProfilDAntennes {
  nom: string;
  ability: Ability;
  dd: number;
  /** « uses Antennae twice » : 2 ; sans multiattaque qui les cite, 0 (seulement en réaction). */
  parLaMultiattaque: number;
}

const FOIS: Record<string, number> = { once: 1, twice: 2, "three times": 3 };

/**
 * « The rust monster targets one nonmagical metal object--armor or a weapon--worn or carried by a creature within 5 feet
 * of itself. Dexterity Saving Throw: DC 11, the creature with the object. Failure: The object takes a -1 penalty … »
 */
export function antennesDe(actions: readonly ActionDeFiche[]): ProfilDAntennes | null {
  for (const a of actions) {
    const t = a.text.replace(/\s+/g, " ");
    if (!/targets one nonmagical metal object/i.test(t) || !/takes a -1 penalty/i.test(t)) continue;
    const sauvegarde = /(Strength|Dexterity|Constitution) Saving Throw: DC (\d+)/i.exec(t);
    const ability = sauvegarde ? CARACS[sauvegarde[1]!.toLowerCase()] : undefined;
    if (!sauvegarde || !ability) continue;
    const nom = a.name.trim();
    const multi = actions.find((x) => /^multiattack/i.test(x.name.trim()))?.text ?? "";
    const fois = new RegExp(`uses ${nom.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?: (once|twice|three times))?`, "i").exec(multi);
    return { nom, ability, dd: Number(sauvegarde[2]), parLaMultiattaque: fois ? (FOIS[(fois[1] ?? "once").toLowerCase()] ?? 1) : 0 };
  }
  return null;
}

/** « Reflexive Antennae. Trigger: An attack roll hits the rust monster. Response: The rust monster uses Antennae. » */
export function antennesReflexesDe(reactions: readonly ActionDeFiche[], actions: readonly ActionDeFiche[]): { nom: string; antennes: ProfilDAntennes } | null {
  const antennes = antennesDe(actions);
  if (!antennes) return null;
  for (const r of reactions) {
    const m = /An attack roll hits the [\w' -]+?\.\s*Response:\s*The [\w' -]+? uses ([\w' -]+?)\./i.exec(r.text.replace(/\s+/g, " "));
    if (m && m[1]!.trim().toLowerCase() === antennes.nom.toLowerCase()) return { nom: r.name.trim(), antennes };
  }
  return null;
}

/** Un objet de métal non magique du porteur, que les Antennes peuvent viser. */
export interface ObjetRongeable {
  id: string;
  label: string;
  genre: "armure" | "arme";
  /** L'armure : sa CA de base (elle est détruite quand la pénalité la ramène à 10). */
  base?: number;
  /** La pénalité déjà prise (0 : intact). */
  corrosion: number;
}

/**
 * Ce que visent les Antennes : l'arme qui vient de frapper l'oxydeur (sa réaction), sinon l'armure portée, sinon une
 * arme tenue (choix d'auteur : ce qui protège le plus d'abord, puis ce qui le blesse).
 */
export function objetVisParLesAntennes(objets: readonly ObjetRongeable[], prefere?: string | null): ObjetRongeable | null {
  return objets.find((o) => o.id === prefere) ?? objets.find((o) => o.genre === "armure") ?? objets.find((o) => o.genre === "arme") ?? null;
}

/** −1 de plus ; l'armure est détruite quand sa CA tombe à 10, l'arme quand la pénalité atteint −5. */
export function corrosionApres(o: Pick<ObjetRongeable, "genre" | "base" | "corrosion">): { corrosion: number; detruit: boolean } {
  const corrosion = o.corrosion + 1;
  return { corrosion, detruit: o.genre === "armure" ? (o.base ?? 10) - corrosion <= 10 : corrosion >= 5 };
}

/** V4-184 — Protection (gardien protecteur) : le bonus à la CA du porteur de l'amulette, à quelle distance du gardien. */
export interface ProfilDeProtection {
  nom: string;
  bonus: number;
  metres: number;
}

/**
 * « Trigger: An attack roll hits the wearer of the guardian's amulet while the wearer is within 5 feet of the guardian.
 * Response: The wearer gains a +5 bonus to AC, including against the triggering attack and possibly causing it to miss,
 * until the start of the guardian's next turn. »
 */
export function protectionDe(reactions: readonly ActionDeFiche[]): ProfilDeProtection | null {
  for (const r of reactions) {
    const t = r.text.replace(/\s+/g, " ");
    const m = /hits the wearer of the [\w' -]+?amulet while the wearer is within (\d+) feet of the [\w' -]+?\.\s*Response:\s*The wearer gains a \+(\d+) bonus to AC/i.exec(t);
    if (m) return { nom: r.name.trim(), bonus: Number(m[2]), metres: pieds(Number(m[1])) };
  }
  return null;
}

/** Le gardien est lié à une amulette (trait « Bound ») : sa Protection et la part des dégâts suivent son porteur. */
const PREFIXE_AMULETTE = "amulette:";
/** La marque du porteur de l'amulette du gardien `gardienId` (ligne du combat). */
export function marqueDAmulette(gardienId: string): string {
  return `${PREFIXE_AMULETTE}${gardienId}`;
}
/** Les gardiens (lignes) dont cette créature porte l'amulette. */
export function amulettesPortees(conditions: readonly unknown[]): string[] {
  return conditions.flatMap((c) => (typeof c === "string" && c.startsWith(PREFIXE_AMULETTE) ? [c.slice(PREFIXE_AMULETTE.length)] : []));
}

/**
 * Qui porte l'amulette, à l'entrée en combat : l'allié que le wiki dit la posséder (lien « possède » vers le gardien),
 * sinon l'allié du plus haut indice de dangerosité qui n'est pas une créature artificielle (choix d'auteur : le maître
 * est d'ordinaire le plus fort de la troupe). `null` : seul, il n'a pas de porteur.
 */
export function porteurDeLAmulette<T extends { id: string; possedeLeGardien: boolean; fp: number; artificiel: boolean }>(allies: readonly T[]): T | null {
  const lie = allies.find((a) => a.possedeLeGardien);
  if (lie) return lie;
  return [...allies].filter((a) => !a.artificiel).sort((a, b) => b.fp - a.fp)[0] ?? null;
}

const PREFIXE_PROTEGE = "protege_par:";
/** La marque de la Protection, sur le porteur : jusqu'au début du prochain tour du gardien. */
export function marqueDeProtection(gardienId: string, bonus: number): string {
  return `${PREFIXE_PROTEGE}${gardienId}:${bonus}`;
}
/** La Protection qui tient encore sur cette créature (le plus fort bonus), ou `null`. */
export function protectionTenue(conditions: readonly unknown[]): { gardienId: string; bonus: number } | null {
  let mieux: { gardienId: string; bonus: number } | null = null;
  for (const c of conditions) {
    if (typeof c !== "string" || !c.startsWith(PREFIXE_PROTEGE)) continue;
    const [gardienId, bonus] = c.slice(PREFIXE_PROTEGE.length).split(":");
    const b = Number(bonus);
    if (gardienId && Number.isFinite(b) && (!mieux || b > mieux.bonus)) mieux = { gardienId, bonus: b };
  }
  return mieux;
}
/** Les marques de Protection posées par ce gardien, qui tombent au début de son tour. */
export function protectionsDuGardien(conditions: readonly unknown[], gardienId: string): string[] {
  return conditions.filter((c): c is string => typeof c === "string" && c.startsWith(`${PREFIXE_PROTEGE}${gardienId}:`));
}

// ---------------------------------------------------------------------------
// Le Piqué du rukh et le Saut éthéré de l'araignée de phase (V4-184)
// ---------------------------------------------------------------------------

/** V4-184 — Piqué (rukh) : en action bonus, il s'élève avec la proie qu'il empoigne et la lâche. */
export interface ProfilDePique {
  nom: string;
  /** La clé de sa recharge (« Recharge 5-6 »), ou `null` sans borne. */
  usage: string | null;
  /** La moitié de sa Vitesse de vol, en mètres : la hauteur d'où la proie tombe (choix d'auteur : il monte droit). */
  metres: number;
}

/** « If the roc has a creature Grappled, the roc flies up to half its Fly Speed without provoking Opportunity Attacks and drops that creature. » */
export function piqueDe(actions: readonly ActionDeFiche[], vol: number | null): ProfilDePique | null {
  if (!vol || vol <= 0) return null;
  for (const a of actions) {
    if (!/has a creature Grappled, the [\w' -]+? flies up to half its Fly Speed[^.]*drops that creature/i.test(a.text.replace(/\s+/g, " "))) continue;
    return { nom: a.name, usage: abilityName(a.name) !== a.name.trim() ? abilityKey(a.name) : null, metres: Math.round((vol / 2) * 10) / 10 };
  }
  return null;
}

/** V4-184 — la marque d'une créature passée sur le plan éthéré (Saut éthéré) : ni elle ni ceux du plan matériel ne s'atteignent. */
export const MARQUE_ETHEREE = "sur_le_plan_ethere";

/**
 * V4-247 (Châtiment du ban) — la marque d'une créature bannie dans un demi-plan : personne ne l'atteint, et elle
 * n'atteint personne, tant que l'effet qui la pose dure (seule, chacune dans le sien).
 */
export const MARQUE_DEMI_PLAN = "dans_un_demi_plan";

/** « The spider teleports from the Material Plane to the Ethereal Plane or vice versa. » Une action bonus. */
export function sautEthereDe(actions: readonly ActionDeFiche[]): { nom: string } | null {
  for (const a of actions) {
    if (/teleports from the Material Plane to the Ethereal Plane or vice versa/i.test(a.text)) return { nom: a.name };
  }
  return null;
}

/**
 * Ce que fait l'araignée de son action bonus (choix d'auteur, une tactique fixe) : au début de son tour, sur le plan
 * éthéré, elle revient (« revenir ») pour mordre ; après ses morsures, son action bonus encore libre, elle y repart
 * (« partir ») pour échapper aux coups. `null` : rien.
 */
export function sautEthere(moment: "debut" | "apres", p: { etheree: boolean; bonusLibre: boolean; ennemiDebout: boolean }): "revenir" | "partir" | null {
  if (!p.bonusLibre) return null;
  if (moment === "debut") return p.etheree && p.ennemiDebout ? "revenir" : null;
  return !p.etheree && p.ennemiDebout ? "partir" : null;
}

// ---------------------------------------------------------------------------
// Le feu follet et l'horriflamme (V4-184)
// ---------------------------------------------------------------------------

/** V4-184 — Consumer la vie (feu follet, action bonus) : une créature vivante à 0 PV à son contact. */
export interface ProfilDeConsumerLaVie {
  nom: string;
  ability: Ability;
  dd: number;
  metres: number;
  /** Les PV qu'il regagne (« 10 (3d6) »). */
  soin: { count: number; faces: number; bonus: number };
}

/** « Constitution Saving Throw: DC 10, one living creature the wisp can see within 5 feet that has 0 Hit Points. Failure: The target dies, and the wisp regains 10 (3d6) Hit Points. » */
export function consumerLaVieDe(actions: readonly ActionDeFiche[]): ProfilDeConsumerLaVie | null {
  for (const a of actions) {
    const t = a.text.replace(/\s+/g, " ");
    const m = /(Strength|Dexterity|Constitution|Wisdom) Saving Throw: DC (\d+), one living creature [^.]*?within (\d+) feet that has 0 Hit Points\. Failure: The target dies, and the [\w' -]+? regains \d+ \((\d+)d(\d+)(?:\s*\+\s*(\d+))?\) Hit Points/i.exec(t);
    const ability = m ? CARACS[m[1]!.toLowerCase()] : undefined;
    if (!m || !ability) continue;
    return { nom: a.name, ability, dd: Number(m[2]), metres: pieds(Number(m[3])), soin: { count: Number(m[4]), faces: Number(m[5]), bonus: Number(m[6] ?? 0) } };
  }
  return null;
}

/** V4-184 — la marque de Disparition (feu follet) : Invisible jusqu'à son prochain jet d'attaque ou Consumer la vie. */
export const MARQUE_DE_DISPARITION = "disparu";

/** « The wisp and its light have the Invisible condition until the wisp's Concentration ends on this effect, which ends early immediately after the wisp makes an attack roll or uses Consume Life. » */
export function disparitionDe(actions: readonly ActionDeFiche[]): { nom: string } | null {
  for (const a of actions) {
    if (/have the Invisible condition until the [\w' -]+?Concentration ends[^.]*ends early immediately after the [\w' -]+? makes an attack roll/i.test(a.text.replace(/\s+/g, " "))) return { nom: a.name };
  }
  return null;
}

/** V4-184 — la Foulée éthérée (horriflamme, une action) : « teleport to the Ethereal Plane from the Material Plane or vice versa ». Sa fuite. */
export function fouleeEthereeDe(actions: readonly ActionDeFiche[]): { nom: string } | null {
  for (const a of actions) {
    if (/teleport to the Ethereal Plane from the Material Plane or vice versa/i.test(a.text)) return { nom: a.name };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Le Cri du criard et la Marche des arbres de la dryade (V4-184)
// ---------------------------------------------------------------------------

/** V4-184 — le Cri (criard, réaction) : quand une créature s'approche à 9 m, il hurle, audible à 90 m, une minute. */
export interface ProfilDeCri {
  nom: string;
  /** La distance qui le déclenche, en mètres. */
  metres: number;
  /** Jusqu'où il s'entend, en mètres. */
  portee: number;
}

/** « Trigger: A creature or a source of Bright Light moves within 30 feet of the shrieker. Response: The shrieker emits a shriek audible within 300 feet of itself for 1 minute or until the shrieker dies. » */
export function criDe(reactions: readonly ActionDeFiche[]): ProfilDeCri | null {
  for (const r of reactions) {
    const m = /moves within (\d+) feet of the [\w' -]+?\.\s*Response:\s*The [\w' -]+? emits a shriek audible within (\d+) feet/i.exec(r.text.replace(/\s+/g, " "));
    if (m) return { nom: r.name.trim(), metres: pieds(Number(m[1])), portee: pieds(Number(m[2])) };
  }
  return null;
}

/** Une minute : 10 rounds. La marque du cri, datée du round où il a commencé. */
const PREFIXE_CRI_DU_CRIARD = "hurle:";
export function marqueDeCri(round: number): string {
  return `${PREFIXE_CRI_DU_CRIARD}${round}`;
}
/** Hurle-t-il encore à ce round (moins d'une minute depuis son cri) ? */
export function hurleEncore(conditions: readonly unknown[], round: number): boolean {
  return conditions.some((c) => typeof c === "string" && c.startsWith(PREFIXE_CRI_DU_CRIARD) && round - Number(c.slice(PREFIXE_CRI_DU_CRIARD.length)) < 10);
}
/** Ses marques de cri d'avant (à retirer quand il hurle de nouveau). */
export function marquesDeCri(conditions: readonly unknown[]): string[] {
  return conditions.filter((c): c is string => typeof c === "string" && c.startsWith(PREFIXE_CRI_DU_CRIARD));
}

/** V4-184 — la Marche des arbres (dryade, action bonus) : d'un grand arbre à un autre, à 18 m au plus. */
export interface ProfilDeMarcheDesArbres {
  nom: string;
  /** À combien d'un arbre il faut se tenir, et à combien du second on arrive (« within 5 feet »). */
  contact: number;
  /** La distance entre les deux arbres (« within 60 feet of the previous tree »). */
  entreArbres: number;
}

/** « If within 5 feet of a Large or bigger tree, the dryad teleports to an unoccupied space within 5 feet of a second Large or bigger tree that is within 60 feet of the previous tree. » */
export function marcheDesArbresDe(actions: readonly ActionDeFiche[]): ProfilDeMarcheDesArbres | null {
  for (const a of actions) {
    const m = /If within (\d+) feet of a \w+ or bigger tree, the [\w' -]+? teleports to an unoccupied space within \d+ feet of a second \w+ or bigger tree that is within (\d+) feet/i.exec(a.text.replace(/\s+/g, " "));
    if (m) return { nom: a.name, contact: pieds(Number(m[1])), entreArbres: pieds(Number(m[2])) };
  }
  return null;
}

/** Un meuble du plan, son coin nord-ouest et sa taille (mètres). */
interface Rect {
  id: string;
  landmark: string;
  x: number;
  y: number;
  w: number;
  d: number;
  broken?: boolean;
}
const distanceAuRect = (p: { x: number; y: number }, r: Rect) => {
  const dx = Math.max(r.x - p.x, 0, p.x - (r.x + r.w));
  const dy = Math.max(r.y - p.y, 0, p.y - (r.y + r.d));
  return Math.hypot(dx, dy);
};
const centre = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y + r.d / 2 });
/** Les arbres du plan (« un arbre ») ; choix d'auteur : tout arbre posé compte pour un grand arbre. */
export function arbresDuPlan<T extends Rect>(meubles: readonly T[]): T[] {
  return meubles.filter((f) => !f.broken && /\b(arbres?|tree)\b/i.test(f.landmark));
}

/** V4-184 — les miroirs posés sur le plan (Regard pétrifiant : la créature qui s'y voit fait aussi la sauvegarde) ; un miroir brisé ne compte pas. */
export function miroirsDuPlan<T extends Rect>(meubles: readonly T[]): T[] {
  return meubles.filter((f) => !f.broken && /\b(miroirs?|mirrors?)\b/i.test(f.landmark));
}

/**
 * La place d'arrivée de la Marche des arbres, pour s'approcher de sa cible : depuis un arbre à son contact, une place
 * libre au contact d'un autre arbre à portée, la plus proche de la cible. `null` : pas d'arbre au départ, ou aucune
 * place qui la rapproche d'au moins 1,5 m.
 */
export function marcheVersLaCible<T extends Rect>(
  p: ProfilDeMarcheDesArbres,
  arbres: readonly T[],
  ici: { x: number; y: number },
  cible: { x: number; y: number },
  placesLibres: readonly { x: number; y: number }[],
): { point: { x: number; y: number }; depart: T; arrivee: T } | null {
  const proche = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
  const departs = arbres.filter((a) => distanceAuRect(ici, a) <= p.contact + 0.01);
  let mieux: { point: { x: number; y: number }; depart: T; arrivee: T; d: number } | null = null;
  for (const depart of departs) {
    for (const arrivee of arbres) {
      if (arrivee.id === depart.id || proche(centre(depart), centre(arrivee)) > p.entreArbres + 0.01) continue;
      for (const point of placesLibres) {
        if (distanceAuRect(point, arrivee) > p.contact + 0.01) continue;
        const d = proche(point, cible);
        if (!mieux || d < mieux.d) mieux = { point, depart, arrivee, d };
      }
    }
  }
  if (!mieux || mieux.d > proche(ici, cible) - 1.5) return null;
  return { point: mieux.point, depart: mieux.depart, arrivee: mieux.arrivee };
}

// ---------------------------------------------------------------------------
// Le relevé de couverture
// ---------------------------------------------------------------------------

/** Une action que ce module joue (engloutir, se fractionner, Moulinet, Détourner l'attaque) : le relevé ne la compte plus « décrite ». */
export function actionADeclencheur(a: ActionDeFiche): boolean {
  return (
    engloutissementDe([a]) !== null ||
    divisionDe([a]) !== null ||
    moulinetDe([a]) !== null ||
    detournementDe([a]) !== null ||
    nuageDEncreDe([a]) !== null ||
    regardDeDebutDeTourDe([a]) !== null ||
    ramenerDe([a]) !== null ||
    criDeGuerreDe([a]) !== null ||
    poursuiteDe([a], []) !== null ||
    deviationDe([a]) !== null ||
    souffleRepulsifDe([a]) !== null ||
    souffleEnDeuxTempsDe([a]) !== null ||
    souffleQuiGeneDe([a]) !== null ||
    antennesDe([a]) !== null ||
    /An attack roll hits the [\w' -]+?\.\s*Response:\s*The [\w' -]+? uses Antennae\./i.test(a.text.replace(/\s+/g, " ")) ||
    protectionDe([a]) !== null ||
    piqueDe([a], 1) !== null ||
    sautEthereDe([a]) !== null ||
    consumerLaVieDe([a]) !== null ||
    disparitionDe([a]) !== null ||
    fouleeEthereeDe([a]) !== null ||
    criDe([a]) !== null ||
    marcheDesArbresDe([a]) !== null ||
    petrificationALaTouche(a) !== null ||
    chantEnvoutantDe([a]) !== null ||
    auraDeTenebresDe([a]) !== null ||
    vueDuCoeurDe([a]) !== null ||
    animationDesArbresDe([a]) !== null ||
    cauchemarDe([a]) !== null ||
    elanDIngeniositeDe([a]) !== null ||
    destructionDeMetalDe([a]) !== null ||
    dominationDeLEspritDe([a]) !== null ||
    metamorphoseDe([a]) !== null ||
    // V4-184 : la forme hybride des lycanthropes, prise en solo au premier tour.
    lycanthropieDe([a]) !== null ||
    // V4-184 : l'hydre mord autant de fois qu'elle a de têtes (`tetesMultiples.ts`).
    morsuresParTete(a.text) !== null ||
    // V4-184 : la Création de spectre de l'âme-en-peine (`creationDeSpectre.ts`).
    leveeDe([a]) !== null ||
    // V4-184 : la multiattaque d'un esprit convoqué, comptée par son profil en formules (`multiattack_count`, V4-117).
    /makes a number of [\w' -]+? attacks equal to half (?:the|this) spell's level/i.test(a.text) ||
    hantiseDe([a]) !== null ||
    // V4-184 : le Regard fiélon et le Contact guérisseur de la monture d'outre-monde (Appel de destrier), joués en solo.
    actionBonusDeMonture({ name: a.name, description: a.text }, { "slot.level": 2 }, 10)?.action != null ||
    /damage of the type chosen for the Draconic Origin trait/i.test(a.text) ||
    /emits a magical roar\. Whenever it roars, the roar has a different effect/i.test(a.text) ||
    /^(First|Second|Third) Roar$/i.test(a.name.trim()) ||
    // V4-184 : l'action d'une multiattaque qui ne vise que la proie empoignée (Tentacules paralysants du chtuul).
    npcSaveActionFromText(a, { repetee: true })?.surSaProie === true ||
    // V4-176 : l'état à sauvegarde refaite d'une capacité bornée (Effroi 1/jour, Visage troublant Recharge 6), que le tour solo choisit.
    (abilityName(a.name) !== a.name.trim() && npcSaveActionFromText(a, { repetee: true })?.repetee === true)
  );
}

// ---------------------------------------------------------------------------
// Le Chant envoûtant (harpie)
// ---------------------------------------------------------------------------

/** V4-184 : la marque de qui est envoûté par le chant de la harpie `id` (tenue par l'effet de concentration, tombe avec lui). */
export const MARQUE_D_ATTIRANCE = "attire_par:";
export const marqueDAttirance = (id: string): string => `${MARQUE_D_ATTIRANCE}${id}`;
/** Les créatures qu'attire le chant de `id`, d'après leurs états. */
export const estAttirePar = (etats: readonly string[], id: string): boolean => etats.includes(marqueDAttirance(id));

export interface ProfilDeChant {
  /** La sauvegarde, sa zone (émanation), l'état et l'état lié, l'immunité d'une réussite, la concentration. */
  cap: NpcSaveAction;
  /** Les types de créatures prises (« each Humanoid and Giant »), en minuscules. */
  types: string[];
}

const CHANT_EN =
  /^The [\w' -]+? sings a magical melody, which lasts until the [\w' -]+?'s Concentration ends on it\. (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) Saving Throw: DC (\d+), each ([A-Za-z ,]+?) in a (\d+)-foot Emanation originating from the [\w' -]+? when the song starts\. Failure: The target has the (\w+) condition until the song ends and repeats the save at the end of each of its turns\. While \w+, the target has the (\w+) condition[\s\S]*?moves on its turn toward the [\w' -]+?[\s\S]*?Success: The target is immune to this [\w' -]+?'s [\w' ]+? for 24 hours\.?$/i;

/**
 * V4-184 — le Chant envoûtant de la harpie : une sauvegarde de Sagesse pour chaque Humanoïde et Géant dans une
 * émanation de 90 m ; ratée, Charmé (et Neutralisé) tant que dure sa concentration, sauvegarde refaite à la fin de
 * chacun de ses tours ; l'envoûté marche vers elle à son tour ; réussie, l'immunité pour 24 heures. `null` : pas de chant.
 */
export function chantEnvoutantDe(actions: readonly ActionDeFiche[]): ProfilDeChant | null {
  for (const a of actions) {
    const m = CHANT_EN.exec(a.text.replace(/\s+/g, " ").trim());
    if (!m) continue;
    const ability = CARACS[m[1]!.toLowerCase()];
    if (!ability) continue;
    return {
      cap: {
        name: a.name,
        ability,
        dc: Number(m[2]),
        zone: { shape: "emanation", size: pieds(Number(m[4])), origin: "self" },
        failDamage: null,
        failCondition: m[5]!.toLowerCase(),
        halfOnSuccess: false,
        repetee: true,
        etatsLies: [m[6]!.toLowerCase()],
        immunite: true,
        concentration: true,
      },
      types: m[3]!.split(/,|\band\b/).map((t) => t.trim().toLowerCase()).filter((t) => t.length > 0),
    };
  }
  return null;
}

// ---------------------------------------------------------------------------
// L'Aura de ténèbres (mante obscure) et les Rugissements (sphinx valeureux)
// ---------------------------------------------------------------------------

export interface ProfilDAuraDeTenebres {
  nom: string;
  /** Le rayon de l'émanation, en mètres. */
  metres: number;
  /** Sa durée au plus, en rounds (« up to 10 minutes »). */
  rounds: number;
}

const AURA_DE_TENEBRES_EN =
  /^Magical Darkness fills a (\d+)-foot Emanation originating from the [\w' -]+?\. This effect lasts while the [\w' -]+? maintains Concentration on it, up to (\d+) minutes?\./i;

/** V4-184 — l'Aura de ténèbres de la mante obscure : des Ténèbres magiques autour d'elle, tenues par sa concentration. */
export function auraDeTenebresDe(actions: readonly ActionDeFiche[]): ProfilDAuraDeTenebres | null {
  for (const a of actions) {
    const m = AURA_DE_TENEBRES_EN.exec(a.text.replace(/\s+/g, " ").trim());
    if (m) return { nom: a.name, metres: pieds(Number(m[1])), rounds: Number(m[2]) * 10 };
  }
  return null;
}

/**
 * V4-184 — la zone figée de l'aura : une émanation qui suit son porteur, des Ténèbres magiques (la vision dans le noir
 * n'y voit rien, aucune lumière ne l'éclaire), sans coup.
 */
export function zoneDAuraDeTenebres(p: ProfilDAuraDeTenebres): ZoneFigee {
  return { area: { shape: "emanation", size: p.metres, origin: "self" }, anchor: "bearer", affects: "all", self: true, aura: true, scene: { darkness: "magical" } };
}

export interface ProfilDeRugissements {
  /** La clé d'usage de « Roar (3/Day) » : ses usages dépensés disent quel rugissement vient. */
  cle: string;
  nom: string;
  /** Les rugissements, dans l'ordre (premier, deuxième, troisième). */
  rugissements: NpcSaveAction[];
}

const ORDRE_DES_RUGISSEMENTS = ["first", "second", "third"] as const;

/**
 * V4-184 — les Rugissements du sphinx valeureux : chaque usage de « Roar (3/Day) » joue le rugissement suivant
 * (« First Roar », « Second Roar », « Third Roar »). L'état « for 1 minute » du premier tient 10 rounds sans
 * sauvegarde refaite. `null` : pas de rugissements, ou l'un d'eux illisible.
 */
export function rugissementsDe(actions: readonly ActionDeFiche[]): ProfilDeRugissements | null {
  const tete = actions.find((a) => /emits a magical roar\. Whenever it roars, the roar has a different effect/i.test(a.text));
  if (!tete) return null;
  const rugissements: NpcSaveAction[] = [];
  for (const rang of ORDRE_DES_RUGISSEMENTS) {
    const a = actions.find((x) => x.name.trim().toLowerCase() === `${rang} roar`);
    const lue = a ? npcSaveActionFromText(a, { repetee: true }) : null;
    if (!a || !lue) return null;
    rugissements.push(!lue.repetee && /condition for 1 minute\.?$/i.test(a.text.trim()) ? { ...lue, rounds: 10 } : lue);
  }
  return { cle: abilityKey(tete.name), nom: abilityName(tete.name), rugissements };
}

// ---------------------------------------------------------------------------
// L'Origine draconique (demi-dragon) et la Vue du cœur (esprit follet)
// ---------------------------------------------------------------------------

const TYPES_DRACONIQUES: Readonly<Record<string, string>> = { acid: "acid", acide: "acid", cold: "cold", froid: "cold", fire: "fire", feu: "fire", lightning: "lightning", foudre: "lightning", poison: "poison" };
const PHRASE_D_ORIGINE = /damage of the type chosen for the Draconic Origin trait/i;

/**
 * V4-184 — le type de dégâts de l'Origine draconique du demi-dragon (« GM's choice ») : celui de ses résistances que la
 * fiche du wiki nomme (acide, froid, feu, foudre, poison) ; à défaut, le feu (choix d'auteur). `null` : pas d'origine.
 */
export function typeDOrigineDraconique(fiche: { traits: readonly { name: string; text: string }[]; defenses?: { damage_resistances?: readonly string[] | undefined } | undefined }): string | null {
  if (!fiche.traits.some((t) => /^Draconic Origin\b|^Origine draconique\b/i.test(t.name.trim()))) return null;
  const nommes = (fiche.defenses?.damage_resistances ?? []).flatMap((r) => r.toLowerCase().split(/[^a-zà-ÿ]+/)).flatMap((m) => (TYPES_DRACONIQUES[m] ? [TYPES_DRACONIQUES[m]] : []));
  const uniques = [...new Set(nommes)];
  return uniques.length === 1 ? uniques[0]! : "fire";
}

/** V4-184 — les actions où « damage of the type chosen for the Draconic Origin trait » devient « Fire damage » (lu par les attaques et les sauvegardes). */
export function avecOrigineDraconique<T extends { text: string }>(actions: readonly T[], type: string): T[] {
  const mot = type.charAt(0).toUpperCase() + type.slice(1);
  return actions.map((a) => (PHRASE_D_ORIGINE.test(a.text) ? { ...a, text: a.text.replace(new RegExp(PHRASE_D_ORIGINE.source, "gi"), `${mot} damage`) } : a));
}

export interface ProfilDeVueDuCoeur {
  nom: string;
  ability: Ability;
  dc: number;
  /** Les types qui ratent d'office (« Celestials, Fiends, and Undead automatically fail the save »), en minuscules, au singulier. */
  ratentDOffice: string[];
}

const VUE_DU_COEUR_EN =
  /^(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) Saving Throw: DC (\d+), one creature within 5 feet the [\w' -]+? can see \(([A-Za-z, ]+?) automatically fail the save\)\. Failure: The [\w' -]+? knows the target's emotions and alignment\.?$/i;

/** V4-184 — la Vue du cœur de l'esprit follet : une sauvegarde au contact ; ratée, il connaît les émotions et l'alignement de la cible. */
export function vueDuCoeurDe(actions: readonly ActionDeFiche[]): ProfilDeVueDuCoeur | null {
  for (const a of actions) {
    const m = VUE_DU_COEUR_EN.exec(a.text.replace(/\s+/g, " ").trim());
    const ability = m ? CARACS[m[1]!.toLowerCase()] : undefined;
    if (!m || !ability) continue;
    const ratentDOffice = m[3]!.split(/,|\band\b/).map((t) => t.trim().toLowerCase().replace(/s$/, "")).filter((t) => t.length > 0);
    return { nom: a.name, ability, dc: Number(m[2]), ratentDOffice };
  }
  return null;
}

/** V4-184 : la marque posée sur qui l'esprit follet `id` a lu (il ne relit pas le même cœur). */
export const marqueDeCoeurLu = (id: string): string => `coeur_lu:${id}`;

// ---------------------------------------------------------------------------
// L'Animation des arbres (sylvanien)
// ---------------------------------------------------------------------------

export interface ProfilDAnimationDesArbres {
  nom: string;
  /** Combien d'arbres au plus. */
  nombre: number;
  /** La portée, en mètres, des arbres qu'il voit. */
  portee: number;
}

const ANIMATION_DES_ARBRES_EN =
  /^The [\w' -]+? magically animates up to (one|two|three|\d+) trees? it can see within (\d+) feet of itself\. Each tree uses the [\w' -]+? stat block/i;
const NOMBRES_EN: Readonly<Record<string, number>> = { one: 1, two: 2, three: 3 };

/** V4-184 — l'Animation des arbres du sylvanien : jusqu'à deux arbres à 18 m, qui prennent sa fiche et jouent juste après lui. */
export function animationDesArbresDe(actions: readonly ActionDeFiche[]): ProfilDAnimationDesArbres | null {
  for (const a of actions) {
    const m = ANIMATION_DES_ARBRES_EN.exec(a.text.replace(/\s+/g, " ").trim());
    if (m) return { nom: a.name, nombre: NOMBRES_EN[m[1]!.toLowerCase()] ?? Number(m[1]), portee: pieds(Number(m[2])) };
  }
  return null;
}

/** V4-184 : la marque d'un arbre que le sylvanien `id` a animé (il n'anime pas d'arbres à son tour). */
export const MARQUE_D_ARBRE_ANIME = "arbre_anime:";
export const marqueDArbreAnime = (id: string): string => `${MARQUE_D_ARBRE_ANIME}${id}`;
export const estUnArbreAnime = (etats: readonly string[]): boolean => etats.some((c) => c.startsWith(MARQUE_D_ARBRE_ANIME));

/**
 * V4-184 — les arbres que le sylvanien anime : ceux du plan (`arbresDuPlan`) à sa portée, les plus proches de ses
 * ennemis d'abord, au plus `nombre`.
 */
export function arbresAAnimer<T extends Rect>(p: ProfilDAnimationDesArbres, arbres: readonly T[], ici: { x: number; y: number }, ennemis: readonly { x: number; y: number }[]): T[] {
  const aPortee = arbres.filter((a) => distanceAuRect(ici, a) <= p.portee + 0.01);
  const pres = (a: T) => (ennemis.length === 0 ? 0 : Math.min(...ennemis.map((e) => distanceAuRect(e, a))));
  return [...aPortee].sort((a, b) => pres(a) - pres(b)).slice(0, p.nombre);
}

// ---------------------------------------------------------------------------
// Le Cauchemar (incube)
// ---------------------------------------------------------------------------

export interface ProfilDeCauchemar {
  nom: string;
  ability: Ability;
  dc: number;
  /** La portée, en mètres (« within 60 feet »). */
  portee: number;
  /** À ce nombre de points de vie ou moins, la cible qui rate s'endort ; au-delà, elle subit les dégâts. */
  seuil: number;
  /** La durée du sommeil, en rounds (1 heure). */
  rounds: number;
  des: { count: number; faces: number; bonus: number };
  type: string;
}

const CAUCHEMAR_EN =
  /^(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) Saving Throw: DC (\d+), one creature the [\w' -]+? can see within (\d+) feet\. Failure: If the target has (\d+) Hit Points or fewer, it has the Unconscious condition for 1 hour, until it takes damage, or until a creature within 5 feet of it takes an action to wake it\. Otherwise, the target takes \d+ \((\d+)d(\d+)(?: ?\+ ?(\d+))?\) (\w+) damage\.?$/i;

/**
 * V4-184 — le Cauchemar de l'incube (action bonus, Recharge 6) : une sauvegarde à 18 m ; ratée, la cible à 20 PV ou
 * moins s'endort une heure (Inconscient, réveillée par des dégâts ou par une action d'une créature à son contact),
 * une autre subit 4d8 dégâts psychiques.
 */
export function cauchemarDe(actions: readonly ActionDeFiche[]): ProfilDeCauchemar | null {
  for (const a of actions) {
    const m = CAUCHEMAR_EN.exec(a.text.replace(/\s+/g, " ").trim());
    const ability = m ? CARACS[m[1]!.toLowerCase()] : undefined;
    if (!m || !ability) continue;
    return {
      nom: a.name,
      ability,
      dc: Number(m[2]),
      portee: pieds(Number(m[3])),
      seuil: Number(m[4]),
      rounds: 600,
      des: { count: Number(m[5]), faces: Number(m[6]), bonus: m[7] ? Number(m[7]) : 0 },
      type: m[8]!.toLowerCase(),
    };
  }
  return null;
}

/** V4-184 : ce que fait le Cauchemar raté à une cible qui a tant de points de vie : l'endormir, ou la blesser. */
export function issueDuCauchemar(p: Pick<ProfilDeCauchemar, "seuil">, pvDeLaCible: number): "endort" | "blesse" {
  return pvDeLaCible <= p.seuil ? "endort" : "blesse";
}

// ---------------------------------------------------------------------------
// L'Élan d'ingéniosité (sphinx merveilleux)
// ---------------------------------------------------------------------------

export interface ProfilDElanDIngeniosite {
  nom: string;
  /** La clé de son usage (2/jour). */
  cle: string;
  /** Ce qu'il ajoute au jet. */
  bonus: number;
  /** La portée, en mètres, autour de lui (« within 30 feet »). */
  portee: number;
}

const ELAN_EN = /^Trigger: The [\w' -]+? or another creature within (\d+) feet makes an ability check or a saving throw\. Response: The [\w' -]+? adds (\d+) to the roll\.?$/i;

/** V4-184 — l'Élan d'ingéniosité du sphinx merveilleux (réaction, 2/jour) : +2 au test ou à la sauvegarde d'une créature à 9 m, ou au sien. */
export function elanDIngeniositeDe(reactions: readonly ActionDeFiche[]): ProfilDElanDIngeniosite | null {
  for (const a of reactions) {
    const m = ELAN_EN.exec(a.text.replace(/\s+/g, " ").trim());
    if (m) return { nom: a.name, cle: abilityKey(a.name), bonus: Number(m[2]), portee: pieds(Number(m[1])) };
  }
  return null;
}

/**
 * V4-184 : le sphinx ajoute son élan seulement quand il change l'issue (choix d'auteur : sa réaction et un usage sur
 * deux par jour ne se gaspillent pas sur un jet déjà réussi). Vrai si le jet raté de `total` contre `dc` passe avec lui.
 */
export function elanSauveLeJet(total: number, dc: number, bonus: number): boolean {
  return total < dc && total + bonus >= dc;
}

// ---------------------------------------------------------------------------
// La Destruction de métal (oxydeur)
// ---------------------------------------------------------------------------

export interface ProfilDeDestructionDeMetal {
  nom: string;
  /** La portée de sa touche, en mètres. */
  portee: number;
}

const DESTRUCTION_DE_METAL_EN = /^The [\w' -]+? touches a nonmagical metal object within (\d+) feet of itself that isn't being worn or carried\. The touch destroys a 1-foot Cube of the object\.?$/i;

/** V4-184 — la Destruction de métal de l'oxydeur : sa touche ronge un cube de 30 cm d'un objet de métal ni porté ni tenu. */
export function destructionDeMetalDe(actions: readonly ActionDeFiche[]): ProfilDeDestructionDeMetal | null {
  for (const a of actions) {
    const m = DESTRUCTION_DE_METAL_EN.exec(a.text.replace(/\s+/g, " ").trim());
    if (m) return { nom: a.name, portee: pieds(Number(m[1])) };
  }
  return null;
}

/**
 * V4-184 — les meubles de métal du plan (une grille, une herse, des barreaux, une cage, une enclume, une chaîne, ce qui
 * est « en fer » ou « de métal ») ; un meuble déjà brisé ne compte plus. Choix d'auteur : le nom du meuble le dit.
 */
export function metauxDuPlan<T extends Rect>(meubles: readonly T[]): T[] {
  return meubles.filter(
    (f) =>
      !f.broken &&
      (/\b(grilles?|herses?|portcullis|grates?|barreaux|cages?|enclumes?|anvils?|cha[iî]nes?|chains?|ferronneries?|m[ée]talliques?|metal|iron)\b/i.test(f.landmark) ||
        /\b(?:en|de) (?:fer|m[ée]tal|acier|bronze|cuivre|fonte)\b/i.test(f.landmark)),
  );
}

/**
 * V4-184 — le meuble de métal que l'oxydeur ronge : à portée de sa touche, et plus près de l'ennemi que lui (il lui
 * barre le chemin : une grille, une herse) ; le plus près de l'ennemi d'abord. `null` : rien à ronger.
 */
export function metalARonger<T extends Rect>(p: ProfilDeDestructionDeMetal, meubles: readonly T[], ici: { x: number; y: number }, ennemi: { x: number; y: number }): T | null {
  const loin = Math.hypot(ici.x - ennemi.x, ici.y - ennemi.y);
  const proches = metauxDuPlan(meubles).filter((f) => distanceAuRect(ici, f) <= p.portee + 0.01 && distanceAuRect(ennemi, f) < loin);
  return [...proches].sort((a, b) => distanceAuRect(ennemi, a) - distanceAuRect(ennemi, b))[0] ?? null;
}

// ---------------------------------------------------------------------------
// La Domination de l'esprit (aboleth)
// ---------------------------------------------------------------------------

export interface ProfilDeDomination {
  nom: string;
  ability: Ability;
  dc: number;
  /** La portée, en mètres (« within 30 feet »). */
  portee: number;
}

const DOMINATION_EN =
  /^(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) Saving Throw: DC (\d+), one creature the [\w' -]+? can see within (\d+) feet\. Failure: The target has the Charmed condition until the [\w' -]+? dies or is on a different plane of existence from the target\. While Charmed, the target acts as an ally to the [\w' -]+? and is under its control\b.*\brepeats the save whenever it takes damage\b/i;

/**
 * V4-184 — la Domination de l'esprit de l'aboleth (2/jour, citée par sa multiattaque) : une sauvegarde à 9 m ;
 * ratée, la cible est Charmée et se bat pour son camp tant qu'il vit ; elle refait la sauvegarde à chaque dégât subi.
 */
export function dominationDeLEspritDe(actions: readonly ActionDeFiche[]): ProfilDeDomination | null {
  for (const a of actions) {
    const m = DOMINATION_EN.exec(a.text.replace(/\s+/g, " ").trim());
    const ability = m ? CARACS[m[1]!.toLowerCase()] : undefined;
    if (m && ability) return { nom: a.name, ability, dc: Number(m[2]), portee: pieds(Number(m[3])) };
  }
  return null;
}

/**
 * V4-184 — l'effet de la Domination : Charmé, l'ordre « Sers » (le porteur se bat pour le camp de sa source,
 * `conduite.ts`), la sauvegarde refaite à chaque dégât subi, et la fin quand la source meurt (`dies`). Sans durée :
 * « until the aboleth dies ».
 */
export function effetDeDomination(p: ProfilDeDomination, x: { cle: string; porteur: string; source: string; round: number | null }): ActiveDurableEffect {
  return {
    instanceId: `domination:${x.cle}:${x.porteur}`,
    effectId: x.cle,
    activationId: `domination:${x.cle}`,
    label: abilityName(p.nom),
    bearer: x.porteur,
    source: x.source,
    conditions: ["charmed"],
    modifiers: [],
    concentration: false,
    endsOn: [{ event: "dies", subject: "source" }],
    remainingRounds: null,
    untilTurnEnd: null,
    untilRest: false,
    tokenGrants: null,
    tokenUsesLeft: 0,
    startedRound: x.round,
    repeatSave: { ability: p.ability, dc: p.dc, on: "damage_taken" },
    conduct: { order: "serve" },
  };
}

/** V4-184 : les effets dont la source est tombée et qui finissent à sa mort (« until the aboleth dies »). */
export function finissentALaMortDe(effets: readonly Pick<ActiveDurableEffect, "source" | "endsOn">[], sourcesTombees: ReadonlySet<string>): string[] {
  return [...new Set(effets.filter((e) => sourcesTombees.has(e.source) && e.endsOn.some((f) => f.event === "dies" && f.subject === "source")).map((e) => e.source))];
}

// ---------------------------------------------------------------------------
// La Métamorphose des fiélons et la Hantise cauchemardesque de la guenaude nocturne (V4-184)
// ---------------------------------------------------------------------------

/** Une forme d'une Métamorphose : son nom anglais et ses vitesses (« 20 ft., Fly 60 ft. »). */
export interface FormeDeMetamorphose {
  nom: string;
  speed: string;
  /** V4-184 : la taille de la forme, quand la fiche la dit (« a Tiny bat » du vampire). */
  taille?: Taille;
}

/** V4-184 — la Métamorphose (diablotin, quasit, succube, guenaude nocturne) : ses formes animales, ou une forme humanoïde. */
export interface ProfilDeMetamorphose {
  nom: string;
  /** Les formes animales nommées, avec leurs vitesses (diablotin, quasit). */
  formes: FormeDeMetamorphose[];
  /** Elle peut prendre une forme humanoïde (succube, guenaude nocturne). */
  humanoide: boolean;
  /** Sa Vitesse de vol n'existe que dans sa vraie forme (succube). */
  volEnVraieFormeSeulement: boolean;
}

// V4-184 : « a Tiny bat (Speed 5 ft., Fly Speed 30 ft.) or a Medium cloud of mist (Speed 5 ft., Fly Speed 20 ft. [hover]) » (vampire).
const FORME_EN = /an? (?:(Tiny|Small|Medium|Large|Huge) )?(?:cloud of )?([a-z]+) \(((?:Speed )?\d+ ft\.(?:, (?:Fly|Climb|Swim|Burrow)(?: Speed)? \d+ ft\.(?: \[hover\])?)*)\)/gi;

/**
 * « The imp shape-shifts to resemble a rat (Speed 20 ft.), a raven (20 ft., Fly 60 ft.), or a spider (20 ft., Climb 20 ft.),
 * or it returns to its true form » ; « The succubus shape-shifts into a Medium or Small Humanoid, or it returns to its true form ».
 */
export function metamorphoseDe(actions: readonly ActionDeFiche[]): ProfilDeMetamorphose | null {
  for (const a of actions) {
    const t = a.text.replace(/\s+/g, " ").trim();
    if (!/shape-shifts (?:to resemble|into)/i.test(t) || !/returns to its (?:true|vampire) form/i.test(t)) continue;
    const formes = [...t.matchAll(FORME_EN)].map((m) => {
      const taille = m[1] ? tailleDe(m[1]) : null;
      const speed = m[3]!.replace(/^Speed /i, "").replace(/ Speed (\d)/g, " $1").replace(/ \[hover\]/gi, "");
      return { nom: m[2]!.toLowerCase(), speed, ...(taille ? { taille } : {}) };
    });
    const humanoide = /shape-shifts into an? (?:Small|Medium)(?: or (?:Small|Medium))? Humanoid/i.test(t);
    if (formes.length === 0 && !humanoide) continue;
    return { nom: a.name, formes, humanoide, volEnVraieFormeSeulement: /Fly Speed is available only in its true form/i.test(t) };
  }
  return null;
}

/** V4-184 : la marque de la forme que tient une créature métamorphosée (« forme:raven », « forme:humanoide »). */
export const PREFIXE_FORME = "forme:";

/** La forme tenue, lue dans ses marques ; `null` : sa vraie forme. */
export function formeTenue(etats: readonly string[]): string | null {
  const m = etats.find((e) => e.startsWith(PREFIXE_FORME));
  return m ? m.slice(PREFIXE_FORME.length) : null;
}

/**
 * V4-184 : les vitesses de la créature dans la forme qu'elle tient. Une forme animale remplace les siennes ; la forme
 * humanoïde de la succube perd le vol ; sinon (vraie forme, guenaude) celles de sa fiche.
 */
export function vitessesDeLaForme(p: ProfilDeMetamorphose | null, forme: string | null, speed: string): string {
  if (!p || !forme) return speed;
  const animale = p.formes.find((f) => f.nom === forme);
  if (animale) return animale.speed;
  if (forme === "humanoide" && p.volEnVraieFormeSeulement) return speed.replace(/,?\s*(?:Fly|vol)\s*\d+(?:[.,]\d+)?\s*(?:ft\.?|m|pi)/gi, "").trim();
  return speed;
}

const volDe = (speed: string): number => {
  const m = /(?:fly|vol)\s*(\d+)/i.exec(speed);
  return m ? Number(m[1]) : 0;
};

/**
 * V4-184 — la forme qui l'emporte le plus vite quand elle fuit : celle dont le vol passe celui qu'elle a déjà
 * (le corbeau du diablotin, la chauve-souris du quasit) ; la vraie forme de la succube déguisée, qui retrouve ses ailes.
 * `null` : aucune ne vole mieux.
 */
export function formeDEnvol(p: ProfilDeMetamorphose, forme: string | null, speedDeLaFiche: string): { forme: string | null; vol: number } | null {
  const actuel = volDe(vitessesDeLaForme(p, forme, speedDeLaFiche));
  const candidates = [...p.formes.map((f) => ({ forme: f.nom as string | null, vol: volDe(f.speed) })), { forme: null, vol: volDe(speedDeLaFiche) }];
  const meilleure = candidates.filter((c) => c.forme !== forme && c.vol > actuel).sort((a, b) => b.vol - a.vol)[0];
  return meilleure ? { forme: meilleure.forme, vol: pieds(meilleure.vol) } : null;
}

/** Les noms français des formes du SRD. */
export const FORMES_FR: Record<string, string> = {
  rat: "rat",
  raven: "corbeau",
  spider: "araignée",
  bat: "chauve-souris",
  centipede: "mille-pattes",
  toad: "crapaud",
  mist: "brume",
  humanoide: "humanoïde",
};

/** V4-184 — la Hantise cauchemardesque (guenaude nocturne, 1/jour, avec son sac à âmes) : Rêve, sa sauvegarde de Sagesse. */
export interface ProfilDeHantise {
  nom: string;
  /** Le DD des sorts de son Incantation (« spell save DC 14 ») ; `null` : la fiche ne le dit pas. */
  dc: number | null;
}

/**
 * « Nightmare Haunting (1/Day; Requires Soul Bag). While on the Ethereal Plane, the hag casts Dream, using the same
 * spellcasting ability as Spellcasting. » Le DD vient de son action Incantation.
 */
export function hantiseDe(actions: readonly ActionDeFiche[]): ProfilDeHantise | null {
  const hantise = actions.find((a) => /\bcasts Dream\b/i.test(a.text) && /Hit Point maximum decreases/i.test(a.text.replace(/\s+/g, " ")));
  if (!hantise) return null;
  const dd = actions.map((a) => /spell save DC (\d+)/i.exec(a.text)).find((m) => m !== null);
  return { nom: hantise.name, dc: dd ? Number(dd[1]) : null };
}

/** Les dés du Rêve terrifiant : 3d6 dégâts psychiques au réveil. */
export const DES_DU_REVE = { count: 3, faces: 6 } as const;

/**
 * V4-184 — l'issue de la Hantise : protégé (Protection contre le mal et le bien), le sort échoue ; sauvegarde réussie,
 * rien ; ratée, pas de bénéfice du repos et les dégâts au réveil, qui retirent autant à son maximum de PV.
 */
export function issueDeLaHantise(p: { protege: boolean; total: number; dc: number; degats: number }): { kind: "echoue" } | { kind: "resiste" } | { kind: "tourmente"; degats: number } {
  if (p.protege) return { kind: "echoue" };
  if (p.total >= p.dc) return { kind: "resiste" };
  return { kind: "tourmente", degats: p.degats };
}
