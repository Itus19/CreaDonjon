import type { MatureTone, RegistreDuRecit } from "../campaigns/recit";
import type { Avance, MotifDeLAvance } from "../psyche/avances";
import type { Maniere, Ton } from "../rules/repliques";
import type { DeedKind } from "../reputation/natures";
import type { Lighting } from "../rules/scene";
import type { Taille } from "../rules/tailles";
import type { WeatherCue } from "../weather/perceived";
import type { Exposure } from "../weather/perceived";
import type { Season } from "../weather/season";
import type { Feel, Precipitation, Sky, Wind } from "../weather/weather";
import type { PalierDeVie } from "../rules/servicesSrd";
import type { Visee } from "../nature/lexique";
import type { TempsDuVoyage } from "../voyage/etat";
import type { TravelTerrain } from "../voyage/terrain";
import type { CranDuTrafic } from "../worldgen/history/sim/crans";
import type { Biome } from "../worldgen/biomes";
import type { OccupantPlaceType } from "../worldgen/occupants";
import type { Issue } from "./fait";
import type { NiveauDeLangue } from "./niveauDeLangue";

/**
 * Les conditions d'une tournure (`specs/plume-du-moteur.md` §3) : une liste
 * FERMÉE de clés, « moment:nuit », « lumiere:dim », « flamme ». Une tournure
 * n'écrit jamais de code ni de formule (règle absolue 7), elle nomme une clé.
 *
 * Un axe ne prend qu'une valeur à la fois ; un drapeau est levé ou non. Pour
 * ouvrir une condition, l'ajouter ici ET la donner là où le contexte se lit.
 */
export type MomentDuJour = "aube" | "matin" | "midi" | "apres_midi" | "soir" | "nuit";
export type Atelier = "forge" | "etabli" | "alambic" | "ecritoire";
export type Foule = "vide" | "seul" | "peu" | "du_monde" | "plein";

export type TypeDeDegats = "acid" | "bludgeoning" | "cold" | "fire" | "force" | "lightning" | "necrotic" | "piercing" | "poison" | "psychic" | "radiant" | "slashing" | "thunder";
/** Les états que le combat raconte ; les autres restent aux chiffres. */
export type EtatDuCombat = "prone" | "poisoned" | "grappled" | "restrained" | "frightened" | "charmed" | "stunned" | "paralyzed" | "blinded" | "unconscious";
/** Les quatorze types du SRD. */
export type GenreDeCreature =
  | "beast" | "undead" | "dragon" | "giant" | "fiend" | "fey" | "celestial" | "construct" | "elemental" | "monstrosity" | "ooze" | "plant" | "aberration" | "humanoid";

