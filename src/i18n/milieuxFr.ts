import type { CranDeConfiance, Epreuve, Milieu, SuiteDuTemps } from "@/src/core/rules/milieux";
import type { DegreDeLOmbre, Envers, GenreDInterdit } from "@/src/core/worldgen/envers";
import { direLInterdit } from "@/src/i18n/enversFr";
import { formatCpFr } from "@/src/i18n/fr";

/** V4-339 — les mots des milieux de l'ombre : ce que le personnage y vit, et ce que l'écran lui en rappelle. */

const NOMS: Readonly<Record<string, string>> = {
  "substance:drugs": "le milieu de la drogue",
  "vice:gambling": "les tables clandestines",
  "vice:brothels": "les maisons closes clandestines",
  "vice:pits": "les fosses clandestines",
  "magic:practice": "les gens de magie",
  "magic:public": "les gens de magie",
  "union:second": "les secondes unions qu'on cache",
  "union:beyond_custom": "les unions qu'on cache",
  "love:same_gender": "les amours qu'on cache",
  "dissent:power": "la résistance",
  "flight:bondage": "la filière d'évasion des gens tenus",
  "flight:debt": "la filière d'évasion des gens endettés",
  "flight:sentence": "la filière d'évasion",
  "custom:prevent_birth": "celles et ceux qui préparent les remèdes interdits",
  "custom:end_pregnancy": "les sages-femmes que la loi poursuit",
  "custom:entrust_child": "les nourrices qui prennent un enfant sans rien demander",
  "custom:abandon_child": "les gens qui recueillent les enfants laissés",
  "custom:extra_child": "les familles qui cachent un enfant de trop",
};
const genreDe = (ban: string) => ban.slice(0, ban.indexOf(":")) as GenreDInterdit;

/** Le milieu qui vit de cet interdit : « les tables clandestines », « les fidèles de La Flamme ». */
export function nomDuMilieu(ban: string, nom: string | null): string {
  const genre = genreDe(ban);
  if (genre === "goods") return "le marché noir";
  if (genre === "faith" || genre === "current") return nom ? `les fidèles qui se cachent (${nom})` : "les fidèles qui se cachent";
  if (genre === "people") return nom ? `les gens mis au ban (${nom})` : "les gens mis au ban";
  if (genre === "custom") return ban.startsWith("custom:trade_") ? "le commerce sans licence" : NOMS[ban] ?? "les gens qui gardent un usage interdit";
  return NOMS[ban] ?? "les gens qui se cachent";
}

export const OU_CELA_VIT: Readonly<Record<DegreDeLOmbre, string>> = {
  open_secret: "au su de tout le monde",
  district: "dans un seul quartier",
  front: "dans des arrière-salles",
  network: "chez des gens, jamais deux fois à la même adresse",
  inward: "au fond des gens, et personne n'en parle",
};
const LE_PERSONNAGE = "Le personnage";

/** La même phrase que l'on se taise, que l'on refuse, ou qu'il n'y ait rien : elle ne trahit pas ce qui existe. */
export const PERSONNE_NE_DIT_RIEN = `${LE_PERSONNAGE} pose sa question à voix basse. Personne de présent ne sait, ou ne veut dire, de quoi il s'agit.`;
export const RECHERCHE_VAINE = `${LE_PERSONNAGE} cherche longtemps, et ne trouve ni lieu ni personne.`;
export const DEJA_CHERCHE = `${LE_PERSONNAGE} a déjà posé assez de questions là-dessus pour aujourd'hui : insister attirerait l'attention.`;

const DIRE_L_EPREUVE: Readonly<Record<Epreuve, (montantCp: number) => string>> = {
  carry: () => "porter un paquet à l'autre bout de la ville sans l'ouvrir ni se faire prendre",
  shelter: () => "cacher quelqu'un que la garde cherche, le temps d'une nuit",
  silence: () => "ne rien dire à personne pendant dix jours",
  pay: (cp) => `verser ${formatCpFr(cp)} à la caisse commune`,
};
export const direLEpreuve = (e: { acte: Epreuve; montantCp: number }): string => DIRE_L_EPREUVE[e.acte](e.montantCp);

