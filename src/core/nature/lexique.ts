import { PLANTS, ANIMALS } from "./catalogue";
import type { ReserveFamily } from "./familles";

/**
 * V4-76 (specs/faune-et-flore.md §5) — ce que la phrase dit de chercher dans
 * la nature. `nourriture` : la meilleure famille comestible du lieu ; `eau` :
 * la règle d'avant, sans réserve. Lecture pure, aucune donnée du lieu.
 */
export type Visee = ReserveFamily | "nourriture" | "eau";

export function normaliser(texte: string): string {
  return texte
    .replace(/«[^»]*»/g, " ")
    .replace(/"[^"]*"/g, " ")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[’]/g, "'")
    .replace(/œ/g, "oe")
    .toLowerCase();
}

const SUJET = "(?:je|j'|on|nous)";
/** Entre le sujet et le verbe : « je me mets à », « je vais », « je pars ». */
const ELAN = "(?: ?(?:vais|allons|va|pars|part|partons|me mets a|nous mettons a|se met a))?";
const CHERCHER = new RegExp(`\\b${SUJET}${ELAN} ?(?:cherche|cherchons|chercher|cueille|cueillons|cueillir|ramasse|ramassons|ramasser|recolte|recoltons|recolter|glane|glanons|glaner|deterre|deterrons|deterrer)\\b([^.!?;]*)`, "g");
const CUEILLIR = new RegExp(`\\b${SUJET}${ELAN} ?(?:cueille|cueillons|cueillir|fourrage|fourrageons|fourrager)\\b`);
const PECHER = new RegExp(`\\b${SUJET}${ELAN} ?(?:peche|pechons|pecher)\\b|\\bpartir a la peche\\b`);
const CHASSER = new RegExp(`\\b${SUJET}${ELAN} ?(?:chasse|chassons|chasser|braconne|braconnons|braconner)\\b|\\b(?:pose|posons|poser|tends|tendons|tendre) (?:des|un|quelques|mes) (?:collets?|pieges?)\\b|\\bpartir a la chasse\\b`);
const COUPER_DU_BOIS = new RegExp(`\\b${SUJET}${ELAN} ?(?:coupe|coupons|couper) (?:du |un peu de |quelques )?(?:petit )?(?:bois|branches|buches)\\b`);
const MANGER = /\b(?:de quoi (?:me |nous )?(?:manger|nourrir)|a manger|de la nourriture|quelque chose a manger)\b/;
const EAU = /\b(?:de l'eau|une source|un point d'eau|de quoi boire|a boire)\b/;

/** L'ordre compte : « des noix de coco » avant « des noix », et les herbes en dernier (« dans les hautes herbes »). */
const MOTS: readonly (readonly [ReserveFamily, RegExp])[] = [
  ["wood", /^(?: |[a-z' ]{0,20} )(?:(?:petit |bon )?bois(?: mort| sec| de chauffage| a bruler)?|branches|branchages|buches|fagots?|brindilles)\b/],
  ["mushrooms", /\bchampignons?\b/],
  ["roots", /\b(?:racines?|tubercules?|bulbes?|rhizomes?|algues?)\b/],
  ["fish", /\b(?:poissons?|coquillages?|crustaces?)\b/],
  ["fruits", /\b(?:baies?|fruits?|noix|graines?)\b/],
  ["small_game", /\b(?:petit gibier|gibier|oeufs)\b/],
  ["herbs", /\b(?:herbes?|plantes?|fleurs?|simples)\b/],
];

const pluriel = (mot: string) => mot.split(" ").map((m) => `${m}(?:s|x)?`).join(" ");
/** Les espèces du catalogue par leur nom : « je cueille des myrtilles ». Les noms les plus longs d'abord. */
const NOMS: readonly (readonly [ReserveFamily, RegExp])[] = [
  ...PLANTS.flatMap((p) => (p.wild && p.wild.parts.length > 0 ? [[p.name, p.wild.family] as const] : [])),
  ...ANIMALS.flatMap((a) => (a.role === "small_game" || a.role === "fish" ? [[a.name, a.role] as const] : [])),
]
  .sort((a, b) => b[0].length - a[0].length)
  .map(([nom, famille]) => [famille, new RegExp(`\\b${pluriel(normaliser(nom).replace(/[^a-z' ]+/g, " ").trim())}\\b`)] as const);

/** Où l'on cherche ne dit pas quoi : « des baies dans les fourrés », « des champignons sous les chênes ». */
const sansLeLieu = (complement: string) => complement.split(/\b(?:dans|sous|pres|autour|au pied|au bord|le long|sur|parmi|entre|vers|pour|avant|avec|chez)\b/)[0]!;

/** Ce que la phrase cherche dans la nature, ou `null`. */
export function viseeDeRecolte(texte: string): Visee | null {
  const t = normaliser(texte);
  if (CHASSER.test(t)) return "small_game";
  if (PECHER.test(t)) return "fish";
  if (COUPER_DU_BOIS.test(t)) return "wood";
  let eau = false;
  for (const m of t.matchAll(CHERCHER)) {
    const quoi = sansLeLieu(m[1] ?? "");
    if (MANGER.test(quoi)) return "nourriture";
    for (const [famille, mot] of [...MOTS.slice(0, 1), ...NOMS, ...MOTS.slice(1)]) if (mot.test(quoi)) return famille;
    if (EAU.test(quoi)) eau = true;
  }
  if (eau) return "eau";
  return CUEILLIR.test(t) ? "nourriture" : null;
}

const HORS_LES_MURS = /\b(?:bois|foret|taillis|sous-bois|clairiere|lande|prairie|pres|marais|marecage|tourbiere|lac|etang|riviere|ruisseau|fleuve|torrent|rivage|greve|plage|falaise|colline|montagne|vallon|vallee|bosquet|fourres|campagne|steppe|desert|dune|jungle|toundra|taiga|mangrove|savane|maquis|garrigue|alentours?|environs|hors de la ville|hors des murs|hors du village)\b/;
/** « Du bois mort », « des coupes de bois » : la matière, pas le lieu. */
const MATIERE = /\b(?:du|de|en|petit) bois\b|\bbois (?:mort|sec|de chauffage)\b/g;

/** Le nom d'un lieu, ou la phrase, dit-il qu'on est dans la nature ? */
export function ditLaNature(texte: string): boolean {
  return HORS_LES_MURS.test(normaliser(texte).replace(MATIERE, " "));
}

/** « Je cueille », « je pêche » : le geste sans équivoque, même en pleine ville où il ne donnera rien. */
export function gesteDeRecolte(texte: string): boolean {
  const t = normaliser(texte);
  return CUEILLIR.test(t) || PECHER.test(t);
}
