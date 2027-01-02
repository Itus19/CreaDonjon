import { SeededRng } from "../dice/rng";
import type { Rng } from "../dice/rng";
import type { Taille } from "../rules/tailles";
import type { Season } from "../weather/season";
import type { OccupantPlaceType } from "../worldgen/occupants";
import { deriveSeed } from "../worldgen/seed";
import { partDuTrait, type TraitsLus } from "../worldgen/traits";
import type { SettlementWealth } from "../schemas/blocks/settlement";
import { ARTICLES_DES_TRAITS, COULEURS_DITES } from "@/src/i18n/plume/premiereVueFr";
import type { CranDeViolence } from "../campaigns/recit";
import { corpsIci, depuisQuand, plaieDite, type BlessureLaissee } from "./anatomie";
import { deQui } from "./combat";
import { CONDITIONS, type Axes, type GenreDeCreature, type Situation } from "./conditions";
import type { Symbole } from "./symboles";

/**
 * V4-320 (`specs/plume-du-moteur.md` §13 ter) — La première vue : une personne,
 * une créature ou un lieu se décrivent d'après leur fiche, une fois. Ensuite,
 * seulement ce qui a changé : une blessure, un objet porté, la saison.
 *
 * Ce qui a déjà été dit se sait par les facettes découvertes (`seen`), sans
 * table nouvelle. Rien de caché n'entre ici : l'appelant ne donne que ce que la
 * page montre et ce qui est porté à découvert (règle absolue 5). Module PUR.
 */

/** Le moteur l'a décrit. */
export const FACETTE_VU = "seen";
const BLESSE = `${FACETTE_VU}:wounded`;
const facetteDObjet = (id: string) => `${FACETTE_VU}:${`i_${id.replace(/[^A-Za-z0-9_-]/g, "_")}`.slice(0, 64)}`;

/** Au-delà, une liste ne se lit plus. */
const OBJETS_DITS = 2;
/** Assez pour ne pas redire une panoplie, sans gonfler les facettes. */
const OBJETS_RETENUS = 8;

export interface VuDansLaPiece {
  id: string;
  /** Le nom que le personnage lui connaît. */
  nom: string;
  /** Les facettes déjà découvertes. */
  connues: ReadonlySet<string>;
  /** Ce que sa page montre de son corps ; vide quand elle n'en dit rien. */
  traits: TraitsLus;
  /** Ce qui est porté à découvert, par l'identifiant de sa ligne. */
  portes: readonly string[];
  /** La moitié de ses points de vie perdue, au moins. */
  blesse: boolean;
  /** V4-390 : ce qu'on voit de sa blessure, au cran de violence réglé : « l'épaule fendue ». */
  plaie?: string | null;
  /** Une créature se décrit par sa sorte ; `null` : une personne. */
  creature: { genre: GenreDeCreature; gabarit: Taille | null; distinctions: readonly Distinction[] } | null;
}

export const DISTINCTIONS = ["vole", "nage", "fouit", "grimpe", "cuirasse"] as const;
export type Distinction = (typeof DISTINCTIONS)[number];

/** Une phrase à tirer : son symbole, ce qui est vrai, ses cases. `objets` : ceux dont le nom reste à lire. */
export interface PhraseDeVue {
  symbole: Symbole;
  situation: Situation;
  cases: Readonly<Record<string, string>>;
  objets?: readonly string[];
  /** Quels traits elle dit : pour le banc, « deux yeux verts » et « un nez cassé » ne sont pas le même moule. */
  detail?: string;
}
export interface VueADire {
  id: string;
  phrases: readonly PhraseDeVue[];
  /** Ce que la partie saura une fois ces phrases dites. */
  facettes: readonly string[];
  /** V4-311 : ce que la mémoire du récit retient en plus des tournures. */
  marque?: string;
}

