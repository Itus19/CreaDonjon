import { normalizeForMatching } from "../linker/normalize";
import type { Ability } from "./abilities";
import { combinerAvantages } from "./etats";
import { actionEpuisee, depenserGeste } from "./tourSolo";
import { grantTurnBudget, spendTurnBudget, type TurnBudget } from "./turnBudget";

/**
 * V4-66 — quatre actions communes des règles 2024 (SRD 5.2.1, « Actions »),
 * jouées par le moteur, pour le personnage comme pour les PNJ (CAP §2 ter).
 * Fonctions PURES : le service les applique au compte du tour et aux états.
 *
 * - Esquiver : jusqu'au début de son prochain tour, les attaques contre la
 *   créature ont le désavantage (si elle voit l'attaquant) et ses sauvegardes
 *   de Dextérité l'avantage ; perdu si elle est Neutralisée ou si sa Vitesse
 *   tombe à 0. Une MARQUE dans ses états (`dodging`), comme les bottes
 *   (`weaponMastery.ts`) : lue par `advantageFromMarkers`, éteinte par
 *   `expiredMasteryMarkers` au début du tour de son porteur.
 * - Se désengager : `disengaged` sur le budget du tour (V4-65 le lit).
 * - Foncer : du mouvement en plus, égal à la Vitesse, pour ce tour.
 * - Aider : l'allié aidé a l'avantage à sa prochaine attaque (`scene.aideRecue`).
 */

export type ActionCommune = "dodge" | "disengage" | "dash" | "help";
export const ACTIONS_COMMUNES: readonly ActionCommune[] = ["dodge", "disengage", "dash", "help"];

/** La marque d'Esquiver, posée dans les états de la créature qui esquive. */
export const DODGE_MARKER = "dodging";

/**
 * V4-140 — la marque du sort Bouclier lancé en réaction par une créature (Magie protectrice) : +5 à sa CA
 * jusqu'au début de son prochain tour (règles 2024), comme l'esquive tombe au début du tour de qui la porte.
 */
export const SHIELD_MARKER = "shield_spell";

/**
 * À la table, Aider pose une marque sur la ligne de l'allié aidé, `aide:<aidant>` :
 * sa prochaine attaque a l'avantage (`advantageFromMarkers` la consomme), et la
 * marque tombe au début du prochain tour de l'aidant. Le solo garde `scene.aideRecue`.
 */
export function aideMarker(aidant: string): string {
  return `aide:${aidant}`;
}

export function parseAideMarker(condition: string): { aidant: string } | null {
  const m = /^aide:([^:]+)$/.exec(condition);
  return m ? { aidant: m[1]! } : null;
}

/** Neutralisée (et les états qui la contiennent), ou Vitesse à 0 : l'esquive ne vaut plus. */
const ETATS_SANS_ESQUIVE = ["incapacitated", "paralyzed", "petrified", "stunned", "unconscious", "grappled", "restrained"] as const;

/** Ce qui ouvre une hypothèse : « si je me désengage… » n'est pas un geste. */
const HYPOTHESE = /(?:^|[\s,;])(si|au cas ou|imaginons|et si)\s/;

function normaliser(texte: string): string {
  return normalizeForMatching(texte.replace(/[’‘]/g, "'"));
}

/**
 * La phrase demande-t-elle une de ces actions ? Lexique fermé (ADR 0145) :
 * la première tournure trouvée, en mots entiers, hors hypothèse. `reste` : ce
 * qui suit la tournure, normalisé (le nom de l'allié aidé).
 */
export function lireActionCommune(texte: string, lexique: Readonly<Record<ActionCommune, readonly string[]>>): { action: ActionCommune; reste: string } | null {
  const lue = premiereTournure(texte, lexique, ACTIONS_COMMUNES);
  return lue ? { action: lue.cle, reste: lue.reste } : null;
}

/** V4-187 — « je tourne le vent » (Bourrasque) : `reste`, ce qui suit (la cible nommée, s'il y en a une). */
export function lireTournerLeVent(texte: string, lexique: Readonly<{ tourner: readonly string[] }>): { reste: string } | null {
  const lue = premiereTournure(texte, lexique, ["tourner"] as const);
  return lue ? { reste: lue.reste } : null;
}

