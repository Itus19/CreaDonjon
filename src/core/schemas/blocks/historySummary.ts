import { FORCES_DE_LANGUE, POLITIQUES_DES_LANGUES } from "../../worldgen/parlers";
import { FAMILLES_NEGOCIEES } from "../../worldgen/approvisionnement";
import { CORPS_MAX, GENRES_DE_CORPS, MAISONS_MAX } from "../../worldgen/corps";
import { FINS_DE_PACTE, GENRES_DE_PACTE, MEMBRES_MAX } from "../../worldgen/pactes";
import { MARCHES_AUX_CAPTIFS, PART_ASSERVIE_MAX, zLoiDeServitude } from "../../worldgen/servitude";
import { CLASSES, CLES_D_INSTITUTIONS, INSTITUTIONS_MAX, ORIGINES_D_INSTITUTION, STATUTS_DE_GUILDE } from "../../worldgen/societe";
import { DEGRES } from "../../worldgen/contestation";
import { zVestige } from "../../worldgen/politiqueEnVille";
import { VESTIGES_MAX, zRegimeGarde } from "../../worldgen/regimeAxes";
import { FAMILLES_DE_DENREES } from "../../economie/familles";
import { POLITIQUES } from "../../economie/politiques";
import { ELIGIBLES, LOIS_DE_SUCCESSION, RAISONS_DE_CRISE } from "../../worldgen/succession";
import { NATURES_DE_RUINE } from "../../worldgen/milieu";
import { z } from "zod";
import { GENRES_DE_PASSAGE, SEMAINES_PAR_AN } from "../../worldgen/passages";
import { CAUSES_DE_BANDE, GENRES_DE_BANDE } from "../../worldgen/bandes";
import { RAISONS, zSiegeTenu } from "../../worldgen/sieges";
import { zFaitsDeFoi } from "../../worldgen/doctrineFaits";
import { CLES_D_ECARTS, ECARTS_MAX, FOIS_MAX, STATUTS_DE_FOI } from "../../worldgen/courants";
import { zLangue } from "../../worldgen/langue";
import { FORMES_DE_MARQUE, MARQUES_MAX } from "../../worldgen/violence";
import { zIntimates } from "../../worldgen/intime";
import { ASSIETTES, COLLECTORS, TAX_FORMS } from "../../worldgen/finances";
import { COMMANDS, LEVIES } from "../../worldgen/armes";
import { POSTES } from "../../worldgen/depense";
import { zMores } from "../../worldgen/moeurs";
import { NB_NOUVELLES_VALEURS, zValues } from "../../worldgen/valeurs";
import { CONDUITES, GENRES_DE_PUISSANCE } from "../../worldgen/puissances";
import { TEINTES } from "../../nature/teintes";
import { SAVOIRS } from "../../worldgen/savoirs";
import { CLES_DE_TRACES, CRISES, TRACES_MAX } from "../../worldgen/reponses";

/**
 * V3.2-193 (spec §7.2) — le résumé compact de l'histoire simulée, gardé dans
 * le bloc `generated_world` (MJ seulement). En tableaux plutôt qu'en objets,
 * pour tenir en peu d'octets : chaque partie copie son monde (ADR 0126). Le
 * détail complet n'est pas stocké : il se recalcule depuis la graine.
 *
 * Les positions de chaque tuple sont nommées dans les types ci-dessous ; le
 * code qui les lit passe par ces noms (`villeDuResume`, `etatDuResume`).
 */

const zId = z.string().min(1).max(120);
const zStatutLegal = z.number().int().min(0).max(4);
const zAnnee = z.number().int();
/** V4-375 — un peuple, par son rang dans `languages.peoples`. */
const zRangDePeuple = z.number().int().min(0).max(499);
const zRang = (liste: readonly unknown[]) => z.number().int().min(0).max(liste.length - 1);

/** `[année, État]` : un maître successif ; `null` : la ville est libre. */
const zMaitre = z.tuple([zAnnee, zId.nullable()]);

/**
 * Les genres de fléau, par leur rang : le résumé écrit le rang, pas le nom,
 * pour peser moins (V3.2-193 : 110 Ko de fléaux sur 229 avec les noms, pour
 * Anteau à 2 000 ans). Un genre nouveau s'ajoute à la fin, jamais au milieu.
 */
export const GENRES_DE_FLEAU = ["epidemic", "famine", "flood", "storm", "earthquake", "fire", "locusts", "eruption", "ruin", "land_ruined", "magic_disaster"] as const;

/**
 * Une ville qui a existé : `[ville, fondation, maîtres successifs, population
 * la plus haute, son année, abandon, refondation, fléaux (à plat : année,
 * rang dans `GENRES_DE_FLEAU`, année, rang…, les huit plus graves, sans
 * doublon), peuples au présent ([peuple, part], dès 5 %)]`.
 */
export const zResumeVille = z.tuple([
  zId,
  zAnnee.nullable(),
  z.array(zMaitre).max(400),
  z.number().int().nonnegative(),
  zAnnee.nullable(),
  zAnnee.nullable(),
  zAnnee.nullable(),
  z.array(z.number().int()).max(16),
  z.array(z.tuple([zId, z.number().min(0).max(1)])).max(20),
]);

