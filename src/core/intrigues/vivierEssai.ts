import type { CastPerson, CastPool, CastRelation } from "./casting";
import type { MaisonDetaillee, MembreDeMaison } from "../family/houses";
import type { MaisonsDuRattrapage } from "./querelles";

/**
 * Le vivier de test des intrigues (V3.2-110) : Hornver, la capitale du monde
 * de test (`worldgen/history/mondeEssai.ts`), avec une vingtaine d'habitants
 * écrits à la main, leurs motifs, leurs métiers et leurs liens. Une ville
 * agitée : légitimité basse, pègre installée.
 *
 * Ce n'est pas du contenu de jeu : c'est une donnée de test, pour vérifier que
 * la banque de gabarits trouve preneur dans une ville plausible.
 */

const SITE = "v-hornver";

function p(id: string, archetype: string, motive: CastPerson["motive"], extra: Partial<CastPerson> = {}): CastPerson {
  return { id, siteId: SITE, motive, archetype, poles: {}, isPlayer: false, ...extra };
}

const people: CastPerson[] = [
  p("baron_aldric", "noble", "conquest"),
  p("dame_ysolde", "noble", "duty"),
  p("damoiselle_mira", "noble", "love"),
  p("sire_corvin", "noble", "reputation"),
  p("capitaine_brann", "garde", "duty"),
  p("garde_tobin", "garde", "wealth"),
  p("forgeron_hal", "artisan", "reputation"),
  p("forgeronne_edda", "artisan", "wealth"),
  p("apprenti_lio", "artisan", "ability"),
  p("aubergiste_greta", "personnel_de_lieu", "comfort"),
  p("serveur_pim", "personnel_de_lieu", "serenity"),
  p("marchand_osric", "marchand_etabli", "wealth"),
  p("marchande_ilse", "marchand_etabli", "protection"),
  p("frere_anselm", "pretre", "faith"),
  p("prechesse_nyra", "pelerin", "faith"),
  p("vieux_jorn", "vieillard", "revenge"),
  p("joueur_fenn", "joueur", "comfort"),
  p("ivrogne_bertil", "pilier_de_bar", "serenity"),
  p("malfrat_sorne", "malfrat", "wealth"),
  p("malfrat_kael", "malfrat", "serenity"),
  p("colporteuse_wenna", "marchand_ambulant", "knowledge"),
  p("journaliere_ada", "journalier", "love"),
  // D'ailleurs : liés à des habitants, ils peuvent tenir un rôle, jamais l'instigateur.
  p("contact_ostral", "messager", "duty", { siteId: "v-ostral" }),
];

const rel = (from: string, type: CastRelation["type"], to: string): CastRelation => ({ from, type, to });

const relations: CastRelation[] = [
  rel("baron_aldric", "rival_of", "sire_corvin"),
  rel("sire_corvin", "hates", "baron_aldric"),
  rel("dame_ysolde", "parent_of", "damoiselle_mira"),
  rel("journaliere_ada", "loves", "damoiselle_mira"),
  rel("damoiselle_mira", "loves", "journaliere_ada"),
  rel("damoiselle_mira", "married_to", "sire_corvin"),
  rel("capitaine_brann", "serves", "baron_aldric"),
  rel("forgeron_hal", "rival_of", "forgeronne_edda"),
  rel("forgeron_hal", "mentor_of", "apprenti_lio"),
  rel("apprenti_lio", "works_at", "forgeron_hal"),
  rel("serveur_pim", "works_at", "aubergiste_greta"),
  rel("serveur_pim", "serves", "baron_aldric"),
  rel("aubergiste_greta", "knows", "joueur_fenn"),
  rel("joueur_fenn", "knows", "marchand_osric"),
  rel("marchand_osric", "knows", "garde_tobin"),
  rel("marchand_osric", "partner_of", "marchande_ilse"),
  rel("marchande_ilse", "sibling_of", "forgeronne_edda"),
  rel("malfrat_sorne", "hates", "marchande_ilse"),
  rel("malfrat_kael", "serves", "malfrat_sorne"),
  rel("malfrat_sorne", "knows", "dame_ysolde"),
  rel("vieux_jorn", "hates", "capitaine_brann"),
  rel("capitaine_brann", "hates", "vieux_jorn"),
  rel("frere_anselm", "rival_of", "prechesse_nyra"),
  rel("prechesse_nyra", "friend_of", "ivrogne_bertil"),
  rel("colporteuse_wenna", "knows", "sire_corvin"),
  rel("colporteuse_wenna", "knows", "contact_ostral"),
  rel("sire_corvin", "sibling_of", "dame_ysolde"),
  rel("aubergiste_greta", "ex_partner_of", "marchand_osric"),
];

export const VIVIER_ESSAI: CastPool = {
  siteId: SITE,
  regime: { legitimacy: -35, crime: 30, corruption: 25, stability: -10 },
  people,
  relations,
};

