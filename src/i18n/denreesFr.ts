import type { ReserveFamily } from "@/src/core/nature/familles";
import { DE_LA_FAMILLE, type FamilleDeDenree, type NiveauDAbondance } from "@/src/core/economie/familles";
import { DENREES_ALTEREES, denreeAlteree, type DenreeAlteree, type NatureAlteree } from "@/src/core/economie/denreesAlterees";
import type { CleDAlteration } from "@/src/core/nature/clesDAlteration";
import type { LexiqueDesPlats } from "@/src/core/economie/plats";
import type { Coupure, RaisonDePrix } from "@/src/core/economie/prix";
import { nomDeLaBande } from "@/src/i18n/bandesFr";
import type { NatureDeRuine } from "@/src/core/worldgen/milieu";
import type { FinDePacte } from "@/src/core/worldgen/pactes";

const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

/** V4-85 — les mots des denrées : les ingrédients qui disent la famille d'un plat, et la raison d'un prix. */

/** Au singulier ; le pluriel en « s » ou « x » est reconnu. Les autres plats sont tenus pour du grain (pain, bouillie, tourte). */
export const LEXIQUE_DES_PLATS_FR: LexiqueDesPlats = {
  grain: ["pain", "tartine", "galette", "crêpe", "bouillie", "gruau", "porridge", "orge", "avoine", "blé", "seigle", "riz", "millet", "pâtes", "nouille", "gâteau", "biscuit", "brioche"],
  meat: [
    "viande", "bœuf", "veau", "porc", "cochon", "porcelet", "lard", "jambon", "saucisse", "saucisson", "boudin", "andouille", "andouillette", "mouton", "agneau", "chèvre", "chevreau", "volaille",
    "poulet", "poularde", "poule", "chapon", "coq", "canard", "oie", "dinde", "caille", "faisan", "perdrix", "pigeon", "gibier", "cerf", "chevreuil", "biche", "sanglier", "marcassin", "lapin",
    "lièvre", "côtelette", "rôti", "gigot", "jarret", "tripe", "rognon", "foie", "langue", "pâté", "rillettes", "terrine", "charcuterie", "abats", "moelle", "os", "œuf", "omelette", "fromage", "lait", "crème", "flan",
  ],
  fish: [
    "poisson", "truite", "saumon", "carpe", "brochet", "perche", "anguille", "morue", "cabillaud", "hareng", "maquereau", "sardine", "anchois", "thon", "sole", "bar", "lotte", "esturgeon", "friture",
    "moule", "huître", "palourde", "coquillage", "coquille", "crabe", "homard", "langouste", "écrevisse", "crevette", "calmar", "poulpe", "seiche", "fruits de mer",
  ],
  produce: [
    "légume", "navet", "carotte", "chou", "poireau", "oignon", "ail", "pomme de terre", "pommes de terre", "panais", "betterave", "radis", "céleri", "courge", "potiron", "citrouille", "épinard", "ortie",
    "salade", "laitue", "concombre", "pois", "petits pois", "fève", "lentille", "haricot", "champignon", "cèpe", "girolle", "truffe", "asperge", "artichaut", "olive", "tomate",
    "fruit", "pomme", "poire", "prune", "pruneau", "cerise", "fraise", "framboise", "mûre", "myrtille", "baie", "pêche", "abricot", "raisin", "figue", "datte", "coing", "noix", "noisette", "amande", "châtaigne", "marron", "miel", "confiture", "compote",
  ],
};

const LA_ROUTE = (c: Extract<Coupure, { genre: "bande" }>): string => {
  const de = (nom: string) => (/^[aeiouyàâäéèêëîïôöùûüœæh]/i.test(nom) ? `d'${nom}` : `de ${nom}`);
  const voie = c.bande === "pirates" ? "la mer" : "la route";
  return c.ici ? `${voie} ${c.bande === "pirates" ? `vers ${c.a}` : de(c.a)}` : `${voie} entre ${c.de} et ${c.a}`;
};

