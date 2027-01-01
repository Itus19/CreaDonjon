import type { ReserveARepartir } from "@/lib/ui/activationApi";
import type { DeSaisiUi, SaisieDeLaTable } from "@/lib/ui/deDeLaTable";
import { DIE_TYPES, type DieType } from "@/src/core/dice/roll";
import { extractDiceGroups, parseRollDetail, type DiceGroup, type RollChip } from "@/src/core/dice/parseRollDetail";
import { advantagePairFromTrace, type AdvantagePair } from "@/src/core/dice/diceTool";
import { naturalD20FromTrace } from "@/src/core/dice/rollAttribution";
import type { AdvantageState } from "@/src/core/rules/action";
import type { CoverLevel } from "@/src/core/worldgen/spacePlan";
import type { AnnonceDeDeplacement } from "@/src/core/rules/annonceDeDeplacement";
import type { JetonPlan } from "@/lib/ui/planCombat";
import type { Ability, Skill } from "@/src/core/rules/sheet";

/**
 * Logique pure de l'outil de dés unique (V3.1-33) : l'état de la réserve, ce
 * que le préréglage verrouille, le nombre de carrés vides attendus, la
 * bande d'après-jet. Rien ici n'est aléatoire ni ne calcule un résultat : le
 * serveur lance (règle 8), l'écran ne fait que décrire le jet et lire la réponse.
 */

export type Reserve = Record<DieType, number>;

/** Plafond par type de dé : celui de la route (`lib/diceRolls/schemas.ts`). */
export const MAX_PAR_TYPE = 20;
export const MODIFICATEUR_MIN = -99;
export const MODIFICATEUR_MAX = 99;
export const DD_MIN = 1;
export const DD_MAX = 50;
/** Valeur de départ quand on touche ▲ ou ▼ sur un DD vide. */
export const DD_DEPART = 10;

export function reserveVide(): Reserve {
  return { d4: 0, d6: 0, d8: 0, d10: 0, d12: 0, d20: 0, d100: 0 };
}

/** « Jet libre » : un d20, sans modificateur. */
export function reserveLibre(): Reserve {
  return { ...reserveVide(), d20: 1 };
}

export function reserveDepuis(dice: Partial<Record<DieType, number>>): Reserve {
  const reserve = reserveVide();
  for (const type of DIE_TYPES) reserve[type] = Math.max(0, Math.min(MAX_PAR_TYPE, Math.trunc(dice[type] ?? 0)));
  return reserve;
}

/** Toucher un dé de la grille : +1, dans la limite de la route. */
export function ajouterDe(reserve: Reserve, type: DieType): Reserve {
  return { ...reserve, [type]: Math.min(MAX_PAR_TYPE, reserve[type] + 1) };
}

export function totalDes(reserve: Reserve): number {
  return DIE_TYPES.reduce((n, type) => n + reserve[type], 0);
}

/** L'avantage ne s'applique qu'à un jet qui contient exactement un d20 (sinon on ne saurait pas lequel doubler). */
export function avantagePossible(reserve: Reserve): boolean {
  return reserve.d20 === 1;
}

/** L'avantage choisi, ramené à « normal » quand la réserve ne le permet plus. */
export function avantageEffectif(reserve: Reserve, avantage: AdvantageState): AdvantageState {
  return avantagePossible(reserve) ? avantage : "normal";
}

/** Les faces de chaque carré attendu au prochain jet : un d20 avec avantage en occupe deux. */
export function facesAttendues(reserve: Reserve, avantage: AdvantageState): number[] {
  const faces: number[] = [];
  for (const type of DIE_TYPES) {
    const nombre = type === "d20" && avantageEffectif(reserve, avantage) !== "normal" ? 2 : reserve[type];
    for (let i = 0; i < nombre; i++) faces.push(Number(type.slice(1)));
  }
  return faces;
}

/** Nombre de carrés vides de la zone de résultat avant le lancer (deux pour un d20 avec avantage). */
export function carresAttendus(reserve: Reserve, avantage: AdvantageState): number {
  return facesAttendues(reserve, avantage).length;
}

