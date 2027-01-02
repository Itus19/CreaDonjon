import type { MomentDuJour } from "../../plume/conditions";
import type { PalierDeVie } from "../../rules/servicesSrd";
import type { Season } from "../../weather/season";
import type { Precipitation, Sky, Wind } from "../../weather/weather";
import type { Biome } from "../../worldgen/biomes";
import type { Corps } from "../../worldgen/culture/tenue";
import { deriveSeed } from "../../worldgen/seed";
import { SANS_AGE } from "../../worldgen/longevite";
import { partDuTrait, type Trait, type TraitsPhysiques } from "../../worldgen/traits";
import { ficheDImage, type FicheDImage } from "./especesDImage";
import { BUDGET, jetonsDe } from "./jetons";
import { MOTS_DES_BIOMES, MOTS_DES_LIEUX, MOTS_DES_PRECIPITATIONS, MOTS_DES_SAISONS, MOTS_DU_CIEL, MOTS_DU_MOMENT, MOTS_DU_MOMENT_DEDANS, MOTS_DU_VENT, type SorteDeLieu } from "./motsDesLieux";
import { CHEVEUX, MOTS_DE_RICHESSE, MOTS_DES_TRAITS, PEAUX, PEU_VETU, type CouleurRepere, type Reteinte } from "./motsDesTraits";
import { TENUES_DES_VIES, tenueDe, vieDuMetier, type TenueDImage } from "./tenues";

/**
 * V5-56 — D'une page à une phrase anglaise, sans IA : la consigne que lit le
 * modèle d'images. Mêmes faits, même charte, même graine : même consigne.
 *
 * **Le filtrage par audience se fait AVANT** (règle 11) : cette fonction écrit
 * tout ce qu'on lui donne. Un signe caché, un lieu secret, un métier que la
 * personne qui joue ignore n'y entrent pas ; c'est au service de les taire.
 *
 * Une personne qui n'est pas adulte est toujours écrite habillée, quel que
 * soit le réglage : c'est une règle du code, pas un mot de la charte.
 *
 * Module PUR.
 */

/** La phrase de style d'un monde, choisie une fois : c'est elle qui tient une série (étude §4). */
export const STYLES = {
  huile: "dark fantasy oil painting, painterly brushwork, muted earthy palette, dramatic warm light",
  encre: "fantasy ink and wash drawing, fine pen lines, sepia tones",
  enluminure: "medieval illuminated manuscript painting, gold leaf, flat bright colors",
  aquarelle: "fantasy watercolor painting, soft washes, light paper texture",
} as const;
export type StyleDImage = keyof typeof STYLES;

export const FORMATS_DE_PERSONNE = ["portrait", "buste", "pied"] as const;
export type FormatDePersonne = (typeof FORMATS_DE_PERSONNE)[number];

/** La charte d'image d'un monde. */
export interface CharteDImage {
  style: StyleDImage;
  format: FormatDePersonne;
  /** Le réglage de contenu de la partie : la coutume d'un peuple peu vêtu se voit, chez les seules personnes adultes. */
  peuVetu: boolean;
}

export interface FaitsDePersonne {
  sorte: "personne";
  /** Sa clé de règles (lignage compris) ou son nom ; `null` : on ne la sait pas, elle se peint humaine. */
  espece: string | null;
  traits: TraitsPhysiques;
  /** `vie` et `adulte` : ceux de son espèce. `null` : on n'en sait rien. */
  age: { annees: number; adulte: number; vie: number } | null;
  /** La clé de sa classe (`wizard`). */
  classe: string | null;
  /** Son métier, tel que sa page l'écrit, ou la clé de sa vie (`archetypes.ts`). */
  metier: string | null;
  richesse: PalierDeVie | null;
  /** Ce que la coutume de sa ville laisse voir (`tenueDeLaVille`). */
  corps: Corps | null;
}
export interface FaitsDeLieu {
  sorte: "lieu";
  genre: SorteDeLieu | null;
  dedans: boolean;
  biome: Biome | null;
  saison: Season | null;
  meteo: { ciel: Sky; precipitation: Precipitation; vent: Wind; brouillard: boolean } | null;
  moment: MomentDuJour | null;
}