/** Qui voit dans le noir y voit en gris (D&D 2024) : la phrase qui le dit, une fois par texte, devant ce qui se décrit. */
export const EN_GRIS: PhraseDeVue = { symbole: "vue.gris", situation: {}, cases: {} };
/** Le même texte, sans ses couleurs. */
export const sansCouleur = (texte: string): string => texte.replace(COULEURS_DITES, "");

/** Ce qui se remarque d'une personne, le plus rare d'abord. Le hasard, fixe pour elle, départage : le même trait ne gagne pas chaque fois. */
export function traitsMarquants({ traits, mots }: TraitsLus, rng: Rng, gris = false): { cle: string; texte: string }[] {
  const rarete = (part: number) => part * (0.5 + rng.nextInt(1000) / 1000);
  const de = (trait: keyof typeof traits) => (traits[trait] === undefined ? 0 : partDuTrait(trait, traits[trait]!));
  const vus: { cle: string; texte: string; part: number }[] = [];
  const noter = (cle: string, texte: string, part: number) => vus.push({ cle, texte: gris ? sansCouleur(texte) : texte, part: rarete(part) });

  if (mots.ancestry) noter("ancestry", mots.ancestry, de("ancestry"));
  if (mots.sign) noter("sign", mots.sign, de("sign"));
  if (mots.family_mark) noter("family_mark", mots.family_mark, de("family_mark"));
  // Réécrits à la main, la stature, la carrure et le teint n'ont pas d'article sûr : le portrait de la page les dit.
  for (const trait of ["stature", "build", "skin", "face", "nose", "jaw", "brows", "mouth"] as const) {
    const cle = traits[trait];
    // Un teint est une couleur ; des écailles se voient aussi en gris.
    if (gris && trait === "skin" && cle !== "scaled") continue;
    const article = cle && (ARTICLES_DES_TRAITS[trait] as Readonly<Record<string, string>>)[cle];
    if (article) noter(trait, `${article}${mots[trait]}`, de(trait));
  }
  if (gris) {
    if (mots.hair_style) noter("hair", `des cheveux ${mots.hair_style}`, de("hair_style"));
    return ranger(vus);
  }
  if (mots.hair_color) noter("hair", `des cheveux ${mots.hair_color}${mots.hair_style ? `, ${mots.hair_style}` : ""}`, Math.min(de("hair_color"), mots.hair_style ? de("hair_style") : 1));
  if (mots.eyes) noter("eyes", `des yeux ${mots.eyes}`, de("eyes"));
  return ranger(vus);
}
const ranger = (vus: { cle: string; texte: string; part: number }[]) => vus.sort((a, b) => a.part - b.part).map(({ cle, texte }) => ({ cle, texte }));

const facettesDesObjets = (portes: readonly string[]) => portes.slice(0, OBJETS_RETENUS).map(facetteDObjet);

function premiere(v: VuDansLaPiece, rng: Rng, gris: boolean): PhraseDeVue[] {
  const { nom } = v;
  if (v.creature) {
    const { genre, gabarit, distinctions } = v.creature;
    const distinction = distinctions[rng.nextInt(Math.max(1, distinctions.length))];
    if (v.blesse && v.plaie) return [{ symbole: "vue.creature", situation: { genre }, cases: { nom } }, laBlessure(v)];
    return [
      { symbole: "vue.creature", situation: { genre }, cases: { nom } },
      ...(gabarit ? [{ symbole: "vue.gabarit", situation: { gabarit }, cases: { nom } } as const] : []),
      ...(distinction ? [{ symbole: "vue.distinction", situation: { [distinction]: true }, cases: { nom } } as const] : []),
    ];
  }
  const [un, deux] = traitsMarquants(v.traits, rng, gris);
  if (!un) return [];
  const phrases: PhraseDeVue[] = [
    deux
      ? { symbole: "vue.personne", situation: { deux_traits: true }, cases: { nom, trait: un.texte, autre: deux.texte }, detail: `${un.cle}+${deux.cle}` }
      : { symbole: "vue.personne", situation: {}, cases: { nom, trait: un.texte }, detail: un.cle },
  ];
  if (v.blesse && v.plaie) return [...phrases, laBlessure(v)];
  const allure = v.traits.mots.bearing;
  // L'un ou l'autre : trois phrases sur la même personne feraient une fiche.
  if (v.portes.length > 0 && (!allure || rng.nextInt(2) === 0)) phrases.push({ symbole: "vue.porte", situation: {}, cases: { nom }, objets: v.portes.slice(0, OBJETS_DITS) });
  else if (allure) phrases.push({ symbole: "vue.allure", situation: {}, cases: { nom, allure } });
  return phrases;
}

