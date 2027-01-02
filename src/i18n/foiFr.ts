import { type ActeDeFoi, type AvisDeLaFoi, type SuiteDUnGeste } from "@/src/core/rules/foi";
import type { TermeDeGeste } from "./gestesFr";

/** V5-34 — la foi en jeu, dite en mots. Le noyau décide, ce fichier ne fait que dire. */

const points = (n: number): string => `${n} point${n > 1 ? "s" : ""} de Faveur`;

/** Chaque acte : son nom à l'écran, puis ce qu'on en dit dans le récit (« sa foi honore l'aumône »). */
export const ACTE_DE_FOI_FR: Readonly<Record<ActeDeFoi, { nom: string; dit: string }>> = {
  fast: { nom: "Jeûner", dit: "le jeûne" },
  abstinence: { nom: "Faire abstinence", dit: "l'abstinence" },
  revel: { nom: "Festoyer, s'enivrer, se donner au plaisir", dit: "la fête et l'ivresse" },
  vigil: { nom: "Veiller, étudier, méditer", dit: "la veille et l'étude" },
  chores: { nom: "Aider bénévolement", dit: "le travail donné" },
  craftwork: { nom: "Offrir un bel ouvrage", dit: "l'ouvrage offert" },
  tend_land: { nom: "Prendre soin de la terre et des bêtes", dit: "le soin de la terre" },
  honour_dead: { nom: "Honorer les morts", dit: "l'hommage aux morts" },
  blood_gift: { nom: "Offrir du sang", dit: "le sang offert" },
  alms: { nom: "Donner à plus pauvre que soi", dit: "l'aumône" },
  heal: { nom: "Soigner", dit: "les soins donnés" },
  rescue: { nom: "Sauver une vie", dit: "une vie sauvée" },
  protect: { nom: "Protéger quelqu'un", dit: "la protection donnée" },
  serve: { nom: "Rendre service", dit: "le service rendu" },
  mercy: { nom: "Épargner un ennemi", dit: "la clémence" },
  free: { nom: "Libérer quelqu'un", dit: "la liberté rendue" },
  strike: { nom: "Frapper quelqu'un", dit: "les coups portés" },
  vanquish: { nom: "Vaincre au combat", dit: "la victoire" },
  hunt: { nom: "Abattre une bête ou un monstre", dit: "la bête abattue" },
  murder: { nom: "Tuer quelqu'un", dit: "le meurtre" },
  steal: { nom: "Voler", dit: "le vol" },
  swindle: { nom: "Tromper, escroquer", dit: "la tromperie" },
  threaten: { nom: "Menacer", dit: "la menace" },
  humiliate: { nom: "Humilier", dit: "l'humiliation" },
  betray: { nom: "Trahir", dit: "la trahison" },
  profane: { nom: "Profaner", dit: "la profanation" },
  forswear: { nom: "Manquer à sa parole", dit: "la parole rompue" },
  disturb_dead: { nom: "Troubler les morts", dit: "la tombe ouverte" },
  raise_undead: { nom: "Relever des morts", dit: "les morts relevés" },
  channel: { nom: "Lancer un sort sans prier", dit: "la magie sans prière" },
};

/** Ce que le solo propose d'écrire pour déclarer un geste. */
export const PHRASE_DE_FOI_FR: Readonly<Partial<Record<ActeDeFoi | "rite", string>>> & Readonly<Record<GesteDeclare, string>> = {
  rite: "Je fais ma prière.", fast: "Je jeûne aujourd'hui.", abstinence: "Je fais abstinence.", revel: "Je fais la fête.", vigil: "Je médite.", chores: "Je donne de mon temps à qui en a besoin.", craftwork: "J'offre un bel ouvrage.", tend_land: "Je prends soin de la terre.", honour_dead: "J'honore les morts.", blood_gift: "J'offre mon sang.",
};

const heures = (h: number): string => `${String(h).replace(".", ",")} h`;

export const FOI_FR = {
  priere: (qui: string, sort: string, n: number, reste: number) => (n > 0 ? `${qui} prie, et ${sort} est accordé : ${points(n)}, il en reste ${reste}.` : `${qui} prie, et ${sort} est accordé sans rien coûter.`),
  acte: (qui: string, foi: string, acte: ActeDeFoi, s: SuiteDUnGeste): string | null => {
    const dit = ACTE_DE_FOI_FR[acte].dit;
    if (s.issue === "gagne") return `${foi} honore ${dit} : ${s.points > 0 ? `${qui} gagne ${points(s.points)}` : `la Ferveur de ${qui} grandit`}.`;
    if (s.issue === "vide") return `${foi} ne pardonne pas ${dit} : ${qui} perd toute sa Faveur.`;
    if (s.issue === "perd") return `${foi} condamne ${dit}${s.points < 0 ? ` : ${qui} perd ${points(-s.points)}` : ""}.`;
    return null;
  },
  rite: (qui: string, foi: string, s: SuiteDUnGeste, ou: "temple" | "ailleurs") => `${qui} rend le rite du jour${ou === "temple" ? " dans un lieu de sa foi" : ""} (${foi}) : ${s.points > 0 ? points(s.points) : "aucune Faveur de plus"}, ${heures(s.heures)} de Ferveur.`,
  pelerinage: (qui: string, foi: string, s: SuiteDUnGeste) => `${qui} prie en terre sacrée (${foi}) : ce pèlerinage vaut ${s.points > 0 ? `${points(s.points)} et ` : ""}${heures(s.heures)} de Ferveur.`,
  conversion: (qui: string, foi: string) => `${qui} change de foi : ${foi}. La Faveur d'hier est perdue, et la moitié de sa Ferveur avec.`,
  deja_fait: "Le rite du jour est déjà rendu.",
  prie_sans_foi: (qui: string) => `${qui} prie sans suivre aucune foi : rien ne grandit. Une foi se choisit sur sa page, à la ligne « Foi ».`,
  sans_foi: "Sa page ne dit aucune foi : écris-la dans l'encadré de la fiche, à la ligne « Foi ».",
};

