import { z } from "zod";
import { zBlockReference } from "./reference";
import { CLES_D_ALTERATION } from "../../nature/clesDAlteration";
import { GENRES_DE_RESTES, TAILLES_DE_FOSSILE } from "../../nature/restes";
import { RESERVE_FAMILIES } from "../../nature/familles";
import { zManuel } from "../../rules/manuel";
import { zLivre } from "../../rules/etudesEtat";
import { zFabrication } from "../../rules/fabricationOuvrage";
import { zGemme, zObjetFait } from "../../butin/recette";

const zItemCommon = z.object({
  id: z.string().min(1),
  qty: z.number().nonnegative(),
  equipped: z.boolean().optional(),
  attuned: z.boolean().optional(),
  /** V5-51 : le lien est voulu, il se nouera au prochain repos (réglage `harmonisation`). Compte déjà dans la limite. */
  bonding: z.literal(true).optional(),
  slot: z.string().optional(),
  weight: z.object({ value: z.number(), unit: z.string() }).optional(),
  notes: z.string().optional(),
  // V3.2-48 (ADR 0118) : porté mais caché (un couteau sous le tablier). Ne se
  // voit pas sans indice ; absent : visible s'il est porté.
  concealed: z.boolean().optional(),
  // V3.2-50 (retour de l'auteur, 27 novembre) : l'effort fait pour le cacher, un DD secret
  // propre à l'objet. Un jet qui réussit le DD affiché peut ne pas le trouver. Absent : 15.
  conceal_dc: z.number().int().min(5).max(30).optional(),
  /**
   * V4-59 (ADR 0157) : la fiche magique posée sur l'objet de base de `ref` (une épée longue, fiche « Arme +1 ») ;
   * ses modificateurs, ses charges et ses sorts comptent, l'arme reste celle de `ref`.
   */
  magic: zBlockReference.optional(),
  /** V4-59 (ADR 0157) : le sort que porte l'objet (Parchemin de sort), reçu quand on l'obtient. */
  spell: zBlockReference.optional(),
  /**
   * V4-89 : un Parchemin de sort écrit par un personnage garde son DD de sauvegarde, son bonus d'attaque et, pour un
   * sort mineur, son niveau ; ils remplacent le tableau de la fiche (V4-59). Absent : le tableau s'applique.
   */
  scroll: z
    .object({ dc: z.number().int().min(1).max(40).optional(), attack_bonus: z.number().int().min(-10).max(30).optional(), caster_level: z.number().int().min(1).max(30).optional() })
    .optional(),
  /**
   * V4-95 : `false`, un objet magique trouvé dont on ignore encore les propriétés. Le navigateur ne reçoit
   * alors que ce qu'on en voit (`ligneVueParLeJoueur`) ; un Repos court passé à l'étudier, le sort
   * Identification ou une gorgée (potion) le font connaître. Absent : connu (les objets d'avant ce ticket).
   */
  identified: z.boolean().optional(),
  /**
   * V4-51 : un artefact de l'histoire. Son nom et sa page du wiki suivent l'objet, identifié ou non ; `id` retrouve
   * son origine dans le résumé du monde (`artefact:…`). La ligne ne dit rien de sa magie : `identified` s'en charge.
   */
  artefact: z.object({ id: z.string().min(1).max(240), name: z.string().min(1).max(300), page: z.string().min(1).max(64).optional() }).optional(),
  /** V4-95 : la malédiction de l'objet est connue de qui le porte (révélée par Identification ou par l'harmonisation). */
  curse_known: z.literal(true).optional(),
  /**
   * V4-137 (Pacte de la lame) : une arme invoquée, pas achetée. Elle disparaît quand le lien tombe (une autre arme
   * de pacte, « Rompre ») ; elle ne se vend ni ne se donne.
   */
  conjured: z.literal("pact").optional(),
  /** V4-247 (Chaudron bouillonnant de Tasha) : la règle qui l'a fait apparaître (`give_item`) ; relancée, elle reprend ce qui reste. */
  conjured_by: z.string().min(1).max(80).optional(),
  /**
   * V4-197 (brique `bond_weapon`) : l'arme est liée à cette entité par une aptitude (un rituel). Un fait de jeu qui
   * suit l'arme d'un sac à l'autre : le Désarmement ne la fait pas lâcher, la convocation (`summon_bonded`) la rend en main.
   */
  bonded_to: z.string().min(1).max(64).optional(),
  /**
   * V4-196 (G3) : d'où vient l'objet (la page du lieu, sa ville sur la carte, le jour de jeu), posé par le solo quand
   * l'objet entre dans le sac. Un objet pris à la destination depuis moins de six mois est l'« objet lié » d'une Téléportation.
   */
  taken_from: z.object({ location_id: z.string().min(1).max(64), site_id: z.string().min(1).max(64).optional(), day: z.number().int() }).optional(),
  /**
   * V4-86 : un lot de denrée en gros (`DENREES_EN_GROS`, `src/core/economie/negoce.ts`), par sa clé : il se revend au
   * cours de la ville où l'on est, chez un marchand. Absent : un objet ordinaire.
   */
  trade_good: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/).optional(),
  /**
   * V4-76 : une chose cueillie, pêchée ou prise au collet ; `qty` compte des portions. `species` (la clé du catalogue
   * de la nature) et `edible` ne sont là que si le personnage la reconnaît : sinon le nom de la ligne n'est que ses
   * signes, et la clé vit dans `inventory_item_secrets` (règle 5). V4-77 : `uses`, ce que le personnage sait en faire ;
   * une plante prise pour son sosie porte le nom et la clé du sosie, la vraie est dans le même secret.
   * V4-78 : `fresh_until`, le dernier jour de jeu où la viande ou le poisson se mange ; une peau a pour seul usage `hide`.
   * V4-99 : `sign`, ce qu'un pied altéré par la magie a d'étrange, tant qu'on ne sait pas ce que c'est (sa propriété est
   * dans `inventory_item_secrets`) ; `altered`, sa propriété une fois sue.
   */
  wild: z.object({ family: z.enum(RESERVE_FAMILIES), known: z.boolean(), species: z.string().min(1).max(80).optional(), edible: z.boolean().optional(), uses: z.array(z.string().regex(/^[a-z]+$/)).max(12).optional(), fresh_until: z.number().int().nonnegative().optional(), sign: z.string().min(1).max(200).optional(), altered: z.enum(CLES_D_ALTERATION).optional() }).optional(),
  /** V4-100 : ce qu'une bête altérée par la magie a laissé. Ni plante ni viande : rien ne s'en mange, et sa valeur se demande aux connaisseurs (V4-102). */
  remains: z
    .union([
      z.object({ kind: z.enum(GENRES_DE_RESTES), species: z.string().min(1).max(80) }),
      // V4-101 : un os de pierre, venu de la contrée `from` ; `species` n'y est qu'une fois la bête comprise (règle 5).
      z.object({ kind: z.literal("fossil"), from: z.string().min(1).max(80), size: z.enum(TAILLES_DE_FOSSILE), species: z.string().min(1).max(80).optional() }),
    ])
    .optional(),
  /** V4-345 : un livre ancien, sa langue et le lieu où il dormait ; `read`, ce qu'il porte, une fois lu seulement (règle 5). */
  book: zLivre.optional(),
  /** V5-29 : un livre qui enseigne une compétence d'un jeu de règles sans classes, jusqu'à un niveau et dans une langue. */
  manual: zManuel.optional(),
  /**
   * V4-184 (Antennes de l'oxydeur) : la pénalité de rouille de l'objet de métal, un fait de jeu (pas une valeur
   * dérivée) : −n à la CA qu'offre l'armure, −n aux jets d'attaque de l'arme. Réparation la retire.
   */
  corrosion: z.number().int().min(1).max(10).optional(),
  /**
   * V4-118 (H6) : un petit objet fabriqué par un effet (l'appareil mécanique du gnome des roches), avec sa CA et ses
   * PV. Il tombe en morceaux quand l'effet `effect` de la règle `rule` prend fin : le moteur retire alors la ligne.
   */
  crafted: z.object({ rule: z.string().min(1), effect: z.string().min(1), ac: z.number().int().min(1).max(30), hp: z.number().int().min(1).max(100) }).optional(),
  /**
   * V4-401 (ADR 0218) : la recette d'un objet assemblé (matière, facture, traits, propriétés, provenance). La base reste
   * `ref` ; tout le reste (chiffres, valeur, rareté) se recalcule (`src/core/butin/`). Absent : un objet d'avant.
   */
  made: zObjetFait.optional(),
  /** V4-430 : une gemme hors de tout chaton ; sa valeur se recalcule (`src/core/butin/gemmes.ts`), son nom est le `label`. */
  gem: zGemme.optional(),
});

