import { deNom } from "@/src/core/plume/accord";
import type { TermeDeGeste } from "@/src/i18n/gestesFr";
import type { Avance, IssueDeLAvance, MotifDeLAvance } from "@/src/core/psyche/avances";

/**
 * V4-388 — Les gestes de l'intime que le moteur sait lire, et ce que le journal en dit. Des données, lues par
 * `src/core/psyche/avances.ts` et `gestesIntimes.ts`. Sans accents, comme `gestesFr.ts`.
 */

/** Ce que la phrase peut faire d'intime : avancer d'un geste, ou répondre et arrêter quand une scène est ouverte. */
export type MotDeLIntime = Exclude<Avance, "caresses" | "actes" | "matin"> | "continuer" | "arreter" | "accepter" | "refuser";

const t = (present: string, infinitif: string, sauf?: readonly string[]): TermeDeGeste => ({ present, infinitif, ...(sauf ? { sauf } : {}) });
const tous = (paires: readonly (readonly [string, string])[], suites: readonly string[]): TermeDeGeste[] => paires.flatMap(([p, i]) => suites.map((s) => t(`${p} ${s}`, `${i} ${s}`)));

const VETEMENTS = ["vetements", "habits"];
const SIENS = ["sa chemise", "sa robe", "sa tunique", "son corsage", "son pourpoint", ...VETEMENTS.map((v) => `ses ${v}`)];
const MIENS = ["ma chemise", "ma robe", "ma tunique", "mon corsage", "mon pourpoint", ...VETEMENTS.map((v) => `mes ${v}`)];
const OTER = [["ote", "oter"], ["retire", "retirer"], ["enleve", "enlever"], ["delace", "delacer"]] as const;
const DANS_MA_CHAMBRE = ["dans ma chambre", "dans mon lit", "a monter dans ma chambre", "a monter avec moi", "a me suivre dans ma chambre", "a me rejoindre dans ma chambre", "a me rejoindre dans mon lit"];

