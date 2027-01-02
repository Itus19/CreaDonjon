import type { Domaine, FormeDeFoi } from "@/src/core/worldgen/doctrineFaits";
import { doctrineDe, type AuDela, type Doctrine, type HeureDePriere, type Offrande, type ValeurPrechee } from "@/src/core/worldgen/doctrine";
import { direLesEcarts, type FoiDeVille, type MotifDeCourant } from "@/src/core/worldgen/courants";
import { normalizeForMatching } from "@/src/core/linker/normalize";
import { pratiqueSobre } from "./coutumesFr";
import { MAJORITE_FR, MOTIF_FR, NAISSANCE_FR, phraseDeLArt, SIGNE_DE_DEUIL_FR } from "./cultureFr";

/** V4-384 (`specs/histoire-du-monde.md` §25.7) — les mots d'une doctrine. Le noyau décide, ce fichier ne fait que dire. */

const FORME_FR: Record<FormeDeFoi, { nom: string; qui: string; credo: string }> = {
  polytheism: { nom: "Plusieurs dieux", qui: "Dieux", credo: "Les dieux sont plusieurs, et chacun est maître de sa part du monde." },
  animism: { nom: "Des esprits en toute chose", qui: "Esprits", credo: "Tout a un esprit, la pierre comme la bête, et tout peut s'offenser." },
  nature: { nom: "Le culte des forces du pays", qui: "Puissances", credo: "Le pays lui-même est sacré : ses eaux, ses bois et ses orages répondent." },
  shamanism: { nom: "Des esprits qu'on va trouver", qui: "Esprits", credo: "Il y a un autre côté, et quelques personnes savent en revenir." },
  ancestors: { nom: "Le culte des ancêtres", qui: "Premiers ancêtres", credo: "Les morts de la maison veillent, conseillent et se fâchent." },
  monotheism: { nom: "Un seul dieu", qui: "Dieu", credo: "Il n'y a qu'un dieu ; les autres noms sont des erreurs ou des mensonges." },
  dualism: { nom: "Deux puissances contraires", qui: "Les deux puissances", credo: "Deux puissances se disputent le monde, et chaque geste sert l'une ou l'autre." },
  pantheism: { nom: "Le monde est le dieu", qui: "Son nom", credo: "Le dieu n'est nulle part ailleurs que dans le monde : tout en est un morceau." },
  deism: { nom: "Un dieu qui s'est retiré", qui: "Dieu", credo: "Un dieu a fait le monde, puis s'est tu : c'est aux vivants de le tenir." },
  syncretism: { nom: "Des dieux de plusieurs peuples", qui: "Dieux", credo: "Les dieux des autres sont les mêmes sous d'autres noms : on les prie ensemble." },
  philosophy: { nom: "Une voie sans dieu", qui: "Dieux", credo: "Aucun dieu ne répond : c'est à chaque personne de se conduire droit." },
  dark_cult: { nom: "Un culte de l'ombre", qui: "Ce qu'on y sert", credo: "Une puissance attend dessous, et mieux vaut l'avoir servie avant son retour." },
};

const DOMAINE_FR: Record<Domaine, string> = {
  sun: "le soleil", moon: "la lune et la nuit", stars: "les étoiles", storm: "l'orage et le vent", sea: "la mer", river: "les eaux vives", harvest: "les moissons", wild: "les bois et la chasse",
  forge: "le feu et la forge", war: "la guerre", dead: "les morts", hearth: "le foyer", love: "l'amour", word: "la parole et le savoir", magic: "la magie", trade: "le négoce", roads: "les routes",
  law: "la justice", fate: "le destin", winter: "l'hiver", healing: "la vie et la guérison", beasts: "les bêtes", secrets: "les secrets", feast: "la vigne et la fête",
};

/** Le nom d'un domaine, article compris. */
export const domaineFr = (d: Domaine): string => DOMAINE_FR[d];

