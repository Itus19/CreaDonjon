import { z } from "zod";
import type { MoresAxis } from "./moeurs";
import type { CleDeTrace } from "./reponses";

/**
 * V4-39 (specs/histoire-du-monde.md §27) — ce qui structure une société de
 * l'intérieur, commun à l'histoire et au jeu : ses classes, ses institutions,
 * et ce qu'une ville en montre au présent. Que des données et leurs lectures :
 * la couche vit dans `history/sim/societe.ts`. Module PUR.
 */

// ——— Les classes ———————————————————————————————————————————————————————————

/** Ceux qui possèdent, travaillent, prient, portent les armes, et ceux qu'on tient à l'écart. L'ordre est celui des données gardées. */
export const CLASSES = ["owners", "workers", "clergy", "arms", "outcasts"] as const;
export type Classe = (typeof CLASSES)[number];
export const NOM_DE_CLASSE: Record<Classe, string> = {
  owners: "qui possède",
  workers: "qui travaille",
  clergy: "qui prie",
  arms: "qui porte les armes",
  outcasts: "qu'on tient à l'écart",
};

/** Ce dont les parts d'une ville se calculent. Un axe des mœurs va de −1 à 1, une force de 0 à 1. */
export interface MesuresDeSociete {
  /** 1 : une ville ordinaire. */
  richesse: number;
  misere: number;
  piete: number;
  guerriere: number;
  /** Le commerce qui y passe : 0 (à l'écart) à 1 (port et carrefour). */
  commerce: number;
  /** Ce qui y tient des soldats : la guerre, une armée de métier, un ordre militaire. */
  garnison: number;
  /** La force de ses guildes, et celle de ses ordres religieux. */
  guildes: number;
  clerge: number;
  /** La part de gens tenus par une forme dure (V4-219) : ils sont à l'écart de tout. */
  asservis: number;
}

const borner = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/**
 * Les cinq parts d'une ville, de somme 1 (dans l'ordre de `CLASSES`). Elles ne
 * se gardent nulle part (règle 16) : elles bougent avec ce qui les fait.
 */
export function classesDe(m: MesuresDeSociete): number[] {
  const owners = 0.04 + 0.04 * borner(m.richesse - 0.5, 0, 1.5) + 0.05 * m.commerce + 0.03 * m.guildes;
  const clergy = 0.025 + 0.02 * borner(m.piete, -1, 1) + 0.03 * m.clerge;
  const arms = 0.02 + 0.015 * borner(m.guerriere, -1, 1) + 0.12 * borner(m.garnison, 0, 1);
  // Il reste toujours quelqu'un pour travailler.
  const outcasts = Math.min(0.95 - owners - clergy - arms, 0.05 + 0.25 * borner(m.misere, 0, 1) + m.asservis);
  return [owners, 1 - owners - clergy - arms - outcasts, clergy, arms, outcasts];
}

/**
 * La tension entre les classes, de 0 à 1 : beaucoup de gens à l'écart face à
 * beaucoup de biens dans peu de mains, et peu de gens d'armes pour s'interposer.
 */
export function tensionDesClasses(classes: readonly number[]): number {
  const [owners, , , arms, outcasts] = classes;
  return borner(2.2 * (outcasts - 0.05) + 1.5 * (owners - 0.08) - 0.8 * (arms - 0.02), 0, 1);
}

// ——— Les institutions ——————————————————————————————————————————————————————

/** Ce qui fait naître une institution sans crise, et ce qui la porte ensuite : la richesse, les mœurs, le commerce, la taille. */
export interface Terreau {
  population: number;
  richesse: number;
  commerce?: number;
  /** Un axe des mœurs, et la valeur (−1 à 1) qu'il lui faut au moins. */
  moeurs?: readonly [MoresAxis, number];
}

export interface InstitutionDef {
  nom: string;
  /** Une phrase pour le récit : ce qu'elle fait à la vie des gens. */
  usage: string;
  /** Ce qu'elle veut : ce qui la met en jeu dans une intrigue ou une conversation. */
  interet: string;
  classe: Classe;
  /** Les réponses à une crise (V4-36) qui la fondent ; tant que l'une vit, elle la porte. */
  traces: readonly CleDeTrace[];
  /** Sans crise : là où ce terreau est réuni. Absent : elle ne naît que d'une crise. */
  terreau?: Terreau;
  /** Les lois du royaume qui la font dissoudre. */
  contraires: readonly CleDeTrace[];
  /** Ce qu'elle change, à pleine force : le revenu de la ville, l'usure de ses savoirs, son crédit, la chance d'une révolte. */
  effets: { richesse?: number; savoirs?: number; credit?: number; revolte?: number };
  /** Qui en est, par archétype de vie : la chance à pleine force. */
  membres: Readonly<Record<string, number>>;
  /** Elle se cache : on n'en est pas au grand jour, et elle n'a pas de page publique. */
  cachee?: true;
}