export const MILIEU_FR = {
  trouve: (ban: string, nom: string | null, degre: DegreDeLOmbre, lieu: string | null) =>
    lieu ? `${LE_PERSONNAGE} finit par trouver « ${lieu} » : ${nomDuMilieu(ban, nom)}. Personne n'y répond encore de lui.` : `${LE_PERSONNAGE} finit par trouver ${nomDuMilieu(ban, nom)} : cela vit ${OU_CELA_VIT[degre]}. Personne n'y répond encore de lui.`,
  trouveParLesMarques: (ban: string, nom: string | null, degre: DegreDeLOmbre, lieu: string | null) =>
    `Des marques à la craie, en argot des voleurs, mènent ${LE_PERSONNAGE.toLowerCase()} ${lieu ? `à « ${lieu} »` : "à la bonne porte"} : ${nomDuMilieu(ban, nom)}${lieu ? "" : `, ${OU_CELA_VIT[degre]}`}. Deux mots d'argot, et on le tient pour quelqu'un du métier.`,
  presente: (ban: string, nom: string | null, par: string, desSiens: boolean) => `${par} mène ${LE_PERSONNAGE.toLowerCase()} et le présente : ${nomDuMilieu(ban, nom)}.${desSiens ? " On a reconnu quelqu'un des siens." : ` ${par} répond de lui.`}`,
  epreuve: (e: { acte: Epreuve; montantCp: number }) => `Avant de se fier au personnage, on lui demande un acte : ${direLEpreuve(e)}.`,
  epreuveEncore: (e: { acte: Epreuve; montantCp: number }) => `On attend toujours du personnage la même chose : ${direLEpreuve(e)}.`,
  pasPresente: `${LE_PERSONNAGE} n'a été présenté par personne : on ne lui demande rien, et l'on se méfie.`,
  reussie: (ban: string, nom: string | null) => `C'est fait. ${LE_PERSONNAGE} a fait ses preuves auprès de ce milieu : ${nomDuMilieu(ban, nom)}.`,
  sansLeSou: (cp: number) => `${LE_PERSONNAGE} n'a pas les ${formatCpFr(cp)} qu'on lui demande.`,
  refuse: "On n'ouvre pas : personne ne répond du personnage ici.",
  recu: (ban: string, nom: string | null, e: Pick<Envers, "facteurDuPrix" | "alteree">, degre: DegreDeLOmbre) =>
    `On reçoit le personnage, ${OU_CELA_VIT[degre]} : ${nomDuMilieu(ban, nom)}.${genreDe(ban) === "vice" || genreDe(ban) === "substance" ? ` Tout s'y paie ${(e.facteurDuPrix ?? 1).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} fois le prix ordinaire.` : ""}${e.alteree >= 0.25 ? " La marchandise est souvent coupée." : ""}`,
  pris: (ban: string, nom: string | null) => `Quelqu'un a vu, et a parlé : la garde sait que le personnage fréquente ce que la loi d'ici poursuit (${direLInterdit(ban, nom)}). Le milieu se méfie, et ne cherche pas de preuve.`,
  vuSansSuite: "On a vu le personnage, et la garde d'ici n'en fait pas une affaire. Le milieu, lui, se méfie.",
  cache: (ban: string, nom: string | null) => `${LE_PERSONNAGE} cache quelqu'un le temps que la garde passe : ${nomDuMilieu(ban, nom)}. On s'en souviendra.`,
  gardePayee: (cp: number) => `Contre ${formatCpFr(cp)}, la garde regardera ailleurs pendant un mois.`,
  gardeHonnete: "La garde d'ici ne se laisse pas acheter, et a bien noté qui essayait.",
  mensongeCru: "La garde croit le personnage, et cherche ailleurs quelques jours.",
  mensongeVain: "La garde n'en croit pas un mot.",
  trahi: (ban: string, nom: string | null, contact: string | null) => `${LE_PERSONNAGE} livre à la garde ce qu'il sait : ${nomDuMilieu(ban, nom)}. On y fait une descente le soir même.${contact ? ` ${contact}, qui répondait de lui, est du nombre.` : ""}`,
  prime: (cp: number) => `La garde lui compte ${formatCpFr(cp)}.`,
  grace: "En échange, la garde oublie l'affaire qui le poursuivait ici.",
  marque: "On te connaît, dit-on : quelqu'un qui livre les siens. Aucune porte ne s'ouvre.",
} as const;