export const GESTES_INTIMES_FR: Readonly<Record<MotDeLIntime, { termes: readonly TermeDeGeste[]; pronom: "indirect" | "tous" }>> = {
  regard: {
    termes: [
      t("fais les yeux doux", "faire les yeux doux"),
      t("devore des yeux", "devorer des yeux"),
      t("devore du regard", "devorer du regard"),
      t("regarde avec desir", "regarder avec desir"),
      t("lance un regard appuye", "lancer un regard appuye"),
      t("lance un regard langoureux", "lancer un regard langoureux"),
      t("fais un clin d'œil", "faire un clin d'œil"),
      t("fais un clin d'oeil", "faire un clin d'oeil"),
      t("soutiens son regard", "soutenir son regard"),
      ...tous([["dis", "dire"], ["souffle", "souffler"], ["murmure", "murmurer"], ["glisse", "glisser"]], ["qu'elle est belle", "qu'il est beau", "qu'elle me plait", "qu'il me plait", "qu'iel me plait", "qu'elle est magnifique", "qu'il est magnifique"]),
    ],
    pronom: "tous",
  },
  cour: {
    termes: [
      t("courtise", "courtiser"),
      t("flirte", "flirter"),
      t("drague", "draguer"),
      t("seduis", "seduire"),
      t("fais la cour", "faire la cour"),
      t("fais du charme", "faire du charme"),
      t("conte fleurette", "conter fleurette"),
      t("fais un baisemain", "faire un baisemain"),
      t("baise la main", "baiser la main"),
      t("invite a danser", "inviter a danser"),
      t("invite a diner", "inviter a diner"),
    ],
    pronom: "tous",
  },
  contact: {
    termes: [
      t("prends la main", "prendre la main"),
      t("prends sa main", "prendre sa main"),
      t("prends dans mes bras", "prendre dans mes bras"),
      t("serre dans mes bras", "serrer dans mes bras"),
      t("serre contre moi", "serrer contre moi"),
      t("caresse", "caresser"),
      t("effleure", "effleurer"),
      t("enlace", "enlacer"),
      t("etreins", "etreindre"),
      t("embrasse sur la joue", "embrasser sur la joue"),
      t("embrasse sur le front", "embrasser sur le front"),
    ],
    pronom: "tous",
  },
  baiser: {
    termes: [t("embrasse", "embrasser", ["du regard"]), t("donne un baiser", "donner un baiser"), t("pose un baiser", "poser un baiser"), t("rends son baiser", "rendre son baiser")],
    pronom: "tous",
  },
  declaration: {
    termes: [
      ...tous([["dis", "dire"], ["avoue", "avouer"], ["murmure", "murmurer"], ["confie", "confier"]], ["que je l'aime"]),
      ...tous([["declare", "declarer"], ["avoue", "avouer"], ["confie", "confier"]], ["ma flamme", "mon amour", "mes sentiments"]),
    ],
    pronom: "tous",
  },
  invitation: {
    termes: [...tous([["invite", "inviter"], ["convie", "convier"]], DANS_MA_CHAMBRE), ...tous([["propose", "proposer"]], ["de monter dans ma chambre", "de me suivre dans ma chambre", "de me rejoindre dans ma chambre", "de monter avec moi"])],
    pronom: "tous",
  },
  nuit: {
    termes: [
      t("passe la nuit avec", "passer la nuit avec"),
      t("couche avec", "coucher avec"),
      t("fais l'amour", "faire l'amour"),
      t("partage son lit", "partager son lit"),
      t("partage sa couche", "partager sa couche"),
      ...tous([["invite", "inviter"]], ["a passer la nuit avec moi", "a passer la nuit"]),
      ...tous([["propose", "proposer"]], ["de passer la nuit ensemble", "de passer la nuit avec moi", "de faire l'amour"]),
      t("entraine vers le lit", "entrainer vers le lit"),
    ],
    pronom: "tous",
  },
  approche: { termes: [t("m'approche", "m'approcher"), t("me rapproche", "me rapprocher"), t("attire contre moi", "attirer contre moi"), t("attire a moi", "attirer a moi")], pronom: "tous" },
  devetir: {
    termes: [t("deshabille", "deshabiller"), t("devets", "devetir"), t("me deshabille", "me deshabiller"), t("me devets", "me devetir"), ...tous(OTER, [...SIENS, ...MIENS])],
    pronom: "tous",
  },
  jouissance: { termes: [t("jouis", "jouir"), t("m'abandonne", "m'abandonner"), t("me laisse aller", "me laisser aller")], pronom: "tous" },
  apres: { termes: [t("reste contre", "rester contre"), t("me blottis contre", "me blottir contre"), t("m'endors contre", "m'endormir contre"), t("m'allonge contre", "m'allonger contre")], pronom: "tous" },
  continuer: { termes: [t("continue", "continuer"), t("poursuis", "poursuivre")], pronom: "tous" },
  arreter: { termes: [t("m'arrete", "m'arreter"), t("arrete", "arreter"), t("me rhabille", "me rhabiller"), t("m'ecarte", "m'ecarter"), t("me degage", "me degager")], pronom: "tous" },
  accepter: { termes: [t("accepte", "accepter"), t("dis oui", "dire oui"), t("me laisse faire", "me laisser faire"), t("hoche la tete", "hocher la tete")], pronom: "tous" },
  refuser: { termes: [t("refuse", "refuser"), t("dis non", "dire non"), t("repousse", "repousser"), t("decline", "decliner"), t("recule", "reculer"), t("detourne la tete", "detourner la tete")], pronom: "tous" },
};

/** Ce qui, après « sa » ou « ses », est à une personne : « je caresse sa joue », pas « sa monture ». */
export const A_SA_PERSONNE_FR = ["main", "mains", "joue", "joues", "bras", "cheveux", "epaule", "epaules", "nuque", "dos", "visage", "taille", "cou", "levres", "hanche", "hanches", "peau", "regard", "baiser", "lit", "couche", "chemise", "robe", "tunique", "corsage", "pourpoint", ...VETEMENTS];

/** Ce qui peut servir de jeu entre deux personnes, s'il est dans le sac ou dans la pièce : `objet`, tel que la plume l'écrit. */
export const ACCESSOIRES_FR: readonly { cle: string; mots: readonly string[]; objet: string }[] = [
  { cle: "blindfold", mots: ["bandeau", "foulard", "echarpe"], objet: "un bandeau" },
  { cle: "ribbon", mots: ["ruban", "cordelette", "ceinture de soie"], objet: "un ruban" },
  { cle: "feather", mots: ["plume"], objet: "une plume" },
  { cle: "oil", mots: ["huile", "huile parfumee"], objet: "un peu d'huile" },
  { cle: "wine", mots: ["vin"], objet: "un verre de vin" },
];