/**
 * Un État, présent ou disparu : `[État, nom, naissance, mort, cause,
 * capitales successives ([année, ville]), plus grande étendue ([année,
 * villes]), villes à son sommet (seulement pour un royaume disparu)]`.
 */
export const zResumeEtat = z.tuple([
  zId,
  z.string().min(1).max(160),
  zAnnee.nullable(),
  zAnnee.nullable(),
  z.string().max(40).nullable(),
  z.array(z.tuple([zAnnee, zId])).max(200),
  z.tuple([zAnnee.nullable(), z.number().int().nonnegative()]),
  z.array(zId).max(2_000),
]);

/**
 * Une ruine au présent : `[ville, nom, emplacement ([ville de la carte la
 * plus proche, km], `null` pour une ville de la carte), fondation, abandon,
 * cause, dernier maître]`.
 */
export const zResumeRuine = z.tuple([
  zId,
  z.string().min(1).max(120),
  z.tuple([zId, z.number().nonnegative()]).nullable(),
  zAnnee.nullable(),
  zAnnee,
  z.string().max(40).nullable(),
  zId.nullable(),
]);

/**
 * L'identifiant d'un fait de la frise (`idOf`). Celui d'une guerre nomme tous
 * ses camps : à douze États, il passe déjà 200 caractères.
 */
export const zIdDeFait = z.string().min(1).max(2_000);

/** Une rancune d'État au présent (V3.2-191) : `[qui la garde, contre qui, la ville en cause ou null, poids, l'événement qui l'a fait naître]`. */
export const zResumeRancune = z.tuple([zId, zId, zId.nullable(), z.number().nonnegative(), z.string().max(2_000)]);

/**
 * V3.2-195 (spec §7.5) — le présent d'une ville que l'histoire a frappée
 * récemment : `[ville, famine ([début, fin ou null si elle dure, force de 0
 * à 1, événement]) ou null, épidémie ([début, fin ou null, événement]) ou
 * null, réfugiés arrivés depuis dix ans]`. Une ville épargnée n'y est pas.
 */
const zFleauPresent = z.tuple([zAnnee, zAnnee.nullable(), z.number().min(0).max(1), z.string().max(200)]);
const zEpidemiePresente = z.tuple([zAnnee, zAnnee.nullable(), z.string().max(200)]);
const zCentiemes = z.number().int().min(0).max(1_000);
export const zPresentVille = z.tuple([zId, zFleauPresent.nullable(), zEpidemiePresente.nullable(), z.number().int().nonnegative()]);

/** V3.2-195 — un État vivant au présent : `[État, stabilité de 0 à 1, la guerre qu'il mène (événement) ou null]`. */
export const zPresentEtat = z.tuple([zId, z.number().min(0).max(1), z.string().max(2_000).nullable()]);

/** V3.2-195 — une région au présent : `[région, écart de température de l'année en °C, sécheresse en cours (0 ou 1)]`. */
export const zPresentRegion = z.tuple([zId, z.number(), z.union([z.literal(0), z.literal(1)])]);

/**
 * V4-84 — une guerre en cours au présent : `[attaquants, défenseurs, villes
 * prises dans l'année]`. Le commerce en a besoin pour savoir quelles routes
 * elle ferme : l'identifiant de la guerre (`zPresentEtat`) ne dit pas les camps.
 */
export const zPresentGuerre = z.tuple([z.array(zId).max(200), z.array(zId).max(200), z.array(zId).max(500)]);

/**
 * V4-215 (§13.3) — ceux qui viennent dans une ville : `[genre (rang dans
 * GENRES_DE_PASSAGE), ville où ils arrivent, semaines de l'année ou null tant
 * que le fléau dure, la ville fuie ou la foi suivie (nom) ou null]`. Seulement
 * ce que la ville voit : foire, pèlerinage, réfugiés. Le reste du calendrier
 * se recalcule de l'instantané.
 */
export const zPresentPassage = z.tuple([
  z.number().int().min(0).max(GENRES_DE_PASSAGE.length - 1),
  zId,
  z.array(z.number().int().min(0).max(SEMAINES_PAR_AN - 1)).max(4).nullable(),
  z.string().min(1).max(200).nullable(),
]);

/**
 * V4-216 (§13.4) — une bande qui tient des routes au présent : `[identifiant,
 * genre (rang dans GENRES_DE_BANDE), cause (rang dans CAUSES_DE_BANDE), ville
 * d'origine, effectif, chefs (celui du moment et ses successeurs), villes au
 * bout de ses routes (identifiant et nom), nom de la ville d'origine]`.
 */
export const zPresentBande = z.tuple([
  zId,
  z.number().int().min(0).max(GENRES_DE_BANDE.length - 1),
  z.number().int().min(0).max(CAUSES_DE_BANDE.length - 1),
  zId,
  z.number().int().min(0),
  z.array(z.string().min(1).max(120)).min(1).max(3),
  z.array(z.tuple([zId, z.string().min(1).max(200)])).max(4),
  z.string().min(1).max(200),
]);