const I = <K extends string>(t: Record<K, InstitutionDef>) => t;

/** L'ordre des clés est celui des données gardées (rang) : on ajoute à la fin, on ne retire jamais. */
export const INSTITUTIONS = I({
  merchant_guild: {
    nom: "Guilde marchande", classe: "owners",
    usage: "la guilde marchande y fixe les prix, les poids et qui a le droit de vendre",
    interet: "garder les routes ouvertes et la concurrence dehors",
    traces: [], terreau: { population: 3_000, richesse: 1.1, commerce: 0.5 }, contraires: [],
    effets: { richesse: 1.04, credit: 1.6 }, membres: { marchand_etabli: 0.85, marchand_ambulant: 0.25 },
  },
  craft_guilds: {
    nom: "Corps de métiers", classe: "workers",
    usage: "les corps de métiers y tiennent les ateliers, forment les apprentis et nourrissent leurs veuves et leurs veufs",
    interet: "défendre le salaire, le secret et l'ouvrage bien fait",
    traces: ["new_trades"], terreau: { population: 4_000, richesse: 1 }, contraires: ["strong_rule"],
    effets: { richesse: 1.02, revolte: 1.1 }, membres: { artisan: 0.8, personnel_de_lieu: 0.15, journalier: 0.1 },
  },
  temple_order: {
    nom: "Ordre du temple", classe: "clergy",
    usage: "un ordre y tient le temple, ses terres et ses coffres, et l'on compte avec lui",
    interet: "étendre ses terres et garder la foi des gens",
    traces: ["new_cult"], terreau: { population: 2_500, richesse: 0.9, moeurs: ["piety", 0.3] }, contraires: ["lost_faith"],
    effets: { credit: 1.4, revolte: 0.95 }, membres: { pretre: 0.8, pelerin: 0.1 },
  },
  military_order: {
    nom: "Ordre militaire", classe: "arms",
    usage: "des soldats liés par serment y ont leur maison et leurs propres chefs",
    interet: "avoir toujours un ennemi, et la solde qui va avec",
    traces: ["standing_army", "revenge_oath"], contraires: ["council"],
    effets: { revolte: 0.9 }, membres: { garde: 0.5, noble: 0.15 },
  },
  school: {
    nom: "École", classe: "clergy",
    usage: "une école y garde les savoirs, et l'on vient de loin y apprendre",
    interet: "garder ses livres, ses maîtres et sa liberté de parler",
    traces: ["medicine", "sturdy_building", "crop_rotation"], terreau: { population: 6_000, richesse: 1.2, moeurs: ["novelty", 0.2] }, contraires: ["inquisition"],
    effets: { savoirs: 0.35 }, membres: { pretre: 0.15, noble: 0.15, voyageur: 0.05 },
  },
  town_council: {
    nom: "Conseil de la ville", classe: "owners",
    usage: "un conseil y vote l'impôt et tient tête au prince quand il le faut",
    interet: "ne rien laisser décider sans lui",
    traces: ["council", "charter"], contraires: ["strong_rule"],
    effets: { revolte: 0.85 }, membres: { noble: 0.45, marchand_etabli: 0.2 },
  },
  relief_house: {
    nom: "Maison de secours", classe: "workers",
    usage: "une maison y soigne et nourrit qui n'a plus rien",
    interet: "trouver de quoi nourrir tout le monde jusqu'au printemps",
    traces: ["relief_fund", "public_granaries"], contraires: ["abandonment"],
    effets: { revolte: 0.8 }, membres: { pretre: 0.1, personnel_de_lieu: 0.1, vieillard: 0.1 },
  },
  faith_tribunal: {
    nom: "Tribunal de la foi", classe: "clergy",
    usage: "un tribunal y interroge les gens sur ce qu'ils croient, et l'on se tait devant ses greffiers",
    interet: "savoir qui pense quoi",
    traces: ["inquisition"], contraires: ["religious_peace", "lost_faith"],
    effets: { revolte: 1.1, savoirs: 1.3 }, membres: { pretre: 0.25, garde: 0.1 },
  },
  penitents: {
    nom: "Confrérie de pénitence", classe: "outcasts",
    usage: "une confrérie y va pieds nus, porte les morts en terre et reproche aux riches leurs repas",
    interet: "que le malheur ne revienne pas, quoi qu'il en coûte",
    traces: ["penance_cult"], contraires: ["lost_faith"],
    effets: { revolte: 1.05 }, membres: { pretre: 0.15, journalier: 0.15, vieillard: 0.15, pelerin: 0.25 },
  },
  smugglers: {
    nom: "Compagnie de l'ombre", classe: "outcasts",
    usage: "une compagnie sans enseigne y vend ce qui a été pris ailleurs, et personne n'a rien vu",
    interet: "que la garde regarde ailleurs",
    traces: ["raiding", "hidden_resistance"], contraires: [],
    effets: { revolte: 1.1 }, membres: { malfrat: 0.7, garde: 0.05, marchand_ambulant: 0.1, joueur: 0.15 }, cachee: true,
  },
  // V4-352 — ni crise ni terreau : elle naît des bandes chassées, si le réglage `guilde` du monde le permet.
  adventurers_hall: {
    nom: "Maison d'aventure", classe: "arms",
    usage: "une maison y affiche les primes, et qui n'a peur de rien vient y chercher de l'ouvrage",
    interet: "que le danger ne manque pas, et que les primes soient payées",
    traces: [], contraires: [],
    effets: {}, membres: { voyageur: 0.3, garde: 0.05, marchand_ambulant: 0.05, malfrat: 0.05 },
  },
});
export type CleDInstitution = keyof typeof INSTITUTIONS;
export const CLES_D_INSTITUTIONS = Object.keys(INSTITUTIONS) as CleDInstitution[];
/** Une ville en tient au plus tant à la fois. */
export const INSTITUTIONS_MAX = 4;