/**
 * La raison d'un écart de prix, en une phrase que le récit peut reprendre, sans
 * nommer un lieu que le personnage ne connaît pas (règle 5). Seule la coupure
 * d'une route est nommée (V4-289) : c'est ce que tout le marché répète, et ce
 * qui permet d'aller y voir.
 */
export function raisonDePrixFr(famille: FamilleDeDenree, raison: RaisonDePrix, coupure?: Coupure): string {
  const [de, avecArticle] = DE_LA_FAMILLE[famille];
  switch (raison) {
    case "famine":
      return `la famine fait monter le prix ${avecArticle}`;
    case "guerre":
      return `la guerre gêne l'arrivée ${avecArticle}`;
    case "bande":
      return coupure?.genre === "bande" ? `${LA_ROUTE(coupure)} est tenue par ${nomDeLaBande(coupure.bande, coupure.chef)}, et l'arrivée ${avecArticle} en souffre` : `des pillards gênent l'arrivée ${avecArticle}`;
    case "embargo":
      return coupure?.genre === "embargo" ? `« ${coupure.qui} » ne laisse plus rien passer vers « ${coupure.aQui} », et l'arrivée ${avecArticle} en souffre` : `un pays voisin bloque l'arrivée ${avecArticle}`;
    case "accord":
      return coupure?.genre === "accord" ? `« ${coupure.vendeur} » ne livre plus ${avecArticle} : ${CONVOI_ARRETE_FR[coupure.raison]?.(coupure.lieux ? ` entre ${coupure.lieux[0]} et ${coupure.lieux[1]}` : "") ?? "l'accord est tombé"}` : `le convoi qui apportait ${avecArticle} ne vient plus`;
    case "ligue":
      return coupure?.genre === "ligue" ? `les villes de la « ${coupure.ligue} » se font entre elles un meilleur prix, et ${coupure.ville} ne manque pas ${de}` : `les villes d'une même ligue se font un meilleur prix sur la vente ${avecArticle}`;
    case "loin":
      return `l'essentiel ${avecArticle} vient de loin`;
    case "manque":
      return `la région manque ${de}`;
    case "abonde":
      return `la région regorge ${de}`;
    case "monnaie":
      return "la monnaie du pays a perdu de sa valeur, tout y coûte plus de pièces";
    case "prix_fixe":
      return `le pouvoir fixe le prix ${avecArticle}`;
    case "monopole":
      return `la vente ${avecArticle} est un monopole`;
    case "taxe":
      return `la loi du pays taxe la vente ${avecArticle}`;
    case "interdit":
      return `la loi du pays interdit la vente ${avecArticle}`;
    case "requisition":
      return `l'armée réquisitionne ${avecArticle}`;
    case "permis":
      return `il faut payer un permis pour vendre ${avecArticle}`;
    case "regie":
      return `le pouvoir garde pour lui la vente ${avecArticle}`;
    case "terre":
      return coupure?.genre === "terre" ? `${TERRE_A_BOUT_FR[coupure.nature]} depuis l'an ${coupure.depuis}, et la terre d'ici n'en donne plus guère` : `la terre d'ici n'en donne plus guère`;
  }
}

/** V4-279 — ce que les gens disent d'un convoi qui ne vient plus ; `ou` : « entre telle ville et telle autre ». */
const CONVOI_ARRETE_FR: Partial<Record<FinDePacte, (ou: string) => string>> = {
  member_gone: () => "ce pays n'est plus",
  war: () => "les deux pays se font la guerre",
  road_war: (ou) => `la guerre a fermé la route${ou}`,
  road_lost: (ou) => `il n'y a plus de route${ou}`,
  siege: (ou) => `des soldats tiennent la route${ou}`,
  port: (ou) => `le port est abîmé, plus rien ne passe${ou}`,
  band: (ou) => `une bande tient la route${ou}`,
  embargo: (ou) => `plus rien ne passe la frontière${ou}`,
  bad_harvest: () => "la récolte y a manqué, on y garde son grain",
  better_offer: () => "un autre a payé plus cher",
  unpaid: () => "le pays d'ici n'a pas payé",
  source_lost: () => "la ville qui le vendait a changé de maître",
};