export const zHistoryPresent = z.object({
  towns: z.array(zPresentVille).max(5_000),
  states: z.array(zPresentEtat).max(2_000),
  regions: z.array(zPresentRegion).max(5_000),
  /** V4-84 — absent d'un résumé écrit avant ce ticket : chaque État en guerre resserre alors ses routes sans les fermer. */
  wars: z.array(zPresentGuerre).max(500).optional(),
  /**
   * V4-35 (specs/histoire-du-monde.md §14) — les mœurs, en dixièmes : celles
   * des villes qui vivent, et celles dont chaque peuple est parti. Absent d'un
   * résumé écrit avant ce ticket : le jeu garde son comportement d'avant.
   */
  mores: z.object({ towns: z.array(z.tuple([zId, zMores])).max(5_000), peoples: z.array(z.tuple([zId, zMores])).max(500) }).optional(),
  /** V4-49 : les usages de l'intime des villes qui vivent, en dixièmes. Facultatif, comme les mœurs. */
  intimates: z.array(z.tuple([zId, zIntimates])).max(5_000).optional(),
  /**
   * V4-270 (specs/societes.md §1.15) — les dix-huit valeurs nouvelles, en
   * dixièmes : celles du départ de chaque peuple, celles de la capitale de
   * chaque État vivant, et pour chaque ville seulement ce qui s'écarte de la
   * capitale de son État (`[rang, dixièmes]`, trois dixièmes ou plus ; toutes
   * celles qui ne sont pas nulles pour une ville sans État). Facultatif.
   */
  values: z
    .object({
      peoples: z.array(z.tuple([zId, zValues])).max(500),
      states: z.array(z.tuple([zId, zValues])).max(2_000),
      towns: z.array(z.tuple([zId, z.array(z.tuple([z.number().int().min(0).max(NB_NOUVELLES_VALEURS - 1), z.number().int().min(-10).max(10)])).max(NB_NOUVELLES_VALEURS)])).max(5_000),
    })
    .optional(),
  /** V4-215 — absent d'un résumé écrit avant ce ticket. */
  passages: z.array(zPresentPassage).max(10_000).optional(),
  /** V4-216 — absent d'un résumé écrit avant ce ticket. */
  bands: z.array(zPresentBande).max(80).optional(),
  /**
   * V4-289 — ce que chaque bande qui pille prend des routes qu'elle tient, en
   * centièmes (`[bande, part prise]`), et les paires d'États dont l'un ne laisse
   * rien passer vers l'autre, hors des guerres. Absents d'un résumé écrit avant.
   */
  tolls: z.array(z.tuple([zId, z.number().int().min(0).max(100)])).max(64).optional(),
  embargoes: z.array(z.tuple([zId, zId])).max(5_000).optional(),
  /**
   * V4-32 (specs/histoire-du-monde.md §30) — de quels peuples descendent les
   * gens : la graine du monde, ses peuples (`[peuple, climat de son pays en °C
   * ou null]`), et par ville ses lignées à plat (rang du peuple, pour cent,
   * rang, pour cent…), dès 3 %. Absent d'un résumé écrit avant.
   */
  ancestry: z
    .object({
      seed: z.number().int().min(0).max(0xffffffff),
      peoples: z.array(z.tuple([zId, z.number().int().min(-100).max(100).nullable()])).max(500),
      towns: z.array(z.tuple([zId, z.array(z.number().int().min(0).max(500)).max(80)])).max(5_000),
    })
    .optional(),
  /**
   * V4-36 (spec §15) — ce que les crises ont laissé à chaque ville, la trace la plus vive d'abord : `[rang de la trace, année, rang de la crise, 1 si
   * elle vient d'ailleurs]`. Une ville sans trace n'y est pas. Absent d'un résumé écrit avant ce ticket.
   */
  traces: z.array(z.tuple([zId, z.array(z.tuple([z.number().int().min(0).max(CLES_DE_TRACES.length - 1), zAnnee, z.number().int().min(0).max(CRISES.length - 1), z.union([z.literal(0), z.literal(1)])])).max(TRACES_MAX)])).max(5_000).optional(),
  /** V4-40 — les terres qui ont cédé et ne se sont pas remises : `[ville, rang dans NATURES_DE_RUINE, année]`. */
  land: z.array(z.tuple([zId, z.number().int().min(0).max(NATURES_DE_RUINE.length - 1), zAnnee])).max(5_000).optional(),
  /**
   * V4-328 (`specs/societes.md` §4) — les villes dont les maisons vivent un cas qui sort de l'ordinaire :
   * `[ville, terre (0 suffit, 1 manque, 2 abonde), 1 si les hommes sont au loin, 1 si l'on y a faim depuis cinq ans]`.
   * Présent, même vide, dans un monde où la parenté vit ; absent sinon.
   */
  /** V4-337 : la règle de l'envers vaut dans ce monde ; absent : les morceaux d'avant. */
  shadow: z.literal(1).optional(),
  /** V4-344 : le réglage `savoirs` vit dans ce monde ; la magie courante y change la loi (§8.7). Absent au réglage « simple ». */
  knowledge: z.literal(1).optional(),
  /**
   * V5-38 — les sorts que l'histoire a trouvés : `[clé, nom, coût, année, ville, qui]`, dans l'ordre des trouvailles ; puis, par rang dans cette
   * liste, ce que tient chaque ville en vie et ce que garde chaque ruine. Un sort qu'aucune ville ne tient est perdu. Absent d'un monde sans catalogue de sorts.
   */
  spells: z
    .object({
      found: z.array(z.tuple([z.string().min(1).max(120), z.string().min(1).max(200), z.number().int().min(0).max(60), zAnnee, zId, z.string().min(1).max(200)])).max(3_000),
      towns: z.array(z.tuple([zId, z.array(z.number().int().min(0).max(2_999)).max(120)])).max(5_000),
      ruins: z.array(z.tuple([zId, z.array(z.number().int().min(0).max(2_999)).max(12)])).max(5_000),
    })
    .optional(),
  /** V4-346 : le réglage `parole` vit dans ce monde ; la loi y punit la sédition là où le pouvoir tait (§9.3). Absent au réglage « simple ». */
  speech: z.literal(1).optional(),
  /** V5-80 : le réglage `fois` vit dans ce monde : une foi s'y juge à ses rites (`histoire-du-monde.md` §25.8). Absent au réglage « simple ». */
  worship: z.literal(1).optional(),
  /** V4-271 : le réglage `coutumes` vit dans ce monde : on y voit et on y juge les usages (`societes.md` §1.12). Absent au réglage « discrètes ». */
  customs: z.literal(1).optional(),
  /**
   * V4-375 (`specs/societes.md` §1.10) — qui parle quoi : les peuples (`[id, nom, celui dont il est né]`), puis par rang de peuple la langue
   * de commerce de chaque région, celle de cour de chaque État, celle de culte de chaque religion, et les langues savantes. Absent au réglage « simple ».
   */
  languages: z
    .object({
      /** `[clé, nom, mère]`, et V4-381 : `[…, seconde mère, année de la mort]` pour une langue née de deux autres, ou morte. */
      peoples: z.array(z.tuple([zId, z.string().min(1).max(200), zId.nullable(), zId.nullable().optional(), zAnnee.nullable().optional()])).max(500),
      trade: z.array(z.tuple([zId, zRangDePeuple])).max(5_000),
      courts: z.array(z.tuple([zId, zRangDePeuple])).max(2_000),
      cults: z.array(z.tuple([z.string().min(1).max(240), zRangDePeuple])).max(1_000),
      scholarly: z.array(z.tuple([z.string().min(1).max(60), zRangDePeuple])).max(12),
      /** V4-380 — le rang de la force de chaque langue de `peoples`, et ce qu'on parle dans chaque ville, la première d'abord : `[langues, villes]` ; le groupe sans ville est celui de toutes les villes que la liste ne nomme pas. Absents d'un résumé plus ancien : une ville y parle comme ses peuples. */
      strength: z.array(zRang(FORCES_DE_LANGUE)).max(500).optional(),
      /** V4-382 — en troisième, la part de chaque langue ville par ville, un chiffre chacune (en dixièmes, 9 au plus). Absente d'un groupe d'une seule langue. */
      towns: z.array(z.tuple([z.array(zRangDePeuple).min(1).max(7), z.array(zId).max(5_000), z.string().regex(/^\d+$/).max(35_000).optional()])).max(5_000).optional(),
      /** V4-425 — ce que chaque État fait des langues de ses gens, en rang ; un État absent laisse faire. */
      laws: z.array(z.tuple([zId, zRang(POLITIQUES_DES_LANGUES)])).max(2_000).optional(),
      /** V4-381 — les ruines où l'on parlait en dernier autre chose que la langue du peuple que la carte y met : `[langue, villes]`. */
      ruins: z.array(z.tuple([zRangDePeuple, z.array(zId).max(5_000)])).max(500).optional(),
    })
    .optional(),
  /** V4-338 : `[État, ce que les trafics versent à sa garde (0 à 10), []]` ou `[ville, 0, les interdits qu'une rafle y a visés depuis moins de dix ans]`. */
  shadows: z.array(z.tuple([zId, z.number().int().min(0).max(10), z.array(z.string().max(200)).max(40)])).max(5_000).optional(),
  /**
   * V4-349 (`specs/societes.md` §10) — ce que chaque ville a pour fixer le prix d'un service, en centièmes : `[ville, sa richesse rapportée à
   * la moyenne du monde, ce que valent les vivres, le prix du travail à la journée, celui du travail qualifié]`, et V4-350 : 1 là où la terre
   * est à la commune, 2 là où l'emprise du trône est à son plus haut. Absent au réglage « simple ».
   */
  services: z.array(z.tuple([zId, zCentiemes, zCentiemes, zCentiemes, zCentiemes, z.union([z.literal(1), z.literal(2)]).optional()])).max(5_000).optional(),
  /**
   * V4-334 (`specs/societes.md` §5.11) — comment on travaille dans chaque ville : `[ville, cinq chiffres par secteur]` (secteur, propriétaire,
   * lien, qui fixe le prix, droit d'exercer, en rangs), le secteur qui pèse le plus d'abord. Absent au réglage « simple ».
   */
  labour: z.array(z.tuple([zId, z.string().regex(/^(?:[0-4][0-6][0-8][0-3][0-2]){0,5}$/)])).max(5_000).optional(),
  /**
   * V4-342 (`specs/societes.md` §7.8) — ce que chaque État prend et ce qu'il en fait, en rangs : `[État, assiette, forme, percepteur, levée,
   * commandement, les postes payés, les postes coupés, 1 si l'armée attend sa solde]` ; et les villes qu'une garnison tient. Jamais un trésor.
   */
  finances: z
    .object({
      states: z.array(z.tuple([zId, zRang(ASSIETTES), zRang(TAX_FORMS), zRang(COLLECTORS), zRang(LEVIES), zRang(COMMANDS), z.array(zRang(POSTES)).max(POSTES.length), z.array(zRang(POSTES)).max(POSTES.length), z.union([z.literal(0), z.literal(1)])])).max(2_000),
      garrisons: z.array(zId).max(5_000),
    })
    .optional(),
  /** V4-332 : un cinquième nombre, la part des possédants du travail en centièmes, là où le monde lit le travail. */
  kinship: z
    .array(z.union([z.tuple([zId, z.number().int().min(0).max(2), z.union([z.literal(0), z.literal(1)]), z.union([z.literal(0), z.literal(1)])]), z.tuple([zId, z.number().int().min(0).max(2), z.union([z.literal(0), z.literal(1)]), z.union([z.literal(0), z.literal(1)]), z.number().int().min(0).max(100)])]))
    .max(5_000)
    .optional(),
  /** V4-387 — le réglage « un enfant par un rite », dans un monde où la parenté vit ; absent : aucun. */
  rites: z.enum(["rare", "common"]).optional(),
  /**
   * V4-277 (specs/societes.md §2) — le régime de chaque État vivant : `[État, ses huit axes, ses vestiges, ce qu'on y conteste]`, une contestation
   * étant `[ville, groupe, nom, loi, degré, année]`. Absent d'un monde au réglage « simple ».
   */
  regimes: z.array(z.tuple([zId, zRegimeGarde, z.array(zVestige).max(VESTIGES_MAX), z.array(z.tuple([zId, z.string().min(1).max(200), z.string().min(1).max(200).nullable(), z.string().min(1).max(200), z.number().int().min(0).max(DEGRES.length - 1), zAnnee])).max(4)])).max(2_000).optional(),
  /**
   * V4-279 (specs/societes.md §3) — ce qui lie les États vivants : `[genre, membres, contre qui, depuis]`. Une tutelle nomme qui est tenu,
   * puis qui tient. Absent d'un monde au réglage « simple ».
   */
  pacts: z.array(z.tuple([z.enum(GENRES_DE_PACTE), z.array(zId).min(2).max(MEMBRES_MAX), zId.nullable(), zAnnee])).max(500).optional(),
  /** V4-279 (§3.5) — les corps qui ne sont d'aucun État : `[genre, ville du siège, ses maisons, depuis, la foi d'une Église ou d'une confrérie, les États qui en sont (celui d'une charte), le nom de cette ville]`. */
  bodies: z.array(z.tuple([z.enum(GENRES_DE_CORPS), zId, z.array(zId).min(1).max(MAISONS_MAX), zAnnee, zId.nullable(), z.array(zId).max(12), z.string().min(1).max(200).optional()])).max(CORPS_MAX).optional(),
  /**
   * V4-279 (§3.7) — les accords d'approvisionnement qui tiennent : `[denrée, qui achète, qui livre, la route, depuis]`, la route allant de la capitale
   * servie à la ville qui livre ; et ceux qui ont rompu depuis peu : `[denrée, qui achète, qui livre, la route, l'année, la raison, le rang du lien coupé ou −1, la bande]`.
   */
  supplies: z.array(z.tuple([z.enum(FAMILLES_NEGOCIEES), zId, zId, z.array(zId).min(2).max(200), zAnnee])).max(48).optional(),
  brokenSupplies: z.array(z.tuple([z.enum(FAMILLES_NEGOCIEES), zId, zId, z.array(zId).min(2).max(200), zAnnee, z.enum(FINS_DE_PACTE), z.number().int().min(-1), zId.nullable()])).max(500).optional(),
  /**
   * V4-44 (spec §23) — le trône de chaque État vivant : `[État, rang de la loi, rang de qui peut régner, le trouble en cours]`, le trouble étant
   * `[0 régence ou 1 crise, année, rang de la raison ou −1]`. Absent d'un résumé écrit avant ce ticket.
   */
  thrones: z
    .array(
      z.tuple([
        zId,
        z.number().int().min(0).max(LOIS_DE_SUCCESSION.length - 1),
        z.number().int().min(0).max(ELIGIBLES.length - 1),
        z.tuple([z.union([z.literal(0), z.literal(1)]), zAnnee, z.number().int().min(-1).max(RAISONS_DE_CRISE.length - 1)]).nullable(),
      ])
    )
    .max(2_000)
    .optional(),
  /**
   * V4-50 (spec §24) — les violences dont une ville porte la marque, la plus vive d'abord : `[année, rang de la forme, force de 1 à 10, État qui l'a
   * faite, peuple visé]`. Une ville sans marque n'y est pas.
   */
  scars: z.array(z.tuple([zId, z.array(z.tuple([zAnnee, z.number().int().min(0).max(FORMES_DE_MARQUE.length - 1), z.number().int().min(1).max(10), zId.nullable(), zId.nullable()])).max(MARQUES_MAX)])).max(5_000).optional(),
  /**
   * V4-219 (spec §13.6) — la servitude : la loi de chaque État vivant (ses huit formes, 0 interdite, 1 tolérée, 2 admise), et les villes où des gens
   * sont tenus ou vendus : `[ville, centièmes de la ville, État d'où vient le plus grand nombre, rang du marché]`. Absent d'un résumé plus ancien.
   */
  bondage: z
    .object({
      laws: z.array(z.tuple([zId, zLoiDeServitude])).max(2_000),
      towns: z.array(z.tuple([zId, z.number().int().min(0).max(100 * PART_ASSERVIE_MAX), zId.nullable(), z.number().int().min(0).max(MARCHES_AUX_CAPTIFS.length - 1)])).max(5_000),
    })
    .optional(),
  /**
   * V4-39 (spec §27) — la société de chaque ville qui vit : `[ville, parts de ses cinq classes (centièmes),
   * institutions]`, une institution étant `[rang au catalogue, année, poids de 1 à 10, rang de l'origine]`, et d'une maison d'aventure le rang de son statut (V4-352). Absent d'un résumé plus ancien.
   */
  societies: z
    .array(
      z.tuple([
        zId,
        z.array(z.number().int().min(0).max(100)).length(CLASSES.length),
        z.array(z.tuple([z.number().int().min(0).max(CLES_D_INSTITUTIONS.length - 1), zAnnee, z.number().int().min(1).max(10), z.number().int().min(0).max(ORIGINES_D_INSTITUTION.length - 1), z.number().int().min(0).max(STATUTS_DE_GUILDE.length - 1).optional()])).max(INSTITUTIONS_MAX),
        // V4-355 : la guilde y est interdite, et des affiches passent sous le manteau. Une affaire de l'ombre : `villeSansLEnvers`.
        z.literal(1).optional(),
      ])
    )
    .max(5_000)
    .optional(),
  /**
   * V4-52 (spec §25) — les courants encore suivis : `[identifiant, nom, sa famille (`null` : une religion mère), rangs de ses écarts]` ; et ce que
   * pratique chaque ville, le premier d'abord : `[rang dans creeds, part en dixièmes, rang du statut]`. Absents d'un résumé écrit avant ce ticket.
   */
  creeds: z.array(z.tuple([zId, z.string().min(1).max(200), z.string().min(1).max(200).nullable(), z.array(z.number().int().min(0).max(CLES_D_ECARTS.length - 1)).max(ECARTS_MAX)])).max(1_000).optional(),
  faiths: z.array(z.tuple([zId, z.array(z.tuple([z.number().int().min(0).max(999), z.number().int().min(1).max(10), z.number().int().min(0).max(STATUTS_DE_FOI.length - 1)])).max(FOIS_MAX)])).max(5_000).optional(),
  /** V4-384 (spec §25.7) — de quoi déduire les dieux, les dogmes et les rites de chaque foi, au même rang que `creeds`. Absent d'un résumé écrit avant ce ticket. */
  doctrines: z.array(zFaitsDeFoi).max(1_000).optional(),
  /** V4-42 (spec §26) — les puissances en place : `[ville du siège, rang du genre, rang de la conduite, année, nom, les villes qu'elle tient]`. V4-360 : puis, si elle creuse un grand donjon, la ville qui en vit. */
  powers: z.array(z.tuple([zId, z.number().int().min(0).max(GENRES_DE_PUISSANCE.length - 1), z.number().int().min(0).max(CONDUITES.length - 1), zAnnee, z.string().min(1).max(120), z.array(zId).max(200), zId.optional()])).max(200).optional(),
  /** V4-42 — la place de la magie dans les villes, en dixièmes ; une ville absente n'en a presque pas. */
  magic: z.array(z.tuple([zId, z.number().int().min(1).max(10)])).max(5_000).optional(),
  /** V4-42 — les terres marquées : `[ville ou ruine, 1 sacrée ou 0 maudite, année]`. */
  hallows: z.array(z.tuple([zId, z.union([z.literal(0), z.literal(1)]), zAnnee])).max(5_000).optional(),
  /** V4-42 — ce qui a marqué la magie des terres depuis trois siècles, pour l'empreinte : `[lieu, rang dans GENRES_DE_PRODIGE, début, fin ou null, rang de la teinte]`. */
  prodigies: z.array(z.tuple([zId, z.number().int().min(0).max(3), zAnnee, zAnnee.nullable(), z.number().int().min(0).max(TEINTES.length - 1)])).max(5_000).optional(),
  /**
   * V4-48 (spec §18) — les États dont la monnaie a perdu de sa valeur : le
   * niveau de leurs prix (1 : l'ordinaire, non écrit), et l'événement où ils
   * ont commencé à rogner leurs pièces. Absent d'un résumé écrit avant ce ticket.
   */
  money: z.array(z.tuple([zId, z.number().min(1).max(4), z.string().min(1).max(200)])).max(2_000).optional(),
  /**
   * V4-87 (spec §28) — les édits en vigueur : `[État, rang de la politique, rang de la famille de denrées, année]`.
   * Absent quand aucun État n'en a, et d'un résumé écrit avant ce ticket.
   */
  edicts: z.array(z.tuple([zId, z.number().int().min(0).max(POLITIQUES.length - 1), z.number().int().min(0).max(FAMILLES_DE_DENREES.length - 1), zAnnee])).max(6_000).optional(),
  /**
   * V4-217 (spec §13.5) — par État, le statut de ses quatre commerces de
   * l'ombre (rangs de `STATUTS_LEGAUX`, dans l'ordre de
   * `COMMERCES_DE_L_OMBRE`) ; par ville qui s'écarte de l'ordinaire, la part
   * de ceux qui consomment et le poids du vice, en centièmes. Absent d'un
   * résumé écrit avant.
   */
  vice: z
    .object({
      states: z.array(z.tuple([zId, z.tuple([zStatutLegal, zStatutLegal, zStatutLegal, zStatutLegal])])).max(2_000),
      towns: z.array(z.tuple([zId, z.number().int().min(0).max(40), z.number().int().min(0).max(40)])).max(5_000),
    })
    .optional(),
  /**
   * V4-79 (specs/faune-et-flore.md §6) — le gibier et les prédateurs autour
   * d'une ville, `[ville, gibier, prédateurs]` en dixièmes (10 : l'ordinaire) ;
   * une ville absente est à l'ordinaire. Absent d'un résumé écrit avant.
   */
  nature: z.array(z.tuple([zId, z.number().int().min(0).max(20), z.number().int().min(0).max(20)])).max(5_000).optional(),
});
export type HistoryPresent = z.infer<typeof zHistoryPresent>;

