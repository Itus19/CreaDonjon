import { z } from "zod";
import donnees from "../../../data/srd/maledictions-2024.json";
import { CLES_D_ALTERATION, type CleDAlteration } from "../nature/clesDAlteration";
import { zObjetFait, type ObjetFait } from "../butin/recette";
import { inscriptionNonLue } from "../butin/savoir";
import type { InventoryBlockData, InventoryItem } from "../schemas/blocks/inventory";

/**
 * V4-95 — identifier un objet magique (SRD 5.2.1, « Identifying a Magic
 * Item »), en fonctions pures.
 *
 * Un objet magique trouvé porte `identified: false` sur sa ligne de sac. Tant
 * qu'il l'est, ce qui part au navigateur (et au récit) n'est que ce qu'on en
 * voit : l'objet de base d'une arme ou d'une armure magique (« Épée longue »),
 * sinon une apparence par catégorie (« Fiole au contenu inconnu ») ; jamais la
 * clé de la fiche magique, ni le sort inscrit (règle 5). Les propriétés jouent
 * quand même au serveur : c'est la connaissance qui manque, pas la magie.
 *
 * Trois façons de savoir : un Repos court passé au contact d'UN objet, le sort
 * Identification, une gorgée pour une potion. Aucune ne dit la malédiction,
 * sauf quand la fiche de l'objet maudit l'écrit (Armure de vulnérabilité et
 * Identification) — `maledictions.ts`.
 */

const zDonnees = z.object({
  identification: z.object({ objets_par_repos_court: z.number().int().min(1), sort: z.string().min(1), gouter: z.array(z.string().min(1)).min(1) }),
  apparences: z.record(z.string(), z.string().min(1)),
  objets_maudits: z.record(z.string(), z.object({ revelee_par: z.array(z.enum(["identify", "attune", "don"])) }).passthrough()),
});
const DONNEES = zDonnees.parse(donnees);

export const MOYENS_D_IDENTIFIER = ["short_rest", "identify", "taste"] as const;
export type MoyenDIdentifier = (typeof MOYENS_D_IDENTIFIER)[number];

/** Ce que le serveur sait de la fiche magique d'une ligne : sa clé, son nom, sa catégorie du SRD (`Potions`, `Rings`…). */
export interface NatureDeLObjet {
  cle: string;
  nom: string;
  categorie?: string;
}

/** Le sort qui identifie (clé de règle). */
export const SORT_D_IDENTIFICATION = DONNEES.identification.sort;

/** Le nom d'un objet magique sans objet de base, tant qu'on l'ignore. */
export function apparence(categorie: string | undefined): string {
  const a = categorie ? DONNEES.apparences[categorie] : undefined;
  return a ?? DONNEES.apparences._defaut ?? "Objet étrange";
}

/** V4-51 : le nom d'un artefact, et l'objet qu'on y voit : « Épée de Marn (Épée longue) ». */
export const nomDArtefact = (nom: string, objet: string | null): string => (objet ? `${nom} (${objet})` : nom);

export function estNonIdentifie(item: Pick<InventoryItem, "identified">): boolean {
  return item.identified === false;
}

/** V4-76 : une plante cueillie sans la reconnaître. À part de `identified` : un repos passé dessus ne la révèle pas (V4-77). */
export function planteInconnue(item: Pick<InventoryItem, "wild">): boolean {
  return item.wild?.known === false;
}

/** La clé de la fiche magique d'une ligne : celle posée sur sa base (`magic`), sinon sa référence de règle. */
export function cleMagique(item: InventoryItem): string | null {
  if (item.magic?.kind === "rule") return item.magic.key;
  return "ref" in item && item.ref.kind === "rule" ? item.ref.key : null;
}

/** V4-404 : un objet assemblé a-t-il une propriété ou un défaut qu'on n'a pas reconnu ? */
export const aReconnaitre = (made: ObjetFait | undefined): boolean => [...(made?.props ?? []), ...(made?.flaws ?? [])].some((p) => !p.known);

