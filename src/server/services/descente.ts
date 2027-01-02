import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { passage } from "@/lib/poste/passage";
import { coteDuClient } from "@/lib/supabase/cote";
import type { GameSave } from "@/src/core/saves/gameSave";
import { getCampaignTableSettingsRaw, updateCampaignTableSettings } from "@/src/server/repos/campaigns";
import { exportGameSave, GameSaveRefusal, importGameSave } from "@/src/server/services/gameSave";
import { fichierPresent, lireLeFichier, poserLeFichier } from "@/src/server/services/storage";

/**
 * V5-74 (ADR 0240) — descendre ses parties solo de la table sur la machine,
 * par la sauvegarde qui existe déjà (ADR 0140). Le travail va et vient entre
 * les deux adresses, une base par requête (ADR 0238, I6) :
 *
 * - `servir` (table) lit la partie suivante, ou le lot d'images demandé, et
 *   marque en ligne les parties arrivées entières ;
 * - `recevoir` (machine) pose la partie d'un seul tenant, dit quelles images
 *   lui manquent, puis les range.
 *
 * Chaque partie est entière ou absente. Coupée pendant les images, la
 * descente se reprend : la partie est reconnue, seules les images manquantes
 * repartent.
 */
type TypedClient = SupabaseClient<Database>;
type Image = { readonly chemin: string; readonly type: string };

export type IssueDeDescente = "descendue" | "identiques" | "plus_ancienne" | "divergentes" | "refusee" | "echec";
export interface LigneDeDescente {
  readonly nom: string;
  readonly issue: IssueDeDescente;
  readonly tour: number;
  /** Les images que la table n'a pas pu donner. */
  readonly imagesAbsentes: number;
  /** Pourquoi, en clair, pour une partie refusée. */
  readonly raison?: string;
}
export interface Travail {
  readonly userId: string;
  readonly total: number;
  readonly reste: readonly string[];
  readonly lignes: readonly LigneDeDescente[];
  readonly enCours: { readonly id: string; readonly ligne: LigneDeDescente; readonly images: readonly Image[]; readonly nombre: number } | null;
  /** Arrivées entières, à marquer en ligne au prochain passage. */
  readonly aMarquer: readonly string[];
}
type Colis = { readonly travail: Travail } & (
  | { readonly sorte: "partie"; readonly id: string; readonly save: GameSave }
  | { readonly sorte: "refus"; readonly id: string; readonly issue: "refusee" | "echec"; readonly raison?: string }
  | { readonly sorte: "images"; readonly fichiers: readonly { readonly image: Image; readonly contenu: Blob | null }[] }
  | { readonly sorte: "fin" }
);

/** Plus long que l'aller et retour des règles, qui passe avant la première partie. */
const DIX_MINUTES = 10 * 60_000;
export const travaux = passage<Travail>("descente", DIX_MINUTES);
const colis = passage<Colis>("descente-colis");

/** Ce qu'un lot d'images peut peser en mémoire, à une image près (25 Mo au plus). */
const LOT_OCTETS = 50e6;

export const commencer = (userId: string, parties: readonly string[]): string =>
  travaux.deposer({ userId, total: parties.length, reste: parties, lignes: [], enCours: null, aMarquer: [] });
export const estFini = (t: Travail): boolean => t.reste.length === 0 && t.enCours === null && t.aMarquer.length === 0;

/** Marquer en ligne n'est qu'une mention : son échec ne défait pas une partie bien arrivée. */
async function marquer(table: TypedClient, parties: readonly string[]): Promise<void> {
  for (const campaignId of parties) {
    try {
      const reglages = await getCampaignTableSettingsRaw(table, campaignId);
      const objet = reglages !== null && typeof reglages === "object" && !Array.isArray(reglages) ? reglages : {};
      await updateCampaignTableSettings(table, { campaignId, settings: { ...objet, descendue: new Date().toISOString() } as Json });
    } catch (erreur) {
      console.error(`Partie ${campaignId} descendue, mais non marquée en ligne`, erreur);
    }
  }
}