/**
 * V3.2-200 — une figure de l'histoire : nom (son identifiant, `figure:` + son
 * premier événement, se recalcule), genre (0 f, 1 m, 2 neutre), rôle (rang dans
 * `ROLES_DU_RESUME`), peuple, maison (identifiant, nom), État, ville,
 * naissance, mort (`null` : vivante au présent), événements (`idOf`), importance.
 */
export const ROLES_DU_RESUME = ["general", "chef", "fondateur", "heros", "guide", "prophete"] as const;
export const zResumeFigure = z.tuple([
  z.string().min(1).max(200),
  z.number().int().min(0).max(2),
  z.number().int().min(0).max(ROLES_DU_RESUME.length - 1),
  zId.nullable(),
  z.tuple([z.string().min(1).max(120), z.string().min(1).max(120)]).nullable(),
  zId.nullable(),
  zId.nullable(),
  zAnnee,
  zAnnee.nullable(),
  z.array(zIdDeFait).min(1).max(2),
  z.number().nonnegative(),
]);
export type ResumeFigure = z.infer<typeof zResumeFigure>;

/**
 * V3.2-199 — une légende : l'identifiant du fait réel (`idOf`, l'année
 * dedans), les chiffres grossis (×), le vainqueur (0 intact, 1 magnifié,
 * 2 inversé), la religion qui en est la cause, la figure au centre, le
 * décalage des années. Jamais de prose : le récit la raconte.
 */
