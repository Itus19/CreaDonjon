import { SeededRng } from "../dice/rng";
import type { Disposition } from "../psyche/disposition";
import type { PersonalityPoleKey } from "../psyche/keys";
import type { PalierDeVie } from "../rules/servicesSrd";
import type { Maniere, Ton } from "../rules/repliques";
import type { Aisance } from "../worldgen/condition";
import { MORES_AXES, type Mores } from "../worldgen/moeurs";
import { deriveSeed } from "../worldgen/seed";
import type { Classe } from "../worldgen/societe";
import { APOSTROPHE_SANS_EGARD_FR, METIERS_DE_LETTRES_FR, TITRES_FR } from "@/src/i18n/plume/niveauxFr";

/**
 * V4-318 (`specs/plume-du-moteur.md` §9 bis) — Le niveau de langue et l'adresse :
 * chacun parle selon son rang, et selon la personne à qui il croit parler.
 *
 * Deux déductions, jamais stockées (règle 16). Le personnage a le rang qu'on lui
 * PRÊTE : sa mise, ce qu'il porte, ce qu'on dit de lui. Sa fiche ne se lit pas :
 * un noble en haillons se fait tutoyer. Module PUR.
 */
export const NIVEAUX_DE_LANGUE = ["populaire", "courant", "soigne", "soutenu"] as const;
export type NiveauDeLangue = (typeof NIVEAUX_DE_LANGUE)[number];

/** 0 : à l'écart ; 1 : qui travaille ; 2 : qui possède, qui sert le temple ; 3 : la noblesse. */
export type Rang = 0 | 1 | 2 | 3;
export type Pronom = "tu" | "vous";
/** L'accord d'un titre ; « n » : ni l'un ni l'autre, ou l'on n'en sait rien. */
export type GenreDuTitre = "m" | "f" | "n";

export interface Adresse {
  pronom: Pronom;
  /** Un mot dit au personnage en tête de réplique, de temps en temps. */
  titre: string | null;
}
export interface Langue {
  niveau: NiveauDeLangue;
  adresse: Adresse;
}

export interface RangDeQuiParle {
  classe: Classe;
  aisance: Aisance;
  archetype: string | null;
}

export const rangDe = (p: RangDeQuiParle): Rang =>
  p.archetype === "noble" ? 3 : p.archetype === "enfant" || p.classe === "outcasts" ? 0 : p.classe === "owners" || p.classe === "clergy" ? 2 : 1;

const net = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const deLettres = (metier: string | null) => metier !== null && METIERS_DE_LETTRES_FR.some((r) => new RegExp(`(?<![a-z])${r}`).test(net(metier)));

/** Le niveau d'une personne. `metier` : écrit en clair sur sa page ; `colere` : elle parle sous le coup de la colère. */
export function niveauDe(p: RangDeQuiParle & { metier: string | null; colere?: boolean }): NiveauDeLangue {
  const base = p.archetype === "noble" ? 3 : p.classe === "owners" ? 2 : p.classe === "outcasts" || (p.classe === "workers" && (p.aisance === "destitute" || p.aisance === "poor")) ? 0 : 1;
  const cran = base + (p.classe === "clergy" || deLettres(p.metier) ? 1 : 0) - (p.colere ? 1 : 0);
  return NIVEAUX_DE_LANGUE[Math.min(3, Math.max(0, cran))]!;
}

const IMPULSIF = 34;
/** Elle ne supporte pas le personnage, le montre, et ne se retient pas : le moteur ne porte pas d'autre colère. */
export const estEnColere = (p: { montre: Disposition; poles: readonly { key: PersonalityPoleKey; value: number }[] }): boolean =>
  p.montre === "fermee" && p.poles.some((x) => x.key === "impulse_prudence" && x.value >= IMPULSIF);

// ——— Le rang qu'on prête au personnage ———————————————————————————————————

const RANG_DE_LA_MISE: Readonly<Record<PalierDeVie, Rang>> = { mendiant: 0, miserable: 0, pauvre: 1, modeste: 1, confortable: 1, riche: 2, aristocratique: 3 };
/** Ce que seule une personne à l'aise porte (clés du SRD). */
const DE_PRIX: ReadonlySet<string> = new Set(["clothes-fine", "breastplate", "half-plate-armor", "splint-armor", "plate-armor"]);

export interface PersonnageVu {
  /** Le train de vie qu'il a vécu : il se lit à sa mise (V4-97). `null` : rien de particulier. */
  vecu: PalierDeVie | null;
  /** Les clés de règle de ce qu'il porte à la vue de tous. */
  porte: readonly string[];
  /** La ville lui a donné un surnom qui l'honore (V4-23). */
  honore?: boolean;
  /** Le rang d'une charge qu'on lui connaît (V4-292, quand elle existera). */
  charge?: Rang | null;
}

export const rangPrete = (p: PersonnageVu): Rang =>
  Math.max(p.vecu ? RANG_DE_LA_MISE[p.vecu] : 1, p.porte.some((x) => DE_PRIX.has(x)) ? 2 : 0, p.honore ? 2 : 0, p.charge ?? 0) as Rang;

// ——— L'adresse ————————————————————————————————————————————————————————————

/** En dixièmes (`Mores`) : l'intensité où un trait de mœurs se dit « très ». */
const TRES = 6;