export interface ConsigneDImage {
  consigne: string;
  /** Pour un modèle qui sait les lire ; un modèle « turbo » les ignore, d'où les tournures positives de la consigne. */
  ecartes: string;
  largeur: number;
  hauteur: number;
  graine: number;
  /** À appliquer aux pixels une fois l'image faite ; `null` : rien. */
  reteinte: Reteinte | null;
}

/** Un morceau de la consigne. Le rang 0 est toujours écrit ; les autres entrent par rang croissant, tant qu'il reste de la place. */
interface Morceau {
  rang: number;
  mots: string;
}
const ECARTES = "text, signature, watermark, frame, photograph";

/** Les morceaux gardent leur ordre dans la phrase ; seul le rang décide de qui entre. */
function assembler(morceaux: readonly Morceau[]): string {
  const gardes = new Set<Morceau>();
  let reste = BUDGET;
  for (const m of [...morceaux].sort((a, b) => a.rang - b.rang)) {
    const prix = jetonsDe(m.mots) + 1;
    if (m.rang > 0 && prix > reste) continue;
    gardes.add(m);
    reste -= prix;
  }
  return morceaux.filter((m) => gardes.has(m)).map((m) => m.mots).join(", ");
}

/* ---------- Une personne ---------- */

const MAJORITE = 18;
/** L'âge qu'une vie ordinaire aurait au bout de la sienne : une elfe de 750 ans se peint comme une humaine de 85 ans. */
const GRAND_AGE = 85;
/** « Sans âge » : la force de l'âge. */
const FORCE_DE_L_AGE = 30;

/** Adulte, à coup sûr : par l'âge de son espèce ET par le nôtre. Sans âge connu, on ne l'affirme pas. */
const estAdulte = (age: FaitsDePersonne["age"]): boolean => age !== null && age.annees >= Math.max(MAJORITE, age.adulte);
const estEnfant = (f: FaitsDePersonne): boolean => (f.age !== null && !estAdulte(f.age)) || (f.metier !== null && vieDuMetier(f.metier) === "enfant");

/** L'âge qu'on lui donnerait à l'œil : le modèle ne connaît que des vies humaines. */
function ageApparent({ annees, adulte, vie }: NonNullable<FaitsDePersonne["age"]>): number {
  if (annees < adulte) return Math.min(MAJORITE - 1, Math.max(1, Math.round((annees / adulte) * MAJORITE)));
  if (annees < MAJORITE) return annees;
  if (vie >= SANS_AGE) return FORCE_DE_L_AGE;
  const part = (annees - adulte) / Math.max(1, vie - adulte);
  return Math.round(MAJORITE + Math.min(1, part) * (GRAND_AGE - MAJORITE));
}

interface AgeDit {
  avant: string;
  chiffres: string;
  visage: string | null;
}
/** L'âge en chiffres et un mot de visage : le réglage le plus fiable de l'essai (étude §9). */
function direLAge(f: FaitsDePersonne): AgeDit | null {
  if (f.age === null) return null;
  const ans = ageApparent(f.age);
  const chiffres = `${ans} year${ans > 1 ? "s" : ""} old`;
  if (ans < 4) return { avant: "small", chiffres, visage: "round baby face" };
  if (ans < 13) return { avant: "", chiffres, visage: "small round childish face" };
  if (ans < MAJORITE) return { avant: "teenage", chiffres, visage: "smooth youthful face" };
  if (ans < 25) return { avant: "young", chiffres, visage: "smooth youthful face" };
  if (ans < 40) return { avant: "", chiffres, visage: null };
  if (ans < 60) return { avant: "", chiffres, visage: "mature face" };
  return ans < 75 ? { avant: "old", chiffres, visage: "wrinkles" } : { avant: "very old elderly", chiffres, visage: "deep wrinkles" };
}