export const zResumeLegende = z.tuple([
  zIdDeFait,
  z.number().min(1).max(10),
  z.number().int().min(0).max(2),
  zId.nullable(),
  zIdDeFait.nullable(),
  z.number().int(),
]);
export type ResumeLegende = z.infer<typeof zResumeLegende>;

/**
 * V3.2-199 — un artefact : genre (0 épée, 1 relique, 2 couronne ; V4-51 :
 * 3 bâton, 4 armure, 5 livre, 6 instrument, 7 sceau), nom, dernier lieu connu
 * (une ville ou une ruine), année du fait, figure, État. Sa puissance et sa
 * renommée ne se gardent pas : elles se redéduisent (`natureDesArtefacts.ts`).
 */
export const zResumeArtefact = z.tuple([
  z.number().int().min(0).max(7),
  z.string().min(1).max(300),
  zId,
  zAnnee,
  zIdDeFait.nullable(),
  zId.nullable(),
]);
export type ResumeArtefact = z.infer<typeof zResumeArtefact>;

/**
 * V4-43 — un lieu d'aventure : genre (`GENRES_DE_LIEU`), nom, ville de la
 * carte d'où l'on y va, distance en km, fait de la frise qui l'a vidé
 * (`idOf`), emplacement d'une ville morte, État du fait. Son contenu ne se
 * garde pas : il se redéduit, à graine fixe (`contenuDuLieu`).
 */
