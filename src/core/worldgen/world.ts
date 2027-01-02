import { CRANS_DE_CANALISATION } from "./canalisation";
import { CRANS_DE_DIPLOMATIE } from "./pactes";
import { z } from "zod";
import { zSettlementBlockData } from "../schemas/blocks/settlement";
import { TRAVEL_TERRAINS } from "../voyage/terrain";
import { FAMILLES_DE_DENREES } from "../economie/familles";
import { BIOMES } from "./biomes";
import { JEUX_DE_RANGS } from "../rules/rangs";
import { CRANS_DE_GUILDE } from "./guilde";
import { REGLAGES_DE_L_OMBRE } from "./envers";
import { CRANS_DES_RITES, REGLAGES_DE_PARENTE } from "./parente";
import { CRANS_DE_POLITIQUE } from "./regimeAxes";
import { CRANS_DE_FINANCES } from "./finances";
import { CRANS_DE_TRAVAIL } from "./travail";
import { CRANS_DE_SAVOIRS } from "./savoirs";
import { zSortDuMonde } from "./sortsDeLaVille";
import { CRANS_DE_COUTUMES } from "./coutumes";
import { CRANS_DE_LANGUES } from "./parlers";
import { liensPossibles } from "./liens";
import { CRANS_DES_VIES } from "./filDeVieEtat";
import { CRANS_DE_PERSONNES } from "./sieges";
import { CRANS_DE_PAROLE } from "./voix";
import { CRANS_DE_FOIS } from "./courants";
import { zEspeceDePeuple } from "./longevite";
import { zRessources, zTerreDuSite } from "./milieu";

/**
 * Le monde abstrait (specs/generation-du-monde.md §9.1) : ce que le
 * simulateur d'histoire reçoit, à la place d'une carte. Des villes avec leurs
 * agrégats, les liens qui les relient, des peuples, des États, et des
 * événements imposés par le présent.
 *
 * Chaque partie a son propre monde : rien ici ne suppose une carte
 * particulière. Le format est calqué sur l'export d'Azgaar (§8.1) pour que
 * l'import (ticket G-7) le remplisse sans détour, mais on peut aussi
 * l'écrire à la main (`history/mondeEssai.ts`).
 */

const zId = z.string().trim().min(1).max(64);

export const zWorldSite = z.object({
  id: zId,
  name: z.string().trim().min(1).max(120),
  /** État actuel de la ville ; `null` pour une ville libre. */
  stateId: zId.nullable(),
  cultureId: zId.nullable(),
  settlement: zSettlementBlockData,
  /**
   * Une ville notable a sa page dès la création du monde ; les autres naissent
   * à la découverte (choix de l'auteur, 26 novembre 2026). Chez Azgaar : les
   * capitales et les cités.
   */
  notable: z.boolean().default(false),
  /** V3.2-187 — la région (une province d'Azgaar) qui partage les caprices du climat ; absente, la ville est sa propre région. */
  regionId: zId.optional(),
  /** V3.2-187 — la ville est au bord d'un fleuve (crues, V3.2-188). */
  river: z.boolean().optional(),
  /** V3.2-190 — ce que la terre de la ville produit (1 = une terre ordinaire), d'après les biens de la carte ; absent, la table par biome du noyau. */
  productivity: z.number().min(0).max(5).optional(),
  /**
   * V3.2-196 — la population que la carte donnait au présent, gardée quand
   * une absence a changé `settlement.population` : la capacité de la ville
   * dans la simulation (`indexerMonde`) se calcule toujours sur elle.
   */
  mapPopulation: z.number().int().min(0).max(10_000_000).optional(),
  /** V3.2-199 — la religion de la ville au présent, d'après la carte ; absente, la ville n'en a pas de connue. */
  religionId: zId.optional(),
  /** V5-17 — sa terre, d'après la carte ; absente (monde d'avant, ou écrit à la main), la fertilité est celle du biome. */
  land: zTerreDuSite.optional(),
  /** V5-81 — l'effort, en kilomètres, depuis le berceau de son peuple : près, la ville existe avant la chronique. */
  cradleEffortKm: z.number().min(0).max(1_000_000).optional(),
});
export type WorldSite = z.infer<typeof zWorldSite>;