/** Un carré vide attendu : un dé, ou la paire étiquetée d'un d20 avec avantage ou désavantage. */
export type Emplacement = { type: "de"; faces: number } | { type: "paire"; mode: "advantage" | "disadvantage" };

/** Les emplacements de la zone de résultat avant le lancer, dans l'ordre de la grille. */
export function emplacementsAttendus(reserve: Reserve, avantage: AdvantageState): Emplacement[] {
  const effectif = avantageEffectif(reserve, avantage);
  const emplacements: Emplacement[] = [];
  for (const type of DIE_TYPES) {
    if (type === "d20" && effectif !== "normal") {
      emplacements.push({ type: "paire", mode: effectif });
      continue;
    }
    for (let i = 0; i < reserve[type]; i++) emplacements.push({ type: "de", faces: Number(type.slice(1)) });
  }
  return emplacements;
}

export function peutLancer(reserve: Reserve): boolean {
  return totalDes(reserve) > 0;
}

/** Le titre de l'outil : le nom du bouton touché, ou « Jet libre ». */
export function titreOutil(libelle: string | null | undefined, libelleJetLibre: string): string {
  const propre = libelle?.trim();
  return propre ? propre : libelleJetLibre;
}

// ---- modificateur et DD ------------------------------------------------------

export function pasModificateur(modificateur: number, sens: 1 | -1): number {
  return Math.max(MODIFICATEUR_MIN, Math.min(MODIFICATEUR_MAX, modificateur + sens));
}

/** « +3 », « -1 », « 0 » : le signe explicite pour un modificateur positif. */
export function formaterModificateur(n: number): string {
  return n > 0 ? `+${n}` : String(n);
}

/** ▲ ou ▼ sur le DD : un DD vide part de 10 ; les bornes sont celles de la route. */
export function pasDd(dd: number | null, sens: 1 | -1): number {
  if (dd === null) return DD_DEPART;
  return Math.max(DD_MIN, Math.min(DD_MAX, dd + sens));
}

/** La saisie du DD : chiffres seulement, vide ou zéro = pas de DD, plafonné à 50. */
export function ddDepuisSaisie(saisie: string): number | null {
  const chiffres = saisie.replace(/[^0-9]/g, "").slice(0, 2);
  if (chiffres === "") return null;
  const valeur = Number(chiffres);
  if (valeur < DD_MIN) return null;
  return Math.min(DD_MAX, valeur);
}

// ---- préréglage --------------------------------------------------------------

/** Le test de la fiche que « Lancer » demande au serveur (la grille et le modificateur sont alors verrouillés). */
export type ActionFiche =
  | { kind: "ability"; entityId: string; ability: Ability }
  | { kind: "skill"; entityId: string; skill: Skill }
  | { kind: "save"; entityId: string; ability: Ability }
  /** V5-27 : une compétence d'un jeu de règles sans classes, par sa clé. */
  | { kind: "competence"; entityId: string; competence: string }
  | { kind: "initiative"; entityId: string };