/** Ce qui met fin à une institution, dans l'ordre des données : le prince la dissout, la misère ou le conquérant la ruine, on l'oublie, ou la ville meurt. */
export const FINS_D_INSTITUTION = ["power", "misery", "conquest", "neglect", "ruin", "banned", "unpaid"] as const;
export type FinDInstitution = (typeof FINS_D_INSTITUTION)[number];
export const PHRASE_DE_FIN: Record<FinDInstitution, string> = {
  power: "Le prince l'a fait dissoudre.",
  misery: "La misère a vidé ses coffres.",
  conquest: "Les vainqueurs n'en ont pas voulu.",
  neglect: "Plus personne ne venait aux réunions.",
  ruin: "La ville est morte, et tout avec elle.",
  banned: "Le pouvoir ne veut plus d'armes que les siennes.",
  unpaid: "Le pouvoir n'avait plus de quoi la payer.",
};

/** Ce qui l'a fait naître sans crise. */
export const ORIGINES_D_INSTITUTION = ["crisis", "wealth", "custom", "bounty", "branch"] as const;
export type OrigineDInstitution = (typeof ORIGINES_D_INSTITUTION)[number];

// ——— Au présent ——————————————————————————————————————————————————————————————

/** V4-352 (specs/societes.md §11.2) — la place de la guilde d'aventure dans un État : interdite ; tenue par le trône ; à charte ; tolérée. */
export const STATUTS_DE_GUILDE = ["banned", "state_run", "chartered", "tolerated"] as const;
export type StatutDeGuilde = (typeof STATUTS_DE_GUILDE)[number];

export const zInstitutionPresente = z.object({
  key: z.enum(CLES_D_INSTITUTIONS as [CleDInstitution, ...CleDInstitution[]]),
  since: z.number().int(),
  /** Son poids dans la ville, de 1 à 10 ; jamais montré en nombre. */
  force: z.number().int().min(1).max(10),
  origin: z.enum(ORIGINES_D_INSTITUTION),
  /** V4-352 — d'une maison d'aventure : sa place dans l'État d'ici. */
  status: z.enum(STATUTS_DE_GUILDE).optional(),
});
export type InstitutionPresente = z.infer<typeof zInstitutionPresente>;

/** Une société au présent : les parts de ses classes (centièmes, dans l'ordre de `CLASSES`), et ses institutions, la plus forte d'abord. */
export const zSocietePresente = z.object({
  classes: z.array(z.number().int().min(0).max(100)).length(CLASSES.length),
  institutions: z.array(zInstitutionPresente).max(INSTITUTIONS_MAX),
  /** V4-355 — la guilde d'aventure, interdite, y affiche encore sous le manteau. Jamais envoyé à l'écran. */
  guild_hidden: z.literal(true).optional(),
});
export type SocietePresente = z.infer<typeof zSocietePresente>;

/** Les parts en centièmes, de somme 100 : le reste va à qui travaille. */
export function enCentiemes(classes: readonly number[]): number[] {
  const c = classes.map((x) => Math.max(0, Math.round(100 * x)));
  c[1] += 100 - c.reduce((s, x) => s + x, 0);
  return c;
}
