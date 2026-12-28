import type { FormulaNode } from "../formula/ast";
import { CONTACT_METRES, distance } from "./geometry";
import type { EffectNode } from "./triggers";
import { CUNNING_STRIKES } from "../schemas/cunningStrikes";

/**
 * V4-125 — le roublard complet (SRD 5.2.1), en fonctions PURES : ce que le
 * moteur tranche pour Esquive totale, Insaisissable, Visée appliquée et la Frappe
 * malicieuse (avec Coups vicieux et l'Attaque furtive du Voleur). Les
 * services du solo et de la table les appliquent ; les dés passent par le
 * serveur (règle 8), jamais par un modèle.
 */

export type Avantage = "normal" | "advantage" | "disadvantage";

/** Neutralisé, et les états qui le contiennent (SRD 5.2.1) : clés du moteur ou noms français du menu du MJ. */
const NEUTRALISANTS = new Set([
  "incapacitated",
  "paralyzed",
  "petrified",
  "stunned",
  "unconscious",
  "neutralise",
  "neutralisé",
  "paralyse",
  "paralysé",
  "petrifie",
  "pétrifié",
  "etourdi",
  "étourdi",
  "inconscient",
]);

export function estNeutralise(conditions: readonly string[]): boolean {
  return conditions.some((c) => NEUTRALISANTS.has(c.trim().toLowerCase()));
}

// --- Esquive totale (Roublard 7) ------------------------------------------------------

type SauvegardeNode = Extract<EffectNode, { action: "saving_throw" }>;

/** La moitié d'un montant, arrondie à l'inférieur (règles 2024), dans le langage des formules. */
function moitie(amount: FormulaNode): FormulaNode {
  return { op: "floor", args: [{ op: "div", args: [amount, { op: "num", value: 2 }] }] };
}

/**
 * Esquive totale : « soumis à un effet qui permet un jet de sauvegarde de Dextérité
 * pour ne subir que la moitié des dégâts » — une sauvegarde de Dextérité dont
 * la réussite inflige encore des dégâts. Réussie : aucun dégât (le reste de la
 * branche reste) ; ratée : la moitié des dégâts. Neutralisé, la règle ne joue pas.
 * Rend la branche à enchaîner.
 */
export function brancheAvecDerobade(effect: SauvegardeNode, passed: boolean, porteur: { evasion?: Esquive; conditions: readonly string[]; reussiteSansDegats?: boolean }): EffectNode[] {
  const branche = (passed ? effect.on_pass : effect.on_fail) ?? [];
  // V4-247 (Cercle de pouvoir) : réussie, la sauvegarde pour moitié n'inflige rien ; l'échec reste entier.
  if (passed && porteur.reussiteSansDegats) return branche.filter((e) => e.action !== "deal_damage");
  if (!derobadeSApplique(effect, caracteristiquesDEsquive(porteur.evasion)) || estNeutralise(porteur.conditions)) return branche;
  if (passed) return branche.filter((e) => e.action !== "deal_damage");
  return branche.map((e) => (e.action === "deal_damage" ? { ...e, amount: moitie(e.amount) } : e));
}

/**
 * V4-118 (brique étroite H1) — l'Esquive totale d'une créature, en données :
 * `true` (l'ancienne forme, et la cible de modificateur `evasion`) vaut la
 * Dextérité seule ; une liste vient des cibles `evasion.<car>` (une règle
 * maison qui protège d'un cri par la Sagesse). Absent ou `false` : aucune.
 */
export type Esquive = boolean | readonly string[];

export function caracteristiquesDEsquive(e: Esquive | undefined): readonly string[] {
  if (e === true) return ["dex"];
  return Array.isArray(e) ? e : [];
}

/**
 * V4-197 (Esquive cavalière) — les caractéristiques d'Esquive totale que donnent des modificateurs reçus d'une aura :
 * `evasion` vaut la Dextérité, `evasion.<car>` la caractéristique nommée ; une valeur nulle n'en donne aucune.
 */
