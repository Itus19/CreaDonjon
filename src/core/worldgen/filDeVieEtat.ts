import { z } from "zod";
import { zGestion } from "../fonctions/fonction";

/**
 * V4-274 (specs/vie-du-monde.md §20, ADR 0211) — ce que la partie garde des
 * vies qui avancent : le départ de chaque fil (la photographie du jour de la
 * rencontre, puis celle de la dernière visite : ce que la personne qui joue a
 * pu voir ne se réécrit plus), ce que le personnage a fait à la personne, et
 * les malheurs que sa ville a connus. Les saisons passées loin d'elle sont
 * recalculées (`filDeVie.ts`). Tout vit dans la scène : « Annuler ce tour » le
 * défait. Léger, pour les schémas ; module PUR.
 */

export const CRANS_DES_VIES = ["figees", "vivantes"] as const;

/** Les gestes du personnage qui pèsent (§20.8), avec leur force de 1 (léger) à 3 (il change une vie). */
export const GESTES_SUR_UNE_VIE = ["given", "robbed", "hurt", "helped", "denounced", "hired", "dismissed", "bereaved"] as const;
export type GesteSurUneVie = (typeof GESTES_SUR_UNE_VIE)[number];

export const MAUX = ["famine", "epidemic", "war", "band"] as const;
export type Mal = (typeof MAUX)[number];

export const EVENEMENTS_DE_VIE = ["wedding", "birth", "bereavement", "illness", "injury", "promotion", "ruin", "departure", "return", "death"] as const;
export type EvenementDeVie = (typeof EVENEMENTS_DE_VIE)[number];

export const SANTES = ["well", "ill", "hurt", "weakened", "dead"] as const;
export type Sante = (typeof SANTES)[number];

/** Une saison, comptée comme le rattrapage : année × 4 + saison. */
const zSaison = z.number().int();
const zCle = z.string().min(1).max(200);

/** Les faits gardés d'une vie : les plus récents. */
export const FAITS_GARDES = 8;

/** Où en est une vie à une saison donnée. */
export const zEtatDeVie = z.object({
  /** De 0 (la misère) à 4 (la richesse). */
  bourse: z.number().int().min(0).max(4),
  dette: z.number().int().min(0).max(2),
  toit: z.enum(["own", "kin", "hall", "rent", "lodger", "inn", "street"]),
  travail: z.enum(["steady", "precarious", "none"]),
  metier: z.string().min(1).max(40).nullable(),
  sante: z.enum(SANTES),
  faim: z.boolean(),
  /** Le cran de la chaîne où elle est descendue, de 0 à 6. */
  cran: z.number().int().min(0).max(6),
  /** Ce qu'elle a déjà tenté depuis que cela va mal. */
  epuisees: z.array(z.string().max(20)).max(12),
  /** Une saison de répit gagnée. */
  repit: z.boolean(),
  /** Un coup dur que rien n'amortit la saison suivante. */
  choc: z.boolean(),
  /** Elle n'est plus en ville, et pourquoi. */
  absente: z.enum(["left", "gang", "married", "sold", "prison"]).nullable(),
  unie: z.boolean(),
  enfants: z.number().int().min(0).max(12),
});
export type EtatDeVie = z.infer<typeof zEtatDeVie>;

/** V4-361 — `mj` : écrit à la main, le moteur ne l'oublie pas ; `texte` : ses mots, à la place de la phrase du moteur. */
const zFaitGarde = z.object({ saison: zSaison, quoi: z.string().min(1).max(20), cause: z.string().min(1).max(20), dit: z.boolean(), mj: z.literal(true).optional(), texte: z.string().min(1).max(200).optional() });
export type FaitGarde = z.infer<typeof zFaitGarde>;

/** Les faits que la vie garde, dans leur ordre : on oublie d'abord les plus anciens que personne n'a appris, puis les plus anciens ; en dernier, ceux du MJ. */
export function garderLesFaits(faits: readonly FaitGarde[]): FaitGarde[] {
  const rang = (f: FaitGarde) => (f.mj ? 2 : f.dit ? 1 : 0);
  const oublies = new Set([...faits.keys()].sort((a, b) => rang(faits[a]!) - rang(faits[b]!) || a - b).slice(0, Math.max(0, faits.length - FAITS_GARDES)));
  return faits.filter((_, k) => !oublies.has(k));
}

