import { LEXIQUE_DES_GESTES, type VerbeDeGeste } from "@/src/i18n/plume/lexiqueDesGestesFr";
import type { SorteDeReplique } from "../rules/conversation";

/**
 * Ce que la plume sait dire (`specs/plume-du-moteur.md` §6) : chaque symbole et
 * les cases que le moteur lui donne. C'est le contrat entre le code et les
 * tournures : une tournure qui emploie une case hors de cette liste affirmerait
 * un fait qu'elle n'a pas reçu, et le vérificateur la refuse.
 *
 * Un symbole né pour l'emboîtement (`{#ouverture}`) se déclare ici aussi ;
 * celui qui l'appelle doit porter toutes ses cases.
 */
const SCENE = {
  passage: ["duree"],
  // « @lieu » : un nom que la tournure accorde, « {a:lieu} » (V4-305). Absent dans une pièce : une autre tournure sort.
  arrivee: ["ou", "fond", "@lieu"],
  // Deux faits en une phrase (V4-306).
  "arrivee.moment": ["ou", "@lieu"],
  a_cette_heure: [],
  // Une touche sensible (V4-307) : les cases viennent toutes du même champ lexical.
  touche: ["nom", "adjectif", "verbe", "image"],
  moment: [],
  lumiere: [],
  "temps.percu": [],
  "temps.precipitation": [],
  "temps.brouillard": [],
  "temps.vent": ["venu"],
  "temps.ciel": [],
  decor: ["reperes"],
  "presences.aucune": [],
  "presences.une": [],
  "presences.plusieurs": ["nombre"],
  "presences.une_et_geste": ["nom", "geste"],
  "presences.et_geste": ["nombre", "nom", "geste"],
  "depart.une": ["noms", "@qui"],
  "depart.plusieurs": ["noms"],
  "venue.une": ["noms", "@qui"],
  "venue.plusieurs": ["noms"],
  "venue.et_geste": ["nom", "geste", "@qui"],
  "geste.avec_air": ["nom", "geste", "air", "fond"],
  "geste.sans_air": ["nom", "geste", "fond"],
  "geste.puis_parole": ["nom", "geste", "suite"],
  // La même personne, deux gestes.
  "geste.deux": ["nom", "geste", "suite"],
  // Deux personnes au même moment : la première et son geste, l'autre et la suite.
  "geste.ensemble": ["@qui", "geste", "@autre", "suite"],
  voix: ["voix"],
  // La première vue (V4-320), et ce qui a changé quand on revoit.
  "vue.gris": [],
  "vue.personne": ["nom", "trait", "autre"],
  "vue.allure": ["nom", "allure"],
  "vue.porte": ["nom", "porte"],
  "vue.creature": ["nom"],
  "vue.gabarit": ["nom"],
  "vue.distinction": ["nom"],
  "vue.lieu": [],
  "vue.grandeur": [],
  "revoir.blesse": ["nom", "plaie"],
  "revoir.porte": ["nom", "porte"],
  "revoir.saison": [],
  // Un corps que l'on trouve (V4-390) : « de_qui », déjà accordé, « du loup ».
  "vue.corps": ["de_qui", "plaie"],
  // Ce que dit la table voisine (V4-321), entre guillemets.
  entendu: ["nom", "dit"],
  // Le récit se souvient, et les premières fois (V4-311).
  "rappel.lieu": ["quand"],
  "rappel.personne": ["nom", "quand"],
  "rappel.foule": [],
  "rappel.geste": ["fois", "rang"],
  "premiere.neige": [],
  "premiere.mort": [],
} as const;

const REPLIQUES = {
  "replique.se_presenter": ["dit"],
  "replique.renseigner": ["dit"],
  "replique.nouvelle": ["dit"],
  "replique.oui_dire": ["dit"],
  "replique.se_confier": ["dit"],
  "replique.offrir_travail": ["dit"],
  "replique.montrer_carte": ["dit"],
  "replique.refuser": [],
  "replique.eluder": [],
  "replique.ignorer": [],
  "replique.renvoyer": ["vers"],
  "replique.rien_de_plus": [],
  "replique.deja_dit": ["dit"],
  "replique.prendre_conge": [],
  "replique.saluer": [],
  "replique.hesiter": [],
  "attitude.donne": [],
  "attitude.garde": [],
} as const satisfies Record<`replique.${SorteDeReplique}` | "attitude.donne" | "attitude.garde", readonly string[]>;

export const SYMBOLES = { ...SCENE, ...REPLIQUES };
export type Symbole = keyof typeof SYMBOLES;