// ——— V4-241 : de quoi distribuer tout le catalogue ———

/**
 * Hornver, avec ce que les gabarits de V4-241 demandent en plus : un juge, une
 * tête brûlée et sa rivale, un prisonnier et sa sœur, un couple riche, une
 * personne au loin dont on peut prendre le nom, et deux torts vivants (l'un vu
 * par une servante, l'autre porté par qui réclame une dette de sang).
 * À part du vivier de base, dont dépendent les réglages mesurés de la germination.
 */
export const VIVIER_DES_GABARITS: CastPool = {
  ...VIVIER_ESSAI,
  people: [
    ...people,
    p("juge_othon", "noble", "duty"),
    p("tete_brulee_rok", "journalier", "comfort", { poles: { impulse_prudence: 70 } }),
    p("rivale_sanne", "artisan", "ability"),
    p("soeur_maud", "artisan", "protection"),
    p("orfevre_tancred", "marchand_etabli", "reputation"),
    p("orfevre_livia", "artisan", "ability"),
    p("coupable_ruben", "marchand_etabli", "serenity"),
    p("servante_nele", "personnel_de_lieu", "faith"),
    p("spolie_garin", "artisan", "ability"),
    p("oblige_wim", "garde", "duty"),
    // V4-221 : la seule personne d'Hornver dans le besoin.
    p("demunie_rena", "journalier", "comfort", { pression: 75, tenteeParUneBande: true }),
    // V4-49 : la seule qui cache un amour.
    p("amante_ysolde", "artisan", "love", { amourCache: true }),
    // V4-39 : les seules personnes d'Hornver qui soient d'une institution.
    p("syndic_aldric", "marchand_etabli", "wealth", { institution: "merchant_guild" }),
    p("echevine_berthe", "noble", "duty", { institution: "town_council" }),
  ],
  relations: [
    ...relations,
    rel("servante_nele", "serves", "sire_corvin"),
    rel("tete_brulee_rok", "rival_of", "rivale_sanne"),
    rel("soeur_maud", "sibling_of", "prisonnier_joss"),
    rel("orfevre_tancred", "married_to", "orfevre_livia"),
    rel("oblige_wim", "friend_of", "spolie_garin"),
  ],
  absents: [p("prisonnier_joss", "journalier", "comfort"), p("disparu_noll", "voyageur", "knowledge")].map((x) => ({ ...x, etat: x.id === "prisonnier_joss" ? ("imprisoned" as const) : ("missing" as const) })),
  torts: [{ authorId: "coupable_ruben", victimId: "spolie_garin", knownBy: ["spolie_garin", "servante_nele"], porteurs: ["spolie_garin"] }],
};

// ——— V4-239 : trois maisons, et une quatrième dans une autre ville ———

const AILLEURS = "v-ostral";
const noble = (id: string, houseId: string, houseRank: number, age: number, extra: Partial<CastPerson> = {}): CastPerson => ({ id, siteId: SITE, motive: "reputation", archetype: houseRank === 0 ? "noble" : null, poles: {}, isPlayer: false, houseId, houseRank, age, ...(houseRank === 0 ? {} : { familyOnly: true }), ...extra });
const membre = (id: string, lien: MembreDeMaison["lien"], age: number, extra: Partial<MembreDeMaison> = {}): MembreDeMaison => ({ id, lien, age, naissance: 0, vivant: true, marie: false, ...extra });

const DES_MAISONS: CastPerson[] = [
  noble("orso", "valombre", 0, 58),
  noble("renaud", "valombre", 1, 24),
  noble("isaure", "valombre", 2, 21),
  noble("blanche", "valombre", 3, 40),
  noble("aude", "valombre", 4, 52),
  noble("mahaut", "corvault", 0, 55),
  noble("lucan", "corvault", 1, 26),
  noble("eudes", "corvault", 2, 47),
  noble("garin", "corvault", 3, 44),
  noble("bertin", "serre", 0, 41),
  noble("alix", "serre", 3, 35),
  noble("odile", "serre", 4, 38),
];

/** Ceux qu'une querelle fait entrer en jeu : deux mineurs, un enfant caché, une maison d'ailleurs. */
const EN_RESERVE: CastPerson[] = [
  noble("clio", "serre", 1, 9),
  noble("odon", "serre", 2, 6),
  { id: "sylvain", siteId: SITE, motive: "wealth", archetype: null, poles: {}, isPlayer: false, familyOnly: true, age: 19 },
  noble("aymar", "ostral", 0, 50, { siteId: AILLEURS }),
  noble("nolwenn", "ostral", 1, 14, { siteId: AILLEURS }),
  noble("aymeric", "ostral", 2, 36, { siteId: AILLEURS }),
];

