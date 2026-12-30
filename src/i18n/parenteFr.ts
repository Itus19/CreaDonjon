import type { AxeDeParente, CauseDeBascule, ConditionDeParente, CranDeParente, LoiDeFamille, Parente } from "@/src/core/worldgen/parente";

/**
 * V4-328 (`specs/societes.md` §4) — la parenté d'une ville, dite en mots : une
 * phrase par cran, et ce qui a fait basculer un axe. Tournures épicènes : seuls
 * restent genrés les crans dont le genre est le sujet (l'époux, l'épouse, la mère).
 */
export const PARENTE_FR: { readonly [A in AxeDeParente]: Readonly<Record<CranDeParente<A>, string>> } = {
  unions: {
    one: "On n'y a qu'un seul lien à la fois.",
    many_wives: "Un homme y peut avoir plusieurs épouses, s'il en a les moyens.",
    many_husbands: "Une femme y a parfois plusieurs époux, souvent des frères.",
    group: "Plusieurs adultes y forment un seul foyer.",
    free: "Les unions y sont libres.",
  },
  descent: {
    father: "Le nom et la maison y passent par le père.",
    mother: "Le nom et la maison y passent par la mère.",
    both: "On y porte le nom des deux côtés.",
  },
  residence: {
    his: "Le couple y vit dans la maison de l'époux.",
    hers: "Le couple y vit dans la maison de l'épouse.",
    apart: "Chaque couple y a son propre toit.",
    longhouse: "Tout un lignage y vit sous le même grand toit.",
  },
  inheritance: {
    eldest: "La maison y va tout entière à la première personne née.",
    partition: "L'héritage s'y partage à parts égales.",
    youngest: "La dernière personne née y garde la maison et veille sur les parents.",
    daughter: "La maison y passe à la fille aînée.",
    undivided: "La maison n'y est jamais divisée : elle est à tout le lignage.",
    none: "Rien n'y passe des parents aux enfants : tout est au groupe.",
  },
  exchange: {
    dowry: "La maison de l'épouse y apporte une dot.",
    bridewealth: "La maison de l'époux y paie le prix de l'union.",
    service: "On y travaille une saison ou plus chez les beaux-parents avant de s'unir.",
    none: "On s'y unit sans que rien ne s'échange.",
  },
  authority: {
    father: "Le père y commande dans la maison.",
    mothers_kin: "La mère et son frère y commandent dans la maison.",
    elders: "Le grand âge y commande dans la maison.",
    couple: "Le couple y décide ensemble.",
  },
  rearing: {
    parents: "Les parents y élèvent leurs enfants.",
    mothers_kin: "Les enfants y grandissent chez les parents de leur mère.",
    house: "Toute la maisonnée y élève les enfants.",
    community: "Tout le monde y élève les enfants de tout le monde.",
  },
  union_age: {
    early: "On s'y unit dès l'âge adulte.",
    settled: "On s'y unit une fois un métier ou une terre en main.",
    late: "On s'y unit tard.",
  },
  childhood: {
    home: "Les enfants y apprennent en aidant les leurs.",
    apprenticed: "Les enfants y entrent tôt en apprentissage.",
    schooled: "Les enfants y vont à l'école.",
  },
  coming_of_age: {
    rite: "Un rite y ouvre l'âge adulte.",
    service: "On y entre dans l'âge adulte par un temps d'armes ou de corvée.",
    union: "On y est adulte le jour de son union.",
    none: "On y devient adulte sans que personne le marque.",
  },
  old_age: {
    rule: "Les vieilles gens y décident.",
    honoured: "On y honore les vieilles gens.",
    set_aside: "On y laisse les vieilles gens de côté.",
  },
  care: {
    kin: "Qui se retrouve sans personne y est à la charge de ses proches.",
    house: "La grande maison y garde les orphelins et le veuvage.",
    guild: "La guilde y nourrit les orphelins et le veuvage.",
    temple: "Le temple y recueille qui n'a personne.",
    nobody: "Qui n'a personne y reste sans personne.",
  },
};

/** Un axe en une phrase. */
export const phraseDeParente = (axe: AxeDeParente, cran: CranDeParente): string => (PARENTE_FR[axe] as Record<string, string>)[cran]!;
/** La parenté d'une ville, une phrase par axe demandé. */
export const phrasesDeLaParente = (p: Parente, axes: readonly AxeDeParente[]): string[] => axes.map((a) => phraseDeParente(a, p[a]));