/** Les trois genres de routes d'Azgaar : route, sentier, route maritime. */
export const WORLD_LINK_KINDS = ["road", "trail", "sea"] as const;

export const zWorldLink = z.object({
  a: zId,
  b: zId,
  distanceKm: z.number().positive().max(100_000),
  kind: z.enum(WORLD_LINK_KINDS),
  /** V3.2-224 — le terrain dominant du tracé (SRD « Travel Terrain ») ; absent, il se déduit des biomes des deux bouts. */
  terrain: z.enum(TRAVEL_TERRAINS).optional(),
  /**
   * V5-18 (specs/histoire-du-monde.md §35.6) — ce que le chemin coûte à
   * marcher, en kilomètres d'effort : le terrain, la pente et les gués. Écrit
   * pour les liens de terre d'un monde dont les routes naissent de l'histoire.
   */
  effortKm: z.number().positive().max(100_000).optional(),
});
export type WorldLink = z.infer<typeof zWorldLink>;

export const zWorldCulture = z.object({
  id: zId,
  name: z.string().trim().min(1).max(120),
  /** V4-37 — le peuple dont il est issu, quand la carte le dit : leurs langues se ressemblent. */
  parentId: zId.optional(),
  /** V4-41 — son espèce et ce qu'elle vit, recopiés du ruleset à la création du monde ; sans elle, une vie de référence. */
  species: zEspeceDePeuple.optional(),
  /**
   * V5-81 (ADR 0233) — l'emplacement où ce peuple est né. Écrit à la création
   * d'un monde généré, jamais pour une carte importée : l'histoire part alors
   * du peuplement de ses berceaux, sans État ni guerre datée.
   */
  cradleSiteId: zId.optional(),
});

export const zWorldState = z.object({
  id: zId,
  name: z.string().trim().min(1).max(120),
  cultureId: zId.nullable(),
  /** La capitale d'aujourd'hui ; elle est fondée avant toute autre ville de l'État. */
  capitalSiteId: zId,
});
export type WorldState = z.infer<typeof zWorldState>;

/** V3.2-187 — une région du climat (une province d'Azgaar). */
export const zWorldRegion = z.object({ id: zId, name: z.string().trim().min(1).max(120) });

/** V3.2-187 — un volcan de la carte et les villes assez proches pour souffrir de son éruption. */
export const zWorldVolcano = z.object({
  id: zId,
  name: z.string().trim().min(1).max(200),
  siteIds: z.array(zId).max(200),
});
export type WorldVolcano = z.infer<typeof zWorldVolcano>;

/**
 * V3.2-189 — un emplacement habitable sans ville au présent, où des colons
 * peuvent fonder une ville que la carte ne connaît pas (elle sera en ruine au
 * présent, V3.2-192). Relié à la ville de la carte la plus proche.
 */
export const zWorldFreeSite = z.object({
  id: zId,
  name: z.string().trim().min(1).max(120),
  cultureId: zId.nullable(),
  biome: zSettlementBlockData.shape.biome,
  regionId: zId.optional(),
  river: z.boolean().optional(),
  climate: zSettlementBlockData.shape.climate,
  productivity: z.number().min(0).max(5).optional(),
  link: z.object({ siteId: zId, distanceKm: z.number().positive().max(100_000) }),
  /** V4-40 — ce que donnent le sol et les bois, quand la carte le dit. */
  resources: zRessources.optional(),
  /** V3.2-199 — la religion de la cellule, que ses colons trouvent sur place. */
  religionId: zId.optional(),
  /** V5-17 — sa terre, d'après la carte. */
  land: zTerreDuSite.optional(),
});
export type WorldFreeSite = z.infer<typeof zWorldFreeSite>;

/** V3.2-199 — les genres d'une religion d'Azgaar (`Folk`, `Organized`, `Cult`, `Heresy`). */
export const RELIGION_KINDS = ["folk", "organized", "cult", "heresy"] as const;