/**
 * Le lecteur commun des lexiques fermés du combat (V4-66, repris par la lutte
 * de V4-68) : la tournure la plus tôt dans la phrase, en mots entiers, hors
 * hypothèse ; à la même place, la plus longue (« je le pousse a terre » plutôt
 * que « je le pousse »). `reste` : ce qui suit, normalisé.
 */
export function premiereTournure<K extends string>(texte: string, lexique: Readonly<Record<K, readonly string[]>>, cles: readonly K[]): { cle: K; reste: string } | null {
  const t = normaliser(texte);
  let mieux: { cle: K; reste: string; i: number; n: number } | null = null;
  for (const cle of cles) {
    for (const tournure of lexique[cle]) {
      const v = normaliser(tournure);
      let depuis = 0;
      for (;;) {
        const i = t.indexOf(v, depuis);
        if (i === -1) break;
        depuis = i + 1;
        const avantCar = i === 0 ? " " : t[i - 1]!;
        const apresCar = t[i + v.length] ?? " ";
        if (/[a-z0-9]/.test(avantCar) || /[a-z0-9]/.test(apresCar)) continue;
        const avant = t.slice(0, i);
        const clause = avant.slice(Math.max(avant.lastIndexOf("."), avant.lastIndexOf("!"), avant.lastIndexOf("?")) + 1);
        if (HYPOTHESE.test(` ${clause}`)) continue;
        if (!mieux || i < mieux.i || (i === mieux.i && v.length > mieux.n)) {
          const reste = t.slice(i + v.length).replace(/[.!?…]+\s*$/, "").trim();
          mieux = { cle, reste, i, n: v.length };
        }
        break;
      }
    }
  }
  return mieux ? { cle: mieux.cle, reste: mieux.reste } : null;
}

/**
 * Qui aider : l'allié dont le nom (un de ses mots de trois lettres ou plus)
 * suit « j'aide ». Sans nom, le seul allié s'il n'y en a qu'un. Rend l'index
 * dans `noms`, ou `null`.
 */
export function nomAideDans(reste: string, noms: readonly string[]): number | null {
  const mots = new Set(reste.split(/[^a-z0-9]+/).filter((m) => m.length >= 3));
  const trouve = noms.findIndex((n) => normaliser(n).split(/[^a-z0-9]+/).some((m) => m.length >= 3 && mots.has(m)));
  if (trouve !== -1) return trouve;
  return reste.trim() === "" && noms.length === 1 ? 0 : null;
}

/**
 * Jouer l'action sur le compte du tour : l'action, ou l'action bonus quand
 * l'action est dépensée et qu'une règle la permet en action bonus
 * (`bonusActionOptions` de la fiche : Ruse du roublard…). Jamais bloquant
 * (ADR 0029) : sans action ni action bonus permise, `over` le dit.
 */
export function jouerActionCommune(
  budget: TurnBudget,
  action: ActionCommune,
  p: { vitesseMetres: number; enBonusPermis: readonly string[]; attacksPerAction: number; /** La table ne compte pas les gestes (V4-64 : solo seulement). */ compterGeste?: boolean; /** V4-195 (Hâte) : Foncer et Se désengager entrent dans son action en plus. */ actionLimitee?: boolean },
): { budget: TurnBudget; over: boolean; enBonus: boolean; /** V4-195 : l'action en plus de Hâte l'a payée (l'appelant la date). */ actionLimitee?: true } {
  const enBonus = enActionBonus(budget, action, p.enBonusPermis);
  const cout = { kind: enBonus ? ("bonus" as const) : ("action" as const), ...(p.actionLimitee && (action === "dash" || action === "disengage") ? { actionLimitee: true } : {}) };
  const r: { budget: TurnBudget; over: boolean; actionLimitee?: true } = p.compterGeste === false ? aLaTable(budget, cout, p.attacksPerAction) : depenserGeste(budget, cout, p.attacksPerAction);
  let suite = r.budget;
  if (action === "disengage") suite = { ...suite, disengaged: true };
  if (action === "dash") suite = grantTurnBudget(suite, { kind: "movement", amount: p.vitesseMetres });
  return { budget: suite, over: r.over, enBonus, ...(r.actionLimitee ? { actionLimitee: true as const } : {}) };
}