/** Ce que l'écran dit d'un acte : des points, ou rien. */
export const direLAvis = (a: AvisDeLaFoi): string => (a.avis === "indifferent" ? "sans avis" : a.avis === "valorise" ? `+${a.points}` : a.grave ? "tout perdu" : `−${a.points}`);

const t = (present: string, infinitif: string, sauf?: readonly string[]): TermeDeGeste => ({ present, infinitif, ...(sauf ? { sauf } : {}) });
const A_QUELQU_UN = ["de ", "d'", "le ", "la ", "les ", "l'", "mon ", "ma ", "mes ", "ce ", "cet", "instamment", "poliment", "tout le monde"] as const;

/** Les rites et les actes qu'on déclare, sans accents : la phrase se lit à plat. */
export const GESTES_DE_FOI_FR: Readonly<Record<GesteDeclare, { termes: readonly TermeDeGeste[]; pronom: "tous" }>> = {
  rite: {
    pronom: "tous",
    termes: [
      t("prie", "prier", A_QUELQU_UN),
      ...["les dieux", "le ciel", "mon dieu", "ma deesse", "mes dieux", "les esprits", "mes ancetres", "pour "].map((x) => t(`prie ${x}`.trim(), `prier ${x}`.trim())),
      t("fais ma priere", "faire ma priere"), t("fais mes prieres", "faire mes prieres"), t("dis ma priere", "dire ma priere"), t("dis mes prieres", "dire mes prieres"),
      t("rends mon rite", "rendre mon rite"), t("accomplis mon rite", "accomplir mon rite"), t("accomplis le rite", "accomplir le rite"), t("accomplis les rites", "accomplir les rites"), t("fais mes devotions", "faire mes devotions"),
      t("me recueille", "me recueillir"), t("m'agenouille devant l'autel", "m'agenouiller devant l'autel"), t("fais une offrande", "faire une offrande"), t("depose une offrande", "deposer une offrande"),
    ],
  },
  fast: { pronom: "tous", termes: [t("jeune", "jeuner"), t("fais jeune", "faire jeune"), t("me prive de manger", "me priver de manger")] },
  abstinence: { pronom: "tous", termes: [t("fais abstinence", "faire abstinence"), t("reste chaste", "rester chaste"), t("renonce aux plaisirs", "renoncer aux plaisirs"), t("m'abstiens de tout plaisir", "m'abstenir de tout plaisir")] },
  revel: { pronom: "tous", termes: [t("festoie", "festoyer"), t("fais la fete", "faire la fete"), t("fais ripaille", "faire ripaille"), t("participe a l'orgie", "participer a l'orgie"), t("me joins a l'orgie", "me joindre a l'orgie"), t("m'enivre", "m'enivrer"), t("me livre aux plaisirs", "me livrer aux plaisirs")] },
  vigil: { pronom: "tous", termes: [t("medite", "mediter"), t("veille toute la nuit", "veiller toute la nuit"), t("etudie les textes sacres", "etudier les textes sacres"), t("lis les textes sacres", "lire les textes sacres"), t("recopie les textes sacres", "recopier les textes sacres")] },
  chores: { pronom: "tous", termes: [t("aide benevolement", "aider benevolement"), t("donne de mon temps", "donner de mon temps"), t("travaille gratuitement", "travailler gratuitement"), t("sers la soupe", "servir la soupe"), t("sers les pauvres", "servir les pauvres")] },
  craftwork: { pronom: "tous", termes: [t("offre mon ouvrage", "offrir mon ouvrage"), t("offre un bel ouvrage", "offrir un bel ouvrage"), t("dedie mon ouvrage", "dedier mon ouvrage"), t("travaille pour le temple", "travailler pour le temple")] },
  tend_land: { pronom: "tous", termes: [t("plante un arbre", "planter un arbre"), t("prends soin de la terre", "prendre soin de la terre"), t("prends soin des betes", "prendre soin des betes"), t("soigne la terre", "soigner la terre"), t("nettoie la source", "nettoyer la source"), t("nettoie la riviere", "nettoyer la riviere")] },
  honour_dead: { pronom: "tous", termes: [t("honore les morts", "honorer les morts"), t("honore mes morts", "honorer mes morts"), t("honore mes ancetres", "honorer mes ancetres"), t("fleuris les tombes", "fleurir les tombes"), t("fleuris la tombe", "fleurir la tombe"), t("veille les morts", "veiller les morts"), t("enterre les morts", "enterrer les morts")] },
  blood_gift: { pronom: "tous", termes: [t("offre mon sang", "offrir mon sang"), t("verse mon sang", "verser mon sang"), t("sacrifie une bete", "sacrifier une bete"), t("sacrifie un animal", "sacrifier un animal"), t("fais un sacrifice", "faire un sacrifice")] },
};
export type GesteDeclare = "rite" | "fast" | "abstinence" | "revel" | "vigil" | "chores" | "craftwork" | "tend_land" | "honour_dead" | "blood_gift";
