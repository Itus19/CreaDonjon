import { z } from "zod";
import { SKILLS, type Skill } from "./abilities";
import type { ResolvedEffect } from "./triggers";
import { caracteristiquesDEsquive, estNeutralise, type Esquive } from "./roublard";
import { concentrationSaveDc } from "./spellCast";

/**
 * V3.1-111 (ADR 0044) — la sauvegarde DEMANDÉE à la cible.
 *
 * Le moteur calcule l'effet à la demande (dégâts déjà lancés, états imposés)
 * et le fige dans `save_requests.effect` ; la réponse ne fait que choisir
 * l'issue. Rien n'est relancé à la réponse : les dégâts sont ceux que la
 * table a vus.
 */
const zSaveOutcome = z.object({
  damage: z.number().int().nonnegative(),
  damage_type: z.string().min(1).optional(),
  conditions: z.array(z.string().min(1)),
});

export const zSaveRequestEffect = z.object({
  on_fail: zSaveOutcome,
  on_success: zSaveOutcome,
  /**
   * V3.1-191 : la sauvegarde se fait avec le désavantage (Embuscade magique) ; absent : normale.
   * V4-154 : ou avec l'avantage (le PJ qui Esquive, contre la capacité d'un monstre).
   */
  roll_mode: z.enum(["disadvantage", "advantage"]).optional(),
  /**
   * V4-182 (esquisse A) : un TEST de compétence plutôt qu'une sauvegarde (Acrobaties DD 10 en retombant d'un saut
   * sur un sol difficile) : le bonus est celui de la compétence ; la même fenêtre, la même réponse.
   */
  skill: z.enum(SKILLS as unknown as [Skill, ...Skill[]]).optional(),
  /**
   * V4-182 (esquisse A) : un saut par-dessus un obstacle bas peint (Athlétisme DD 10) ; raté, le jeton de la cible
   * revient à cette place, devant l'obstacle (en mètres du plan). Son propre pas, défait : ni annonce ni attaque.
   */
  retour: z.object({ x: z.number().finite().min(-1000).max(1000), y: z.number().finite().min(-1000).max(1000) }).strict().optional(),
  /**
   * V4-188 (esquisse 1A) : la sauvegarde de Dextérité DD 10 du cavalier dont la monture est poussée ou mise À terre
   * (ou lui-même mis À terre). À la réponse, la selle se tranche (`apresLaSauvegardeDeSelle`) : ratée, il la quitte.
   */
  selle: z.object({ cause: z.enum(["monture_deplacee", "monture_a_terre", "cavalier_a_terre"]) }).strict().optional(),
  /**
   * V4-106 (E6) : d'où vient la sauvegarde — un sort, un autre effet magique,
   * les états que son échec impose. Lue à la réponse avec la fiche de la cible
   * (Résistance naine, Résistance à la magie) ; absente : aucune règle « contre » ne joue.
   */
  source: z
    .object({
      spell: z.boolean().optional(),
      magic: z.boolean().optional(),
      conditions: z.array(z.string().min(1)).max(15).optional(),
      /** V4-149 : le type de la créature qui impose la sauvegarde (`fiend`, `undead`) : le Périmètre sacré du Nimbe. */
      creature_types: z.array(z.string().min(1).max(40)).max(4).optional(),
    })
    .strict()
    .optional(),
  /**
   * V4-147 : le déplacement forcé d'un échec (Vague tonnante : 3 m loin de la
   * lanceuse), figé à la demande avec le nom de la cause et la ligne de qui
   * le provoque. À la réponse, rien ne bouge : la table l'annonce.
   */
  push: z
    .object({
      metres: z.number().positive().max(1000),
      direction: z.enum(["away", "toward"]),
      cause: z.string().min(1).max(200),
      source_id: z.string().uuid().optional(),
      source_label: z.string().min(1).max(200).optional(),
    })
    .strict()
    .optional(),
  /**
   * V4-144 : l'effet qui dure que pose un échec (Immobilisation de personne : tenu par la concentration,
   * sauvegarde répétée), figé à la demande par l'exécuteur ; posé sur la cible à la réponse, s'il échoue.
   * Exactement ce que la base accepte (`effect_add`). Absent : les états se posent seuls, comme avant.
   */
  hold: z
    .object({
      label: z.string().min(1).max(200),
      source_key: z.string().min(1).max(200),
      modifiers: z.array(z.unknown()).max(20),
      duration: z.record(z.string(), z.unknown()),
      payload: z.record(z.string(), z.unknown()),
    })
    .strict()
    .optional(),
  /**
   * V4-153 (esquisse A) : les réactions des autres PJ notées par le MJ à la demande (Contre-charme d'un allié),
   * proposées si la sauvegarde est ratée. Leur forme est celle de la fenêtre, validée côté serveur (`zReactionDAllie`).
   */
  allies: z.array(z.unknown()).max(8).optional(),
  /**
   * V4-171 (Incantation puissante améliorée) : l'entité du clerc dont le sort mineur attend cette sauvegarde.
   * Si la réponse inflige des dégâts, l'usage du tour du clerc se date et sa carte de PV temporaires s'ouvre.
   */
  potent_caster: z.string().uuid().optional(),
  /**
   * V4-168 : la sauvegarde de Constitution d'un PJ concentré touché à la table, avec le nom de ce qu'il tient.
   * Ratée, la concentration tombe par le point unique (`breakConcentration`) ; réussie, elle tient.
   */
  concentration: z.object({ label: z.string().min(1).max(200) }).strict().optional(),
  /**
   * V4-224 : la malédiction du lycanthrope (sa Morsure sur un Humanoïde). Ratée, l'effet qui dure se pose sur la
   * cible à la réponse (son entité, sinon sa ligne) : sans fin, étiqueté `curse` ; `devient` : la clé de la fiche du
   * lycanthrope (« Werebear »), `source` : la ligne qui a mordu. Réussie, l'immunité vient de `on_success.conditions`.
   */
  malediction: z.object({ devient: z.string().min(1).max(60), nom: z.string().min(1).max(200), source: z.string().min(1).max(200) }).strict().optional(),
});
export type SaveRequestEffect = z.infer<typeof zSaveRequestEffect>;
/** V4-144 : l'effet qui dure d'une demande, tel que la base l'accepte. */
export type TenueDEtat = NonNullable<SaveRequestEffect["hold"]>;