/** L'action se paie-t-elle en action bonus ? L'action est dépensée, l'action bonus reste, et une règle le permet. */
export function enActionBonus(budget: TurnBudget, action: ActionCommune | "hide", enBonusPermis: readonly string[]): boolean {
  return actionEpuisee(budget) && budget.bonus > 0 && enBonusPermis.includes(action);
}

/**
 * V4-183 — Se cacher est une action (en action bonus par la Ruse, quand
 * l'action est prise) : payée sur le budget du tour, jamais bloquante
 * (hors budget signalé, ADR 0029). `compterGeste` : le solo compte le geste (V4-64).
 */
export function payerSeCacher(budget: TurnBudget, p: { enBonusPermis: readonly string[]; attacksPerAction: number; compterGeste?: boolean; /** V4-195 (Hâte) : Se cacher entre dans son action en plus (à la table ; le solo la passe par `depenserGeste`). */ actionLimitee?: boolean }): { budget: TurnBudget; over: boolean; enBonus: boolean; actionLimitee?: true } {
  const enBonus = enActionBonus(budget, "hide", p.enBonusPermis);
  const kind = enBonus ? ("bonus" as const) : ("action" as const);
  const r: { budget: TurnBudget; over: boolean; actionLimitee?: true } = p.compterGeste ? depenserGeste(budget, { kind }, p.attacksPerAction) : aLaTable(budget, { kind, ...(p.actionLimitee ? { actionLimitee: true } : {}) }, p.attacksPerAction);
  return { budget: r.budget, over: r.over, enBonus, ...(r.actionLimitee ? { actionLimitee: true as const } : {}) };
}

/**
 * La dépense de la table (aucun geste compté) ; V4-195 (Hâte) : l'action épuisée, l'action en plus limitée la paie.
 * L'appelant ne la propose que si elle n'est pas encore datée ce tour, et la date.
 */
function aLaTable(budget: TurnBudget, cout: { kind: "action" | "bonus"; actionLimitee?: boolean }, attacksPerAction: number): { budget: TurnBudget; over: boolean; actionLimitee?: true } {
  const r = spendTurnBudget(budget, cout.kind, attacksPerAction);
  return r.over && cout.actionLimitee && cout.kind === "action" ? { budget, over: false, actionLimitee: true } : r;
}

/** L'esquive vaut-elle ? La marque, et rien qui la fasse perdre. */
export function esquiveActive(conditions: readonly string[]): boolean {
  return conditions.includes(DODGE_MARKER) && !ETATS_SANS_ESQUIVE.some((e) => conditions.includes(e));
}

/** Les sauvegardes que ses états jouent avec l'avantage : la Dextérité de qui esquive. */
export function sauvegardesAvecAvantage(conditions: readonly string[]): Ability[] {
  return esquiveActive(conditions) ? ["dex"] : [];
}

type IssueDeSauvegarde = "fail" | "advantage" | "disadvantage";

/**
 * Les issues des sauvegardes selon les états (`sauvegardeSelonEtats`, V4-105),
 * plus l'avantage de l'esquive en Dextérité (`combinerAvantages`) ; une
 * sauvegarde ratée d'office le reste.
 */
export function issuesAvecEsquive(
  issues: Readonly<Partial<Record<string, IssueDeSauvegarde>>>,
  conditions: readonly string[],
): Partial<Record<string, IssueDeSauvegarde>> {
  const out: Partial<Record<string, IssueDeSauvegarde>> = { ...issues };
  for (const a of sauvegardesAvecAvantage(conditions)) {
    const avant = out[a];
    if (avant === "fail") continue;
    const apres = combinerAvantages(avant ?? "normal", "advantage");
    if (apres === "normal") delete out[a];
    else out[a] = apres;
  }
  return out;
}

/**
 * Un PNJ allié du personnage, qui n'a rien de mieux qu'esquiver (aucune
 * attaque utile), l'aide plutôt : le personnage, debout et au contact d'un
 * ennemi, aura l'avantage à sa prochaine attaque. Pas qui veut survivre.
 */
export function aideDuPnjAllie(p: { action: "dodge" | "attack" | "approach"; allieDuPj: boolean; survivre: boolean; pjDebout: boolean; pjAuContact: boolean }): boolean {
  return p.action === "dodge" && p.allieDuPj && !p.survivre && p.pjDebout && p.pjAuContact;
}
