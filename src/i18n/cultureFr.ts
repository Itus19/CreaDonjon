import type { Cran } from "@/src/core/worldgen/coutumes";
import type { Fete, GenreDeFete, GesteDeFete } from "@/src/core/worldgen/culture/fetes";
import type { Art, FormeDArt, GesteDHospitalite, Instrument, Motif, Occasion, RiteDeMajorite, RiteDeNaissance, SigneDeDeuil } from "@/src/core/worldgen/culture/peuple";
import type { DenreeDeTable, SingulariteDeLaVille } from "@/src/core/worldgen/culture/singularite";
import type { Corps, Matiere, Parure, Tenue, Tete } from "@/src/core/worldgen/culture/tenue";
import type { Portrait } from "@/src/core/worldgen/portraits";
import type { Crise } from "@/src/core/worldgen/reponses";
import { INSTITUTIONS } from "@/src/core/worldgen/societe";
import { TRACES } from "@/src/core/worldgen/reponses";

/** V4-270 (`specs/societes.md` §1.6 à §1.9) — les mots des formes culturelles, des fêtes et des portraits. */

/** Le motif tel qu'il nomme : « la Nuit **des Lampes** », « le Jeûne **du Sel** ». */
export const MOTIF_DANS_UN_NOM: Record<Motif, string> = {
  salt: "du Sel", glass: "du Verre", stars: "des Étoiles", iron: "du Fer", stag: "du Cerf", spring: "de la Source", ash: "de la Cendre", honey: "du Miel", rope: "de la Corde", wind: "du Vent",
  bone: "de l'Os", bread: "du Pain", mask: "du Masque", bell: "de la Cloche", river: "du Fleuve", yew: "de l'If", raven: "du Corbeau", lamp: "des Lampes", wool: "de la Laine", amber: "de l'Ambre",
  standing_stone: "de la Pierre levée", wave: "de la Vague", fire: "du Feu", snow: "de la Neige", vine: "de la Vigne", horse: "du Cheval", bee: "de l'Abeille", wolf: "du Loup", key: "de la Clé", mirror: "du Miroir",
  needle: "de l'Aiguille", moon: "de la Lune", sun: "du Soleil", grain: "de l'Épi", hammer: "du Marteau", shell: "de la Coquille", mist: "de la Brume", serpent: "du Serpent", tower: "de la Tour", hand: "de la Main",
};

/** Le motif seul, avec son article : « le cerf », « la lune ». */
export const MOTIF_FR: Record<Motif, string> = {
  salt: "le sel", glass: "le verre", stars: "les étoiles", iron: "le fer", stag: "le cerf", spring: "la source", ash: "la cendre", honey: "le miel", rope: "la corde", wind: "le vent",
  bone: "l'os", bread: "le pain", mask: "le masque", bell: "la cloche", river: "le fleuve", yew: "l'if", raven: "le corbeau", lamp: "la lampe", wool: "la laine", amber: "l'ambre",
  standing_stone: "la pierre levée", wave: "la vague", fire: "le feu", snow: "la neige", vine: "la vigne", horse: "le cheval", bee: "l'abeille", wolf: "le loup", key: "la clé", mirror: "le miroir",
  needle: "l'aiguille", moon: "la lune", sun: "le soleil", grain: "l'épi", hammer: "le marteau", shell: "la coquille", mist: "la brume", serpent: "le serpent", tower: "la tour", hand: "la main",
};

export const FORME_D_ART_FR: Record<FormeDArt, string> = {
  call_and_response: "le chant à répons", lament: "la complainte", recited_epic: "l'épopée dite", verse_joust: "la joute de vers", round_dance: "la ronde",
  weapon_dance: "la danse d'armes", masked_dance: "la danse masquée", polyphony: "la polyphonie", drums: "les tambours",
};
export const INSTRUMENT_FR: Record<Instrument, string> = { flute: "à la flûte", fiddle: "à la vielle", horn: "au cor", harp: "à la harpe", drum: "au tambour", bells: "aux cloches", voice: "à voix seule" };
export const OCCASION_FR: Record<Occasion, string> = { dead: "pour les morts", weddings: "aux noces", work: "au travail", vigil: "à la veillée", war: "à la guerre" };
export const phraseDeLArt = (a: Art): string => `${FORME_D_ART_FR[a.forme]} ${INSTRUMENT_FR[a.instrument]}, ${OCCASION_FR[a.occasion]}`;