/**
 * Trois natures d'objet, et il faut les trois (specs/wiki-blocs.md §4.1) :
 * une reference de regle (poids/degats/proprietes viennent de la fiche de
 * regle), une reference d'entite (a une histoire, une fiche de wiki), ou un
 * objet en ligne, promouvable en entite plus tard.
 */
const zRuleOrEntityItem = zItemCommon.extend({ ref: zBlockReference });
const zInlineItem = zItemCommon.extend({ label: z.string().min(1) });
export const zInventoryItem = z
  .union([zRuleOrEntityItem, zInlineItem])
  // V4-401 : un objet du Manuel reste une fiche, un objet assemblé porte sa recette ; et sa recette se lit sur une base du ruleset (V4-411 : ou dit la sienne, `made.base`, quand la ligne n'a qu'un nom).
  .refine((i) => !(i.made && i.magic), { message: "Un objet assemblé (`made`) ne porte pas aussi une fiche magique (`magic`)." })
  .refine((i) => !i.made || ("ref" in i ? i.ref.kind === "rule" && !i.made.base : i.made.base !== undefined), { message: "Un objet assemblé (`made`) se pose sur une base du ruleset." })
  .refine((i) => !i.gem || ("label" in i && !i.made && !i.magic), { message: "Une gemme (`gem`) est une ligne à elle seule." });
export type InventoryItem = z.infer<typeof zInventoryItem>;

const zContainer = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  contains: z.array(z.string()),
});

const zCurrency = z.object({
  pp: z.number().nonnegative(),
  gp: z.number().nonnegative(),
  ep: z.number().nonnegative(),
  sp: z.number().nonnegative(),
  cp: z.number().nonnegative(),
  /** V3.1-217 (ADR 0102) : pièces maison, par clé snake_case. Une clé inconnue du système reste affichée, comptée à 0. */
  extra: z.record(z.string().regex(/^[a-z][a-z0-9_]*$/), z.number().int().nonnegative()).optional(),
});

export const zInventoryBlockData = z.object({
  __v: z.literal(1),
  items: z.array(zInventoryItem),
  containers: z.array(zContainer),
  currency: zCurrency,
  /** V4-89 : les ouvrages en cours (fabrication) et les essais ratés de trouver des matières. Absent : aucun. */
  crafting: zFabrication.optional(),
  /** V4-407 : les propriétés d'objets assemblés que ce personnage a reconnues un jour (`src/core/butin/savoir.ts`). */
  lore: z.array(z.string().regex(/^[a-z][a-z0-9_]{0,59}$/)).max(200).optional(),
});
export type InventoryBlockData = z.infer<typeof zInventoryBlockData>;