/** V4-327 — ce qu'on voit d'une terre qui a cédé, au début d'une phrase. */
const TERRE_A_BOUT_FR: Record<NatureDeRuine, string> = {
  deforestation: "les coupes sont à blanc",
  exhaustion: "les champs sont épuisés",
  erosion: "les pentes sont ravinées",
  salt: "le sel ronge les champs",
  dust: "les labours partent en poussière",
};

/** Le fait établi d'un achat dont le prix s'écarte nettement : « C'est cher ici : l'essentiel du fer vient de loin. » */
export function faitDuPrixFr(famille: FamilleDeDenree, raison: RaisonDePrix, coupure?: Coupure): string {
  if (raison === "prix_fixe") return `Le prix est officiel : ${raisonDePrixFr(famille, raison)}.`;
  // V4-327 : la terre à bout se dit même quand le prix n'est pas encore cher : la denrée n'abonde plus.
  if (raison === "terre") return `${majuscule(raisonDePrixFr(famille, raison, coupure))}.`;
  if (raison === "ligue") return `C'est moins cher ici qu'à côté : ${raisonDePrixFr(famille, raison, coupure)}.`;
  return `${raison === "abonde" ? "C'est bon marché ici" : "C'est cher ici"} : ${raisonDePrixFr(famille, raison, coupure)}.`;
}

/** V4-103 — la raison d'un lot : une denrée altérée n'est ni la famille, ni l'affaire de la région. */
export function raisonDuLotFr(cle: string, famille: FamilleDeDenree, raison: RaisonDePrix, coupure?: Coupure): string {
  return denreeAlteree(cle) && raison !== "monnaie" ? "la magie de la terre l'a changée, et presque aucune ville n'en produit" : raisonDePrixFr(famille, raison, coupure);
}

/** V4-80 — ce que donne chaque réserve du pays, avec l'article. */
const LA_RESERVE: Record<ReserveFamily, readonly [string, "est" | "sont"]> = {
  small_game: ["le petit gibier", "est"],
  big_game: ["le gros gibier", "est"],
  predators: ["la venaison", "est"],
  fish: ["le poisson d'ici", "est"],
  fruits: ["les fruits", "sont"],
  roots: ["les racines et les feuilles", "sont"],
  mushrooms: ["les champignons", "sont"],
  herbs: ["les herbes", "sont"],
  wood: ["les écorces et les pousses", "sont"],
};

/** V4-80 — la raison d'un prix monté par une réserve maigre. */
export function faitDeLaReserveFr(famille: ReserveFamily): string {
  const [nom, verbe] = LA_RESERVE[famille];
  return `C'est cher ici : ${nom} ${verbe} rare${verbe === "sont" ? "s" : ""} en ce moment.`;
}

/** V4-80 — les lignes du récit sur la saison : ce qui est rare, puis ce que la cuisine n'a pas cette semaine. */
export function lignesDeLaSaisonFr(nature: { raretes: ReadonlyMap<string, ReserveFamily>; horsSaison: readonly ReserveFamily[] } | undefined): string[] {
  if (!nature) return [];
  const lignes = [...new Set(nature.raretes.values())].map(faitDeLaReserveFr);
  if (nature.horsSaison.length > 0) lignes.push(`Pas de saison ou pas du pays, donc pas à la carte cette semaine : ${nature.horsSaison.map((f) => LA_RESERVE[f][0]).join(", ")} (en partie au moins).`);
  return lignes;
}