function nomDuGenre(genre: TraitsPhysiques["gender"], fiche: FicheDImage, enfant: boolean): string {
  if (fiche.sansGenre) return enfant ? "child" : "";
  if (genre === "feminine") return enfant ? "girl" : "woman";
  if (genre === "masculine") return enfant ? "boy" : "man";
  return enfant ? "child" : genre === "neutral" ? "androgynous person" : "person";
}

/** Ce qui se voit surtout de près, et ce que le cadre d'un portrait coupe. */
const DU_VISAGE: readonly Trait[] = ["eyes", "face", "nose", "jaw", "brows", "mouth", "family_mark", "ancestry"];
const DU_CORPS: readonly Trait[] = ["stature", "build", "bearing"];
const SIGNES_DES_MAINS: readonly string[] = ["calloused_hands", "ink_stains", "old_burn", "long_fingers"];

/** Hors du portrait : les cheveux et les deux traits les plus rares. */
const TRAITS_DE_LOIN = 3;

/** Les traits en mots, chacun avec sa rareté : ce qui est rare se remarque, et passe devant quand la place manque. */
function direLesTraits(traits: TraitsPhysiques, format: FormatDePersonne, fiche: FicheDImage): Morceau[] {
  const horsCadre = (t: Trait, valeur: string): boolean =>
    format === "portrait" ? DU_CORPS.includes(t) || SIGNES_DES_MAINS.includes(valeur) : DU_VISAGE.includes(t);
  const rang = (t: Trait, valeur: string): number => 20 + 10 * partDuTrait(t, valeur) + (horsCadre(t, valeur) ? 10 : 0);
  const morceaux = (Object.keys(MOTS_DES_TRAITS) as (keyof typeof MOTS_DES_TRAITS)[]).flatMap((t) => {
    const valeur = traits[t];
    return valeur === undefined ? [] : [{ rang: rang(t, valeur), mots: (MOTS_DES_TRAITS[t] as Record<string, string>)[valeur]! }];
  });
  const cheveux = [
    traits.hair_style && CHEVEUX.hair_style[traits.hair_style],
    traits.hair_texture && CHEVEUX.hair_texture[traits.hair_texture],
    traits.hair_color && CHEVEUX.hair_color[traits.hair_color],
  ].filter((m): m is NonNullable<typeof m> => Boolean(m));
  // Les oreilles d'une elfe disparaissent sous ses cheveux si on ne le dit pas.
  const derriere = fiche.mots.some((m) => m.includes("pointed ears")) ? " behind the ears" : "";
  if (cheveux.length > 0) morceaux.unshift({ rang: 9, mots: `${cheveux.join(" ")} hair${derriere}` });
  // De près, tout se voit ; de plus loin, une liste de traits ramène le cadre au visage et fait oublier la tenue (essai du 2 janvier 2027).
  return format === "portrait" ? morceaux : [...morceaux].sort((a, b) => a.rang - b.rang).slice(0, TRAITS_DE_LOIN);
}

/** La peau : son nom dans la tête, ce qui la répète, et la reteinte. Une couleur franche se dit trois fois (étude §10). */
function direLaPeau(f: FaitsDePersonne, fiche: FicheDImage, tenue: TenueDImage, enfant: boolean): { tete: string; suite: string | null; reteinte: Reteinte | null; repere: CouleurRepere | null } {
  const peau = f.traits.skin;
  const rien = { tete: "", suite: null, reteinte: null, repere: null };
  if (fiche.peau && (peau === undefined || peau === "grey")) return { ...rien, suite: `${fiche.peau} skin` };
  // Les écailles d'un drakéide sont déjà dans sa fiche.
  if (peau === undefined || (peau === "scaled" && fiche.sansGenre)) return rien;
  if (peau === "scaled") return { ...rien, suite: "scaly skin" };
  const p: (typeof PEAUX)[keyof typeof PEAUX] = PEAUX[peau];
  const repete = (couleur: string) => ({ tete: `${couleur}-skinned`, suite: enfant ? `${couleur} face and hands` : `entire body ${couleur} skin, ${couleur} face` });
  if ("repere" in p && !tenue.couvre) return { ...repete(p.repere.couleur), reteinte: p.repere.reteinte, repere: p.repere.couleur };
  if ("franche" in p) return { ...repete(p.mot), reteinte: null, repere: p.mot };
  return { ...rien, suite: `${p.mot} skin` };
}