export interface Axes {
  moment: MomentDuJour;
  /** Se déduit du moment : ce qui vaut toute la journée ne s'écrit pas cinq fois. */
  periode: "jour" | "nuit";
  lumiere: Lighting;
  foule: Foule;
  /** Ce qui traverse les murs, l'indice le plus fort seulement. */
  percu: WeatherCue;
  precipitation: Precipitation;
  vent: Wind;
  ciel: Sky;
  /** Dedans, à l'abri ou dehors. */
  exposition: Exposure;
  temperature: Feel;
  saison: Season;
  biome: Biome;
  lieu: OccupantPlaceType;
  maniere: Maniere;
  ton: Ton;
  /** Le niveau de langue de qui parle (V4-318). Absent, seules les tournures ordinaires se disent. */
  niveau: NiveauDeLangue;
  /** Le ton du récit réglé pour la partie (V4-308). Absent, seules les tournures ordinaires, qui sont le registre sobre, se disent. */
  registre: RegistreDuRecit;
  /** Les trois suivantes se lisent d'un fait typé (`situationDuFait`, V4-303). */
  issue: Issue;
  /** Total moins seuil : `de_peu`, `de_loin` pour un échec, `de_justesse`, `haut_la_main` pour une réussite, `net` pour les deux. */
  marge: "de_peu" | "net" | "de_loin" | "de_justesse" | "haut_la_main";
  part_pv: "egratignure" | "leger" | "serieux" | "terrible";
  /** La première vue (V4-320) : la sorte et la taille d'une créature, le rang d'un lieu et la place qu'on y a. */
  genre: GenreDeCreature;
  gabarit: Taille;
  rang: "modeste" | "correct" | "repute";
  grandeur: "petit" | "moyen" | "grand";
  /** Ce que vise le geste du personnage (V4-319) ; `objet` : un article ou un sort nommé par le moteur. */
  vise: "aucune" | "personne" | "chose" | "lieu" | "objet";
  /** Ce que le jet du geste mettait à l'épreuve (V4-319). */
  epreuve: "corps" | "mains" | "parole" | "bete" | "spectacle" | "soin" | "savoir" | "echange";
  /** Le type des dégâts d'un coup, et l'état qu'il laisse (V4-313) : les clés des règles. */
  degats: TypeDeDegats;
  etat: EtatDuCombat;
  /** Ce que le récit se rappelle (V4-311) : l'acte du personnage, et le monde qu'il y a depuis la dernière visite. */
  acte: DeedKind;
  flot: "plus" | "moins";
  /** La route (V4-315) : ce qu'on traverse, qui y passe, et le temps qu'il a fait sur tout le voyage. */
  terrain: TravelTerrain;
  trafic: CranDuTrafic;
  temps_du_voyage: TempsDuVoyage;
  /** Ce que la cueillette cherchait (V4-315). */
  visee: Visee;
  /** Le commerce (V4-315) : ce qu'a donné un marchandage, où l'on travaille, comment la semaine s'est vécue. */
  negoce: "belle" | "reussite" | "tenu" | "vexe";
  atelier: Atelier;
  palier: PalierDeVie;
  /** Un corps trouvé (V4-390) : tombé dans la journée, dans la semaine, ou avant. */
  depuis: "frais" | "jours" | "longtemps";
  /** L'intime (V4-388) : le geste ou l'étape, ce qui décide la réponse, et le ton réglé. */
  avance: Avance;
  motif: MotifDeLAvance;
  cran: MatureTone;
}
export type Axe = keyof Axes;
export const DRAPEAUX = [
  // Une lumière allumée ici : un âtre, une lanterne du plan, la torche du personnage.
  "flamme", "soleil_bas", "brouillard",
  // V5-15 : on sait d'où vient le vent.
  "vent_situe",
  // Ce que le lieu vend.
  "etal_poisson", "etal_viande", "etal_epices", "etal_betes", "on_y_mange",
  // Ce que le personnage ressent (V4-307).
  "corps_fatigue", "corps_faim", "corps_soif", "corps_transi", "corps_brulant", "corps_blesse", "corps_peur",
  // La phrase reçoit une touche sensible à glisser dedans.
  "fond",
  // La première vue (V4-320) : deux traits à dire ; ce que le corps d'une créature laisse deviner.
  "deux_traits", "vole", "nage", "fouit", "grimpe", "cuirasse",
  // Le geste du personnage porte ses paroles, dites entre guillemets (V4-319).
  "cite",
  // Le coup (V4-313) : tiré ou lancé, un sort, arrêté par une réaction, qui porte.
  "tir", "sort", "pare", "touche",
  // Ce qui l'a arrêté, quand la marge le dit.
  "bouclier", "armure", "abri",
  // La gravité en deux crans ; et la cible était déjà mal en point.
  "benin", "grave", "deja_blesse",
  // Le réglage de violence crue ; une lame ou une pointe sur une créature qui saigne.
  "crue", "sanglant",
  // V4-390 : le cran cru, qui nomme la plaie et le sang ; un corps que personne ne sait nommer.
  "brut", "sans_nom",
  // La cible vient d'être nommée dans la phrase d'avant.
  "repris",
  // La route (V4-315) : en mer ; un trajet de deux jours ou plus.
  "mer", "longue",
  // Le repos (V4-315) : pris en chemin, à la belle étoile.
  "dehors",
  // Une semaine vécue plus bas que voulu (V4-315).
  "descendu",
  // V4-388 : le niveau le plus explicite de l'intime, fourni par l'auteur.
  "explicite",
] as const;
export type Drapeau = (typeof DRAPEAUX)[number];
export type Condition = { [A in Axe]: `${A}:${Axes[A]}` }[Axe] | Drapeau;