export function esquiveDesModificateurs(mods: readonly { target: string; op: string; value?: number }[]): string[] {
  const out: string[] = [];
  for (const m of mods) {
    const r = /^evasion(?:\.(str|dex|con|int|wis|cha))?$/.exec(m.target);
    if (!r || m.op !== "set" || !m.value) continue;
    const car = r[1] ?? "dex";
    if (!out.includes(car)) out.push(car);
  }
  return out;
}

/** Une sauvegarde « pour moitié » d'une caractéristique d'Esquive (la Dextérité par défaut) : sa réussite inflige encore des dégâts. */
export function derobadeSApplique(effect: SauvegardeNode, caracs: readonly string[] = ["dex"]): boolean {
  return caracs.includes(effect.ability) && (effect.on_pass ?? []).some((e) => e.action === "deal_damage");
}

/**
 * Esquive totale sur des dégâts déjà lancés (les actions de PNJ à sauvegarde, dont
 * les dégâts sont tirés une fois pour toutes les cibles) : réussite → 0 ;
 * échec → la moitié. `moitieSurReussite` : l'action inflige la moitié sur une réussite.
 */
export function degatsAvecDerobade(p: {
  degats: number;
  reussie: boolean;
  moitieSurReussite: boolean;
  /** L'ancienne forme : la sauvegarde est-elle de Dextérité. */
  dex?: boolean;
  /** V4-118 (H1) : la caractéristique de la sauvegarde ; l'emporte sur `dex`. */
  ability?: string;
  evasion: Esquive;
  conditions: readonly string[];
  /** V4-247 (Cercle de pouvoir) : une réussite pour moitié n'inflige rien, dans la situation que l'appelant a vérifiée. */
  reussiteSansDegats?: boolean;
}): number {
  if (p.reussie && p.moitieSurReussite && p.reussiteSansDegats) return 0;
  const caracs = caracteristiquesDEsquive(p.evasion);
  const sApplique = p.ability !== undefined ? caracs.includes(p.ability) : p.dex === true && caracs.includes("dex");
  if (!sApplique || !p.moitieSurReussite || estNeutralise(p.conditions)) return p.reussie ? (p.moitieSurReussite ? Math.floor(p.degats / 2) : 0) : p.degats;
  return p.reussie ? 0 : Math.floor(p.degats / 2);
}

// --- Insaisissable (Roublard 18) ------------------------------------------------

/** « Aucun jet d'attaque n'a l'avantage contre vous, sauf si vous êtes Neutralisé. » Le désavantage, lui, reste. */
export function avantageContreInsaisissable(avantage: Avantage, cible: { elusive?: boolean; conditions: readonly string[] }): Avantage {
  if (avantage !== "advantage" || !cible.elusive || estNeutralise(cible.conditions)) return avantage;
  return "normal";
}

// --- Visée appliquée (Roublard 3) --------------------------------------------------

/**
 * La marque de Visée appliquée, posée sur la ligne du roublard par l'activation
 * (`apply_condition` sur soi) : l'avantage à sa prochaine attaque de ce tour
 * (`advantageFromMarkers` la consomme), une Vitesse à 0 (`vitesseRalentie`),
 * et elle tombe à la fin de son tour (`expiredMasteryMarkers`).
 */
export const STEADY_AIM_MARKER = "visee-stable";

// --- Frappe malicieuse (Roublard 5, 11, 14 ; Voleur 9) -------------------------

/** Les effets de Frappe malicieuse, par l'identifiant de leur variante sur la fiche. */
/** La clé de l'Attaque sournoise (SRD). */
export const SNEAK_ATTACK = "rogue-sneak-attack";
export const FRAPPES_MALICIEUSES = CUNNING_STRIKES;
export type FrappeMalicieuse = (typeof FRAPPES_MALICIEUSES)[number];

interface FicheDeFrappe {
  /** Les dés d'Attaque sournoise auxquels on renonce. */
  cout: number;
  /** La règle qui l'ouvre. */
  regle: string;
  /** Ce que la phrase du solo en dit (mots entiers, sans accents). */
  lexique: readonly string[];
  /** Sa sauvegarde ; `null` : aucune (Repli, Attaque furtive). */
  sauvegarde: "dex" | "con" | null;
  nom: string;
}