/** Côté table. `null` : jeton inconnu, ou travail d'un autre compte. */
export async function servir(table: TypedClient, userId: string, jeton: string): Promise<string | null> {
  const pris = travaux.prendre(jeton);
  if (!pris || pris.userId !== userId) return null;
  await marquer(table, pris.aMarquer);
  const travail: Travail = { ...pris, aMarquer: [] };
  if (travail.enCours) {
    const fichiers: { image: Image; contenu: Blob | null }[] = [];
    for (let poids = 0; poids < LOT_OCTETS && fichiers.length < travail.enCours.images.length; ) {
      const image = travail.enCours.images[fichiers.length]!;
      const contenu = await lireLeFichier(table, image.chemin);
      fichiers.push({ image, contenu });
      poids += contenu?.size ?? 0;
    }
    return colis.deposer({ travail, sorte: "images", fichiers });
  }
  const [id, ...reste] = travail.reste;
  if (id === undefined) return colis.deposer({ travail, sorte: "fin" });
  const suite: Travail = { ...travail, reste };
  try {
    return colis.deposer({ travail: suite, sorte: "partie", id, save: (await exportGameSave(table, { gameId: id, userId })).save });
  } catch (erreur) {
    if (erreur instanceof GameSaveRefusal) return colis.deposer({ travail: suite, sorte: "refus", id, issue: "refusee", raison: erreur.message });
    console.error(`Partie ${id} non lue en ligne`, erreur);
    return colis.deposer({ travail: suite, sorte: "refus", id, issue: "echec" });
  }
}

const ranger = (t: Travail): Travail => {
  const { enCours } = t;
  if (!enCours || enCours.images.length > 0) return t;
  const arrivee = enCours.ligne.issue === "descendue" || enCours.ligne.issue === "identiques";
  return { ...t, enCours: null, lignes: [...t.lignes, enCours.ligne], aMarquer: arrivee ? [...t.aMarquer, enCours.id] : t.aMarquer };
};

async function imagesManquantes(machine: TypedClient, save: GameSave): Promise<Image[]> {
  const manquent: Image[] = [];
  for (const a of save.tables.assets) {
    const image = { chemin: String(a.storage_path), type: String(a.mime_type) };
    if (!(await fichierPresent(machine, image.chemin))) manquent.push(image);
  }
  return manquent;
}

async function poserLaPartie(machine: TypedClient, userId: string, t: Travail, id: string, save: GameSave): Promise<Travail> {
  const ligne = { nom: save.header.gameName, tour: save.header.turn, imagesAbsentes: 0 };
  try {
    const { status } = await importGameSave(machine, { userId, raw: save });
    const issue: IssueDeDescente = status === "reprise" || status === "copie" ? "descendue" : status;
    const images = issue === "descendue" || issue === "identiques" ? await imagesManquantes(machine, save) : [];
    return { ...t, enCours: { id, ligne: { ...ligne, issue }, images, nombre: images.length } };
  } catch (erreur) {
    const refus = erreur instanceof GameSaveRefusal;
    if (!refus) console.error(`Partie ${id} non posée sur la machine`, erreur);
    return { ...t, lignes: [...t.lignes, { ...ligne, issue: refus ? "refusee" : "echec", ...(refus ? { raison: erreur.message } : {}) }] };
  }
}

/** Côté machine : rend le jeton du travail avancé d'un pas. */
export async function recevoir(machine: TypedClient, userId: string, jeton: string): Promise<string | null> {
  if (coteDuClient(machine) !== "machine") throw new Error("Une partie ne descend que dans la base de la machine.");
  const c = colis.prendre(jeton);
  if (!c || c.travail.userId !== userId) return null;
  let t = c.travail;
  if (c.sorte === "partie") t = await poserLaPartie(machine, userId, t, c.id, c.save);
  if (c.sorte === "refus") t = { ...t, lignes: [...t.lignes, { nom: "", tour: 0, imagesAbsentes: 0, issue: c.issue, ...(c.raison ? { raison: c.raison } : {}) }] };
  if (c.sorte === "images" && t.enCours) {
    for (const { image, contenu } of c.fichiers) if (contenu) await poserLeFichier(machine, image.chemin, contenu, image.type);
    const absentes = c.fichiers.filter((f) => f.contenu === null).length;
    t = { ...t, enCours: { ...t.enCours, images: t.enCours.images.slice(c.fichiers.length), ligne: { ...t.enCours.ligne, imagesAbsentes: t.enCours.ligne.imagesAbsentes + absentes } } };
  }
  return travaux.deposer(ranger(t));
}