export const zResumeLieu = z.tuple([
  z.number().int().min(0).max(8),
  z.string().min(1).max(200),
  zId,
  z.number().nonnegative(),
  zIdDeFait,
  zId.nullable(),
  zId.nullable(),
]);
export type ResumeLieu = z.infer<typeof zResumeLieu>;

/**
 * V4-45 — un fait entre deux camps, tel qu'il s'est passé : l'événement
 * (`idOf`), le premier camp (qui attaque, qui prend, la foi qui naît), le
 * second, l'issue (0 : personne ne gagne, 1 : le premier, 2 : le second), les
 * morts de chacun, la ville en cause, l'État et le nom de la foi d'un schisme.
 * La version de chaque peuple ne se garde pas : elle se redéduit (`recits.ts`).
 */
export const zResumeRecit = z.tuple([
  zIdDeFait,
  z.array(zId).min(1).max(200),
  z.array(zId).min(1).max(200),
  z.number().int().min(0).max(2),
  z.tuple([z.number().int().nonnegative(), z.number().int().nonnegative()]).nullable(),
  zId.nullable(),
  z.tuple([zId.nullable(), z.string().min(1).max(200), z.string().min(1).max(200)]).nullable(),
]);
export type ResumeRecit = z.infer<typeof zResumeRecit>;