/** Chaque valeur est écrite une fois ; le type refuse un oubli comme un intrus. */
const VALEURS: { readonly [A in Axe]: Readonly<Record<Axes[A], true>> } = {
  moment: { aube: true, matin: true, midi: true, apres_midi: true, soir: true, nuit: true },
  periode: { jour: true, nuit: true },
  lumiere: { bright: true, dim: true, dark: true },
  foule: { vide: true, seul: true, peu: true, du_monde: true, plein: true },
  percu: {
    rain_on_roof: true, hail_on_roof: true, thunder: true, snow_light: true, sleet_on_windows: true, wind_howls: true, wind_whistles: true,
    fog_at_windows: true, cold_seeps: true, stifling_heat: true, precipitation_nearby: true, wind_felt: true,
  },
  precipitation: { none: true, drizzle: true, rain: true, downpour: true, thunderstorm: true, snow: true, sleet: true, hail: true },
  vent: { calm: true, breeze: true, wind: true, gale: true },
  ciel: { clear: true, hazy: true, cloudy: true, overcast: true },
  exposition: { indoor: true, sheltered: true, outdoor: true },
  temperature: { freezing: true, cold: true, cool: true, mild: true, warm: true, hot: true, scorching: true },
  saison: { winter: true, spring: true, summer: true, autumn: true },
  biome: {
    marine: true, hot_desert: true, cold_desert: true, savanna: true, grassland: true, tropical_seasonal_forest: true, temperate_deciduous_forest: true,
    tropical_rainforest: true, temperate_rainforest: true, taiga: true, tundra: true, glacier: true, wetland: true,
  },
  lieu: {
    inn: true, tavern: true, temple: true, market: true, barracks: true, workshop: true, hermitage: true, smoking_den: true, gambling_house: true,
    brothel: true, fighting_pit: true, embassy: true, bathhouse: true, burial_ground: true, street: true,
  },
  maniere: { bref: true, familier: true, bavard: true, pose: true, hesitant: true },
  ton: { froid: true, neutre: true, chaleureux: true },
  niveau: { populaire: true, courant: true, soigne: true, soutenu: true },
  registre: { sobre: true, apre: true, soutenu: true },
  issue: { reussite: true, echec: true, critique: true, fumble: true, partielle: true },
  marge: { de_peu: true, net: true, de_loin: true, de_justesse: true, haut_la_main: true },
  part_pv: { egratignure: true, leger: true, serieux: true, terrible: true },
  genre: {
    beast: true, undead: true, dragon: true, giant: true, fiend: true, fey: true, celestial: true, construct: true, elemental: true, monstrosity: true,
    ooze: true, plant: true, aberration: true, humanoid: true,
  },
  gabarit: { tiny: true, small: true, medium: true, large: true, huge: true, gargantuan: true },
  rang: { modeste: true, correct: true, repute: true },
  grandeur: { petit: true, moyen: true, grand: true },
  vise: { aucune: true, personne: true, chose: true, lieu: true, objet: true },
  epreuve: { corps: true, mains: true, parole: true, bete: true, spectacle: true, soin: true, savoir: true, echange: true },
  acte: {
    meurtre: true, agression: true, vol: true, escroquerie: true, menace: true, trahison: true, profanation: true, sauvetage: true, guerison: true, charite: true,
    protection: true, service_rendu: true, complot_dejoue: true, clemence: true, liberation: true, monstre_vaincu: true, victoire: true, prodige: true, humiliation: true,
  },
  flot: { plus: true, moins: true },
  degats: {
    acid: true, bludgeoning: true, cold: true, fire: true, force: true, lightning: true, necrotic: true, piercing: true, poison: true, psychic: true, radiant: true,
    slashing: true, thunder: true,
  },
  etat: { prone: true, poisoned: true, grappled: true, restrained: true, frightened: true, charmed: true, stunned: true, paralyzed: true, blinded: true, unconscious: true },
  terrain: { arctic: true, coastal: true, desert: true, forest: true, grassland: true, hill: true, mountain: true, swamp: true },
  trafic: { desert: true, peu_frequente: true, ordinaire: true, frequente: true, grand_axe: true },
  negoce: { belle: true, reussite: true, tenu: true, vexe: true },
  atelier: { forge: true, etabli: true, alambic: true, ecritoire: true },
  palier: { mendiant: true, miserable: true, pauvre: true, modeste: true, confortable: true, riche: true, aristocratique: true },
  visee: { nourriture: true, eau: true, fruits: true, roots: true, mushrooms: true, herbs: true, wood: true, fish: true, small_game: true, big_game: true, predators: true },
  depuis: { frais: true, jours: true, longtemps: true },
  avance: {
    regard: true, cour: true, contact: true, baiser: true, declaration: true, invitation: true, nuit: true, approche: true, devetir: true, caresses: true, actes: true,
    jouissance: true, apres: true, matin: true,
  },
  motif: {
    free: true, not_attracted: true, taken: true, solitary: true, not_enough: true, not_yet: true, not_here: true, slows: true, offers_else: true, hostile: true, insists: true,
  },
  cran: { modest: true, romantic: true, raw: true },
  temps_du_voyage: { beau: true, gris: true, pluie: true, neige: true },
};

export const CONDITIONS: ReadonlySet<string> = new Set([...Object.entries(VALEURS).flatMap(([axe, v]) => Object.keys(v).map((x) => `${axe}:${x}`)), ...DRAPEAUX]);
export const estUneCondition = (cle: string): cle is Condition => CONDITIONS.has(cle);

/** Ce que l'on sait de la situation. Un axe absent ne rend vraie aucune de ses conditions. */
export type Situation = { readonly [A in Axe]?: Axes[A] | null } & { readonly [D in Drapeau]?: boolean };

export function conditionsVraies(s: Situation): ReadonlySet<string> {
  const periode = s.periode ?? (s.moment ? (s.moment === "nuit" ? "nuit" : "jour") : null);
  const vraies = new Set<string>(DRAPEAUX.filter((d) => s[d]));
  for (const axe of Object.keys(VALEURS) as Axe[]) {
    const valeur = axe === "periode" ? periode : s[axe];
    if (valeur) vraies.add(`${axe}:${valeur}`);
  }
  return vraies;
}