export const zVieSuivie = z.object({
  id: zCle,
  nom: z.string().min(1).max(160),
  /** Une personne calculée, connue sans son nom : `nom` porte ce que l'on voit d'elle. */
  sansNom: z.literal(true).optional(),
  /** Le lieu d'une personne sans page (`calc-<graine>`) : sa place n'existe que là. */
  lieu: zCle.optional(),
  /** La page de sa ville. */
  ville: zCle,
  seed: z.number().int().min(0).max(0xffffffff),
  chef: z.literal(true).optional(),
  /** Une bête, quelqu'un qui passe, ou quelqu'un que l'on tient : sa vie n'avance pas (on le sait, on ne relit pas sa fiche). */
  figee: z.literal(true).optional(),
  /** Son âge à la saison du départ, s'il est connu, et ce que vit son espèce. */
  age: z.number().int().min(0).max(20_000).optional(),
  adulte: z.number().int().min(1).max(5_000).optional(),
  vie: z.number().int().min(20).max(20_000).optional(),
  /** Ses pôles et ses convictions utiles, et les pentes que ses lignes rouges ferment ; absent : une personne calculée. */
  psyche: z.object({ poles: z.record(z.string().max(60), z.number()), valeurs: z.record(z.string().max(60), z.number()), jamais: z.array(z.string().max(20)).max(12) }).optional(),
  depuis: zSaison,
  depart: zEtatDeVie,
  /** L'état ordinaire vers lequel elle remonte. */
  ordinaire: z.object({ bourse: z.number().int().min(0).max(4), toit: zEtatDeVie.shape.toit, travail: zEtatDeVie.shape.travail }),
  gestes: z.array(z.tuple([zSaison, z.enum(GESTES_SUR_UNE_VIE), z.number().int().min(1).max(3)])).max(12),
  /** Ce qui lui est arrivé, du plus ancien au plus récent, et si la personne qui joue l'a appris. Cela ne se rejoue plus. */
  faits: z.array(zFaitGarde).max(FAITS_GARDES),
  /** V4-361 — où en était sa vie avant ce que le MJ a écrit cette saison : ce qui permet de le retirer. */
  avantLeMj: zEtatDeVie.optional(),
  /** V4-301 — ce qu'elle tient et ce qu'elle y a décidé. */
  gestion: zGestion.optional(),
  /** Le personnage l'a aidée. */
  aidee: z.literal(true).optional(),
});
export type VieSuivie = z.infer<typeof zVieSuivie>;

/** Quarante par ville (§20.2) ; soixante par partie, et non quatre cents : chaque vie s'ajoute à la scène, qui se lit et s'écrit à chaque tour (docs/QUOTAS.md). */
export const VIES_PAR_VILLE = 40;
export const VIES_PAR_PARTIE = 60;
const zViesEnClair = z.object({
  gens: z.array(zVieSuivie).max(VIES_PAR_PARTIE),
  /** Par ville, les malheurs qu'elle a connus depuis la première visite : le genre, la saison où il commence, celle où il finit. */
  maux: z.record(zCle, z.array(z.tuple([z.enum(MAUX), zSaison, zSaison.nullable()])).max(12)),
});
export type ViesSuivies = z.infer<typeof zViesEnClair>;

/** Les vies telles que la base les garde : des rangs dans `s` à la place des mots répétés, et rien des champs restés à leur valeur ordinaire. */
export interface ViesRangees {
  s: string[];
  g: unknown[][];
  maux: ViesSuivies["maux"];
}
const DRAPEAUX = ["chef", "figee", "sansNom", "aidee"] as const;