/** V4-407 : la ligne cache-t-elle quelque chose ? Une propriété, une identité, ou une inscription qu'on n'a pas lue. */
export const cacheQuelqueChose = (item: Pick<InventoryItem, "identified" | "made">): boolean => estNonIdentifie(item) || inscriptionNonLue(item.made);

/**
 * Ce qu'on voit d'un objet assemblé : sa matière, sa facture, ce qu'on y a reconnu, et son inscription une fois lue. Ni le
 * reste, ni sa graine (elle le referait).
 */
function recetteVue(made: ObjetFait): ObjetFait {
  const { material, craft, traits, name, origin, maker, deeds, named, page, since, base, set } = made;
  // V4-410 : ce qu'on a vécu avec lui se sait sans rien lire.
  const vecus = made.read ? [] : (deeds ?? []).filter((d) => d.lived);
  const vecu = { ...(named ? { named, ...(name ? { name } : {}) } : {}), ...(vecus.length > 0 ? { deeds: vecus } : {}), ...(page ? { page } : {}), ...(since !== undefined ? { since } : {}) };
  const inscription = made.read ? { ...(name ? { name } : {}), ...(origin ? { origin } : {}), ...(maker ? { maker } : {}), ...(set ? { set } : {}), ...(deeds ? { deeds } : {}), read: true } : inscriptionNonLue(made) ? { read: false } : {};
  const [props, flaws] = [made.props?.filter((p) => p.known) ?? [], made.flaws?.filter((p) => p.known) ?? []];
  return { material, craft, ...(base ? { base } : {}), ...(traits ? { traits } : {}), ...(props.length > 0 ? { props } : {}), ...(flaws.length > 0 ? { flaws } : {}), ...vecu, ...inscription, seed: 0 };
}

/** La recette entière, tout reconnu et tout lu. */
export const recetteConnue = (made: ObjetFait): ObjetFait => ({
  ...made,
  ...(made.props ? { props: made.props.map((p) => ({ ...p, known: true as const })) } : {}),
  ...(made.flaws ? { flaws: made.flaws.map((p) => ({ ...p, known: true as const })) } : {}),
  read: true,
});

/** La ligne telle que la voit qui la porte : sans fiche magique, sans sort, sans clé quand l'objet n'a pas de base. */
export function ligneVueParLeJoueur(item: InventoryItem, natures: ReadonlyMap<string, NatureDeLObjet>): InventoryItem {
  if (!estNonIdentifie(item)) return inscriptionNonLue(item.made) ? ({ ...item, made: recetteVue(item.made!) } as InventoryItem) : item;
  // V4-411 : un artefact sans magie cache ce qu'il est, lui aussi : sa graine part à zéro comme celle des autres.
  if (item.made && (aReconnaitre(item.made) || inscriptionNonLue(item.made) || (item.artefact && item.made.seed !== 0))) return ligneVueParLeJoueur({ ...item, made: recetteVue(item.made) }, natures);
  const { magic, spell, ...reste } = item;
  void spell;
  if (magic) return reste;
  if ("ref" in reste) {
    const { ref, ...sansRef } = reste;
    const nature = ref.kind === "rule" ? natures.get(ref.key) : undefined;
    // Une référence qui n'est pas une fiche magique (l'Épée longue d'une ligne déjà déguisée) reste : elle ne dit rien.
    if (ref.kind === "rule" && !nature && !magic && !spell) return reste;
    return { ...sansRef, label: apparence(nature?.categorie) };
  }
  return reste;
}

export function inventaireVuParLeJoueur(data: InventoryBlockData, natures: ReadonlyMap<string, NatureDeLObjet>): InventoryBlockData {
  if (!data.items.some(cacheQuelqueChose)) return data;
  return { ...data, items: data.items.map((i) => ligneVueParLeJoueur(i, natures)) };
}

/**
 * V4-95 (« Compléter d'abord ») — ce qu'une ligne inconnue cache, rangé à part (`inventory_item_secrets`, lu par
 * le MJ seul) : sa référence ou son nom, sa fiche magique, son sort. La ligne du sac n'en garde que l'apparence.
 */
