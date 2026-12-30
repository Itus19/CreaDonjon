import type { Condition } from "@/src/core/plume/conditions";
import type { CleDeChamp } from "@/src/core/plume/sensible";
import type { ChampLexical } from "./champsFr";

/**
 * V4-308 — Des mots de plus dans un champ lexical, selon le lieu ou le registre. Le lieu ne change pas le ton du
 * récit : il change ses mots. Une taverne pauvre et un temple n'ont pas le même silence.
 *
 * Les règles de forme sont celles de `champsFr.ts`. Le moteur puise ici d'abord, tant qu'il reste du neuf.
 * `cle` entre dans la mémoire du récit : ne pas la renommer, et n'ajouter qu'à la FIN d'une liste.
 */
export interface MotsEnSituation extends Partial<ChampLexical> {
  cle: string;
  champ: CleDeChamp;
  si: readonly Condition[];
}

export const MOTS_EN_SITUATION: readonly MotsEnSituation[] = [
  // ── Le lieu ────────────────────────────────────────────────────
  { cle: "temple", champ: "silence", si: ["lieu:temple"], noms: ["un silence de prière", "le recueillement"], verbes: ["monte vers la voûte", "appelle à baisser les yeux"], images: ["le silence, ici, paraît s'adresser à quelqu'un"], fonds: ["dans le silence du temple"] },
  { cle: "temple", champ: "penombre", si: ["lieu:temple"], noms: ["une ombre de sanctuaire"], images: ["la flamme veille, sans vraiment éclairer"], fonds: ["dans la pénombre du temple"] },
  { cle: "temple", champ: "cohue", si: ["lieu:temple"], noms: ["la foule des fidèles"], images: ["on prie au coude à coude"], fonds: ["parmi les fidèles"] },
  { cle: "marche", champ: "brouhaha", si: ["lieu:market"], noms: ["la criée", "le vacarme des marchandages"], verbes: ["vante, jure et rabat les prix"], images: ["les prix volent d'un étal à l'autre"], fonds: ["dans le vacarme du marché"] },
  { cle: "jeu", champ: "brouhaha", si: ["lieu:gambling_house"], noms: ["la rumeur des tables"], images: ["un cri de joie, un juron, et la partie reprend"], fonds: ["dans la rumeur des parties"] },
  { cle: "taverne-pauvre", champ: "brouhaha", si: ["lieu:tavern", "rang:modeste"], noms: ["un tapage de gorges sèches"], verbes: ["jure, tousse et rit gras"], images: ["les rires sont gras et les jurons ordinaires"], fonds: ["dans le tapage"] },
  { cle: "taverne-reputee", champ: "brouhaha", si: ["lieu:tavern", "rang:repute"], noms: ["un bourdonnement de bonne compagnie"], images: ["on parle beaucoup, et l'on s'écoute parler"], fonds: ["dans le murmure des conversations"] },
  { cle: "auberge-pauvre", champ: "cuisine", si: ["lieu:inn", "rang:modeste"], noms: ["une odeur de chou et de vieux bouillon"], images: ["ça sent la soupe de la veille"], fonds: ["dans l'odeur de la soupe"] },
  { cle: "taverne-pauvre", champ: "cuisine", si: ["lieu:tavern", "rang:modeste"], noms: ["un relent de graillon"], images: ["ça sent le graillon et la soupe claire"], fonds: ["dans l'odeur du graillon"] },
  { cle: "auberge-reputee", champ: "cuisine", si: ["lieu:inn", "rang:repute"], noms: ["un fumet de rôti et de beurre"], images: ["rien que l'odeur vaut le détour"], fonds: ["dans un fumet de bonne table"] },
  { cle: "taverne-reputee", champ: "cuisine", si: ["lieu:tavern", "rang:repute"], noms: ["un fumet de sauce au vin"], images: ["la cuisine a du métier, et le nez le sait"], fonds: ["dans un fumet de bonne table"] },

  // ── Le registre âpre ───────────────────────────────────────────
  { cle: "apre", champ: "penombre", si: ["registre:apre"], images: ["on y voit juste assez pour se méfier", "une flamme, et le reste à l'aveugle"] },
  { cle: "apre", champ: "noir", si: ["registre:apre"], images: ["noir comme un four", "plus d'yeux, rien que des mains"] },
  { cle: "apre", champ: "plein_soleil", si: ["registre:apre"], images: ["le soleil tape et ne s'excuse pas"] },
  { cle: "apre", champ: "ciel_bas", si: ["registre:apre"], images: ["un ciel à ne pas mettre le nez dehors"] },
  { cle: "apre", champ: "etoiles", si: ["registre:apre"], images: ["des étoiles, et pas une pour montrer la route"] },
  { cle: "apre", champ: "brume", si: ["registre:apre"], images: ["on n'y voit pas un ennemi à trois pas"] },
  { cle: "apre", champ: "neige", si: ["registre:apre"], images: ["la neige s'infiltre partout"] },
  { cle: "apre", champ: "tambourinement", si: ["registre:apre"], images: ["une pluie à noyer les rats"] },
  { cle: "apre", champ: "hurlement_du_vent", si: ["registre:apre"], images: ["le vent gueule comme une bête prise"] },
  { cle: "apre", champ: "ruissellement", si: ["registre:apre"], images: ["l'eau coule partout, surtout dans le cou"] },
  { cle: "apre", champ: "tonnerre", si: ["registre:apre"], images: ["le ciel cogne comme un sourd"] },
  { cle: "apre", champ: "brouhaha", si: ["registre:apre"], images: ["ça braille de tous les côtés"] },
  { cle: "apre", champ: "silence", si: ["registre:apre"], images: ["pas un bruit, et ce n'est pas rassurant"] },
  { cle: "apre", champ: "poisson", si: ["registre:apre"], images: ["ça pue le poisson"] },
  { cle: "apre", champ: "viande", si: ["registre:apre"], images: ["ça sent la viande morte"] },
  { cle: "apre", champ: "betail", si: ["registre:apre"], images: ["ça pue la bête et la bouse"] },
  { cle: "apre", champ: "fumee", si: ["registre:apre"], images: ["la fumée prend à la gorge et y reste"] },
  { cle: "apre", champ: "marais", si: ["registre:apre"], images: ["ça sent l'eau morte"] },
  { cle: "apre", champ: "froid", si: ["registre:apre"], images: ["un froid à fendre la pierre"] },
  { cle: "apre", champ: "chaleur", si: ["registre:apre"], images: ["on cuit sur place"] },
  { cle: "apre", champ: "averse", si: ["registre:apre"], images: ["plus rien de sec, nulle part"] },
  { cle: "apre", champ: "cohue", si: ["registre:apre"], images: ["ça pousse, ça sue, ça marche sur les pieds"] },
  { cle: "apre", champ: "corps_fatigue", si: ["registre:apre"], images: ["le corps en a plein le dos"] },
  { cle: "apre", champ: "corps_faim", si: ["registre:apre"], images: ["le ventre gueule famine"] },
  { cle: "apre", champ: "corps_soif", si: ["registre:apre"], images: ["la langue colle comme du vieux cuir"] },
  { cle: "apre", champ: "corps_transi", si: ["registre:apre"], images: ["les doigts ne répondent plus, les dents claquent"] },
  { cle: "apre", champ: "corps_blesse", si: ["registre:apre"], images: ["la blessure se rappelle à chaque pas"] },
  { cle: "apre", champ: "corps_peur", si: ["registre:apre"], images: ["la trouille tient le ventre"] },

  // ── Le registre soutenu ────────────────────────────────────────
  { cle: "soutenu", champ: "penombre", si: ["registre:soutenu"], images: ["la flamme sculpte dans l'ombre un monde plus petit", "l'ombre s'assied tout autour de la flamme"] },
  { cle: "soutenu", champ: "noir", si: ["registre:soutenu"], images: ["l'obscurité a la densité d'une étoffe"] },
  { cle: "soutenu", champ: "contre_jour", si: ["registre:soutenu"], images: ["la lumière oblique pose sur tout une feuille d'or"] },
  { cle: "soutenu", champ: "plein_soleil", si: ["registre:soutenu"], images: ["la lumière règne sans partage"] },
  { cle: "soutenu", champ: "ciel_bas", si: ["registre:soutenu"], images: ["le ciel porte le deuil de sa lumière"] },
  { cle: "soutenu", champ: "etoiles", si: ["registre:soutenu"], images: ["le ciel a semé ses braises jusqu'à l'horizon"] },
  { cle: "soutenu", champ: "brume", si: ["registre:soutenu"], images: ["la brume rend au monde le mystère de ses commencements"] },
  { cle: "soutenu", champ: "neige", si: ["registre:soutenu"], images: ["la neige pose sur les choses un pardon tout blanc"] },
  { cle: "soutenu", champ: "tambourinement", si: ["registre:soutenu"], images: ["la pluie récite sans fin la même litanie"] },
  { cle: "soutenu", champ: "hurlement_du_vent", si: ["registre:soutenu"], images: ["le vent joue des murs comme d'un orgue"] },
  { cle: "soutenu", champ: "ruissellement", si: ["registre:soutenu"], images: ["mille ruisseaux naissent, et meurent au pas suivant"] },
  { cle: "soutenu", champ: "tonnerre", si: ["registre:soutenu"], images: ["le ciel fait rouler ses rochers"] },
  { cle: "soutenu", champ: "brouhaha", si: ["registre:soutenu"], images: ["les voix se tressent en une seule étoffe sonore"] },
  { cle: "soutenu", champ: "silence", si: ["registre:soutenu"], images: ["le silence s'étend comme une neige"] },
  { cle: "soutenu", champ: "grillons", si: ["registre:soutenu"], images: ["l'été tient dans la nuit son concert d'élytres"] },
  { cle: "soutenu", champ: "epices", si: ["registre:soutenu"], images: ["l'air a le goût des pays lointains"] },
  { cle: "soutenu", champ: "terre_mouillee", si: ["registre:soutenu"], images: ["la terre exhale, comme soulagée"] },
  { cle: "soutenu", champ: "froid", si: ["registre:soutenu"], images: ["le froid grave son dessin sur chaque souffle"] },
  { cle: "soutenu", champ: "chaleur", si: ["registre:soutenu"], images: ["la chaleur fait trembler jusqu'aux contours de l'air"] },
  { cle: "soutenu", champ: "vent_sur_la_peau", si: ["registre:soutenu"], images: ["le vent passe sur la peau comme une main pressée"] },
  { cle: "soutenu", champ: "averse", si: ["registre:soutenu"], images: ["l'averse signe de son eau tout ce qui passe dessous"] },
  { cle: "soutenu", champ: "cohue", si: ["registre:soutenu"], images: ["la foule respire comme un seul grand corps"] },
  { cle: "soutenu", champ: "corps_fatigue", si: ["registre:soutenu"], images: ["la fatigue tisse autour des membres son manteau de plomb"] },
  { cle: "soutenu", champ: "corps_faim", si: ["registre:soutenu"], images: ["la faim creuse sa galerie, patiente comme un mineur"] },
  { cle: "soutenu", champ: "corps_blesse", si: ["registre:soutenu"], images: ["la douleur bat la mesure du pas"] },
  { cle: "soutenu", champ: "corps_peur", si: ["registre:soutenu"], images: ["la peur tend dans la poitrine sa corde la plus fine"] },
];