/** V3.2-199 — une religion de la carte : son genre, son peuple d'origine, la ville de son centre. */
export const zWorldReligion = z.object({
  id: zId,
  name: z.string().trim().min(1).max(200),
  kind: z.enum(RELIGION_KINDS),
  cultureId: zId.nullable(),
  centerSiteId: zId.nullable(),
  /** V4-384 — sa forme (« Polytheism ») et son dieu (« Napsahaikaa, The Mother of the Word ») tels que la carte les dit. */
  form: z.string().trim().min(1).max(60).optional(),
  deity: z.string().trim().min(1).max(200).optional(),
});
export type WorldReligion = z.infer<typeof zWorldReligion>;

/** Une guerre que le présent impose (les `pack.events` d'Azgaar) ; `endYear` absent = toujours en cours. */
export const zWorldWarAnchor = z.object({
  type: z.literal("war"),
  id: zId,
  name: z.string().trim().min(1).max(200),
  startYear: z.number().int(),
  endYear: z.number().int().nullable(),
  attackers: z.array(zId).min(1),
  defenders: z.array(zId).min(1),
});
export type WorldWarAnchor = z.infer<typeof zWorldWarAnchor>;

/** V4-356 (`specs/histoire-du-monde.md` §32.10) — jusqu'où descendent les lieux d'aventure : un niveau, trois au plus, ou la table entière. */
export const CRANS_DE_PROFONDEUR = ["plats", "ordinaires", "profonds"] as const;
/** Combien de lieux prennent leur profondeur : un sur quatre, un sur deux, tous. */
export const CRANS_DES_LIEUX_PROFONDS = ["rares", "ordinaires", "nombreux"] as const;

/** V4-357 (§32.4, §32.7) — le danger d'un lieu suit le personnage, ou le lieu seul. */
export const CRANS_DE_LETALITE = ["mesuree", "monde"] as const;
/** Un niveau vidé le reste, ou se repeuple après une année, après une saison. */
export const CRANS_DE_REPEUPLEMENT = ["jamais", "lent", "vif"] as const;
/** V4-358 (§32.5) — aucune énigme, une à un niveau sur trois, une par niveau. */
export const CRANS_DES_ENIGMES = ["aucune", "quelques", "nombreuses"] as const;
/** V4-360 (§32.9) — aucun lieu à dizaines de niveaux, un au plus dans le monde, ou un par grande terre et trois au plus. */
export const CRANS_DU_GRAND_DONJON = ["aucun", "un", "plusieurs"] as const;
/** V4-404 — les armes et les armures qu'on trouve : `manual`, celles des fiches de règles ; `assembled`, tirées pièce par pièce (`core/butin/`). */
export const CRANS_DU_BUTIN = ["manual", "assembled"] as const;
/** V4-410 — un objet qui vit un haut fait s'éveille : jamais, rarement (trois fois sur cent), souvent (quinze). */
export const CRANS_DES_EVEILS = ["none", "rare", "common"] as const;

/** V4-349 — le réglage de monde des services (ADR 0208). */
export const CRANS_DES_SERVICES = ["simple", "alive"] as const;
/** V4-417 — le prix des denrées : celui des règles partout, ou selon la rareté de chaque ville (V4-85). */
export const CRANS_DES_DENREES = ["rules", "scarcity"] as const;