const CADRES: Record<FormatDePersonne, { avant: string; apres: string; sansGeste?: string; fond: string; largeur: number; hauteur: number }> = {
  portrait: { avant: "portrait of ", apres: "head and shoulders, face close-up", fond: "plain dark background", largeur: 512, hauteur: 512 },
  // Sans le mot « portrait », qui ramène toujours au visage.
  buste: { avant: "", apres: "knee-up shot, standing alone", sansGeste: "arms and belt visible", fond: "plain dark background", largeur: 512, hauteur: 640 },
  pied: { avant: "full body portrait of ", apres: "standing alone, full body from head to feet", fond: "plain dark background", largeur: 512, hauteur: 768 },
};

const article = (suite: string): string => `${/^[aeiou]/.test(suite) ? "an" : "a"} ${suite}`;

const PAUVRES: readonly PalierDeVie[] = ["mendiant", "miserable", "pauvre"];

/** Ce que le cadre d'un portrait coupe, et qui cède ailleurs si la place manque. */
const DU_BAS = /, (?:[a-z]+ )?(?:trousers|sandals|boots)\b/g;

/** Un couvre-chef cache les cornes, à quoi l'espèce se reconnaît. */
const COUVRE_CHEF = /\b(?:hat|cap|hood|headscarf|helmet|headdress)\b/;

/** La tenue : celle de son âge, puis de la coutume, puis de sa classe ou de son métier. */
function habiller(f: FaitsDePersonne, charte: CharteDImage, enfant: boolean): TenueDImage {
  if (enfant) return TENUES_DES_VIES.enfant!;
  const tenue = tenueDe(f);
  const peu = charte.peuVetu && estAdulte(f.age) && f.corps !== null ? PEU_VETU[f.corps] : null;
  if (peu) return { nom: tenue.nom, vetements: peu, objet: tenue.objet };
  return ficheDImage(f.espece).mots.some((m) => /\bhorns\b/.test(m)) ? { ...tenue, vetements: tenue.vetements.split(", ").filter((v) => !COUVRE_CHEF.test(v)).join(", ") } : tenue;
}

function consigneDUnePersonne(f: FaitsDePersonne, charte: CharteDImage): Pick<ConsigneDImage, "consigne" | "largeur" | "hauteur" | "reteinte"> {
  const enfant = estEnfant(f);
  const fiche = ficheDImage(f.espece);
  const tenue = habiller(f, charte, enfant);
  const peau = direLaPeau(f, fiche, tenue, enfant);
  const age = direLAge(f);
  const cadre = CADRES[charte.format];
  // Aucun vêtement de la couleur repère : il changerait avec la peau.
  const sansRepere = (mots: string) => (peau.repere ? mots.replace(new RegExp(`\\b${peau.repere}\\b`, "g"), "brown") : mots);
  const tete = [age?.avant, peau.tete, fiche.nom, nomDuGenre(f.traits.gender, fiche, enfant), enfant ? null : tenue.nom].filter(Boolean).join(" ");
  const desMots = (enfant ? fiche.motsPourUnEnfant : f.traits.gender === "feminine" ? fiche.motsPourUneFemme : undefined) ?? fiche.mots;
  // « ragged » dévêt : un enfant pauvre porte des habits rapiécés, entiers.
  const richesse = f.richesse === null ? null : enfant && PAUVRES.includes(f.richesse) ? "patched clothes" : MOTS_DE_RICHESSE[f.richesse];
  const geste = tenue.objet && charte.format !== "portrait" ? sansRepere(tenue.objet) : null;
  const consigne = assembler([
    { rang: 0, mots: cadre.avant + article(tete) },
    ...(peau.suite ? [{ rang: 1, mots: peau.suite }] : []),
    ...(age ? [{ rang: 1, mots: age.chiffres }] : []),
    ...(age?.visage ? [{ rang: 8, mots: age.visage }] : []),
    ...desMots.map((mots, i) => ({ rang: i === 0 ? 1 : 10 + i, mots })),
    // La tenue et le geste passent avant le visage : derrière cinq traits physiques, ils ne se peignaient plus.
    { rang: 0, mots: `wearing ${sansRepere(enfant ? tenue.vetements : tenue.vetements.replace(DU_BAS, ""))}` },
    ...(charte.format === "portrait" || enfant ? [] : (tenue.vetements.match(DU_BAS) ?? []).map((bas) => ({ rang: 5, mots: bas.slice(2) }))),
    ...(geste ? [{ rang: 0.5, mots: geste }] : []),
    ...direLesTraits(f.traits, charte.format, fiche),
    ...(richesse ? [{ rang: 23, mots: richesse }] : []),
    { rang: 0, mots: cadre.apres },
    // Ce que la main tient montre déjà les bras.
    ...(cadre.sansGeste && !geste ? [{ rang: 3, mots: cadre.sansGeste }] : []),
    { rang: 0, mots: STYLES[charte.style] },
    // Une peau repère déteint sur un fond laissé libre : il se dit alors toujours, et brun.
    peau.repere ? { rang: 0.5, mots: "dark brown background" } : { rang: 60, mots: cadre.fond },
  ]);
  return { consigne, largeur: cadre.largeur, hauteur: cadre.hauteur, reteinte: peau.reteinte };
}