/** Le geste, nommé dans une ligne du journal. */
const GESTE: Record<Avance, string> = {
  regard: "le regard", cour: "la cour", contact: "le geste tendre", baiser: "le baiser", declaration: "la déclaration", invitation: "l'invitation", nuit: "la nuit ensemble",
  approche: "le rapprochement", devetir: "le geste de dévêtir", caresses: "les caresses", actes: "l'étreinte", jouissance: "l'abandon", apres: "le moment d'après", matin: "le matin",
};
const MOTIF: Record<MotifDeLAvance, string> = {
  free: "", not_attracted: "son cœur ne va pas de ce côté", taken: "cette personne est déjà unie à quelqu'un", solitary: "cette personne ne veut pas de ces liens", not_enough: "le lien entre ces deux personnes n'est pas assez fort",
  not_yet: "il est encore un peu tôt", not_here: "pas devant des gens", slows: "un peu plus lentement", offers_else: "autre chose d'abord", hostile: "la rancune est trop forte", insists: "un refus avait déjà été donné",
};
const ISSUE: Record<IssueDeLAvance, string> = { welcome: "accueille", tempers: "remet à plus tard", refuses: "refuse", offended: "prend très mal" };

/** La ligne du journal : une phrase, neutre à tous les réglages, qui dit l'issue et sa cause. `initiative` : le geste vient de l'autre. */
export const phraseDeLAvance = (p: { geste: Avance; issue: IssueDeLAvance; motif: MotifDeLAvance; auteur: string; cible: string }): string =>
  `${p.cible} ${ISSUE[p.issue]} l'avance ${deNom(p.auteur)} (${GESTE[p.geste]})${MOTIF[p.motif] ? ` : ${MOTIF[p.motif]}` : ""}.`;

export const INTIME_FR = {
  propose: (qui: string, geste: Avance) => `${qui} prend l'initiative : ${GESTE[geste]}. Au personnage d'accepter ou de refuser.`,
  accepte: (pj: string, qui: string, geste: Avance) => `${pj} accepte l'avance ${deNom(qui)} (${GESTE[geste]}).`,
  decline: (pj: string, qui: string, geste: Avance) => `${pj} décline l'avance ${deNom(qui)} (${GESTE[geste]}), et cela s'arrête là.`,
  /** Le haut fait d'une insistance, sans sujet. */
  insiste: (qui: string) => `a insisté auprès de ${qui} après un refus`,
  arret: (qui: string) => `La scène avec ${qui} s'arrête là, sans rancune.`,
  matin: (qui: string, ici: boolean) => (ici ? `Le matin trouve le personnage auprès de ${qui}.` : `Au matin, ${qui} n'est plus là.`),
  mineur: (qui: string) => `${qui} parle d'autre chose. Aucune romance n'a lieu.`,
  ageInconnu: (qui: string) => `Aucune romance n'a lieu : l'âge ${deNom(qui)} n'est pas connu. Il se note sur sa fiche.`,
  jalousie: (qui: string, avec: string) => `${qui} a tout vu, et vit avec ${avec} : le coup est rude.`,
  /** Le haut fait, sans sujet : « a eu une liaison… ». */
  liaison: (avec: string) => `a une liaison au grand jour avec ${avec}, contre les usages d'ici`,
  causes: {
    regard: "Tu as eu pour cette personne un regard tendre.",
    cour: "Tu lui as fait la cour.",
    contact: "Tu as eu un geste tendre.",
    baiser: "Vous avez échangé un baiser.",
    declaration: "Tu lui as dit que tu l'aimais.",
    nuit: "Vous avez passé la nuit ensemble.",
    insiste: "Tu as insisté après un refus.",
    hostile: "Tu lui as fait des avances malgré la rancune.",
    jalousie: "Tu as séduit sous ses yeux la personne qui partage sa vie.",
  },
} as const;