/**
 * Le combat (V4-313), une famille à part : un symbole en « pc_ » se dit aux trois personnes du récit.
 * « @qui » frappe, « @cible » reçoit ; « @arme » manque quand le lexique ne connaît pas l'arme.
 */
/** « @cible » y est le personnage, à la personne du récit : « te laisse », « lui laisse » (V4-386). */
const COUP_RECU = ["sujet", "@qui", "@cible", "@arme", "atteinte"];
export const SYMBOLES_DU_COMBAT = {
  pc_frappe: ["sujet", "@cible", "@arme"],
  pc_plaie: ["@cible", "@arme", "atteinte"],
  pc_recoit: COUP_RECU,
  pc_garde: COUP_RECU,
  coup: ["@qui", "@cible", "@arme", "atteinte"],
  coup_garde: ["@qui", "@cible", "@arme"],
  /** Ce que fait le coup, sans son sujet, mais complet : « lui laisse une blessure profonde ». */
  // `atteinte` (V4-390) : ce que fait le coup là où il porte, « ouvre le ventre » ; `plaie` : ce qu'on en voit, « le ventre ouvert ».
  blesse: ["@cible", "atteinte"],
  /** Ce que fait celui qui le prend, sans son sujet : « accuse le coup ». */
  encaisse: ["@cible"],
  abat: ["@cible", "plaie"],
  allie_tombe: ["@cible", "plaie"],
  pc_tombe: ["sujet", "plaie"],
  mort: ["@cible", "plaie"],
  allie_meurt: ["@cible", "plaie"],
  fuite: ["@qui"],
  fuite_retenue: ["@qui"],
  reddition: ["@qui"],
  tient_bon: ["@qui"],
  se_releve: ["@qui"],
  approche: ["@qui", "@cible"],
  pc_approche: ["sujet", "@qui"],
  etat: ["@cible"],
  pc_etat: ["sujet"],
  resiste: ["@cible", "atteinte"],
  pc_resiste: ["sujet", "@cible", "atteinte"],
  subit: ["@cible"],
  soin: ["@qui", "@cible"],
  pc_soin: ["sujet", "@qui"],
  soin_recu: ["@cible"],
  pc_soin_recu: ["sujet"],
  serie_ratee: ["@qui", "@cible", "nombre"],
  pc_serie_ratee: ["sujet", "@qui", "nombre"],
  autres_rates: ["nombre"],
  autres_portent: ["nombre"],
  autres_tombent: ["nombre"],
  fin_du_combat: [],
} as const satisfies Record<string, readonly string[]>;
export type SymboleDuCombat = keyof typeof SYMBOLES_DU_COMBAT;

/**
 * Le temps long (V4-315), aux trois personnes du récit lui aussi (`tempsLong.ts`). `duree`, `jours`, `reste` : déjà en
 * mots ; `quand` : « le sixième jour » ; `marquant` : ce qu'on retient d'un voyage, « un pont emporté » ;
 * `trouvaille` : ce qu'on reconnaît d'une cueillette, « girolle, ail des ours ».
 */
export const SYMBOLES_DU_TEMPS_LONG = {
  pc_route_depart: ["sujet", "jours", "@lieu"],
  pc_route_marche: ["sujet", "duree"],
  pc_route_trafic: ["sujet"],
  pc_route_traverse: ["sujet", "@lieu"],
  pc_route_force: ["sujet"],
  pc_route_halte: ["sujet"],
  pc_route_relais: ["sujet", "@lieu"],
  pc_route_reste: ["sujet", "reste", "@lieu"],
  pc_route_demi_tour: ["sujet", "@lieu"],
  pc_route_cap: ["sujet", "@lieu"],
  pc_route_bilan: ["sujet", "jours", "@lieu"],
  pc_route_temps: ["sujet"],
  pc_route_marquant: ["sujet", "quand", "marquant"],
  pc_nuit: ["sujet"],
  pc_nuit_courte: ["sujet"],
  pc_nuit_de_trop: ["sujet"],
  pc_reveil: ["sujet"],
  pc_nuit_hantee: ["sujet"],
  pc_pause: ["sujet"],
  pc_cueillette: ["sujet", "trouvaille"],
  pc_cueillette_etrange: ["sujet"],
  pc_traque: ["sujet", "@bete"],
  pc_approche: ["sujet"],
  pc_approche_face: ["sujet"],
  pc_approche_fuite: ["sujet"],
  pc_depecage: ["sujet", "@bete"],
  pc_marchandage: ["sujet"],
  pc_ouvrage: ["sujet", "jours", "ouvrage"],
  pc_ouvrage_fini: ["sujet", "jours", "ouvrage"],
  pc_semaine: ["sujet"],
  pc_gages_finis: ["sujet", "@qui"],
  pc_nouvelle: ["sujet"],
  pc_annonce: ["sujet"],
} as const satisfies Readonly<Record<string, readonly string[]>>;
export type SymboleDuTempsLong = keyof typeof SYMBOLES_DU_TEMPS_LONG;

