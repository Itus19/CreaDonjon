import type { CastPerson, CastPool, CastRelation } from "./casting";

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