export interface SecretDObjet {
  ref?: Extract<InventoryItem, { ref: unknown }>["ref"];
  label?: string;
  magic?: InventoryItem["magic"];
  spell?: InventoryItem["spell"];
  /** V4-404 : la recette entière d'un objet assemblé, déjà reconnue : c'est ce qu'il devient quand on le révèle. */
  made?: ObjetFait;
  /** V4-76 : la clé d'une plante cueillie sans la reconnaître (son vrai nom est dans `label`). */
  species?: string;
  /** V4-77 : la ligne porte le nom d'un sosie ; tant de ses portions, sur `total` au moment de l'écriture, sont `species`. */
  portions?: number;
  total?: number;
  /** V4-77 : la page du lieu où l'on s'est trompé en dernier. */
  place?: string;
  /** V4-99 : ce que l'étrangeté d'un pied altéré cache ; `label` est alors le nom de la variante. */
  altered?: CleDAlteration;
}

const zSecretDObjet = z
  .object({ ref: z.unknown().optional(), label: z.string().optional(), magic: z.unknown().optional(), spell: z.unknown().optional(), made: zObjetFait.optional(), species: z.string().optional(), portions: z.number().int().min(1).optional(), total: z.number().int().min(1).optional(), place: z.string().optional(), altered: z.enum(CLES_D_ALTERATION).optional() })
  .strict();

/** Un secret lu en base, ou `null` s'il ne se lit pas. */
export function lireSecret(brut: unknown): SecretDObjet | null {
  const r = zSecretDObjet.safeParse(brut);
  return r.success ? (r.data as SecretDObjet) : null;
}

/**
 * Sépare une ligne inconnue qui porte encore son identité (le MJ vient de cocher « inconnu de… ») : la ligne à
 * écrire (son apparence) et le secret à ranger. Une ligne connue, ou déjà déguisée (rien à cacher), rend `secret: null`.
 */
export function separerLeSecret(item: InventoryItem, natures: ReadonlyMap<string, NatureDeLObjet>): { ligne: InventoryItem; secret: SecretDObjet | null } {
  if (!estNonIdentifie(item)) return { ligne: item, secret: null };
  const vue = ligneVueParLeJoueur(item, natures);
  if (memeIdentite(vue, item)) return { ligne: item, secret: null };
  const secret: SecretDObjet = {
    ...("ref" in item ? { ref: item.ref } : { label: item.label }),
    ...(item.magic ? { magic: item.magic } : {}),
    ...(item.spell ? { spell: item.spell } : {}),
    ...(item.made ? { made: recetteConnue(item.made) } : {}),
  };
  return { ligne: vue, secret };
}

/** La ligne telle que la voit le MJ : son apparence reprend l'identité rangée à part ; elle reste inconnue. */
export function reunirLeSecret(ligne: InventoryItem, secret: SecretDObjet): InventoryItem {
  const sansIdentite = "ref" in ligne ? (({ ref, ...r }) => (void ref, r))(ligne) : (({ label, ...r }) => (void label, r))(ligne);
  return { ...sansIdentite, ...secret, identified: false } as InventoryItem;
}

/**
 * Un sac renvoyé par le navigateur (cocher « équiper » renvoie le bloc entier) : chaque ligne qui était non
 * identifiée reprend sa référence, sa fiche magique et son sort d'avant, et le reste ; seul le moteur l'identifie.
 * Le reste de la ligne (équipé, quantité, notes) vient du navigateur. Une ligne retirée reste retirée.
 */