const sansArticle = (s: string): string => s.replace(/^(?:les? |la |l')/, "");
/** V5-34 : les domaines qu'un texte nomme (« Tempus, la guerre »), pour une foi écrite à la main. */
export function domainesNommes(texte: string): Domaine[] {
  const t = normalizeForMatching(texte);
  return (Object.entries(DOMAINE_FR) as [Domaine, string][]).flatMap(([d, mots]) => (normalizeForMatching(mots).split(" et ").some((m) => new RegExp(`(?<![\\p{L}])${sansArticle(m).replace(/[sx]$/, "")}[sx]?(?![\\p{L}])`, "u").test(t)) ? [d] : []));
}

const AU_DELA_FR: Record<AuDela, string> = {
  rebirth: "On revient : chaque vie paie ou récompense la précédente.", far_shore: "Les morts passent sur une autre rive, d'où l'on ne revient pas.", judged: "Chaque mort est jugée, et rien de ce qu'on a fait n'est oublié.",
  with_kin: "Les morts restent près des leurs, tant qu'on dit leur nom.", return_to_earth: "Les morts rendent au pays ce qu'ils lui ont pris.", nothing_known: "De l'après, on ne sait rien, et l'on se méfie de qui prétend savoir.",
};

/** Chaque valeur prêchée, du côté − puis du côté + : le mot, et ce que la foi en dit. */
const PRECHE_FR: Record<ValeurPrechee, readonly [readonly [string, string], readonly [string, string]]> = {
  novelty: [["la tradition", "Ce que les aïeux faisaient était bien fait."], ["le renouveau", "Le monde n'est pas fini : le changer, c'est l'achever."]],
  freedom: [["l'obéissance", "Chaque place est voulue d'en haut : qui obéit prie."], ["la liberté", "Personne n'est né pour plier devant une autre personne."]],
  openness: [["l'entre-soi", "La vérité a été donnée aux siens : on la garde, on ne la mêle pas."], ["l'accueil", "La personne qui passe est peut-être envoyée : on lui ouvre."]],
  piety: [["la mesure", "Prier ne remplace pas agir."], ["la ferveur", "Rien ne passe avant la prière."]],
  mutual_aid: [["le mérite", "Chaque personne répond de son sort, et de lui seul."], ["l'entraide", "Ce qu'on garde pour soi pendant qu'on a faim à côté est volé."]],
  warlike: [["la paix", "Le sang versé retombe sur qui l'a versé."], ["la force", "Ce qui est sacré se défend l'arme à la main."]],
  modesty: [["la pudeur", "Le corps est un secret qu'on ne montre qu'aux siens."], ["l'aisance du corps", "Le corps est un don : on n'en a pas honte."]],
  law: [["l'arrangement", "Mieux vaut une querelle réglée entre soi qu'un jugement."], ["la règle", "Une même règle pour tout le monde, trône compris."]],
  oath: [["l'adresse", "Une promesse vaut ce que vaut le moment."], ["la parole donnée", "Un serment lie jusque dans la mort."]],
  kinship: [["la personne", "On naît seul, on choisit les siens."], ["la maison", "La maison passe avant la personne : elle était là avant, elle sera là après."]],
  candour: [["la ruse", "La ruse est un don : il serait impie de ne pas s'en servir."], ["la franchise", "Mentir, c'est se cacher du ciel."]],
  decorum: [["la simplicité", "Le cœur compte, pas les manières."], ["la retenue", "Le geste juste, au moment juste, est déjà une prière."]],
  merriment: [["l'austérité", "Le plaisir endort : on veille."], ["la joie", "Une fête bien tenue vaut dix sermons."]],
  labour: [["le repos", "Le monde tourne sans qu'on le pousse."], ["le labeur", "L'ouvrage des mains est la plus sûre des prières."]],
  craft: [["le dépouillement", "Ce qui sert suffit ; l'ornement est vanité."], ["le bel ouvrage", "Un bel ouvrage continue la création."]],
  commerce: [["le mépris du gain", "L'argent salit les mains qui le comptent."], ["le juste négoce", "Un marché honnête profite aux deux, et le ciel y assiste."]],
  nature: [["la maîtrise de la terre", "La terre a été donnée pour qu'on la plie."], ["le respect de la terre", "La terre est prêtée : on rend ce qu'on lui prend."]],
  knowledge: [["la foi simple", "Qui veut tout savoir finit par ne plus croire."], ["le savoir", "Chercher à comprendre, c'est écouter les dieux."]],
  rank: [["l'égalité", "Devant l'autel, il n'y a ni rang ni couronne."], ["le rang", "La gloire est due à qui la porte, et le rang vient d'en haut."]],
  eloquence: [["le silence", "Les choses vraies se disent en peu de mots."], ["la belle parole", "Le monde est né d'une parole : on soigne les siennes."]],
  sacrifice: [["la prudence", "Une vie gardée peut encore servir."], ["le don de soi", "Donner sa vie pour les siens ouvre toutes les portes."]],
  ancestors: [["les vivants d'abord", "Laissez les morts à leur repos, et occupez-vous des vivants."], ["la mémoire des morts", "Oublier un mort, c'est le tuer deux fois."]],
  purity: [["le monde sans souillure", "Rien de ce qui existe n'est impur."], ["la pureté", "Le pur et l'impur ne se touchent pas : on se lave, on trie, on s'abstient."]],
  concord: [["la querelle franche", "Une colère tue se change en poison : on la dit, on la vide."], ["la concorde", "Une querelle qui dure est une offense à tout le monde."]],
};

const PRIERE_FR: Record<HeureDePriere, string> = {
  dawn: "On prie à l'aube", noon: "On prie au milieu du jour", dusk: "On prie à la tombée du jour", night: "On prie la nuit", before_meals: "On prie avant chaque repas", before_work: "On prie avant de se mettre à l'ouvrage",
  seventh_day: "On prie ensemble tous les sept jours", new_moon: "On prie ensemble à chaque lune nouvelle",
};
const OFFRANDE_FR: Record<Offrande, string> = {
  bread: "on laisse du pain", salt: "on jette une pincée de sel", first_fruits: "on porte les premiers fruits", incense: "on brûle de l'encens", candle: "on allume une chandelle", song: "on offre un chant", silence: "on offre un long silence",
  iron: "on dépose un objet de fer", coin: "on laisse une pièce", blood: "on verse le sang d'une bête", water: "on verse de l'eau claire", hair: "on coupe une mèche de ses cheveux",
};
const ORIGINE_FR: Record<MotifDeCourant, string> = {
  guerre: "d'une guerre entre deux trônes de même foi", chute: "de la chute d'un royaume", pouvoir: "d'un trône qui voulait son propre clergé", peuple: "d'un peuple conquis qui gardait ses prières", crise: "d'un malheur qui a remué la foi",
  exode: "de gens chassés de chez eux", moeurs: "de deux cours qui ne vivaient plus pareil",
};
const FETE_FR = "Un jour de l'année lui est voué : on chôme, et l'on reçoit qui passe.";

/** Une doctrine en mots, prête à montrer. */
export interface DoctrineDite {
  /** « Plusieurs dieux », puis d'où vient le courant quand l'histoire le dit. */
  forme: string;
  origine: string | null;
  /** Comment cette foi appelle ce qu'elle prie, et chaque nom avec ce sur quoi il règne. */
  qui: string;
  dieux: { nom: string; domaine: string }[];
  signe: string | null;
  dogmes: string[];
  valeurs: string[];
  rites: string[];
  condamne: string[];
  admet: string[];
}

const Maj = (s: string): string => s.charAt(0).toLocaleUpperCase("fr") + s.slice(1);

export function direLaDoctrine(d: Doctrine): DoctrineDite {
  const forme = FORME_FR[d.forme];
  const preche = d.valeurs.map((v) => PRECHE_FR[v.valeur][v.haut ? 1 : 0]);
  const c = d.culture;
  const herites = direLesEcarts(d.herites);
  return {
    forme: forme.nom,
    origine: d.naissance ? `Née en ${d.naissance.annee} ${ORIGINE_FR[d.naissance.motif]}.` : null,
    qui: d.dieux.length === 1 && forme.qui === "Dieux" ? "Dieu" : forme.qui,
    dieux: d.dieux.map((x) => ({ nom: x.nom, domaine: DOMAINE_FR[x.domaine] })),
    signe: d.signe && MOTIF_FR[d.signe],
    dogmes: [forme.credo, AU_DELA_FR[d.auDela], ...preche.map(([, dogme]) => dogme)],
    valeurs: preche.map(([mot]) => mot),
    rites: [
      `${PRIERE_FR[d.priere]}, et ${OFFRANDE_FR[d.offrande]}.`,
      ...(herites ? [`Comme dans la foi dont elle vient, ${herites}.`] : []),
      ...(c
        ? [
            `${Maj(NAISSANCE_FR[c.naissance])} ; plus tard, ${MAJORITE_FR[c.majorite]}.`,
            `On porte le deuil ${c.deuil.jours} jours, et il se voit : ${SIGNE_DE_DEUIL_FR[c.deuil.signe]}.`,
            ...(c.arts[0] ? [`On y entend ${phraseDeLArt(c.arts[0])}.`] : []),
          ]
        : []),
      FETE_FR,
    ],
    condamne: d.condamne.map(pratiqueSobre),
    admet: d.admet.map(pratiqueSobre),
  };
}

/** La doctrine d'une foi de ville ; `null` dans une ville écrite avant ce ticket. */
export const doctrineDeLaFoi = (f: Pick<FoiDeVille, "doctrine" | "ways">): DoctrineDite | null => (f.doctrine ? direLaDoctrine(doctrineDe(f.doctrine, f.ways)) : null);

/** En une ligne, pour une réponse en jeu ou pour le récit : qui l'on prie, le premier dogme prêché, le premier interdit. */
export function doctrineEnBref(f: Pick<FoiDeVille, "doctrine" | "ways">): string | null {
  const d = doctrineDeLaFoi(f);
  if (!d) return null;
  const prie = d.dieux.slice(0, 3).map((x) => `${x.nom} (${x.domaine})`).join(", ");
  return [prie ? `On y prie ${prie}.` : d.dogmes[0]!, d.dogmes[2] ? `On y enseigne : « ${d.dogmes[2]} »` : null, d.condamne[0] ? `${Maj(d.condamne[0])} y est une faute.` : null].filter((x) => x !== null).join(" ");
}