export const FICHES_DE_FRAPPE: Readonly<Record<FrappeMalicieuse, FicheDeFrappe>> = {
  poison: { cout: 1, regle: "rogue-cunning-strike", lexique: ["l'empoisonn", "pour empoisonner", "empoisonner le", "empoisonner la"], sauvegarde: "con", nom: "Poison" },
  trip: { cout: 1, regle: "rogue-cunning-strike", lexique: ["croc-en-jambe", "croc en jambe", "faire trebucher", "le faire tomber", "la faire tomber", "renverser"], sauvegarde: "dex", nom: "Croc-en-jambe" },
  withdraw: { cout: 1, regle: "rogue-cunning-strike", lexique: ["me replie", "me replier", "repli", "je recule ensuite", "puis je recule"], sauvegarde: null, nom: "Repli" },
  daze: { cout: 2, regle: "rogue-devious-strikes", lexique: ["hebet", "sonner", "le sonne", "la sonne", "etourdir"], sauvegarde: "con", nom: "Hébéter" },
  "knock-out": { cout: 6, regle: "rogue-devious-strikes", lexique: ["assomm", "mettre k.o", "mettre ko", "l'endormir"], sauvegarde: "con", nom: "Assommer" },
  obscure: { cout: 3, regle: "rogue-devious-strikes", lexique: ["aveugl", "aux yeux", "dans les yeux"], sauvegarde: "dex", nom: "Aveugler" },
  "stealth-attack": { cout: 1, regle: "thief-supreme-sneak", lexique: ["attaque furtive", "en restant cache", "sans me devoiler", "sans me reveler", "rester cache", "rester cachee"], sauvegarde: null, nom: "Attaque furtive" },
};

const AMELIOREE = "rogue-improved-cunning-strike";

/** Les effets que la fiche ouvre : ceux de Frappe malicieuse, puis Coups vicieux et la Furtivité suprême s'ils sont là. */
export function frappesPermises(regles: readonly string[]): FrappeMalicieuse[] {
  if (!regles.includes("rogue-cunning-strike")) return [];
  return FRAPPES_MALICIEUSES.filter((f) => regles.includes(FICHES_DE_FRAPPE[f].regle));
}

/** Combien d'effets à la fois : un, deux avec la Frappe malicieuse améliorée (Roublard 11). */
export function frappesMax(regles: readonly string[]): number {
  return regles.includes(AMELIOREE) ? 2 : 1;
}

/** Les dés d'Attaque sournoise : ⌈niveau / 2⌉ d6. */
export function desDeSournoise(niveauDeRoublard: number): number {
  return Math.ceil(Math.max(1, niveauDeRoublard) / 2);
}