/** Réponse du serveur à un jet (`RollOutcome`, checkRolls.ts) — la partie que l'écran lit. */
export interface SortieJet {
  who: string;
  what: string;
  chips: RollChip[];
  total: number;
  dc: number | null;
  verdict: "success" | "fail" | null;
  hidden: boolean;
  trace: { text: string; value: number }[];
  pair: AdvantagePair | null;
  naturalD20: number | null;
  dcPrivate: boolean;
  /** V3.1-38 (suite) : le geste qui suit ce jet (« Lancer les dégâts » après une touche), proposé dans la bande. */
  suite?: SuiteDeJet;
  /** V3.1-106 : aucun dé ni total à montrer (un refus du MJ, un sort sans dégâts) ; la zone garde « — » et le texte `what` parle seul. */
  sansTotal?: boolean;
  /** V3.1-112 : la sauvegarde demandée par ce jet ; l'outil affiche « En attente… », puis le verdict quand il revient. */
  sauvegardeId?: string;
  /** V3.1-163 (ADR 0075) : une fenêtre de réaction est ouverte sur ce jet ; ni verdict ni total tant qu'elle n'est pas reprise. */
  rollWindowId?: string;
  /** V4-147 : ce que le jet a fait bouger ; l'outil ouvre la fenêtre de déplacement (rien ne bouge d'office). */
  annonces?: AnnonceDeDeplacement[];
  /** V4-147 : le combat du jet ciblé, pour « Placer les jetons » (absent d'un jet de la fiche). */
  combatId?: string;
  /** V4-147 : l'entité qui se téléporte (sort lancé depuis la fiche), pour « Choisir sur le plan ». */
  entiteId?: string;
  /** V4-118 (H4, esquisse A) : la réserve de dégâts d'un sort de zone et le lanceur ; l'outil montre les pas « − / + » et « Infliger ». */
  reserve?: { reserve: ReserveARepartir; lanceurEntityId: string };
  /** V4-147 : lit les jetons du plan au toucher de « Choisir sur le plan » (une lecture, seulement sur ce geste). */
  chargerJetons?: () => Promise<JetonPlan[] | null>;
  /** V4-173 (esquisse 1A) : le nom de la créature Cachée que ce test de Perception a trouvée ; elle n'est plus Cachée. */
  revealed?: string;
  /** V4-173 (esquisse 2A) : des attaques proposées sous le résultat (Briseur de hordes), chacune ouvre l'outil sur une autre cible. */
  ouvertures?: OuvertureDeJet;
}

/** V4-173 — une rangée de pastilles sous un résultat : chacune ouvre l'outil avec son préréglage et sa cible. */
export interface OuvertureDeJet {
  titre: string;
  choix: { id: string; libelle: string; cibleId: string; preReglage: PreReglage }[];
}

/** Un geste proposé après un jet : son libellé, et le jet qu'il lance (même forme qu'un `lancer`). */
export interface SuiteDeJet {
  libelle: string;
  /**
   * V4-159 : `des` = les dés saisis à la table (dégâts), ou rien. `pastilles` : celles cochées dans l'outil des dégâts
   * quand `preReglage` en propose (V4-173, Proie supérieure) ; sinon rien.
   */
  lancer: (choix?: { des?: readonly DeSaisiUi[]; pastilles?: readonly string[]; cible?: string; option?: string }) => Promise<SortieJet | null>;
  /**
   * V4-197 (Coupe de vie, esquisse A) : la créature que vise la suite, choisie en pastilles sous la bande (grammaire §2.2),
   * `parDefaut` cochée d'avance ; `lancer` la reçoit dans `cible`.
   */
  cibles?: { choix: readonly { id: string; libelle: string }[]; parDefaut: string | null };
  /**
   * V4-197 (Foulée des fées : « l'un des effets suivants ») : plusieurs suites possibles, choisies en pastilles sous la
   * bande (grammaire §2.2), la première cochée d'avance ; `bouton` est le libellé du geste, `vise` montre les cibles.
   * `lancer` la reçoit dans `option`.
   */
  options?: { choix: readonly { id: string; libelle: string; bouton: string; vise: boolean }[]; parDefaut: string };
  /** V3.1-106 : quand la suite est lancée, ce réglage remplace celui de l'outil (la grille montre les dés des dégâts, pas le d20 de l'attaque). */
  preReglage?: PreReglage;
  /** V3.1-106 : le second bouton de la bande (« Faire échouer ») ; sa sortie s'affiche telle quelle, sans rien lancer ni écrire. */
  refus?: { libelle: string; sortie: SortieJet };
}

/** « Lancer les dégâts · 1d4 + 2 » : la formule de l'arme ou de l'action quand elle est connue, sinon le libellé seul. */
export function libelleSuiteDegats(base: string, formule: string | null | undefined): string {
  const propre = formule?.trim();
  return propre ? `${base} · ${propre}` : base;
}

/** Une sortie sans dé ni total : un texte seul à la place du résultat. */
export function sortieSansDes(who: string, what: string): SortieJet {
  return { who, what, chips: [], total: 0, dc: null, verdict: null, hidden: false, trace: [], pair: null, naturalD20: null, dcPrivate: false, sansTotal: true };
}