export function remettreLesSecrets(avant: InventoryBlockData, apres: InventoryBlockData): InventoryBlockData {
  const secrets = new Map(avant.items.filter(cacheQuelqueChose).map((i) => [i.id, i]));
  if (secrets.size === 0) return apres;
  return {
    ...apres,
    items: apres.items.map((ligne) => {
      const vraie = secrets.get(ligne.id);
      if (!vraie) return ligne;
      // Le moteur (qui connaît l'objet) écrit la ligne entière : il peut l'identifier.
      if (memeIdentite(vraie, ligne)) return ligne;
      const { magic, spell, identified, curse_known, ...visible } = ligne;
      void magic;
      void spell;
      void identified;
      void curse_known;
      const base = "ref" in visible ? (({ ref, ...r }) => (void ref, r))(visible) : (({ label, ...r }) => (void label, r))(visible);
      const identite = "ref" in vraie ? { ref: vraie.ref } : { label: vraie.label };
      return {
        ...base,
        ...identite,
        ...(vraie.magic ? { magic: vraie.magic } : {}),
        ...(vraie.spell ? { spell: vraie.spell } : {}),
        ...(vraie.made ? { made: vraie.made } : {}),
        ...(vraie.curse_known ? { curse_known: true as const } : {}),
        ...(vraie.identified !== undefined ? { identified: vraie.identified } : {}),
      } as InventoryItem;
    }),
  };
}

/**
 * Une joueuse écrit son sac : une ligne inconnue le reste (seul le moteur la révèle), et on ne s'y lie ni ne
 * l'enfile par l'écriture du sac entier (le geste « Équiper » la révèle d'abord : `revelerPourSEnServir`). V4-407 : un
 * objet assemblé, lui, se porte sans qu'on le connaisse ; ses effets jouent, et finissent par se montrer.
 */
export function gardeLesInconnus(avant: InventoryBlockData, apres: InventoryBlockData): InventoryBlockData {
  const inconnues = new Map(avant.items.filter((i) => estNonIdentifie(i) && !aReconnaitre(i.made)).map((i) => [i.id, i]));
  if (inconnues.size === 0) return apres;
  return {
    ...apres,
    items: apres.items.map((i) => {
      const a = inconnues.get(i.id);
      if (!a || !estNonIdentifie(i)) return i;
      const { equipped, attuned, bonding, ...reste } = i;
      void equipped;
      void attuned;
      void bonding;
      return { ...reste, ...(a.equipped !== undefined ? { equipped: a.equipped } : {}), ...(a.attuned !== undefined ? { attuned: a.attuned } : {}), ...(a.bonding ? { bonding: a.bonding } : {}) } as InventoryItem;
    }),
  };
}

function cleDe(r: InventoryItem["magic"]): string {
  return r ? JSON.stringify(r) : "";
}

/**
 * La ligne porte-t-elle la vraie identité (référence, fiche magique, sort) de l'objet ? Un objet assemblé se reconnaît à sa
 * graine : elle ne part jamais au navigateur tant qu'il cache quelque chose (`recetteVue`), qui la rend est le moteur.
 */
function memeIdentite(vraie: InventoryItem, ligne: InventoryItem): boolean {
  const ref = (i: InventoryItem) => ("ref" in i ? cleDe(i.ref) : `label:${i.label}`);
  return ref(vraie) === ref(ligne) && cleDe(vraie.magic) === cleDe(ligne.magic) && cleDe(vraie.spell) === cleDe(ligne.spell) && vraie.made?.seed === ligne.made?.seed;
}

/** Une ligne déguisée en potion (ce que voit la personne qui joue) : on peut la goûter. */
export function potionInconnueVue(item: InventoryItem): boolean {
  return estNonIdentifie(item) && "label" in item && item.label === apparence("Potions");
}

/** Les lignes qu'on peut étudier (non identifiées), dans l'ordre du sac. */
export function objetsAEtudier(data: InventoryBlockData): string[] {
  return data.items.filter(estNonIdentifie).map((i) => i.id);
}

/** Combien d'objets un Repos court permet d'étudier. */
export const OBJETS_PAR_REPOS_COURT = DONNEES.identification.objets_par_repos_court;

export type IdentificationResult =
  | { ok: true; item: InventoryItem; malediction: boolean; fait: string }
  | { ok: false; raison: "deja_connu" | "pas_une_potion" | "inconnu_du_moteur" };