/**
 * V4-45 — un nom qu'un État a effacé : 0 une maison déchue, 1 un culte
 * interdit ; son identifiant, son nom, l'État, l'année, et ce qui en garde la
 * trace (une ville d'un autre État, ou un lieu d'aventure).
 */
export const zResumeEfface = z.tuple([z.union([z.literal(0), z.literal(1)]), zId, z.string().min(1).max(200), zId, zAnnee, zId.nullable(), z.string().min(1).max(160).nullable()]);
export type ResumeEfface = z.infer<typeof zResumeEfface>;

export const zHistorySummary = z.object({
  __v: z.literal(1),
  startYear: zAnnee,
  presentYear: zAnnee,
  climate: z.object({ globalAnomalyC: z.number(), centuryTrendC: z.number() }),
  towns: z.array(zResumeVille).max(5_000),
  states: z.array(zResumeEtat).max(2_000),
  ruins: z.array(zResumeRuine).max(5_000),
  grudges: z.array(zResumeRancune).max(5_000),
  /** V3.2-195 — absent d'un résumé écrit avant ce ticket : le jeu garde alors son comportement d'avant. */
  present: zHistoryPresent.optional(),
  /** V3.2-200 — les figures de l'histoire ; absent d'un résumé écrit avant ce ticket. */
  figures: z.array(zResumeFigure).max(1_000).optional(),
  /** V4-362 — le siège que tenaient des figures, et leur caractère. Absent au réglage `personnes` « effacées », et d'un résumé écrit avant. */
  seats: z.array(zSiegeTenu).max(1_000).optional(),
  /** V4-268 — la vraie raison d'un fait de figure que la simulation a décidé : `[événement, rang de la raison]` (`RAISONS`). Pour le MJ seul. Absent quand les personnes ne décident pas. */
  decided: z.array(z.tuple([z.string().min(1).max(300), z.number().int().min(0).max(RAISONS.length - 1)])).max(2_000).optional(),
  /** V3.2-199 — les légendes ; absentes d'un résumé écrit avant ce ticket. */
  legends: z.array(zResumeLegende).max(500).optional(),
  /** V3.2-199 — les artefacts ; absents d'un résumé écrit avant ce ticket. */
  artefacts: z.array(zResumeArtefact).max(200).optional(),
  /** V4-42 — les figures et les royaumes disparus qui pratiquaient la magie (leurs identifiants). Absent d'un résumé écrit avant : on le tire encore. */
  mages: z.array(z.string().min(1).max(220)).max(2_000).optional(),
  /** V4-37 (spec §16) — la langue de nommage de chaque peuple ; absente d'un résumé écrit avant ce ticket. */
  tongues: z.array(z.tuple([zId, zLangue])).max(200).optional(),
  /** V4-37 — les noms perdus des villes : `[ville, année où elle en change, ancien nom]`. */
  oldNames: z.array(z.tuple([zId, zAnnee, z.string().min(1).max(120)])).max(10_000).optional(),
  /** V4-43 — les lieux d'aventure ; absents d'un résumé écrit avant ce ticket. */
  places: z.array(zResumeLieu).max(5_000).optional(),
  /** V4-345 — le savoir que garde la ruine de chaque ville morte. Absent au réglage `savoirs` simple, et d'un résumé écrit avant ce ticket. */
  ruinLore: z.array(z.tuple([zId, z.enum(SAVOIRS)])).max(5_000).optional(),
  /** V4-45 — les faits dont chaque camp garde sa version ; absents d'un résumé écrit avant ce ticket. */
  accounts: z.array(zResumeRecit).max(500).optional(),
  /** V4-45 — les noms effacés, et qui s'en souvient ; absents d'un résumé écrit avant ce ticket. */
  erased: z.array(zResumeEfface).max(500).optional(),
});
export type HistorySummary = z.infer<typeof zHistorySummary>;
export type ResumeVille = z.infer<typeof zResumeVille>;
export type ResumeEtat = z.infer<typeof zResumeEtat>;