/** Un `lancer` qui échoue avec un message à AFFICHER dans l'outil (réponse du serveur, par exemple). */
export class ErreurLancer extends Error {}

export interface PreReglage {
  /** V4-159 : ce que le jet laisse saisir à la table (le d20 d'une attaque, les dés des dégâts) ; absent, pas d'entrée « Dé de la table ». */
  saisieTable?: SaisieDeLaTable;
  label: string;
  dice: Partial<Record<DieType, number>>;
  modifier: number;
  advantage?: AdvantageState;
  secret?: boolean;
  action?: ActionFiche;
  /** Points d'Inspiration héroïque de la fiche : au moins 1 ouvre la bande « Relancer » après un échec. */
  inspiration?: number;
  /** Appelé après une relance payée (la fiche se recharge). */
  apresRelance?: () => void;
  /** V3.2-245 : appelé après un jet de la fiche enregistré par sa route (le fil solo se relit, il ne sonde plus). */
  apresJet?: () => void;
  /**
   * V3.1-36 : un jet qui n'a pas de route de jet à lui (le tour solo). « Lancer »
   * l'appelle à la place d'une route : le serveur lance et encaisse, la fonction
   * rend de quoi afficher le jet. Grille, modificateur, avantage et DD sont alors
   * figés (ils le sont dans la demande). Échec : `null`, ou une `ErreurLancer`.
   */
  lancer?: (cibleId: string | null, options: { avantage: AdvantageState; pastilles?: readonly string[]; /** V4-144 : les autres cibles cochées d'un sort de zone. */ autresCibles?: readonly string[]; /** V4-144 (esquisse A) : les cibles cochées marquées « Épargné ». */ protegees?: readonly string[]; /** V4-159 : le dé de la table, saisi seul. */ desDeLaTable?: readonly DeSaisiUi[]; /** V4-161 : l'abri que le MJ impose à l'attaque ; absent, le serveur lit le plan. */ cover?: "none" | "half" | "three_quarters" }) => Promise<SortieJet | null>;
  /**
   * V4-129 (esquisse A, choix de l'auteur) : des choix à cocher avant « Lancer » (Surcharge, épargne du
   * Façonneur de sorts). `lancer` reçoit les identifiants cochés ; le serveur vérifie qu'ils s'appliquent.
   */
  pastilles?: PastilleDeJet[];
  /** Avec `lancer` : l'avantage reste au choix dans l'outil (un jet ciblé d'attaque, V3.1-38) et `lancer` le reçoit. */
  avantageLibre?: boolean;
  /** Avec `lancer` : le DD posé par la demande, affiché figé avant le lancer (`null` : aucun, ou une CA que le serveur lit). */
  dc?: number | null;
  /**
   * V3.1-38 : les participants qu'on peut viser. Avec elles, « Cibler » ouvre la
   * liste et « Lancer » attend une cible : `lancer` reçoit son identifiant.
   */
  cibles?: CibleDeJet[];
  /** V4-175 : la cible posée d'office (un sort de détection vise qui le lance) ; « Lancer » n'attend aucun choix. */
  cibleImposee?: string;
  /**
   * V4-144 (esquisse A) : un sort de zone — « Cibler » liste des cases à cocher. La première cochée appelle
   * cette fonction, qui rend celles que la zone couvre sur le plan (elle comprise) ; ensuite, à la main.
   */
  ciblesMultiples?: (premiere: string) => string[];
  /**
   * V4-144 (esquisse A du 11 décembre 2026) : les pastilles qui permettent d'épargner des cibles cochées
   * (Façonneur de sorts, Sort prudent). L'une d'elles cochée, chaque ligne cochée porte un « Épargné ».
   */
  epargnePar?: readonly string[];
  /**
   * V4-151 (esquisse A) : le nombre de cases cochées au plus (Verbe de la création : deux). Avec lui, la liste à
   * cocher se lit « jusqu'à N cibles » au lieu d'une zone, et la première cochée n'entraîne personne.
   */
  ciblesMax?: number;
  /**
   * V4-161 : l'abri que le plan donne à cette cible (`null` : rien à lire, un jeton n'est pas posé). Fourni pour
   * l'attaque ciblée du MJ ; l'outil l'affiche et laisse l'ignorer ou en ajouter un (`cover` de `lancer`).
   */
  abri?: (cibleId: string) => CoverLevel | null;
  /** V4-161 (limite comblée) : la joueuse voit l'abri en aperçu, sans l'ignorer ni en ajouter (le MJ seul tranche). */
  abriFige?: boolean;
  /**
   * V4-173 (esquisse 1A) : un test de Perception ou de Survie pendant un combat : « Qui cherchez-vous ? »
   * liste les créatures ; la choisie part dans `cible` de la route de la fiche, qui calcule l'Avantage.
   */
  chercher?: {
    cibles: CibleDeJet[];
    /**
     * V4-195 (Charmé à la table, esquisse A) : le même choix pour un test social, « Charmé par toi : <nom> » ;
     * le titre et la pastille « personne » changent, déjà traduits. Absents : ceux de la recherche.
     */
    titre?: string;
    personne?: string;
  };
}