export function adresseEnvers(p: { parle: Rang; prete: Rang; ton: Ton; niveau: NiveauDeLangue; maniere: Maniere; genre: GenreDuTitre; mores?: Mores }): Adresse {
  const liberte = p.mores?.[MORES_AXES.indexOf("freedom")] ?? 0;
  const simple = p.niveau === "populaire" || p.niveau === "courant";
  const ecart = p.parle - p.prete;

  // Là où l'on tient très fort à la liberté, personne ne baisse les yeux : on parle en égal à plus haut que soi.
  if (ecart < 0 && liberte < TRES) return { pronom: "vous", titre: p.ton === "froid" ? null : TITRES_FR.haut[p.genre] };
  if (ecart > 0) {
    if (p.ton === "froid") return { pronom: "tu", titre: p.niveau === "soigne" ? null : APOSTROPHE_SANS_EGARD_FR };
    return { pronom: p.ton === "chaleureux" || ecart > 1 ? "tu" : "vous", titre: null };
  }
  // Là où l'autorité compte avant tout, on ne se tutoie pas sans se connaître.
  if (p.ton === "neutre") return { pronom: simple && p.maniere === "familier" && liberte > -TRES ? "tu" : "vous", titre: null };
  if (p.ton === "froid") return { pronom: simple ? "tu" : "vous", titre: null };
  return simple ? { pronom: "tu", titre: TITRES_FR.egal[p.genre] } : { pronom: "vous", titre: null };
}

// ——— Choisir la tournure ——————————————————————————————————————————————————

/** Les manières dont les tournures ordinaires conviennent à ce niveau ; les autres n'y prennent que les siennes. */
const MANIERES_DU_NIVEAU: Readonly<Record<NiveauDeLangue, readonly Maniere[]>> = {
  populaire: ["familier", "bref", "bavard", "hesitant"],
  courant: ["bref", "familier", "bavard", "pose", "hesitant"],
  soigne: ["pose", "hesitant", "bavard"],
  soutenu: ["pose"],
};

/** Une seconde personne du singulier : un pronom, ou un impératif en tête de phrase (« ça me regarde » n'en est pas un). */
const TUTOIE = /(?<!\p{L})(?:(?:tu|te|toi|ton|ta|tes|dis-moi|parle-moi)(?!\p{L})|t['’]\p{L})|(?<=^|[.!?…:}]\s*)(?:écoute|regarde|laisse|change|va|attends|approche|compte)(?!\p{L})/iu;
/** « Allez, à plus tard » se dit aussi bien à soi, et « faites » est aussi un participe : l'un ne compte pas, l'autre seulement en tête de phrase. */
const VOUVOIE = /(?<!\p{L})(?:vous|votre|vos|(?!(?:chez|assez|nez|rez)(?!\p{L})|allez,)\p{L}+ez)(?!\p{L})|(?<=^|[.!?…:}]\s*)(?:dites|faites)(?!\p{L})/iu;

/** À qui s'adresse une tournure ; `null` : à personne en particulier. */
export const pronomDe = (texte: string): Pronom | null => (TUTOIE.test(texte) ? "tu" : VOUVOIE.test(texte) ? "vous" : null);
/** Les deux à la fois serait une faute d'écriture. */
export const seContredit = (texte: string): boolean => TUTOIE.test(texte) && VOUVOIE.test(texte);

/** Cette tournure va-t-elle à qui parle ainsi, à cette personne-là ? */
export function convientALaLangue(t: { si: readonly string[]; texte: string }, langue: Langue, maniere: Maniere): boolean {
  const pronom = pronomDe(t.texte);
  if (pronom !== null && pronom !== langue.adresse.pronom) return false;
  if (t.si.some((c) => c.startsWith("niveau:"))) return true;
  // L'attitude n'a pas de manière : ses mots ordinaires sont ceux du niveau courant.
  return t.si.some((c) => c.startsWith("maniere:")) ? MANIERES_DU_NIVEAU[langue.niveau].includes(maniere) : langue.niveau === "courant";
}

/** Un titre à chaque phrase lasserait : au premier échange, puis une fois sur trois. */
const CHANCE_DU_TITRE = 3;

/** Un titre posé devant une exclamation sonnerait faux : « Messire, oh là là ». */
const S_EXCLAME = /^(?:oh|ah|euh|eh|hé|hm|ben|bah|quoi|alors là|tiens|mouais)(?!\p{L})/iu;
const SALUT = /^(?:(?:bien )?le )?bonjour(?=[.!])/iu;

/** « Messire, je n'en sais rien. », « Bonjour, messire. » `commence` : la réplique s'ouvre sur ses propres mots, pas sur la réponse. */
export function avecSonTitre(p: { texte: string; titre: string | null; commence: boolean; premier: boolean; graine: number }): string {
  if (!p.titre || !p.commence || S_EXCLAME.test(p.texte) || /(?<!\p{L})toi(?!\p{L})/iu.test(p.texte)) return p.texte;
  if (!p.premier && new SeededRng(deriveSeed(p.graine, "titre")).nextInt(CHANCE_DU_TITRE) !== 0) return p.texte;
  const bas = (s: string) => s.charAt(0).toLocaleLowerCase("fr") + s.slice(1);
  const salut = SALUT.exec(p.texte)?.[0];
  // « Votre Grâce » garde sa majuscule partout.
  if (salut) return `${salut}, ${p.titre.startsWith("Votre") ? p.titre : bas(p.titre)}${p.texte.slice(salut.length)}`;
  return `${p.titre}, ${bas(p.texte)}`;
}