/** Une ligne de la carte du lieu pour le récit : pourquoi c'est cher, bon marché, ou absent. */
export function ligneDuMarcheFr(e: { famille: FamilleDeDenree; raison: RaisonDePrix; absente: boolean; coupure?: Coupure }): string {
  if (!e.absente) return faitDuPrixFr(e.famille, e.raison, e.coupure);
  return `Il n'y a plus rien à vendre ici du côté ${DE_LA_FAMILLE[e.famille][1]} : ${raisonDePrixFr(e.famille, e.raison, e.coupure)}.`;
}

/** V4-86 — le nom d'un lot de denrée en gros (au singulier, au pluriel), et ce qu'on écrit pour le désigner. */
interface MotsDUnLot {
  un: string;
  plusieurs: string;
  /** La denrée seule, avec son article : « le sel manque », « les fourrures manquent ». */
  denree: string;
  pluriel?: true;
  termes: readonly string[];
}

export const LOTS_FR: Record<string, MotsDUnLot> = {
  ble: { un: "Sac de blé", plusieurs: "Sacs de blé", denree: "le blé", termes: ["blé", "grain"] },
  fruits_secs: { un: "Panier de fruits secs", plusieurs: "Paniers de fruits secs", denree: "les fruits secs", pluriel: true, termes: ["fruits secs"] },
  viande_sechee: { un: "Caisse de viande séchée", plusieurs: "Caisses de viande séchée", denree: "la viande séchée", termes: ["viande séchée"] },
  poisson_sale: { un: "Tonneau de poisson salé", plusieurs: "Tonneaux de poisson salé", denree: "le poisson salé", termes: ["poisson salé"] },
  sel: { un: "Sac de sel", plusieurs: "Sacs de sel", denree: "le sel", termes: ["sel"] },
  biere: { un: "Tonnelet de bière", plusieurs: "Tonnelets de bière", denree: "la bière", termes: [] },
  vin_repute: { un: "Caisse de vin réputé", plusieurs: "Caisses de vin réputé", denree: "le vin réputé", termes: ["vin réputé"] },
  planches: { un: "Lot de planches", plusieurs: "Lots de planches", denree: "le bois d'œuvre", termes: ["planches"] },
  fer: { un: "Lot de fer", plusieurs: "Lots de fer", denree: "le fer", termes: ["fer"] },
  laine: { un: "Ballot de laine", plusieurs: "Ballots de laine", denree: "la laine", termes: ["laine"] },
  fourrures: { un: "Ballot de fourrures", plusieurs: "Ballots de fourrures", denree: "les fourrures", pluriel: true, termes: ["fourrures"] },
  verrerie: { un: "Caisse de verrerie", plusieurs: "Caisses de verrerie", denree: "la verrerie", termes: ["verrerie"] },
  herbes: { un: "Botte d'herbes médicinales", plusieurs: "Bottes d'herbes médicinales", denree: "les herbes médicinales", pluriel: true, termes: ["herbes médicinales"] },
  poivre: { un: "Coffret de poivre", plusieurs: "Coffrets de poivre", denree: "le poivre", termes: ["poivre"] },
  encens: { un: "Coffret d'encens", plusieurs: "Coffrets d'encens", denree: "l'encens", termes: ["encens"] },
  epice_rare: { un: "Coffret de safran", plusieurs: "Coffrets de safran", denree: "le safran", termes: ["safran"] },
  soie: { un: "Rouleau de soie", plusieurs: "Rouleaux de soie", denree: "la soie", termes: ["soie"] },
  teinture_rare: { un: "Coffret de teinture rare", plusieurs: "Coffrets de teinture rare", denree: "la teinture rare", termes: ["teinture rare", "teinture"] },
  argent: { un: "Lingot d'argent", plusieurs: "Lingots d'argent", denree: "l'argent en lingots", termes: [] },
  ivoire: { un: "Défense d'ivoire", plusieurs: "Défenses d'ivoire", denree: "l'ivoire", termes: ["ivoire"] },
  opium: { un: "Pain d'opium", plusieurs: "Pains d'opium", denree: "l'opium", termes: ["opium"] },
  feuilles_a_macher: { un: "Ballot de feuilles à mâcher", plusieurs: "Ballots de feuilles à mâcher", denree: "les feuilles à mâcher", pluriel: true, termes: ["feuilles à mâcher"] },
};