/** V4-129 — un choix à cocher dans l'outil, avant le lancer : son libellé et ce qu'il fait, déjà traduits. */
export interface PastilleDeJet {
  id: string;
  libelle: string;
  detail?: string;
  /**
   * V4-173 (esquisse 3A) : des pastilles d'un même groupe s'excluent (une seule cochée), sous le titre du groupe
   * porté par la première (Proie supérieure : une créature seulement).
   */
  groupe?: string;
  titreGroupe?: string;
}

/**
 * V4-173 : les pastilles rangées pour l'écran. Une pastille sans groupe a sa rangée ; celles d'un même groupe
 * (consécutives) partagent une rangée, sous le titre de la première.
 */
export function rangeesDePastilles(pastilles: readonly PastilleDeJet[]): PastilleDeJet[][] {
  const rangees: PastilleDeJet[][] = [];
  for (const pa of pastilles) {
    const derniere = rangees[rangees.length - 1];
    if (pa.groupe && derniere && derniere[0]?.groupe === pa.groupe) derniere.push(pa);
    else rangees.push([pa]);
  }
  return rangees;
}

/** Un participant du combat qu'un jet peut viser (V3.1-38). */
export interface CibleDeJet {
  id: string;
  label: string;
  /** Une ligne sous le nom (« Allié », « Adversaire »…), déjà traduite. */
  info?: string;
  /** V4-173 (esquisse 4A) : le Savoir du chasseur sur cette créature (« Résiste : froid »), en petite étiquette. */
  savoir?: string;
  /** V4-171 (Survivance, esquisse 1A) : ses PV quand l'écran les connaît (jamais ceux d'un adversaire pour une joueuse). */
  pv?: { current: number; max: number };
  /** V4-175 (esquisse A) : une pastille après le nom (« dans le délai »), déjà traduite ; `ton` en donne la couleur. */
  pastille?: { texte: string; ton: "ok" | "ko" | "neutre" };
  /** V4-189 (esquisse A) : la distance d'un tir (« 48 m · longue portée : désavantage ») ; `hors` : la cible ne se choisit pas. */
  portee?: { texte: string; hors: boolean };
}

/** Ce que la fiche montre de son test avant le lancer. */
export interface ApercuFiche {
  label: string;
  modifier: number;
  inspiration?: number;
  apresRelance?: () => void;
  apresJet?: () => void;
}

export function preReglageDepuisFiche(action: ActionFiche, advantage: AdvantageState, apercu: ApercuFiche): PreReglage {
  return {
    label: apercu.label,
    dice: { d20: 1 },
    modifier: apercu.modifier,
    advantage,
    action,
    inspiration: apercu.inspiration,
    apresRelance: apercu.apresRelance,
    apresJet: apercu.apresJet,
  };
}