/** V4-106 : la source figée d'une demande, dans la forme du noyau (`SourceDeSauvegarde`). */
export function sourceDeLaDemande(effect: SaveRequestEffect): { sort?: boolean; magique?: boolean; etats?: string[]; typesDeCreature?: string[] } | undefined {
  const s = effect.source;
  if (!s) return undefined;
  return { ...(s.spell ? { sort: true } : {}), ...(s.magic ? { magique: true } : {}), ...(s.conditions ? { etats: s.conditions } : {}), ...(s.creature_types ? { typesDeCreature: s.creature_types } : {}) };
}

/**
 * V4-145 (Contre-charme) — les états que l'échec impose : ceux de la source figée, et ceux de l'issue ratée
 * qui ne tombent pas aussi sur une réussite. Vide : la demande n'en impose aucun.
 */
export function etatsEnJeuDeLaDemande(effect: SaveRequestEffect): string[] {
  const surReussite = new Set(effect.on_success.conditions);
  return [...new Set([...(effect.source?.conditions ?? []), ...effect.on_fail.conditions.filter((c) => !surReussite.has(c))])];
}

/**
 * Le total d'une sauvegarde : le naturel plus le bonus — sauf « modificateur
 * inclus » (vrai dé, le joueur a fait l'addition), où le total passe tel quel
 * et le naturel n'est pas connu.
 */
export function saveTotal(die: { natural: number; modifierIncluded: boolean }, bonus: number): { natural: number | null; total: number } {
  return die.modifierIncluded ? { natural: null, total: die.natural } : { natural: die.natural, total: die.natural + bonus };
}

/** Les effets de l'issue tombée, sur la cible (`who` : la clé d'acteur du tour). */
export function effectsForSaveOutcome(
  effect: SaveRequestEffect,
  passed: boolean,
  who: string,
  /** V4-125 : Esquive totale de la cible (V4-118 : `true` ou ses caractéristiques), la caractéristique demandée et ses états ; absent : rien. */
  derobade?: { ability: string; evasion: Esquive; conditions: readonly string[]; /** V4-247 (Cercle de pouvoir) */ reussiteSansDegats?: boolean },
): ResolvedEffect[] {
  const outcome = passed ? effect.on_success : effect.on_fail;
  const effects: ResolvedEffect[] = [];
  // V4-247 (Cercle de pouvoir) : réussie contre la magie, la sauvegarde pour moitié n'inflige rien.
  if (passed && derobade?.reussiteSansDegats && effect.on_success.damage > 0) {
    for (const key of outcome.conditions) effects.push({ action: "apply_condition", who, key });
    return effects;
  }
  // V4-125 : Esquive totale joue sur une sauvegarde de Dextérité pour moitié ; sinon le montant figé que la table a vu.
  const derobe = derobade !== undefined && caracteristiquesDEsquive(derobade.evasion).includes(derobade.ability) && effect.on_success.damage > 0 && !estNeutralise(derobade.conditions);
  const montant = derobe ? (passed ? 0 : Math.floor(effect.on_fail.damage / 2)) : outcome.damage;
  if (montant > 0) {
    effects.push({ action: "deal_damage", who, amount: montant, ...(outcome.damage_type ? { damage_type: outcome.damage_type } : {}) });
  }
  for (const key of outcome.conditions) effects.push({ action: "apply_condition", who, key });
  return effects;
}

/**
 * V4-168 — la sauvegarde de Constitution demandée à un PJ concentré qu'un coup touche à la table :
 * DD 10 ou la moitié des dégâts (plafonné à 30, `concentrationSaveDc`), l'avantage de sa fiche figé
 * (Esprit occulte). Elle ne fait rien d'elle-même : c'est sa réponse qui rompt ou garde la concentration.
 */
export function demandeDeConcentration(p: { cible: string; tenu: string; degats: number; avantage: boolean }): {
  label: string;
  ability: "con";
  dc: number;
  effect: SaveRequestEffect;
} {
  const rien = { damage: 0, conditions: [] };
  return {
    label: `Concentration de ${p.cible} (${p.tenu})`,
    ability: "con",
    dc: concentrationSaveDc(p.degats),
    effect: { on_fail: rien, on_success: { ...rien, conditions: [] }, ...(p.avantage ? { roll_mode: "advantage" as const } : {}), concentration: { label: p.tenu } },
  };
}