function normaliser(texte: string): string {
  return texte
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

/**
 * En solo, la phrase choisit les effets (« je le frappe en traître pour
 * l'empoisonner et le sonner »), comme la Botte tactique (V4-70) : les effets
 * permis, dans l'ordre où la phrase les dit, au plus `max`. Rien de reconnu : [].
 */
export function frappesDeLaPhrase(texte: string, permises: readonly FrappeMalicieuse[], max: number): FrappeMalicieuse[] {
  const t = ` ${normaliser(texte)} `;
  const trouvees = permises
    .map((f) => ({ f, i: Math.min(...FICHES_DE_FRAPPE[f].lexique.map((mot) => t.indexOf(normaliser(mot))).filter((i) => i >= 0), Infinity) }))
    .filter((x) => Number.isFinite(x.i))
    .sort((a, b) => a.i - b.i)
    .map((x) => x.f);
  return trouvees.slice(0, max);
}

export type RefusDeFrappe = "too_many" | "not_enough_dice" | "no_poisoner_kit" | "target_too_large" | "not_allowed";

/**
 * Les effets choisis tiennent-ils ? Permis par la fiche, pas plus que le
 * maximum, un coût total sous les dés d'Attaque sournoise, la trousse
 * d'empoisonneur pour Poison, une cible de taille G au plus pour Croc-en-jambe
 * (taille inconnue : on ne refuse pas). Rend les effets gardés et ceux écartés, avec leur raison.
 */
export function verifierFrappes(
  choisies: readonly FrappeMalicieuse[],
  p: { regles: readonly string[]; niveau: number; trousseDEmpoisonneur: boolean; tailleCible: string | null },
): { gardees: FrappeMalicieuse[]; ecartees: { frappe: FrappeMalicieuse; raison: RefusDeFrappe }[]; desRestants: number } {
  const permises = frappesPermises(p.regles);
  const max = frappesMax(p.regles);
  let des = desDeSournoise(p.niveau);
  const gardees: FrappeMalicieuse[] = [];
  const ecartees: { frappe: FrappeMalicieuse; raison: RefusDeFrappe }[] = [];
  for (const f of choisies) {
    const raison: RefusDeFrappe | null = !permises.includes(f)
      ? "not_allowed"
      : gardees.includes(f) || gardees.length >= max
        ? "too_many"
        : f === "poison" && !p.trousseDEmpoisonneur
          ? "no_poisoner_kit"
          : f === "trip" && (p.tailleCible === "huge" || p.tailleCible === "gargantuan")
            ? "target_too_large"
            : FICHES_DE_FRAPPE[f].cout > des
              ? "not_enough_dice"
              : null;
    if (raison) {
      ecartees.push({ frappe: f, raison });
      continue;
    }
    gardees.push(f);
    des -= FICHES_DE_FRAPPE[f].cout;
  }
  return { gardees, ecartees, desRestants: des };
}

/** Le coût total en dés des effets gardés. */
export function coutDesFrappes(frappes: readonly FrappeMalicieuse[]): number {
  return frappes.reduce((s, f) => s + FICHES_DE_FRAPPE[f].cout, 0);
}

/**
 * La formule d'Attaque sournoise avec les dés retirés AVANT le jet (« vous
 * retirez le dé avant de lancer ») : un `dice` dont le nombre baisse du coût,
 * jamais sous zéro. Une autre formule (une donnée maison) reste telle quelle.
 */
export function sournoiseSansLesDes(formule: FormulaNode, cout: number): FormulaNode {
  if (cout <= 0 || formule.op !== "dice") return formule;
  const nombre: FormulaNode = typeof formule.count === "number" ? { op: "num", value: formule.count } : formule.count;
  return { ...formule, count: { op: "max", args: [{ op: "num", value: 0 }, { op: "sub", args: [nombre, { op: "num", value: cout }] }] } };
}

/** Une trousse d'empoisonneur dans le sac (clé SRD `poisoners-kit`, ou son nom). */
export function porteUneTrousseDEmpoisonneur(objets: readonly { ref?: { kind?: string; key?: string }; name?: string; label?: string }[]): boolean {
  return objets.some((o) => /poisoner|empoisonneur/i.test(`${o.ref?.key ?? ""} ${o.name ?? ""} ${o.label ?? ""}`));
}

/**
 * Attaque sournoise (SRD 5.2.1) : l'avantage au jet, ou un ennemi de la cible
 * à 1,5 m d'elle, pas Neutralisé, sans désavantage au jet. `distanceM` null :
 * personne n'est posé sur un plan — on ne sait pas, la table tranche
 * (`undefined`), comme avant ce ticket.
 */
export function conditionSournoise(p: {
  avantage: "advantage" | "disadvantage" | "normal";
  allies: readonly { conditions: readonly string[]; distanceM: number | null }[];
}): boolean | undefined {
  if (p.avantage === "advantage") return true;
  if (p.avantage === "disadvantage") return false;
  const debout = p.allies.filter((a) => !estNeutralise(a.conditions));
  if (debout.some((a) => a.distanceM !== null && a.distanceM <= 1.5 + 1e-9)) return true;
  return debout.some((a) => a.distanceM === null) ? undefined : false;
}

/** Ce que la fenêtre de l'Attaque sournoise montre (table, esquisse A) : les effets permis par la fiche, leur coût, et pourquoi l'un est grisé. */
export interface VueDeFrappe {
  max: number;
  des: number;
  /** `refus` : une `RefusDeFrappe`, ou « table » (laissé au MJ) ; `null` : permis. Texte, parce qu'il revient de la base. */
  options: { id: FrappeMalicieuse; nom: string; cout: number; refus: string | null }[];
  /**
   * V4-197 (Omniprésence, esquisse A) : les autres créatures du combat qu'un Croc-en-jambe peut aussi viser
   * (« près de la main du mage » : la table en décide, le moteur ne connaît pas la place de la main). Absent : pas de seconde cible.
   */
  secondeCible?: { id: string; nom: string }[];
}

/**
 * Les options de Frappe malicieuse pour une Attaque sournoise donnée : les
 * refus qui ne dépendent pas du choix (trousse d'empoisonneur, taille de la
 * cible, coût au-delà des dés). À la table, l'Attaque furtive est laissée au
 * MJ : l'attaque a déjà révélé le Caché (`targetedRoll`), le moteur ne sait
 * pas s'il était derrière un abri.
 */
export function optionsDeFrappe(p: {
  regles: readonly string[];
  niveau: number;
  trousseDEmpoisonneur: boolean;
  tailleCible: string | null;
  table: boolean;
  /** V4-197 (Omniprésence) : les secondes cibles possibles d'un Croc-en-jambe ; absent ou vide : aucune. */
  secondesCibles?: readonly { id: string; nom: string }[];
}): VueDeFrappe {
  const des = desDeSournoise(p.niveau);
  return {
    ...(p.secondesCibles && p.secondesCibles.length > 0 && frappesPermises(p.regles).includes("trip") ? { secondeCible: [...p.secondesCibles] } : {}),
    max: frappesMax(p.regles),
    des,
    options: frappesPermises(p.regles).map((id) => {
      const f = FICHES_DE_FRAPPE[id];
      const refus =
        p.table && id === "stealth-attack"
          ? "table"
          : id === "poison" && !p.trousseDEmpoisonneur
            ? "no_poisoner_kit"
            : id === "trip" && (p.tailleCible === "huge" || p.tailleCible === "gargantuan")
              ? "target_too_large"
              : f.cout > des
                ? "not_enough_dice"
                : null;
      return { id, nom: f.nom, cout: f.cout, refus };
    }),
  };
}

/** Le choix fait dans la fenêtre, revérifié : des options permises et distinctes, au plus le maximum, dans les dés ; `null` si l'un manque. */
export function frappesValides(choisies: readonly string[], vue: VueDeFrappe): FrappeMalicieuse[] | null {
  if (choisies.length > vue.max || new Set(choisies).size !== choisies.length) return null;
  const gardees: FrappeMalicieuse[] = [];
  for (const id of choisies) {
    const o = vue.options.find((x) => x.id === id);
    if (!o || o.refus !== null) return null;
    gardees.push(o.id);
  }
  return coutDesFrappes(gardees) <= vue.des ? gardees : null;
}

/** V4-197 (Omniprésence) : la seconde cible d'un Croc-en-jambe, revérifiée : le Croc-en-jambe choisi, et une créature offerte par la fenêtre. */
export function secondeCibleValide(vue: VueDeFrappe, frappes: readonly string[], id: string): boolean {
  return frappes.includes("trip") && (vue.secondeCible ?? []).some((c) => c.id === id);
}

// --- Réflexes de voleur (Voleur 17, V4-126) -----------------------------------------

/**
 * « Vous pouvez jouer deux tours lors du premier round de chaque combat : le
 * premier à votre rang d'Initiative normal, le second à ce même rang moins 10. »
 * Le décalage se lit sur la fiche (cible `initiative.second_turn`, 0 sans la
 * règle), jamais en dur. Rend le rang du second tour, ou `null`.
 */
export function rangDuSecondTour(initiative: number | null, decalage: number): number | null {
  if (initiative === null || decalage <= 0) return null;
  return initiative - decalage;
}

/**
 * Ceux qui suivent le personnage dans l'ordre du round 1 (déjà triés) : ceux
 * qui jouent avant son second tour (Initiative strictement au-dessus du rang)
 * et ceux d'après. À égalité, le second tour passe d'abord, comme le personnage
 * garde son rang à égalité dans l'ordre ; sans Initiative, après.
 */
export function partagerAutourDuSecondTour<T extends { initiative: number | null }>(apres: readonly T[], rang: number): { avant: T[]; ensuite: T[] } {
  const avant = apres.filter((p) => p.initiative !== null && p.initiative > rang);
  return { avant, ensuite: apres.filter((p) => !avant.includes(p)) };
}

/** La marque, sur le compte du tour du personnage, de son second tour ouvert (au round qu'elle date). */
export const CLE_SECOND_TOUR = "thief-thiefs-reflexes:second_turn";

type CompteDuTour = { reaction_at: string | null; once: Record<string, string>; budget?: unknown };

/**
 * Le second tour s'ouvre : un tour neuf. Le budget repart, la réaction revient
 * (elle revient au début de chaque tour), et les limites « une fois par tour »
 * datées du tour qui s'achève sont rendues : leur date passe à `<round>:-1`,
 * que `limitAllows` « turn » ne confond plus avec ce tour, et que « round » lit
 * toujours comme ce round (une limite par round tient). Les deux tours ont la
 * même date (`stamp`) : c'est la marque `CLE_SECOND_TOUR` qui les distingue.
 * La marque note le round du combat (pas la date du tour, que `ownTurnStamp`
 * peut compter au round d'avant) et le rang du second tour.
 */
export function ouvrirLeSecondTour<U extends CompteDuTour>(usage: U, p: { stamp: string; round: number; rang: number }): U {
  const { stamp, rang } = p;
  const round = stamp.split(":")[0];
  const rendue = `${round}:-1`;
  const once: Record<string, string> = {};
  for (const [cle, date] of Object.entries(usage.once)) {
    if (date === stamp) once[cle] = rendue;
    else if (date.startsWith(`${stamp}|`)) once[cle] = `${rendue}${date.slice(stamp.length)}`;
    else once[cle] = date;
  }
  // La marque garde le rang du second tour : la fin de ce tour sait qui reste à jouer.
  once[CLE_SECOND_TOUR] = `${p.round}|${rang}`;
  const { budget: _budget, ...reste } = usage;
  void _budget;
  return { ...reste, reaction_at: null, once } as U;
}

/** Le second tour est-il déjà ouvert à ce round ? */
export function secondTourOuvert(usage: CompteDuTour, round: number): boolean {
  return usage.once[CLE_SECOND_TOUR]?.split("|")[0] === String(round);
}

/** Le rang du second tour ouvert, gardé dans sa marque ; `null` sans marque lisible. */
export function rangDuSecondTourOuvert(usage: CompteDuTour): number | null {
  const rang = Number(usage.once[CLE_SECOND_TOUR]?.split("|")[1]);
  return Number.isFinite(rang) && usage.once[CLE_SECOND_TOUR]?.includes("|") ? rang : null;
}

/** Le second tour d'une ligne de l'ordre (son index dans l'ordre trié), son rang, et s'il est déjà ouvert à ce round. */
export interface SecondTourDansLOrdre {
  index: number;
  rang: number;
  ouvert: boolean;
}

/**
 * V4-126 (table, esquisse A) — l'ordre du round 1 avec les seconds tours : une
 * entrée par ligne de l'ordre trié (`index`), plus une entrée `second` par
 * Voleur, placée après tous ceux dont l'Initiative dépasse son rang (à égalité,
 * le second tour d'abord, comme en solo ; une ligne sans Initiative, après).
 */
export function ordreDuPremierRound(initiatives: readonly (number | null)[], secondsTours: readonly SecondTourDansLOrdre[]): { index: number; second: boolean }[] {
  const entrees = initiatives.map((_, index) => ({ index, second: false }));
  const valeur = (e: { index: number; second: boolean }): number =>
    e.second ? (secondsTours.find((s) => s.index === e.index)?.rang ?? -Infinity) : (initiatives[e.index] ?? -Infinity);
  for (const s of secondsTours) {
    let pos = entrees.findIndex((e) => e.index === s.index && !e.second) + 1;
    if (pos <= 0) continue;
    while (pos < entrees.length && valeur(entrees[pos]!) > s.rang) pos++;
    entrees.splice(pos, 0, { index: s.index, second: true });
  }
  return entrees;
}

/**
 * V4-126 (table) — « Tour suivant » au round 1 quand un Voleur y a un second
 * tour : le pas suit `ordreDuPremierRound`. Le second tour est la ligne du
 * Voleur elle-même (`turnIndex`, la même date de tour) ; `ouvrir` dit qu'il
 * faut l'ouvrir (`ouvrirLeSecondTour`). Le tour en cours est son second tour
 * quand c'est sa ligne et que sa marque est posée. Les lignes hors de combat
 * sont sautées. `null` : rien à changer au pas ordinaire (un autre round, aucun
 * second tour).
 */
export function prochainTourAvecReflexes(p: {
  round: number;
  turnIndex: number;
  initiatives: readonly (number | null)[];
  out: readonly boolean[];
  secondsTours: readonly SecondTourDansLOrdre[];
}): { round: number; turnIndex: number; ouvrir: number | null } | null {
  if (p.round !== 1 || p.secondsTours.length === 0) return null;
  const entrees = ordreDuPremierRound(p.initiatives, p.secondsTours);
  const enSecond = p.secondsTours.find((s) => s.index === p.turnIndex)?.ouvert === true;
  const ici = entrees.findIndex((e) => e.index === p.turnIndex && e.second === enSecond);
  for (let k = ici + 1; k < entrees.length; k++) {
    const e = entrees[k]!;
    if (p.out[e.index]) continue;
    return { round: 1, turnIndex: e.index, ouvrir: e.second ? e.index : null };
  }
  const premier = p.out.findIndex((o) => !o);
  return { round: 2, turnIndex: premier < 0 ? 0 : premier, ouvrir: null };
}

/**
 * Le décalage lu sur la fiche, noté au début du combat sur le compte de tour de
 * chaque personnage (« 0 » sans la règle) : l'ordre du round 1 se montre sans
 * recalculer de fiche à chaque lecture.
 */
export const CLE_DECALAGE_SECOND_TOUR = "thief-thiefs-reflexes:offset";

/**
 * Le second tour d'une ligne au round `round`, lu sur son compte : ouvert (son
 * rang dans la marque), prévu (le décalage noté, appliqué à son Initiative du
 * moment), `null` sans second tour, `"a_lire"` quand rien n'est noté (sa fiche
 * reste à lire).
 */
export function secondTourLu(usage: CompteDuTour, round: number, initiative: number | null): { rang: number; ouvert: boolean } | null | "a_lire" {
  if (round !== 1) return null;
  if (secondTourOuvert(usage, round)) {
    const rang = rangDuSecondTourOuvert(usage);
    return rang === null ? null : { rang, ouvert: true };
  }
  const note = usage.once[CLE_DECALAGE_SECOND_TOUR];
  if (note === undefined) return "a_lire";
  const rang = rangDuSecondTour(initiative, Number(note) || 0);
  return rang === null ? null : { rang, ouvert: false };
}

/** V4-197 (Omniprésence) : la règle de la main du mage, l'objet de sort d'où se mesure la seconde cible. */
export const MAIN_DU_MAGE = "mage-hand";

/**
 * V4-197 (Omniprésence) — « une autre créature située à 1,50 m ou moins de votre main du mage » : les lignes candidates
 * (déjà filtrées : debout, ni la cible ni le lanceur) que la main du mage du lanceur touche presque. Sans main du mage
 * posée, aucune ; une main ou une ligne sans place sur le plan laisse la ligne (le MJ tranche). Pur.
 */
export function prochesDeLaMainDuMage<T extends { id: string; pos_x: number | string | null; pos_y: number | string | null }>(
  candidates: readonly T[],
  main: { pos_x: number | string | null; pos_y: number | string | null } | null,
): T[] {
  if (!main) return [];
  if (main.pos_x === null || main.pos_y === null) return [...candidates];
  const m = { x: Number(main.pos_x), y: Number(main.pos_y) };
  return candidates.filter((c) => c.pos_x === null || c.pos_y === null || distance({ x: Number(c.pos_x), y: Number(c.pos_y) }, m) <= CONTACT_METRES + 0.01);
}