/** La route de la fiche pour un test (`app/api/entities/[id]/actions/...`). */
export function cheminAction(action: ActionFiche): "ability-check" | "skill-check" | "competence-check" | "saving-throw" | "initiative-check" {
  switch (action.kind) {
    case "ability":
      return "ability-check";
    case "skill":
      return "skill-check";
    case "competence":
      return "competence-check";
    case "save":
      return "saving-throw";
    case "initiative":
      return "initiative-check";
  }
}

/** La partie propre au test dans le corps de la requête (`ability`, `skill`, ou rien pour l'initiative). */
export function corpsAction(action: ActionFiche, cibleId?: string | null): { ability: Ability } | { skill: Skill; cible?: string } | { competence: string } | Record<string, never> {
  if (action.kind === "ability" || action.kind === "save") return { ability: action.ability };
  if (action.kind === "competence") return { competence: action.competence };
  // V4-195 : une cible déjà préfixée (`entity:<id>`, hors combat) part telle quelle ; sinon, c'est une ligne du combat.
  if (action.kind === "skill") return { skill: action.skill, ...(cibleId ? { cible: cibleId.includes(":") ? cibleId : `participant:${cibleId}` } : {}) };
  return {};
}

/** V4-195 (Charmé à la table) : un test social peut viser une créature que le personnage a charmée. */
export function charmePeutViser(action: ActionFiche | undefined): boolean {
  return action?.kind === "skill" && ["deception", "intimidation", "performance", "persuasion"].includes(action.skill);
}

/** V4-173 (esquisse 1A) : chercher ou pister, c'est Perception ou Survie. */
export function cherchePeutViser(action: ActionFiche | undefined): boolean {
  return action?.kind === "skill" && (action.skill === "perception" || action.skill === "survival");
}

export type TestRelancable = { kind: "ability"; ability: Ability } | { kind: "skill"; skill: Skill } | { kind: "save"; ability: Ability } | { kind: "competence"; competence: string };

/** Le champ `check` de `heroic-reroll` ; `null` pour une initiative (qui ne se relance pas). */
export function testARelancer(action: ActionFiche | undefined): TestRelancable | null {
  if (!action || action.kind === "initiative") return null;
  if (action.kind === "skill") return { kind: "skill", skill: action.skill };
  if (action.kind === "competence") return { kind: "competence", competence: action.competence };
  return { kind: action.kind, ability: action.ability };
}

/**
 * La bande d'après-jet : « Relancer · Inspiration héroïque » seulement sur
 * un échec de test de la fiche, quand elle a au moins un point, et une
 * seule fois par jet. Rien sur une réussite.
 */
export function bandeRelanceVisible(input: {
  verdict: "success" | "fail" | null;
  action: ActionFiche | undefined;
  inspiration: number;
  dejaRelance: boolean;
}): boolean {
  return input.verdict === "fail" && testARelancer(input.action) !== null && input.inspiration >= 1 && !input.dejaRelance;
}

// ---- résultat ----------------------------------------------------------------

/** Un jet tel que l'écran l'affiche : réponse du serveur ou ligne Realtime, même forme. */
export interface JetAffiche {
  id: string;
  who: string;
  what: string;
  chips: RollChip[];
  total: number;
  dc: number | null;
  /** DD privé : les joueurs lisent « contre DD ? », jamais la valeur. */
  dcPrivate: boolean;
  verdict: "success" | "fail" | null;
  naturalD20: number | null;
  /** Jet secret (vu de son auteur et du MJ seulement). */
  secret: boolean;
  groups: DiceGroup[];
  pair: AdvantagePair | null;
  createdAt: string;
  /** V3.1-106 : pas de total à montrer (voir `SortieJet.sansTotal`). */
  sansTotal?: boolean;
  /** V3.1-163 : une fenêtre de réaction est ouverte ; l'outil écrit « En attente des réactions » à la place du verdict. */
  enAttenteReactions?: boolean;
}

/** Ce que `jetDepuisLigne` lit d'une ligne `dice_rolls` : `DiceRollRow` (repo serveur) y entre sans que ce fichier importe le serveur. */
export interface LigneJet {
  id: string;
  result: number;
  detail: unknown;
  rolled_by: string;
  visibility_level: string;
  created_at: string;
}

