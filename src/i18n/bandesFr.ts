import { estUnPeuple, type CauseDeBande, type GenreDeBande, type GenreDePeuple } from "@/src/core/worldgen/bandes";

/** V4-216 — Les mots des bandes et des compagnies : la frise, la route et les rumeurs puisent ici. */

export const BANDE_FR: Readonly<Record<GenreDeBande, { une: string; la: string; membres: string }>> = {
  brigands: { une: "une bande de brigands", la: "la bande de brigands", membres: "brigands" },
  pirates: { une: "un équipage de pirates", la: "l'équipage de pirates", membres: "pirates" },
  mercenaires: { une: "une compagnie de mercenaires", la: "la compagnie de mercenaires", membres: "mercenaires" },
  contrebandiers: { une: "une bande de contrebandiers", la: "la bande de contrebandiers", membres: "contrebandiers" },
  pillards: { une: "une troupe de pillards", la: "la troupe de pillards", membres: "pillards" },
  herders: { une: "un peuple de pasteurs", la: "le peuple de pasteurs", membres: "pasteurs" },
  hunters: { une: "un peuple de chasseurs", la: "le peuple de chasseurs", membres: "chasseurs" },
  seafarers: { une: "un peuple de la mer", la: "le peuple de la mer", membres: "gens de mer" },
  fugitifs: { une: "un village de fugitifs", la: "le village de fugitifs", membres: "fugitifs" },
};

/** D'où viennent ces gens. */
export const CAUSE_DE_BANDE_FR: Readonly<Record<CauseDeBande, string>> = {
  licenciement: "des soldats que la paix a laissés sans solde",
  famine: "des gens que la faim a jetés sur les routes",
  route_mal_gardee: "des gens attirés par une route riche et mal gardée",
  ruine: "des gens dont la ville est tombée en ruine",
  mode_de_vie: "des gens qui n'ont jamais voulu de murs",
  fuite: "des gens qui ont fui leurs fers ou la loi qui les chassait",
};

export const FIN_DE_BANDE_FR = {
  dispersee: "Faute de prises, elle se disperse.",
  detruite: "Les soldats finissent par l'anéantir.",
  seigneur: "Elle finit par prendre une ville, et son chef par la gouverner.",
  engagee: "Un État en guerre finit par l'engager.",
  fixee: "Ses gens finissent par s'installer en ville.",
  personnage: "Quelqu'un de passage en vient à bout.",
} as const;

const elider = (nom: string) => (/^[aeiouyàâäéèêëîïôöùûüœæh]/i.test(nom) ? `d'${nom}` : `de ${nom}`);

/** « la bande de brigands de Maud » : la bande nommée par son chef du moment. */
export const nomDeLaBande = (genre: GenreDeBande, chef: string): string => `${BANDE_FR[genre].la} ${elider(chef)}`;

/** Où se cache une bande, près de sa ville d'origine. */
export const REPAIRE_FR: Readonly<Record<"terre" | "mer", ReadonlyArray<(ville: string) => string>>> = {
  terre: [
    (v) => `une grotte à une demi-journée ${elider(v)}`,
    (v) => `une ancienne carrière près ${elider(v)}`,
    (v) => `un moulin abandonné à l'écart ${elider(v)}`,
    (v) => `une vieille tour de guet au-dessus ${elider(v)}`,
    (v) => `un hameau vide sur les terres ${elider(v)}`,
  ],
  mer: [(v) => `une crique cachée près ${elider(v)}`, (v) => `un îlot au large ${elider(v)}`, (v) => `un ancien phare sur la côte ${elider(v)}`],
};
export const REPAIRE_EN_RUINE_FR = (ville: string): string => `les ruines ${elider(ville)}`;

/** Ce qu'on en dit en ville. */
export function rumeurDeBande(b: { genre: GenreDeBande; cause: CauseDeBande; chef: string; ville: string; vers: readonly string[] }): string {
  const routes = b.vers.slice(0, 2).join(" et ");
  if (b.genre === "mercenaires") return `La compagnie de ${b.chef} attend un contrat du côté ${elider(b.ville)} : ${CAUSE_DE_BANDE_FR[b.cause]}.`;
  if (estUnPeuple(b.genre)) return `${{ herders: "Des pasteurs mènent leurs bêtes", hunters: "Des chasseurs suivent le gibier", seafarers: "Des gens de mer vont de rade en rade" }[b.genre]} entre ${b.ville} et ${routes} et troquent à leur passage ; c'est ${b.chef} qu'on écoute, chez ces gens qui n'ont jamais voulu de murs.`;
  if (b.genre === "fugitifs") return `On dit que des gens en fuite se sont fait un village à l'écart du chemin entre ${b.ville} et ${routes} ; ils écoutent ${b.chef}, troquent avec qui se tait, et prennent aux convois ce qui leur manque.`;
  const ou = b.genre === "pirates" ? `en mer entre ${b.ville} et ${routes}` : `sur la route entre ${b.ville} et ${routes}`;
  return `On parle ${elider(BANDE_FR[b.genre].une)} ${ou}, sous les ordres de ${b.chef} : ${CAUSE_DE_BANDE_FR[b.cause]}.`;
}

/** Ce que voit le personnage quand la bande lui barre le chemin. */
export const EMBUSCADE_DE_BANDE_FR: Readonly<Record<Exclude<GenreDeBande, "mercenaires" | GenreDePeuple>, (chef: string) => string>> = {
  brigands: (c) => `Des brigands barrent le chemin : ce sont les gens de ${c}.`,
  pirates: (c) => `Un navire pirate fond sur le vôtre, grappins parés : c'est l'équipage de ${c}.`,
  contrebandiers: (c) => `Des gens qui n'aiment pas les témoins barrent le chemin : ce sont les contrebandiers de ${c}.`,
  fugitifs: (c) => `Des gens maigres et mal armés sortent du couvert et barrent le chemin : ils viennent du village de ${c}, et n'ont pas l'air de vouloir retourner d'où ils se sont enfuis.`,
  pillards: (c) => `Une troupe de pillards coupe la route : ce sont les gens de ${c}.`,
};

export const COMPAGNIE_CROISEE_FR = (chef: string, ville: string): string => `Des mercenaires sans contrat, de la compagnie de ${chef}, remontent la route ${elider(ville)} et cherchent qui voudrait de leurs services.`;

/** Ce que le combat a fait à la bande. */
export const SUITE_DU_COMBAT_FR = {
  dispersee: (chef: string) => `La bande de ${chef} ne s'en relèvera pas : ce qui en reste se disperse.`,
  chefTue: (chef: string) => `${chef} est à terre : sa bande perd son chef, et bien des siens la quitteront.`,
  affaiblie: (chef: string) => `La bande de ${chef} compte ses morts ; elle tient encore la route.`,
  repaire: (repaire: string) => `D'après ce qu'ils portaient, leur repaire serait ${repaire}.`,
} as const;