/** Ce qu'on dit d'une condition devenue vraie, puis de la même quand elle tombe. */
export const CONDITIONS_DE_PARENTE_FR: Readonly<Record<ConditionDeParente, readonly [string, string]>> = {
  one_bond: ["On n'y admet plus qu'un seul lien à la fois.", "On y admet désormais plusieurs liens."],
  free_bonds: ["Les unions y sont devenues libres.", "Les unions y ont cessé d'être libres."],
  land_kept_whole: ["La terre manque depuis vingt ans, et des frères la gardent entière en s'unissant ensemble.", "La terre n'y manque plus assez pour que des frères s'unissent ensemble."],
  rank_or_riches: ["Le rang et la richesse s'y montrent au nombre des unions.", "Le rang ne s'y mesure plus au nombre des unions."],
  equals_who_share: ["On y partage tout entre égaux, jusqu'au foyer.", "On y partage moins entre égaux."],
  force_rules: ["Les armes ou la naissance y font la loi des maisons.", "Les armes n'y font plus la loi des maisons."],
  men_away: ["Les hommes y sont au loin la moitié de l'année.", "Les hommes y restent désormais toute l'année."],
  person_first: ["La personne y compte plus que la maison.", "La maison y compte de nouveau plus que la personne."],
  one_roof: ["Tout un lignage y tient sous le même toit.", "Les grands toits s'y sont divisés."],
  own_roof: ["La ville est assez grande ou assez marchande pour que chaque couple y ait son toit.", "Les couples n'y trouvent plus de toit à eux."],
  through_mothers: ["La maison y passe désormais par les mères.", "La maison n'y passe plus par les mères."],
  held_in_common: ["Le groupe ou le temple y tient déjà tout ce qu'on pourrait transmettre.", "On y a de nouveau quelque chose à transmettre."],
  house_owns: ["La maison y possède la terre, et personne n'en sort sa part.", "La maison n'y tient plus toute la terre."],
  daughters_house: ["La maison y passe par les filles.", "La maison n'y passe plus par les filles."],
  estate_to_keep: ["Un domaine partagé n'y tiendrait plus son rang.", "On n'y craint plus de partager un domaine."],
  land_to_take: ["La terre y est à prendre, et l'on part tôt s'établir.", "Il n'y a plus de terre à prendre pour qui veut partir."],
  unions_of_hearts: ["On s'y choisit, et les maisons n'ont plus rien à négocier.", "Les maisons y négocient de nouveau les unions."],
  wives_sought: ["Les maisons s'y disputent les épouses.", "Les maisons ne s'y disputent plus les épouses."],
  share_in_advance: ["La fille y reçoit d'avance sa part d'héritage.", "La fille n'y a plus de part d'héritage à recevoir d'avance."],
  labour_for_silver: ["On y est trop pauvre pour payer autrement qu'en travail.", "On y a de nouveau de quoi payer autrement qu'en travail."],
  elders_first: ["Les ancêtres et les grands toits y donnent la parole au grand âge.", "Le grand âge n'y a plus le dernier mot."],
  freer_couple: ["La liberté y est entrée dans les maisons.", "La liberté y est sortie des maisons."],
  raised_by_all: ["L'entraide y fait des enfants l'affaire de tout le monde.", "Les enfants n'y sont plus l'affaire de tout le monde."],
  great_house: ["Les grandes maisons s'y chargent des leurs.", "Il n'y a plus de grande maison pour s'en charger."],
  mothers_roof: ["On y vit chez la mère et les siens.", "On n'y vit plus chez la mère et les siens."],
  long_lives: ["On y vit si longtemps que rien ne presse.", "On n'y vit plus assez longtemps pour attendre."],
  price_to_gather: ["Il y faut des années pour réunir le prix d'une union.", "Le prix d'une union n'y demande plus des années."],
  place_to_earn: ["Il y faut un métier ou une terre avant de s'unir.", "On n'y attend plus d'avoir une place pour s'unir."],
  taught: ["Une école y prend les enfants.", "L'école n'y prend plus les enfants."],
  trades_first: ["Les métiers y prennent les enfants en apprentissage.", "Les métiers n'y prennent plus tous les enfants."],
  years_of_arms: ["Un temps d'armes ou de corvée y est dû à la ville.", "On n'y doit plus un temps d'armes ou de corvée."],
  the_dead_and_the_gods: ["Les morts, les dieux et la maison y marquent le passage à l'âge adulte.", "Ni les morts, ni les dieux, ni la maison n'y marquent plus le passage à l'âge adulte."],
  grown_when_wed: ["On y est adulte quand on est uni.", "S'unir n'y fait plus l'âge adulte."],
  elders_rule: ["Le grand âge y commande dans les maisons.", "Le grand âge n'y commande plus dans les maisons."],
  old_in_the_way: ["La faim ou le goût du neuf y ont poussé les vieilles gens de côté.", "On y a de nouveau de la place pour les vieilles gens."],
  temple_doors: ["Le temple y ouvre ses portes à qui n'a personne.", "Le temple n'y recueille plus qui n'a personne."],
  guild_purse: ["Les guildes y nourrissent les veuves, les veufs et les orphelins.", "Les guildes n'y nourrissent plus les orphelins."],
  kin_answer: ["Les proches y répondent de nouveau des leurs.", "Les proches n'y répondent plus des leurs."],
  always: ["L'usage le plus répandu l'a emporté.", "L'usage le plus répandu a cédé."],
};

export const LOIS_DE_FAMILLE_FR: Readonly<Record<LoiDeFamille, string>> = {
  one_spouse: "qui ne reconnaît qu'une seule union",
  equal_shares: "du partage égal entre les enfants",
  entail: "du domaine indivisible",
  no_bride_price: "qui interdit la dot et le prix de l'union",
};

/** Pourquoi un axe a basculé, en une phrase. */
export function phraseDeLaBascule(cause: CauseDeBascule): string {
  if ("loi" in cause) return cause.tombee ? `La loi ${LOIS_DE_FAMILLE_FR[cause.loi]} n'y tient plus.` : `La loi ${LOIS_DE_FAMILLE_FR[cause.loi]}, tenue une génération, y est devenue l'usage.`;
  return CONDITIONS_DE_PARENTE_FR[cause.condition][cause.tombee ? 1 : 0];
}