/** V4-103 — ce que la magie ajoute au nom d'une denrée : « du vin de givre », « du fer d'épine ». */
const EPITHETE: Partial<Record<CleDAlteration, string>> = {
  better_edible: "d'abondance", moon_tear: "de lune", bloodleaf: "de sang", frostbloom: "de givre", emberwort: "de braise", nightlight: "de lueur", liars_herb: "des menteurs", echo_root: "d'orage", hushleaf: "de silence",
  breathweed: "de souffle", mother_vine: "de sève", better_medicinal: "vives", better_timber: "de plume", iron_thorn: "d'épine", better_fiber: "tenace",
};
const NATURE_FR: Record<NatureAlteree, { nom: string; article: string; lot: readonly [string, string]; portion: string | null; pluriel?: true }> = {
  vin: { nom: "vin", article: "le ", lot: ["Caisse de", "Caisses de"], portion: "Vin" },
  ble: { nom: "blé", article: "le ", lot: ["Sac de", "Sacs de"], portion: "Pain" },
  herbes: { nom: "herbes", article: "les ", lot: ["Botte d'", "Bottes d'"], portion: null, pluriel: true },
  bois: { nom: "bois", article: "le ", lot: ["Lot de", "Lots de"], portion: null },
  fer: { nom: "fer", article: "le ", lot: ["Lot de", "Lots de"], portion: null },
  laine: { nom: "laine", article: "la ", lot: ["Ballot de", "Ballots de"], portion: null },
};
function motsDUneAlteree(d: DenreeAlteree): MotsDUnLot {
  const n = NATURE_FR[d.nature];
  const nom = `${n.nom} ${EPITHETE[d.propriete]}`;
  const lot = (mot: string) => `${mot}${mot.endsWith("'") ? "" : " "}${nom}`;
  return { un: lot(n.lot[0]), plusieurs: lot(n.lot[1]), denree: `${n.article}${nom}`, ...(n.pluriel ? { pluriel: true as const } : {}), termes: [nom] };
}
for (const d of DENREES_ALTEREES) LOTS_FR[d.cle] = motsDUneAlteree(d);

/** Une portion d'une denrée altérée, au sac et à la carte : « Vin de givre », « Pain de givre ». */
export function portionAltereeFr(cle: string): string {
  const d = denreeAlteree(cle);
  return d ? `${NATURE_FR[d.nature].portion ?? NATURE_FR[d.nature].nom} ${EPITHETE[d.propriete]}` : "";
}

/** La denrée seule ne se lit qu'avec son article (« du sel », « ma laine ») : « un manteau de laine » n'est pas un ballot. */
function avecArticle(mot: string, pluriel: boolean): string[] {
  if (pluriel) return [`les ${mot}`, `des ${mot}`, `mes ${mot}`];
  if (/^[aeéiouyh]/i.test(mot)) return [`l'${mot}`, `de l'${mot}`, `mon ${mot}`, `ma ${mot}`];
  return [`le ${mot}`, `du ${mot}`, `mon ${mot}`, `la ${mot}`, `de la ${mot}`, `ma ${mot}`];
}

export function termesDuLotFr(cle: string): string[] {
  const m = LOTS_FR[cle];
  return m ? [m.un, m.plusieurs, ...m.termes.flatMap((t) => avecArticle(t, m.pluriel === true || t.endsWith("s")))] : [];
}

/** « 3 × Sac de sel » ; le nom seul pour un. */
export function lotsFr(label: string, qty: number): string {
  return qty > 1 ? `${qty} × ${label}` : label;
}