const LIENS_DES_MAISONS: CastRelation[] = [
  ...["renaud", "isaure"].map((e) => rel("orso", "parent_of", e)),
  rel("aude", "married_to", "orso"),
  rel("aude", "parent_of", "renaud"),
  rel("aude", "parent_of", "isaure"),
  rel("isaure", "sibling_of", "renaud"),
  rel("blanche", "sibling_of", "orso"),
  rel("blanche", "married_to", "eudes"),
  rel("mahaut", "parent_of", "lucan"),
  rel("eudes", "sibling_of", "mahaut"),
  rel("garin", "sibling_of", "mahaut"),
  rel("eudes", "sibling_of", "garin"),
  ...["clio", "odon"].flatMap((e) => [rel("bertin", "parent_of", e), rel("odile", "parent_of", e)]),
  rel("clio", "sibling_of", "odon"),
  rel("bertin", "married_to", "odile"),
  rel("alix", "sibling_of", "bertin"),
  rel("alix", "married_to", "aymeric"),
  rel("aymar", "parent_of", "nolwenn"),
  rel("capitaine_brann", "serves", "renaud"),
  rel("garde_tobin", "friend_of", "isaure"),
];

const maison = (id: string, chefId: string, rangs: string[], heritierId: string, alliances: MaisonDetaillee["alliances"], foyers: MaisonDetaillee["foyers"], secrets: Partial<Pick<MaisonDetaillee, "desherites" | "enfantsCaches">> = {}): MaisonDetaillee => ({
  id,
  name: null,
  cityId: SITE,
  chefId,
  rangs: Object.fromEntries(rangs.map((x, i) => [x, i])),
  heritierId,
  alliances,
  foyers,
  desherites: [],
  enfantsCaches: [],
  ...secrets,
});

export const TROIS_MAISONS: readonly MaisonDetaillee[] = [
  maison("valombre", "orso", ["orso", "renaud", "isaure", "blanche", "aude"], "renaud", [{ maisonId: "corvault", parId: "blanche", avecId: "eudes" }], {
    orso: [membre("aude", "spouse", 52, { marie: true }), membre("renaud", "child", 24), membre("isaure", "child", 21), membre("blanche", "sibling", 40, { marie: true })],
    renaud: [membre("isaure", "sibling", 21)],
    isaure: [membre("renaud", "sibling", 24)],
  }, { enfantsCaches: [{ id: "sylvain", parentId: "orso", age: 19, naissance: 0 }] }),
  maison("corvault", "mahaut", ["mahaut", "lucan", "eudes", "garin"], "lucan", [{ maisonId: "valombre", parId: "eudes", avecId: "blanche" }], {
    mahaut: [membre("lucan", "child", 26), membre("eudes", "sibling", 47, { marie: true }), membre("garin", "sibling", 44)],
    lucan: [],
  }, { desherites: ["garin"] }),
  maison("serre", "bertin", ["bertin", "clio", "odon", "alix", "odile"], "clio", [{ maisonId: "ostral", parId: "alix", avecId: "aymeric" }], {
    bertin: [membre("odile", "spouse", 38, { marie: true }), membre("clio", "child", 9), membre("odon", "child", 6), membre("alix", "sibling", 35, { marie: true })],
    clio: [membre("odon", "sibling", 6)],
  }),
];

/** Ce que le serveur sait des maisons de Hornver : la guerre qu'elle a gagnée contre l'État d'Ostral il y a six ans. */
export const MAISONS_ESSAI: MaisonsDuRattrapage = {
  houses: TROIS_MAISONS,
  reserve: EN_RESERVE,
  voisines: [
    {
      id: "ostral",
      chefId: "aymar",
      cityId: AILLEURS,
      stateId: "s-vriia",
      foyer: { personneId: "aymar", age: 50, secrets: [], proches: [{ id: "nolwenn", lien: "child", age: 14, vivant: true, calcule: true }, { id: "aymeric", lien: "sibling", age: 36, vivant: true, calcule: true }] },
    },
  ],
  guerres: [{ id: "history:war_end:348:s-vriia+s-grania", annees: 6, camp: "vainqueur", ennemis: ["s-vriia"] }],
};

/** Le vivier de Hornver avec ses trois maisons ; ceux de la réserve n'y sont pas. */
export const VIVIER_TROIS_MAISONS: CastPool = { ...VIVIER_ESSAI, people: [...people, ...DES_MAISONS], relations: [...relations, ...LIENS_DES_MAISONS] };
/** La maison de chacun, comme `liensDeFamille` la rend. */
export const MAISON_DE_CHACUN: Readonly<Record<string, string>> = Object.fromEntries(TROIS_MAISONS.flatMap((m) => Object.keys(m.rangs).map((id) => [id, m.id])));
export const MINEURS_ESSAI: ReadonlySet<string> = new Set(["clio", "odon", "nolwenn"]);