const laBlessure = (v: VuDansLaPiece): PhraseDeVue => ({ symbole: "revoir.blesse", situation: { crue: Boolean(v.plaie) }, cases: { nom: v.nom, ...(v.plaie ? { plaie: v.plaie } : {}) } });

function changements(v: VuDansLaPiece): VueADire | null {
  if (v.blesse && !v.connues.has(BLESSE)) return { id: v.id, phrases: [laBlessure(v)], facettes: [BLESSE] };
  const nouveaux = v.portes.slice(0, OBJETS_RETENUS).filter((id) => !v.connues.has(facetteDObjet(id)));
  if (v.creature || nouveaux.length === 0) return null;
  return { id: v.id, phrases: [{ symbole: "revoir.porte", situation: {}, cases: { nom: v.nom }, objets: nouveaux.slice(0, OBJETS_DITS) }], facettes: facettesDesObjets(nouveaux) };
}

/**
 * Qui se décrit ce tour : deux en entrant, une personne sinon, celle à qui l'on parle d'abord. Le regard fait le tour des autres ensuite.
 * `regardeId` : la personne que le personnage regarde exprès. Elle seule se décrit, même si on l'a déjà vue.
 */
export function vuesADire(p: { graine: number; vus: readonly VuDansLaPiece[]; entre: boolean; adresseId: string | null; regardeId?: string | null; gris?: boolean }): VueADire[] {
  const regardee = p.regardeId ?? null;
  const rang = (v: VuDansLaPiece) => (v.id === p.adresseId ? 0 : 1);
  return p.vus
    .filter((v) => regardee === null || v.id === regardee)
    .sort((a, b) => rang(a) - rang(b))
    .flatMap((v): readonly VueADire[] => {
      if (v.connues.has(FACETTE_VU) && v.id !== regardee) {
        const change = changements(v);
        return change ? [change] : [];
      }
      const phrases = premiere(v, new SeededRng(deriveSeed(p.graine, "premiere-vue", v.id)), p.gris === true);
      return phrases.length === 0 ? [] : [{ id: v.id, phrases, facettes: [FACETTE_VU, ...(v.blesse ? [BLESSE] : []), ...(v.creature ? [] : facettesDesObjets(v.portes))] }];
    })
    .slice(0, p.entre ? 2 : 1);
}

// --- un corps ---------------------------------------------------------------------

const CORPS_DITS = 2;
/** V4-390 : en entrant, les corps que l'on trouve là, une fois chacun. `connues` : les facettes du lieu. */
export function vuesDesCorps(p: { blessures: readonly BlessureLaissee[]; ici: Parameters<typeof corpsIci>[1]; connues: ReadonlySet<string>; cran: CranDeViolence }): VueADire[] {
  const facette = (b: BlessureLaissee) => `${FACETTE_VU}:${`body_${b.id.replace(/[^A-Za-z0-9_-]/g, "_")}`.slice(0, 64)}`;
  return corpsIci(p.blessures, p.ici)
    .filter((b) => !p.connues.has(facette(b)))
    .slice(0, CORPS_DITS)
    .map((b) => {
      const plaie = plaieDite(b.type, b.zone, p.cran);
      return {
        id: p.ici.locationId,
        phrases: [{
          symbole: "vue.corps",
          situation: { depuis: depuisQuand(p.ici.jour - b.jour), crue: plaie !== null, brut: p.cran === "raw", sanglant: b.saigne === true && (b.type === "slashing" || b.type === "piercing"), sans_nom: b.nom === undefined },
          cases: { ...(b.nom === undefined ? {} : { de_qui: deQui(b.nom) }), ...(plaie ? { plaie } : {}) },
        }],
        facettes: [facette(b)],
      };
    });
}