/**
 * L'intime (V4-388), aux trois personnes (`intime.ts`). « @qui » : l'autre personne ; « @autre » : une troisième, quand la
 * scène en compte trois ; `objet` : un accessoire du sac, « un ruban » ; « @temoin » : le conjoint qui a vu.
 */
export const SYMBOLES_DE_L_INTIME = {
  pc_intime_avance: ["sujet", "@qui"],
  pc_intime_reponse: ["sujet", "@qui"],
  pc_intime_etape: ["sujet", "@qui"],
  pc_intime_a_plusieurs: ["sujet", "@qui", "@autre"],
  pc_intime_objet: ["sujet", "@qui", "objet"],
  pc_intime_recue: ["sujet", "@qui"],
  pc_intime_accord: ["sujet", "@qui"],
  pc_intime_declin: ["sujet", "@qui"],
  pc_intime_arret: ["sujet", "@qui"],
  pc_intime_matin: ["sujet", "@qui"],
  pc_intime_matin_seul: ["sujet", "@qui"],
  pc_intime_jalousie: ["sujet", "@qui", "@temoin"],
  pc_intime_bref: ["sujet", "@qui"],
} as const satisfies Readonly<Record<string, readonly string[]>>;
export type SymboleDeLIntime = keyof typeof SYMBOLES_DE_L_INTIME;

/** Le geste du personnage (V4-319) : une famille à part, conjuguée à la personne du récit avant de servir (`gesteDuPersonnage.ts`). */
export type SymboleDuPersonnage = `pc.${VerbeDeGeste}` | "pc_issue";
const CASES_DU_GESTE = ["sujet", "cible", "a_cible", "de_cible", "objet", "paroles"];
export const SYMBOLES_DU_PERSONNAGE: Readonly<Record<string, readonly string[]>> = {
  ...Object.fromEntries(Object.keys(LEXIQUE_DES_GESTES).map((v) => [`pc.${v}`, CASES_DU_GESTE])),
  pc_issue: ["sujet"],
};

/**
 * Le récapitulatif (V4-322), aux trois personnes : ce qui s'est passé, au passé composé, et où l'on en était, à
 * l'imparfait. Un « pc_moment » s'écrit avec « {quand} » (« la veille », « le lendemain ») et sans : le second suit
 * un autre fait du même jour.
 */
export const SYMBOLES_DU_RECAPITULATIF = {
  // Ce qui s'est passé.
  pc_moment_acte: ["sujet", "quand", "@victime"],
  pc_moment_combat: ["sujet", "quand", "@ennemi"],
  pc_moment_capture: ["sujet", "quand"],
  pc_moment_mal: ["sujet", "quand", "mal"],
  pc_moment_quete_prise: ["sujet", "quand", "quete"],
  pc_moment_quete_etape: ["sujet", "quand", "quete", "etape"],
  pc_moment_quete_reussie: ["sujet", "quand", "quete"],
  pc_moment_quete_perdue: ["sujet", "quand", "quete"],
  pc_moment_quete_laissee: ["sujet", "quand", "quete"],
  pc_moment_rencontre: ["sujet", "quand", "noms"],
  pc_moment_lieu: ["sujet", "quand", "@lieu"],
  pc_moment_gain: ["sujet", "quand", "somme"],
  pc_moment_perte: ["sujet", "quand", "somme"],
  // Où l'on en était : le rappel d'ouverture.
  pc_rappel_lieu: ["sujet", "@lieu"],
  pc_rappel_route: ["sujet", "@lieu"],
  pc_rappel_avec: ["sujet", "noms"],
  pc_rappel_seul: ["sujet"],
  pc_rappel_combat: ["sujet"],
  pc_rappel_quete: ["sujet", "quete", "etape"],
  pc_rappel_quete_finie: ["sujet", "quete"],
  pc_rappel_calme: ["sujet"],
  // La journée, dans le carnet.
  pc_journee_ici: ["sujet", "quand", "@lieu"],
  pc_journee_ailleurs: ["sujet", "quand", "lieux"],
  pc_journee_calme: ["sujet"],
} as const;
export type SymboleDuRecapitulatif = keyof typeof SYMBOLES_DU_RECAPITULATIF;