export const NAISSANCE_FR: Record<RiteDeNaissance, string> = {
  named_seventh_day: "l'enfant reçoit son nom au septième jour", hidden_name: "l'enfant reçoit un nom caché, que seuls les siens savent",
  shown_to_ancestors: "l'enfant est présenté aux ancêtres", tree_planted: "on plante un arbre à chaque naissance",
};
export const MAJORITE_FR: Record<RiteDeMajorite, string> = {
  ordeal: "on devient grand par une épreuve", vigil: "on devient grand après une veillée", body_mark: "on devient grand en recevant une marque sur le corps",
  first_journey: "on devient grand par un premier voyage", first_work: "on devient grand en montrant un premier ouvrage",
};
export const HOSPITALITE_FR: Record<GesteDHospitalite, string> = {
  bread_and_salt: "on offre le pain et le sel", shared_cup: "on partage la coupe", offered_bath: "on offre le bain", shared_fire: "on partage le feu",
  exchanged_names: "on échange les noms", knotted_thread: "on noue un fil au poignet de qui arrive",
};
export const SIGNE_DE_DEUIL_FR: Record<SigneDeDeuil, string> = { colour: "une couleur", shaved_head: "la tête rasée", covered_head: "la tête couverte", thread: "un fil noué" };

export const CORPS_FR: Record<Corps, string> = { nude: "nu", barely: "à peine vêtu", light: "vêtu léger", covered: "couvert", head_to_toe: "couvert de la tête aux pieds" };
export const TETE_FR: Record<Tete, string> = { bare: "tête nue", coiffed: "coiffé", covered: "tête couverte", veiled: "visage voilé" };
export const PARURE_FR: Record<Parure, string> = { none: "sans parure", sober: "parure sobre", rich: "parure riche", body_marks: "marques sur le corps" };
export const MATIERE_FR: Record<Matiere, string> = { wool: "de laine", linen: "de lin", leather: "de cuir", fur: "de fourrure", silk: "de soie" };
/** « On y va vêtu léger, de lin, tête couverte, parure sobre. » */
export const phraseDeLaTenue = (t: Tenue): string => `On y va ${CORPS_FR[t.corps]}${t.corps === "nude" ? "" : `, ${MATIERE_FR[t.matiere]}`}, ${TETE_FR[t.tete]}, ${PARURE_FR[t.parure]}.`;

/** La forme du nom de chaque genre de fête : « la Nuit », « les Joutes ». */
const FORME_DU_NOM: Record<GenreDeFete, string> = {
  longest_night: "la Nuit", longest_day: "le Grand Jour", sowing: "les Semailles", harvest: "la Moisson", dead_day: "le Jour des morts", faith: "la Fête",
  fast: "le Jeûne", games: "les Joutes", contest: "le Concours", inverted: "la Fête des Masques", rest_day: "le jour chômé", remembrance: "le Jour du souvenir", fair: "la Foire", assembly: "le Jour d'assemblée",
};
/** Le Jour des morts et le Jour du souvenir se nomment seuls, les autres prennent leur motif. */
const SANS_MOTIF: ReadonlySet<GenreDeFete> = new Set(["dead_day", "rest_day", "remembrance", "assembly"]);
export const nomDeLaFete = (f: Pick<Fete, "genre" | "motif" | "nom">): string => f.nom ?? (SANS_MOTIF.has(f.genre) || f.motif === null ? FORME_DU_NOM[f.genre] : `${FORME_DU_NOM[f.genre]} ${MOTIF_DANS_UN_NOM[f.motif]}`);