/* ---------- Un lieu ---------- */

const TAILLE_D_UN_LIEU = { largeur: 768, hauteur: 512 };

function consigneDUnLieu(f: FaitsDeLieu, charte: CharteDImage): string {
  const mots = f.genre ? MOTS_DES_LIEUX[f.genre] : null;
  const dedans = f.dedans && mots?.dedans ? mots.dedans : null;
  const un = (rang: number, m: string | null | undefined): Morceau[] => (m ? [{ rang, mots: m }] : []);
  // Dedans, ni le ciel ni le pays ne se voient : on n'écrit que ce qui éclaire.
  const vu = dedans
    ? [...un(0, dedans), ...un(2, f.moment && MOTS_DU_MOMENT_DEDANS[f.moment]), ...un(1, "wide interior view, quiet empty room")]
    : [
        // Le lieu d'abord, la saison en dernier : en tête, elle plantait le même arbre d'automne devant chaque lieu.
        ...un(0, mots ? `${mots.dehors} in the foreground, wide view` : "wide landscape view"),
        ...un(1, f.biome && MOTS_DES_BIOMES[f.biome]),
        ...un(2, f.moment && MOTS_DU_MOMENT[f.moment]),
        ...un(3, f.meteo && MOTS_DES_PRECIPITATIONS[f.meteo.precipitation]),
        ...un(3, f.meteo?.brouillard ? "thick fog" : null),
        ...un(5, f.meteo && MOTS_DU_CIEL[f.meteo.ciel]),
        ...un(6, f.meteo && MOTS_DU_VENT[f.meteo.vent]),
        ...un(4, f.saison && MOTS_DES_SAISONS[f.saison]),
      ];
  return assembler([...vu, { rang: 0, mots: STYLES[charte.style] }]);
}

/** La graine d'une page : la même page redonne la même image ; `refaite` compte les « Refaire ». */
export const graineDImage = (graineDuMonde: number, pageId: string, refaite = 0): number => deriveSeed(graineDuMonde, "image", pageId, refaite);

export function consigneDImage(faits: FaitsDePersonne | FaitsDeLieu, charte: CharteDImage, graine: number): ConsigneDImage {
  return faits.sorte === "personne"
    ? { ecartes: ECARTES, graine, ...consigneDUnePersonne(faits, charte) }
    : { ecartes: ECARTES, graine, reteinte: null, ...TAILLE_D_UN_LIEU, consigne: consigneDUnLieu(faits, charte) };
}