const NIVEAU_FR: Record<NiveauDAbondance, readonly [string, string]> = {
  penurie: ["manque", "manquent"],
  rare: ["est rare", "sont rares"],
  ordinaire: ["est au prix ordinaire", "sont au prix ordinaire"],
  abondant: ["est bon marché", "sont bon marché"],
  surabondant: ["abonde", "abondent"],
};

/** « Le sel manque » : ce qu'on dit d'une denrée quelque part. */
export function etatDeLaDenreeFr(cle: string, niveau: NiveauDAbondance): string {
  const m = LOTS_FR[cle];
  if (!m) return "";
  const nom = m.denree.charAt(0).toUpperCase() + m.denree.slice(1);
  return `${nom} ${NIVEAU_FR[niveau][m.pluriel ? 1 : 0]}`;
}

/** Une rumeur de prix, en fait établi : elle nomme la ville, la denrée et l'âge de la nouvelle. */
export function rumeurDePrixFr(p: { ville: string; cle: string; niveau: NiveauDAbondance; ilYA: number }): string {
  return `On dit au marché que ${etatDeLaDenreeFr(p.cle, p.niveau).replace(/^./, (c) => c.toLowerCase())} à ${p.ville} (la nouvelle a ${p.ilYA} jour${p.ilYA > 1 ? "s" : ""}).`;
}

/** V4-103 — d'où vient une denrée altérée, en fait établi. */
export function rumeurDOrigineFr(p: { ville: string; cle: string; ilYA: number }): string {
  const m = LOTS_FR[p.cle];
  return `On dit au marché que ${m?.denree ?? ""}, une denrée changée par la magie de la terre, ${m?.pluriel ? "viennent" : "vient"} de ${p.ville} (la nouvelle a ${p.ilYA} jour${p.ilYA > 1 ? "s" : ""}).`;
}

/** V4-86 — ce que le jet d'un marchandage a donné, en fait établi. */
export function issueDuMarchandageFr(sens: "achat" | "vente", issue: "belle" | "reussite" | "tenu" | "vexe", facteur: number): string {
  const pour = Math.round(Math.abs(facteur - 1) * 100);
  if (issue === "tenu") return "Le marchandage n'aboutit pas : les prix ne bougent pas aujourd'hui.";
  if (sens === "achat") return issue === "vexe" ? `Le marchandage a vexé : tout coûte ${pour} % de plus ici, jusqu'à demain.` : `Le marchandage aboutit : tout coûte ${pour} % de moins ici, jusqu'à demain.`;
  return issue === "vexe" ? `Le marchandage a vexé : on reprend ses marchandises ${pour} % moins cher ici, jusqu'à demain.` : `Le marchandage aboutit : on reprend ses marchandises ${pour} % plus cher ici, jusqu'à demain.`;
}

/** « Le sel », « Les fourrures » : la denrée seule, en tête de ligne. */
export function nomDeLaDenreeFr(cle: string): string {
  const nom = LOTS_FR[cle]?.denree ?? "";
  return nom.charAt(0).toUpperCase() + nom.slice(1);
}

/** « manque », « sont rares » : l'état seul, quand la denrée est déjà nommée à côté. */
export function niveauSeulFr(cle: string, niveau: NiveauDAbondance): string {
  return NIVEAU_FR[niveau][LOTS_FR[cle]?.pluriel ? 1 : 0];
}

/** La phrase qu'écrit une ligne du comptoir : « J'achète un sac de sel », « Je vends une caisse de verrerie ». */
export function phraseDuLotFr(cle: string, sens: "achat" | "vente"): string {
  const un = LOTS_FR[cle]?.un ?? "";
  const article = /^(Caisse|Botte|Défense)\b/.test(un) ? "une" : "un";
  return `${sens === "achat" ? "J'achète" : "Je vends"} ${article} ${un.charAt(0).toLowerCase()}${un.slice(1)}`;
}