/** V4-274 — ranger les vies divise leur poids par trois environ ; la scène se relit plusieurs fois par tour (docs/QUOTAS.md). */
export function rangerLesVies(vies: ViesSuivies): ViesRangees {
  const s: string[] = [];
  const rang = (mot: string | null | undefined): number => {
    if (mot === null || mot === undefined) return -1;
    const deja = s.indexOf(mot);
    return deja >= 0 ? deja : s.push(mot) - 1;
  };
  const oui = (...b: boolean[]) => b.reduce((n, x, k) => n + (x ? 1 << k : 0), 0);
  const g = vies.gens.map((v) => {
    const d = v.depart;
    const [ou, travail] = [(e: { toit: EtatDeVie["toit"] }) => rang(e.toit), (e: { travail: EtatDeVie["travail"] }) => rang(e.travail)];
    const fin = [v.gestes.map(([saison, geste, force]) => [saison, rang(geste), force]), v.faits.map((f) => [f.saison, rang(f.quoi), rang(f.cause), oui(f.dit, f.mj === true), ...(f.texte ? [rang(f.texte)] : [])]), v.psyche ?? null, v.avantLeMj ?? null, v.gestion ?? null];
    // Rien ne lui est arrivé, sa psyché n'est pas écrite : la fin de la ligne ne se garde pas.
    while (fin.length > 0 && (fin.at(-1) === null || (Array.isArray(fin.at(-1)) && (fin.at(-1) as unknown[]).length === 0))) fin.pop();
    return [
      v.id, rang(v.nom), rang(v.ville), rang(v.lieu), v.seed, oui(...DRAPEAUX.map((k) => v[k] === true)), v.age ?? -1, v.adulte ?? -1, v.vie ?? -1, v.depuis,
      [d.bourse, d.dette, ou(d), travail(d), rang(d.metier), rang(d.sante), oui(d.faim, d.repit, d.choc, d.unie), d.cran, rang(d.absente), d.enfants, d.epuisees.map(rang)],
      [v.ordinaire.bourse, ou(v.ordinaire), travail(v.ordinaire)],
      ...fin,
    ];
  });
  return { s, g, maux: vies.maux };
}

const zRangees = z.object({ s: z.array(z.string()).max(2_000), g: z.array(z.array(z.unknown()).min(12).max(17)).max(VIES_PAR_PARTIE), maux: z.unknown() });

/** L'inverse de `rangerLesVies`, sans rien vérifier : le schéma le fait après. Des vies en clair passent telles quelles. */
function deplierLesVies(brut: unknown): unknown {
  const lu = zRangees.safeParse(brut);
  if (!lu.success) return brut;
  const { s, g, maux } = lu.data;
  const mot = (k: unknown) => (typeof k === "number" && k >= 0 ? s[k] : undefined);
  const liste = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
  const nombre = (x: unknown) => (x === -1 ? undefined : x);
  return {
    maux,
    gens: g.map(([id, nom, ville, lieu, seed, drapeaux, age, adulte, vie, depuis, depart, ordinaire, gestes, faits, psyche, avantLeMj, gestion]) => {
      const d = liste(depart);
      const o = liste(ordinaire);
      const a = (n: unknown, k: number) => ((Number(n) >> k) & 1) === 1;
      const plein = {
        id, nom: mot(nom), ville: mot(ville), lieu: mot(lieu), seed, age: nombre(age), adulte: nombre(adulte), vie: nombre(vie), depuis,
        ...Object.fromEntries(DRAPEAUX.flatMap((k, i) => (a(drapeaux, i) ? [[k, true]] : []))),
        depart: { bourse: d[0], dette: d[1], toit: mot(d[2]), travail: mot(d[3]), metier: mot(d[4]) ?? null, sante: mot(d[5]), faim: a(d[6], 0), repit: a(d[6], 1), choc: a(d[6], 2), unie: a(d[6], 3), cran: d[7], absente: mot(d[8]) ?? null, enfants: d[9], epuisees: liste(d[10]).map(mot) },
        ordinaire: { bourse: o[0], toit: mot(o[1]), travail: mot(o[2]) },
        gestes: liste(gestes).map((x) => [liste(x)[0], mot(liste(x)[1]), liste(x)[2]]),
        faits: liste(faits).map((x) => ({ saison: liste(x)[0], quoi: mot(liste(x)[1]), cause: mot(liste(x)[2]), dit: a(liste(x)[3], 0), ...(a(liste(x)[3], 1) ? { mj: true } : {}), ...(liste(x).length > 4 ? { texte: mot(liste(x)[4]) } : {}) })),
        psyche: psyche ?? undefined,
        avantLeMj: avantLeMj ?? undefined,
        gestion: gestion ?? undefined,
      };
      return Object.fromEntries(Object.entries(plein).filter(([, x]) => x !== undefined));
    }),
  };
}
export const zViesSuivies = z.preprocess(deplierLesVies, zViesEnClair);