// --- un lieu ---------------------------------------------------------------------

/** Le rang d'un lieu, de la richesse que le moteur lui prête : déduit, jamais stocké. */
export const RANG: Readonly<Record<SettlementWealth, Axes["rang"]>> = { modeste: "modeste", correcte: "correct", reputee: "repute" };

export interface LieuVu {
  id: string;
  /** Les facettes du lieu. */
  connues: ReadonlySet<string>;
  /** La pièce où l'on entre ; `null` : l'espace principal. */
  piece: string | null;
  /** Sa sorte et la richesse que le moteur lui prête (celle de sa ville, `occupants.ts`). */
  sorte: { type: OccupantPlaceType; richesse: SettlementWealth } | null;
  /** La surface du plan, en mètres carrés. */
  surface: number | null;
  /** La saison, dehors seulement : dedans, elle ne se voit pas. */
  saison: Season | null;
}

/** En entrant : ce lieu, ou ce qui y a changé. `dejaVu` : ses repères ont été dits. */
export function vueDuLieu(l: LieuVu): VueADire & { dejaVu: boolean } {
  const cle = l.piece === null ? FACETTE_VU : `${FACETTE_VU}:${`r_${l.piece.replace(/[^A-Za-z0-9_-]/g, "_")}`.slice(0, 64)}`;
  const saison = l.saison ? `${FACETTE_VU}:season_${l.saison}` : null;
  const dejaVu = l.connues.has(cle);
  const phrases: PhraseDeVue[] = [];
  if (!dejaVu) {
    if (l.piece === null && l.sorte) phrases.push({ symbole: "vue.lieu", situation: { lieu: l.sorte.type, rang: RANG[l.sorte.richesse] }, cases: {} });
    const grandeur = l.surface === null || !l.sorte ? null : l.surface <= 20 ? "petit" : l.surface >= 80 ? "grand" : null;
    if (grandeur) phrases.push({ symbole: "vue.grandeur", situation: { grandeur }, cases: {} });
  } else if (saison && !l.connues.has(saison)) phrases.push({ symbole: "revoir.saison", situation: { saison: l.saison }, cases: {} });
  return { id: l.id, phrases, facettes: [cle, ...(saison ? [saison] : [])].filter((f) => !l.connues.has(f)), dejaVu };
}

// --- la fiche d'une créature -------------------------------------------------------

/** Ce que la fiche d'une créature laisse voir d'elle ; `null` : une sorte que le SRD ne connaît pas. */
export function creatureVue(f: { type: string | null; gabarit: Taille | null; vitesse: string; ca: string | undefined }): VuDansLaPiece["creature"] {
  if (!f.type || !CONDITIONS.has(`genre:${f.type}`)) return null;
  const mots: Record<Distinction, boolean> = {
    vole: /\b(?:vol|fly)\b/i.test(f.vitesse),
    nage: /\b(?:nage|swim)\b/i.test(f.vitesse),
    fouit: /\b(?:creusement|fouissement|burrow)\b/i.test(f.vitesse),
    grimpe: /\b(?:escalade|climb)\b/i.test(f.vitesse),
    cuirasse: /natur/i.test(f.ca ?? ""),
  };
  return { genre: f.type as GenreDeCreature, gabarit: f.gabarit, distinctions: DISTINCTIONS.filter((d) => mots[d]) };
}