export const zAbstractWorld = z
  .object({
    __v: z.literal(1),
    /** Graine du monde : toute l'histoire en découle. */
    seed: z.number().int().min(0).max(0xffffffff),
    /** L'année où la chronique s'arrête et où la partie commence. */
    presentYear: z.number().int(),
    cultures: z.array(zWorldCulture).max(200),
    // Un présent libre (V4-266) garde ses cités-États : bien plus d'États qu'une carte n'en dessine.
    states: z.array(zWorldState).max(2_000),
    sites: z.array(zWorldSite).min(1).max(5_000),
    links: z.array(zWorldLink).max(20_000),
    /**
     * V5-18 (ADR 0227) — dans un monde dont les routes naissent de l'histoire,
     * les chemins que le relief permet et que personne n'a tracés (ou que plus
     * personne ne prend). Ils ne se voyagent ni ne se dessinent ; l'histoire
     * peut encore les ouvrir. `links` ne porte alors que les chemins tracés.
     */
    possibleLinks: z.array(zWorldLink).max(20_000).optional(),
    anchors: z.array(zWorldWarAnchor).max(500).default([]),
    /**
     * V4-266 (ADR 0214) — le présent sort de l'histoire : ses villes, ses États
     * et ses fois sont ceux que la simulation a produits. Écrit à la création
     * d'un monde généré, jamais changé ensuite. Absent (carte importée, monde
     * d'avant) : l'histoire aboutit au présent de la carte.
     */
    presentLibre: z.literal(true).optional(),
    /**
     * V5-17 (ADR 0227) — la terre décide des tailles : ce que nourrit une ville
     * vient de `land.terroir`, plus de la population que la carte lui donnait.
     * Écrit avec `presentLibre`, à la création d'un monde généré dont chaque
     * emplacement est le nôtre (V5-68) et a son `land` ; jamais changé, jamais lu dans un fichier.
     */
    terreLibre: z.literal(true).optional(),
    /** V4-352 — ce que l'histoire peut faire de la guilde d'aventure ; absent : aucune. */
    guilde: z.enum(CRANS_DE_GUILDE).optional(),
    /** V4-277 — des régimes qui bougent et des lois contestées ; absent : simple. */
    politique: z.enum(CRANS_DE_POLITIQUE).optional(),
    /** V4-279 — des pactes nommés entre États, à la place d'une entente chiffrée ; absent : simple. */
    diplomatie: z.enum(CRANS_DE_DIPLOMATIE).optional(),
    /** V4-328 — des maisons qui n'héritent, ne s'unissent et ne vivent pas partout pareil ; absent : simple. */
    parente: z.enum(REGLAGES_DE_PARENTE).optional(),
    /** V4-387 — des enfants nés d'un rite ; absent : aucun. L'histoire ne le lit pas. */
    rites: z.enum(CRANS_DES_RITES).optional(),
    /** V4-336 — une seule règle pour ce qui reste de tout interdit (`envers.ts`) ; absent : simple, les morceaux d'avant. */
    ombre: z.enum(REGLAGES_DE_L_OMBRE).optional(),
    /** V4-332 — des régimes de travail déduits par secteur, lus par l'histoire ; absent : simple. */
    travail: z.enum(CRANS_DE_TRAVAIL).optional(),
    /** V4-343 — seize savoirs qui exigent ce qu'il faut pour naître ; absent : simple, les onze d'avant. */
    savoirs: z.enum(CRANS_DE_SAVOIRS).optional(),
    /** V4-346 — les voix d'une ville et ce que le pouvoir fait de la parole ; absent : simple, les nouvelles d'avant. */
    parole: z.enum(CRANS_DE_PAROLE).optional(),
    /** V5-80 — une foi se juge à ses rites, selon le lieu ; absent : simple, les rapports de pouvoir seuls. */
    fois: z.enum(CRANS_DE_FOIS).optional(),
    /** V4-271 — les coutumes se voient et se jugent en partie ; absent : discrètes. L'histoire ne le lit pas. */
    coutumes: z.enum(CRANS_DE_COUTUMES).optional(),
    /** V4-356 — combien de niveaux les lieux d'aventure peuvent avoir ; absent : `plats`, un seul. L'histoire ne le lit pas. */
    profondeur: z.enum(CRANS_DE_PROFONDEUR).optional(),
    /** V4-356 — combien de lieux prennent leur profondeur ; sans objet quand ils sont plats. */
    lieuxProfonds: z.enum(CRANS_DES_LIEUX_PROFONDS).optional(),
    /** V4-357 — à quoi se mesure le danger d'un lieu d'aventure ; absent : au personnage. */
    letalite: z.enum(CRANS_DE_LETALITE).optional(),
    /** V4-357 — quand un niveau vidé se repeuple ; absent : jamais. */
    repeuplement: z.enum(CRANS_DE_REPEUPLEMENT).optional(),
    /** V4-358 — les énigmes des lieux profonds ; absent : aucune. */
    enigmes: z.enum(CRANS_DES_ENIGMES).optional(),
    /** V4-360 — les grands donjons, que creuse une puissance en place ; absent : aucun, et l'histoire est celle d'avant. */
    grandDonjon: z.enum(CRANS_DU_GRAND_DONJON).optional(),
    /** V4-404 — d'où sortent les objets ; absent : des fiches. L'histoire ne le lit pas ; un objet déjà tiré ne change plus. */
    butin: z.enum(CRANS_DU_BUTIN).optional(),
    eveils: z.enum(CRANS_DES_EVEILS).optional(),
    /** V5-37 — qui canalise dans ce monde ; absent : deux personnes sur cent au plus, comme avant ce réglage. Fixé à la création ; l'histoire le lit. */
    canalisation: z.enum(CRANS_DE_CANALISATION).optional(),
    /** V5-38 — les sorts du jeu de règles que l'histoire peut trouver : `[clé, nom, coût en points]`. Recopiés à la création, quand la magie vient du monde ; absents : l'histoire n'en trouve aucun, et elle est celle d'avant. */
    sorts: z.array(zSortDuMonde).max(3_000).optional(),
    /** V4-375 — chaque peuple a sa langue, et l'on ne se comprend pas partout ; absent : tout le monde se comprend. V4-380 : l'histoire ne le lit que pour sa couche des langues. */
    langues: z.enum(CRANS_DE_LANGUES).optional(),
    /** V4-274 — les personnes rencontrées : `figees` (absent), des photographies ; `vivantes`, leur vie avance à chaque saison. L'histoire ne le lit pas. */
    vies: z.enum(CRANS_DES_VIES).optional(),
    /** V4-362 — les figures ont un caractère, une vie et des raisons ; absent : effacées. L'histoire n'en est pas changée. */
    personnes: z.enum(CRANS_DE_PERSONNES).optional(),
    /** V4-349 — le prix des services et des gages sort de la ville (`economie/services.ts`) ; absent : simple, la table des règles. */
    services: z.enum(CRANS_DES_SERVICES).optional(),
    /** V4-417 — `rules` : les denrées au prix des règles partout ; absent : selon leur rareté, comme depuis V4-85. L'histoire ne le lit pas. */
    denrees: z.enum(CRANS_DES_DENREES).optional(),
    /** V4-340 — l'impôt, la dépense et la levée lus sur le régime de chaque État ; absent : simple, les comptes d'avant. */
    finances: z.enum(CRANS_DE_FINANCES).optional(),
    /** V4-355 — les libellés des rangs de la guilde ; absent : des lettres. */
    rangs: z.enum(JEUX_DE_RANGS).optional(),
    /** V3.2-187 — facultatifs : un monde écrit à la main tourne sans. */
    regions: z.array(zWorldRegion).max(2_000).optional(),
    volcanoes: z.array(zWorldVolcano).max(500).optional(),
    /** V3.2-189 — facultatif : sans lui, pas de villes hors carte. */
    freeSites: z.array(zWorldFreeSite).max(2_000).optional(),
    /** V3.2-199 — facultatif : sans lui, l'histoire n'a pas de religions. */
    religions: z.array(zWorldReligion).max(500).optional(),
    /**
     * V3.2-224 — les liens du voyage : un par genre (route, sentier, mer) entre
     * deux villes, avec le terrain. `links`, lui, ne garde que le plus court
     * des genres et sert l'histoire, qu'on ne change pas. Absent (carte
     * importée avant), le voyage suit `links`.
     */
    travelLinks: z.array(zWorldLink).max(40_000).optional(),
    /**
     * V4-84 — ce que chaque biome produit de chaque famille de denrées (0 à 4),
     * d'après les biens de la carte : seulement les biomes et les familles que
     * la carte nomme. Absent (monde écrit à la main, carte sans biens ou
     * importée avant) : la table par biome du noyau (`src/core/economie/familles.ts`) suffit.
     */
    goodsByBiome: z.partialRecord(z.enum(BIOMES), z.partialRecord(z.enum(FAMILLES_DE_DENREES), z.number().min(0).max(4))).optional(),
  })
  .superRefine((world, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: "custom", message });
    const unique = (ids: readonly string[], what: string) => {
      if (new Set(ids).size !== ids.length) fail(`Deux ${what} portent le même identifiant`);
    };
    unique(world.sites.map((s) => s.id), "villes");
    unique(world.states.map((s) => s.id), "États");
    unique(world.cultures.map((c) => c.id), "peuples");
    unique(world.anchors.map((a) => a.id), "événements imposés");

    const sites = new Map(world.sites.map((s) => [s.id, s]));
    const states = new Set(world.states.map((s) => s.id));
    const cultures = new Set(world.cultures.map((c) => c.id));

    for (const site of world.sites) {
      if (site.stateId !== null && !states.has(site.stateId)) fail(`La ville ${site.id} appartient à un État inconnu`);
      if (site.cultureId !== null && !cultures.has(site.cultureId)) fail(`La ville ${site.id} a un peuple inconnu`);
    }
    for (const link of liensPossibles(world)) {
      if (!sites.has(link.a) || !sites.has(link.b)) fail(`Un lien relie une ville inconnue (${link.a} – ${link.b})`);
      if (link.a === link.b) fail(`Un lien relie la ville ${link.a} à elle-même`);
    }
    for (const state of world.states) {
      if (sites.get(state.capitalSiteId)?.stateId !== state.id) fail(`La capitale de ${state.id} n'est pas une de ses villes`);
      if (state.cultureId !== null && !cultures.has(state.cultureId)) fail(`L'État ${state.id} a un peuple inconnu`);
    }
    for (const c of world.cultures) {
      if (c.cradleSiteId !== undefined && !sites.has(c.cradleSiteId)) fail(`Le berceau du peuple ${c.id} est inconnu`);
    }
    const regions = new Set((world.regions ?? []).map((r) => r.id));
    unique((world.regions ?? []).map((r) => r.id), "régions");
    for (const site of world.sites) {
      if (site.regionId !== undefined && !regions.has(site.regionId)) fail(`La ville ${site.id} est dans une région inconnue`);
    }
    for (const volcano of world.volcanoes ?? []) {
      for (const s of volcano.siteIds) if (!sites.has(s)) fail(`Le volcan ${volcano.id} menace une ville inconnue`);
    }
    unique([...world.sites.map((s) => s.id), ...(world.freeSites ?? []).map((f) => f.id)], "villes ou emplacements libres");
    for (const free of world.freeSites ?? []) {
      if (!sites.has(free.link.siteId)) fail(`L'emplacement ${free.id} est relié à une ville inconnue`);
      if (free.regionId !== undefined && !regions.has(free.regionId)) fail(`L'emplacement ${free.id} est dans une région inconnue`);
      if (free.cultureId !== null && !cultures.has(free.cultureId)) fail(`L'emplacement ${free.id} a un peuple inconnu`);
    }
    const religions = new Set((world.religions ?? []).map((r) => r.id));
    unique((world.religions ?? []).map((r) => r.id), "religions");
    for (const r of world.religions ?? []) {
      if (r.cultureId !== null && !cultures.has(r.cultureId)) fail(`La religion ${r.id} a un peuple inconnu`);
    }
    for (const s of [...world.sites, ...(world.freeSites ?? [])]) {
      if (s.religionId !== undefined && !religions.has(s.religionId)) fail(`La ville ${s.id} a une religion inconnue`);
    }
    for (const anchor of world.anchors) {
      if (anchor.startYear > world.presentYear) fail(`La guerre ${anchor.id} commence après le présent`);
      if (anchor.endYear !== null && anchor.endYear < anchor.startYear) fail(`La guerre ${anchor.id} finit avant de commencer`);
      for (const s of [...anchor.attackers, ...anchor.defenders]) {
        if (!states.has(s)) fail(`La guerre ${anchor.id} nomme un État inconnu`);
      }
    }
  });
export type AbstractWorld = z.infer<typeof zAbstractWorld>;

/** Les États voisins : deux États sont voisins quand un lien relie une de leurs villes. Les villes libres n'en font pas. */
export function stateNeighbors(world: AbstractWorld): Map<string, Set<string>> {
  const stateOf = new Map(world.sites.map((s) => [s.id, s.stateId]));
  const neighbors = new Map<string, Set<string>>(world.states.map((s) => [s.id, new Set<string>()]));
  for (const link of world.links) {
    const a = stateOf.get(link.a) ?? null;
    const b = stateOf.get(link.b) ?? null;
    if (a === null || b === null || a === b) continue;
    neighbors.get(a)?.add(b);
    neighbors.get(b)?.add(a);
  }
  return neighbors;
}