/** Une ville du résumé, par ses noms. */
export function villeDuResume(v: ResumeVille) {
  const [siteId, foundedYear, masters, peakPopulation, peakYear, ruinedYear, refoundedYear, scourges, peoples] = v;
  const fleaux: Array<{ year: number; kind: string }> = [];
  for (let k = 0; k + 1 < scourges.length; k += 2) fleaux.push({ year: scourges[k], kind: GENRES_DE_FLEAU[scourges[k + 1]] ?? "inconnu" });
  return { siteId, foundedYear, masters, peakPopulation, peakYear, ruinedYear, refoundedYear, scourges: fleaux, peoples };
}

/** Un État du résumé, par ses noms. */
export function etatDuResume(e: ResumeEtat) {
  const [stateId, name, bornYear, endYear, endCause, capitals, peak, peakSiteIds] = e;
  return { stateId, name, bornYear, endYear, endCause, capitals, peakYear: peak[0], peakTowns: peak[1], peakSiteIds };
}

/** V3.2-200 — une figure du résumé, par ses noms. */
export function figureDuResume(f: ResumeFigure) {
  const [name, genre, role, cultureId, house, stateId, siteId, birthYear, deathYear, events, importance] = f;
  return {
    id: `figure:${events[0]}`,
    name,
    genre: (["f", "m", "n"] as const)[genre] ?? "n",
    role: ROLES_DU_RESUME[role] ?? "heros",
    cultureId,
    houseId: house?.[0] ?? null,
    houseName: house?.[1] ?? null,
    stateId,
    siteId,
    birthYear,
    deathYear,
    events,
    importance,
  };
}