export const GESTE_DE_FETE_FR: Record<GesteDeFete, string> = {
  rest: "on chôme", fast: "on jeûne", drink: "on boit", dance: "on danse", mask: "on se masque", bathe: "on se baigne", visit_dead: "on visite ses morts",
  joust: "on joute", market: "on tient marché", fires: "on allume des feux", welcome: "on reçoit qui passe",
};

/** Le portrait en un mot épicène, accolé au lieu : « un pays naturiste », « une ville légiste ». */
export const PORTRAIT_FR: Record<Portrait, string> = {
  naturist: "naturiste", modest: "pudique", ascetic: "ascète", festive: "festive", devout: "dévote", oathbound: "du serment", legalist: "légiste", feuding: "de la vendetta",
  warrior: "guerrière", peaceful: "paisible", mercantile: "marchande", hospitable: "hospitalière", closed: "fermée", keepers_of_the_dead: "gardienne de ses morts",
  tombless: "sans tombes", woodland: "des bois", builder: "bâtisseuse", lettered: "lettrée", pure: "des purs", equal: "des égaux", corpse_eating: "mangeuse de morts",
};

const DENREE_FR: Record<DenreeDeTable, string> = { grain: "le pain et la bouillie", meat: "la viande", fish: "le poisson", produce: "les fruits et les légumes" };
/** Le dicton de la ville, un gabarit par genre de crise ; `{m}` : son premier motif. */
const DICTONS: Record<Crise, string> = {
  epidemic: "« Qui tousse dehors dort dehors. »",
  famine: "« Le grenier plein n'a pas d'amis, le grenier vide en a mille. »",
  drought: "« L'eau qu'on garde vaut l'or qu'on dépense. »",
  defeat: "« On a perdu une fois ; on compte encore les morts. »",
  conquest: "« Le maître change, la ville reste. »",
  trade_ruin: "« Qui vend tout à un seul n'a plus rien à vendre. »",
  schism: "« Deux prières sous un toit, deux portes à la maison. »",
  revolt: "« Le pavé se souvient des mains qui l'ont levé. »",
  disaster: "« Bâtis sur {m}, pas sur le sable. »",
  land_ruin: "« La terre prête, elle ne donne pas. »",
  magic_disaster: "« Le sortilège ne rend jamais ce qu'il prend. »",
  servile_revolt: "« La chaîne a deux bouts. »",
};
const REFUS_FR: Partial<Record<Cran, string>> = {
  due: "et refuser l'abri y est une honte que personne ne pardonne",
  unthinkable: "et refuser l'abri à qui frappe y est impensable",
  punished: "et refuser l'abri y est puni",
  shunned: "et qui refuse l'abri y est mis au ban",
  frowned: "et refuser l'abri y est mal vu",
};

/** Les cinq lignes de la fiche, sans celles dont la source manque. */
export function phrasesDeLaSingularite(s: SingulariteDeLaVille): string[] {
  const out: string[] = [];
  if (s.mange) out.push(`On y mange surtout ${DENREE_FR[s.mange.denree]}${s.mange.interdite ? `, jamais ${MOTIF_FR[s.mange.interdite].replace(/^(le |la |l')/, (a) => (a === "le " ? "de " : a === "la " ? "de " : "d'"))}` : ""}.`);
  if (s.saitFaire) out.push("institution" in s.saitFaire ? `On y sait : ${INSTITUTIONS[s.saitFaire.institution].usage}.` : `On y sait : ${TRACES[s.saitFaire.savoir].usage}.`);
  if (s.dit) out.push(`On y dit : ${DICTONS[s.dit.crise].replace("{m}", s.dit.motif ? MOTIF_FR[s.dit.motif] : "la pierre")}`);
  out.push(`Pour recevoir, ${HOSPITALITE_FR[s.recoit.geste]}${REFUS_FR[s.recoit.refus] ? `, ${REFUS_FR[s.recoit.refus]}` : ""}.`);
  if (s.fete) out.push(s.fete === "remembrance" ? "Elle a son jour du souvenir." : "Elle a sa foire.");
  return out;
}