const COMMENT: Record<MoyenDIdentifier, string> = {
  short_rest: "Après une heure passée à l'étudier",
  identify: "Le sort Identification le révèle",
  taste: "Une gorgée suffit",
};

/** La malédiction d'une fiche se révèle-t-elle par ce moyen ? (Données : `objets_maudits.<clé>.revelee_par`.) */
export function maledictionReveleePar(cle: string, moyen: MoyenDIdentifier | "attune" | "don"): boolean {
  return DONNEES.objets_maudits[cle]?.revelee_par.includes(moyen as "identify") ?? false;
}

/**
 * Identifie une ligne. Le serveur a déjà vérifié le contact (l'objet est dans le sac) et, pour le repos, qu'un
 * seul objet est étudié. Les faits disent l'objet en mots (ADR 0148) ; la malédiction n'y est que si ce moyen la
 * révèle.
 */
export function identifier(item: InventoryItem, moyen: MoyenDIdentifier, natures: ReadonlyMap<string, NatureDeLObjet>): IdentificationResult {
  if (!estNonIdentifie(item)) return { ok: false, raison: "deja_connu" };
  const cle = cleMagique(item);
  const nature = cle ? natures.get(cle) : undefined;
  // V4-404 : une arme assemblée n'a pas de fiche magique ; c'est sa recette qu'on lit.
  if (!nature && item.made && aReconnaitre(item.made)) {
    if (moyen === "taste") return { ok: false, raison: "pas_une_potion" };
    const { identified, ...ligne } = item;
    void identified;
    return { ok: true, item: { ...ligne, made: recetteConnue(item.made) } as InventoryItem, malediction: false, fait: `${COMMENT[moyen]}.` };
  }
  if (!cle || !nature) return { ok: false, raison: "inconnu_du_moteur" };
  if (moyen === "taste" && !DONNEES.identification.gouter.includes(nature.categorie ?? "")) return { ok: false, raison: "pas_une_potion" };
  const malediction = maledictionReveleePar(cle, moyen);
  const { identified, ...connu } = item;
  void identified;
  const ligne = { ...connu, ...(malediction ? { curse_known: true as const } : {}) } as InventoryItem;
  const fait = `${COMMENT[moyen]} : c'est ${nature.nom}.${malediction ? " Une malédiction y est attachée." : ""}`;
  return { ok: true, item: ligne, malediction, fait };
}

/** Une ligne qui entre dans le sac venant d'un autre (butin, don) : magique, elle arrive non identifiée. */
export function recuInconnu(item: InventoryItem, natures: ReadonlyMap<string, NatureDeLObjet>): InventoryItem {
  const cle = cleMagique(item);
  if (item.identified !== undefined || (!aReconnaitre(item.made) && (!cle || !natures.has(cle)))) return item;
  return { ...item, identified: false };
}

const sansAccents = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Le geste d'identification que dit la phrase du tour solo : étudier (pendant un repos court) ou goûter. */
export function gesteDIdentificationDansLaPhrase(texte: string): "short_rest" | "taste" | null {
  const t = sansAccents(texte);
  if (/\b(goute|gouter|goutant|gorgee|lampee|une goutte)\b/.test(t)) return "taste";
  if (/\b(etudi\w*|examin\w*|identifi\w*|inspect\w*|scrut\w*)\b/.test(t)) return "short_rest";
  return null;
}

/** La ligne que la phrase nomme (par les mots de son nom visible), sinon `null`. */
export function ligneNommeeDansLaPhrase(texte: string, lignes: readonly { id: string; nom: string }[]): string | null {
  const t = sansAccents(texte);
  let meilleure: { id: string; score: number } | null = null;
  for (const l of lignes) {
    const mots = sansAccents(l.nom).split(/[^a-z0-9]+/).filter((m) => m.length >= 4);
    const score = mots.filter((m) => t.includes(m)).length;
    if (score > 0 && (!meilleure || score > meilleure.score)) meilleure = { id: l.id, score };
  }
  return meilleure?.id ?? null;
}