export const phraseDuTemps = (s: SuiteDuTemps): string => {
  const qui = nomDuMilieu(s.milieu.ban, s.milieu.nom);
  if (s.quoi === "silence_kept") return `${LE_PERSONNAGE} s'est tu, et cela s'est su : ${qui}. On le tient maintenant pour quelqu'un de sûr.`;
  if (s.quoi === "trusted") return `Le temps a passé sans une faute : ${qui}. ${LE_PERSONNAGE} y a désormais toute la confiance.`;
  return `${LE_PERSONNAGE} n'a pas fait ce qu'il avait promis : ${qui}. On se fie moins à lui.`;
};

/** Ce qu'a retenu la ville d'une trahison, sans sujet : « Edran a livré… ». */
export const traceDeLaTrahison = (ban: string, nom: string | null): string => `a livré les siens à la garde (${nomDuMilieu(ban, nom)})`;

// ——— « Tes milieux », pour l'écran ————————————————————————————————————————————————

const CONFIANCE_FR: Readonly<Record<CranDeConfiance, string>> = {
  outsider: "tu sais où cela se trouve, et personne n'y répond de toi",
  introduced: "quelqu'un t'y a fait entrer",
  tested: "tu y as fait tes preuves",
  trusted: "tu y as toute la confiance",
};
export type CleDeGesteDuMilieu = "seFairePresenter" | "faireSesPreuves" | "porter" | "cacher" | "verser" | "frequenter";
export interface LigneDeMilieu {
  ville: string;
  texte: string;
  gestes: { cle: CleDeGesteDuMilieu; phrase: string }[];
}
const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Que ce que le personnage a rencontré : ni le degré, ni la pression, ni ce qu'il ignore. Les gestes ne valent que sur place. */
export function ligneDuMilieu(x: Milieu, p: { ville: string; surPlace: boolean }): LigneDeMilieu {
  const qui = nomDuMilieu(x.ban, x.nom);
  const attendu = x.epreuve ? ` On attend de toi un acte : ${direLEpreuve(x.epreuve)}.` : "";
  const gestes: LigneDeMilieu["gestes"] = !p.surPlace
    ? []
    : x.epreuve
      ? x.epreuve.acte === "carry"
        ? [{ cle: "porter", phrase: `Je porte le paquet qu'on m'a confié (${qui}).` }]
        : x.epreuve.acte === "shelter"
          ? [{ cle: "cacher", phrase: `Je cache la personne que la garde cherche (${qui}).` }]
          : x.epreuve.acte === "pay"
            ? [{ cle: "verser", phrase: `Je verse la somme qu'on me demande (${qui}).` }]
            : []
      : x.confiance === "outsider"
        ? [{ cle: "seFairePresenter", phrase: `Je demande à voix basse si quelqu'un peut me présenter (${qui}).` }]
        : [...(x.confiance === "introduced" ? [{ cle: "faireSesPreuves" as const, phrase: `Je demande comment gagner leur confiance (${qui}).` }] : []), { cle: "frequenter", phrase: `Je vais les voir (${qui}).` }];
  return { ville: p.ville, texte: `${majuscule(qui)} : ${CONFIANCE_FR[x.confiance]}${x.contact ? `, et ${x.contact.nom} répond de toi` : ""}.${attendu}`, gestes };
}
export const ligneDeLaMarque = (ban: string, ville: string): LigneDeMilieu => ({ ville, texte: `Tu as livré les tiens à la garde (${nomDuMilieu(ban, null)}). Le mot court de ville en ville.`, gestes: [] });