/** Une ligne `dice_rolls` (route ou Realtime) mise en forme d'affichage ; partagée par l'outil de dés et le salon (V3.1-22). */
export function jetDepuisLigne(row: LigneJet): JetAffiche {
  const detail = parseRollDetail(row.detail);
  return {
    id: row.id,
    who: detail.who ?? (row.rolled_by === "gm" ? "MJ" : "Joueur"),
    what: detail.what ?? "Jet",
    chips: detail.chips ?? [],
    total: row.result,
    dc: detail.dc ?? null,
    dcPrivate: lireDcPrive(row.detail),
    verdict: detail.verdict ?? null,
    naturalD20: naturalD20FromTrace(detail.trace ?? []) ?? null,
    secret: estSecret(row.visibility_level),
    groups: extractDiceGroups(detail.trace),
    pair: advantagePairFromTrace(detail.trace),
    createdAt: row.created_at,
  };
}

/** `detail.dcPrivate` d'un jet Realtime (le détail est un JSON libre : on rétrécit, on ne suppose pas). */
export function lireDcPrive(detail: unknown): boolean {
  if (!detail || typeof detail !== "object") return false;
  return (detail as { dcPrivate?: unknown }).dcPrivate === true;
}

/**
 * Ce que le MJ diffuse du DD (Realtime broadcast, jamais persisté) : une
 * valeur, ou `{ dc: null, private: true }` quand le DD est privé — le joueur
 * lit alors « contre DD ? » et lance sans DD.
 */
export function lireDiffusionDd(payload: unknown): { dc: number | null; prive: boolean } {
  if (!payload || typeof payload !== "object") return { dc: null, prive: false };
  const { dc, private: prive } = payload as { dc?: unknown; private?: unknown };
  return { dc: typeof dc === "number" && Number.isFinite(dc) ? dc : null, prive: prive === true };
}

/** Un jet Realtime est secret dès que sa visibilité n'est pas `public` (`gm` ou `roller`). */
export function estSecret(visibilityLevel: string): boolean {
  return visibilityLevel !== "public";
}

export type EtatDe = "maximum" | "un" | "normal";

/** Le max d'un dé en ambre, le 1 en rouge. Un dé à une face n'existe pas ici. */
export function etatDe(valeur: number, faces: number): EtatDe {
  if (valeur === faces) return "maximum";
  if (valeur === 1) return "un";
  return "normal";
}

export interface CarreSimple {
  type: "de";
  faces: number;
  valeur: number;
}
export interface CarrePaire {
  type: "paire";
  mode: "advantage" | "disadvantage";
  rolls: [number, number];
  keptIndex: 0 | 1;
}
export type Carre = CarreSimple | CarrePaire;

/** Les carrés du résultat : un par dé, sauf la paire d'un jet avec avantage qui n'en fait qu'un (deux dés étiquetés). */
export function carresDuJet(groups: readonly DiceGroup[], pair: AdvantagePair | null): Carre[] {
  const carres: Carre[] = [];
  let paireUtilisee = false;
  for (const groupe of groups) {
    if (pair && !paireUtilisee && groupe.faces === 20 && groupe.rolls.length === 2) {
      carres.push({ type: "paire", mode: pair.mode, rolls: pair.rolls, keptIndex: pair.keptIndex });
      paireUtilisee = true;
      continue;
    }
    for (const valeur of groupe.rolls) carres.push({ type: "de", faces: groupe.faces, valeur });
  }
  return carres;
}

/** Les jets les plus récents d'abord, plafonnés ; sans doublon. */
export function fusionnerJets(historique: JetAffiche[], enDirect: JetAffiche[], limite: number): JetAffiche[] {
  const ids = new Set(historique.map((r) => r.id));
  const plusRecent = historique[0]?.createdAt ?? "";
  const recus = enDirect.filter((r) => !ids.has(r.id) && r.createdAt > plusRecent);
  return [...recus, ...historique].slice(0, limite);
}
