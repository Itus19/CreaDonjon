import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { passage } from "@/lib/poste/passage";
import type { Cote } from "@/lib/poste/cote";
import { coteDuClient } from "@/lib/supabase/cote";
import type { GameSave } from "@/src/core/saves/gameSave";
import { SENS_INVERSE, type Divergence, type EntreeDeSynchro, type Sens, type Tache } from "@/src/core/saves/synchro";
import { getCampaignTableSettingsRaw, updateCampaignTableSettings } from "@/src/server/repos/campaigns";
import { listSoloVersions } from "@/src/server/repos/gameSave";
import { exportGameSave, GameSaveRefusal, importGameSave } from "@/src/server/services/gameSave";
import { garderLaVersion, noterLEchange } from "@/src/server/services/registreDeSynchro";
import { fichierPresent, lireLeFichier, poserLeFichier } from "@/src/server/services/storage";

/**
 * V5-74, V5-5 (ADR 0240, ADR 0241) — porter des parties solo entre la table et
 * la machine, par la sauvegarde qui existe déjà (ADR 0140). Chaque tâche dit
 * son sens. Le travail va et vient entre les deux adresses, une base par
 * requête (ADR 0238, I6) :
 *
 * - `servir` (le côté qui donne) lit la partie suivante, ou le lot d'images
 *   demandé ;
 * - `recevoir` (l'autre côté) pose la partie d'un seul tenant, dit quelles
 *   images lui manquent, puis les range. La version qu'elle remplace est
 *   gardée avant dans un fichier de la machine.
 *
 * Côté table, chaque passage marque en ligne les parties arrivées entières.
 *
 * Chaque partie est entière ou absente. Coupée pendant les images, la
 * descente se reprend : la partie est reconnue, seules les images manquantes
 * repartent.
 */
type TypedClient = SupabaseClient<Database>;
type Image = { readonly chemin: string; /** Le chemin d'arrivée ; il ne diffère que pour une copie. */ readonly vers: string; readonly type: string };

export type IssueDeDescente = "descendue" | "identiques" | "plus_ancienne" | "divergentes" | "refusee" | "echec";
export interface LigneDeDescente {
  readonly sens: Sens;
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
  /** Lancé par l'app, sans personne devant : un mauvais pronostic repart seul dans l'autre sens. */
  readonly seul: boolean;
  readonly reste: readonly Tache[];
  readonly lignes: readonly LigneDeDescente[];
  readonly enCours: { readonly tache: Tache; readonly tetes: Tetes; readonly ligne: LigneDeDescente; readonly images: readonly Image[]; readonly nombre: number } | null;
  /** Arrivées entières, à marquer en ligne au prochain passage. */
  readonly aMarquer: readonly string[];
}
type Tetes = { readonly table: string | null; readonly machine: string | null };
type Colis = { readonly travail: Travail } & (
  | { readonly sorte: "partie"; readonly tache: Tache; readonly save: GameSave }
  | { readonly sorte: "refus"; readonly tache: Tache; readonly issue: "refusee" | "echec"; readonly raison?: string }
  | { readonly sorte: "images"; readonly fichiers: readonly { readonly image: Image; readonly contenu: Blob | null }[] }
  | { readonly sorte: "fin" }
);

/** Plus long que l'aller et retour des règles, qui passe avant la première partie. */
const DIX_MINUTES = 10 * 60_000;
export const travaux = passage<Travail>("descente", DIX_MINUTES);
const colis = passage<Colis>("descente-colis");

/** Ce qu'un lot d'images peut peser en mémoire, à une image près (25 Mo au plus). */
const LOT_OCTETS = 50e6;

export const commencer = (userId: string, taches: readonly Tache[], seul = false): string =>
  travaux.deposer({ userId, seul, total: taches.length, reste: taches, lignes: [], enCours: null, aMarquer: [] });
export const estFini = (t: Travail): boolean => t.reste.length === 0 && t.enCours === null && t.aMarquer.length === 0;

const QUI_DONNE: Readonly<Record<Sens, Cote>> = { descendre: "table", monter: "machine" };
/** Le côté qui donne au pas suivant ; la table, s'il ne reste qu'à y marquer les parties arrivées. */
export const quiDonne = (t: Travail): Cote => {
  const sens = t.enCours?.tache.sens ?? t.reste[0]?.sens;
  return sens ? QUI_DONNE[sens] : "table";
};

/** Marquer en ligne n'est qu'une mention : son échec ne défait pas une partie bien arrivée. */
async function marquer(client: TypedClient, t: Travail): Promise<Travail> {
  if (coteDuClient(client) !== "table") return t;
  for (const campaignId of t.aMarquer) {
    try {
      const reglages = await getCampaignTableSettingsRaw(client, campaignId);
      const objet = reglages !== null && typeof reglages === "object" && !Array.isArray(reglages) ? reglages : {};
      await updateCampaignTableSettings(client, { campaignId, settings: { ...objet, descendue: new Date().toISOString() } as Json });
    } catch (erreur) {
      console.error(`Partie ${campaignId} arrivée, mais non marquée en ligne`, erreur);
    }
  }
  return { ...t, aMarquer: [] };
}

/** Le côté qui donne. `null` : jeton inconnu, ou travail d'un autre compte. */
export async function servir(client: TypedClient, userId: string, jeton: string): Promise<string | null> {
  const pris = travaux.prendre(jeton);
  if (!pris || pris.userId !== userId) return null;
  if (coteDuClient(client) !== quiDonne(pris)) throw new Error("Ce pas se demande à l'autre côté.");
  const travail = await marquer(client, pris);
  if (travail.enCours) {
    const fichiers: { image: Image; contenu: Blob | null }[] = [];
    for (let poids = 0; poids < LOT_OCTETS && fichiers.length < travail.enCours.images.length; ) {
      const image = travail.enCours.images[fichiers.length]!;
      const contenu = await lireLeFichier(client, image.chemin);
      fichiers.push({ image, contenu });
      poids += contenu?.size ?? 0;
    }
    return colis.deposer({ travail, sorte: "images", fichiers });
  }
  const [tache, ...reste] = travail.reste;
  if (!tache) return colis.deposer({ travail, sorte: "fin" });
  const suite: Travail = { ...travail, reste };
  try {
    return colis.deposer({ travail: suite, sorte: "partie", tache, save: (await exportGameSave(client, { gameId: tache.id, userId })).save });
  } catch (erreur) {
    if (erreur instanceof GameSaveRefusal) return colis.deposer({ travail: suite, sorte: "refus", tache, issue: "refusee", raison: erreur.message });
    console.error(`Partie ${tache.id} non lue`, erreur);
    return colis.deposer({ travail: suite, sorte: "refus", tache, issue: "echec" });
  }
}

/** Retenir un échange ne le défait pas : sans cette note, le passage suivant compare une fois de plus. */
async function noter(userId: string, tache: Tache, tetes: Tetes, etat: EntreeDeSynchro["etat"], divergence?: Divergence): Promise<void> {
  // Une copie est une partie à part : celle d'où elle vient n'a pas bougé.
  if (tache.choix === "copie") return;
  try {
    await noterLEchange(userId, tache.id, { ...tetes, etat, sens: tache.sens, ...(divergence ? { divergence } : {}) });
  } catch (erreur) {
    console.error(`Échange de la partie ${tache.id} non retenu`, erreur);
  }
}

async function ranger(t: Travail): Promise<Travail> {
  const { enCours } = t;
  if (!enCours || enCours.images.length > 0) return t;
  const arrivee = enCours.ligne.issue === "descendue" || enCours.ligne.issue === "identiques";
  if (arrivee) await noter(t.userId, enCours.tache, enCours.tetes, "a_jour");
  return { ...t, enCours: null, lignes: [...t.lignes, enCours.ligne], aMarquer: arrivee ? [...t.aMarquer, enCours.tache.id] : t.aMarquer };
}

async function imagesManquantes(client: TypedClient, save: GameSave, versDe: ReadonlyMap<string, string>): Promise<Image[]> {
  const manquent: Image[] = [];
  for (const a of save.tables.assets) {
    const chemin = String(a.storage_path);
    const image = { chemin, vers: versDe.get(chemin) ?? chemin, type: String(a.mime_type) };
    if (!(await fichierPresent(client, image.vers))) manquent.push(image);
  }
  return manquent;
}

async function poserLaPartie(client: TypedClient, userId: string, t: Travail, tache: Tache, save: GameSave): Promise<Travail> {
  const cote = coteDuClient(client);
  const ligne = { sens: tache.sens, nom: save.header.gameName, tour: save.header.turn, imagesAbsentes: 0 };
  try {
    const verdict = await importGameSave(client, {
      userId,
      raw: save,
      ...(tache.choix ? { choice: tache.choix } : {}),
      avantDeRemplacer: async () => garderLaVersion(userId, cote, (await exportGameSave(client, { gameId: tache.id, userId })).save),
    });
    if (verdict.status === "plus_ancienne" && t.seul) return { ...t, reste: [{ ...tache, sens: SENS_INVERSE[tache.sens] }, ...t.reste] };
    if (verdict.status === "plus_ancienne" || verdict.status === "divergentes") {
      const [ici] = verdict.status === "divergentes" ? await listSoloVersions(client, userId, [tache.id]) : [];
      if (ici) {
        const dates = save.tables.session_events.map((e) => String(e.created_at)).sort();
        const recue = { tete: save.header.head, tour: save.header.turn, date: dates.at(-1) ?? null };
        const dIci = { tete: ici.tete, tour: ici.tour, date: ici.dernier };
        const [table, machine] = cote === "table" ? [dIci, recue] : [recue, dIci];
        await noter(userId, tache, { table: table.tete, machine: machine.tete }, "divergente", { table: { tour: table.tour, date: table.date }, machine: { tour: machine.tour, date: machine.date } });
      }
      return { ...t, lignes: [...t.lignes, { ...ligne, issue: verdict.status }] };
    }
    const tetes = { table: save.header.head, machine: save.header.head };
    const images = await imagesManquantes(client, save, new Map(verdict.status === "copie" ? verdict.images.map((i) => [i.de, i.vers]) : []));
    if (images.length > 0) await noter(userId, tache, tetes, "images");
    return { ...t, enCours: { tache, tetes, ligne: { ...ligne, issue: verdict.status === "identiques" ? "identiques" : "descendue" }, images, nombre: images.length } };
  } catch (erreur) {
    const refus = erreur instanceof GameSaveRefusal;
    if (!refus) console.error(`Partie ${tache.id} non posée`, erreur);
    if (refus && tache.vues) await noter(userId, tache, tache.vues, "refusee");
    return { ...t, lignes: [...t.lignes, { ...ligne, issue: refus ? "refusee" : "echec", ...(refus ? { raison: erreur.message } : {}) }] };
  }
}

/** Le côté qui reçoit : rend le jeton du travail avancé d'un pas. */
export async function recevoir(client: TypedClient, userId: string, jeton: string): Promise<string | null> {
  const c = colis.prendre(jeton);
  if (!c || c.travail.userId !== userId) return null;
  const sens = c.sorte === "partie" || c.sorte === "refus" ? c.tache.sens : (c.travail.enCours?.tache.sens ?? "descendre");
  if (coteDuClient(client) === QUI_DONNE[sens]) throw new Error("Une partie ne revient pas dans la base d'où elle part.");
  let t = c.travail;
  if (c.sorte === "partie") t = await poserLaPartie(client, userId, t, c.tache, c.save);
  if (c.sorte === "refus" && c.issue === "refusee" && c.tache.vues) await noter(userId, c.tache, c.tache.vues, "refusee");
  if (c.sorte === "refus") t = { ...t, lignes: [...t.lignes, { sens, nom: "", tour: 0, imagesAbsentes: 0, issue: c.issue, ...(c.raison ? { raison: c.raison } : {}) }] };
  if (c.sorte === "images" && t.enCours) {
    for (const { image, contenu } of c.fichiers) if (contenu) await poserLeFichier(client, image.vers, contenu, image.type);
    const absentes = c.fichiers.filter((f) => f.contenu === null).length;
    t = { ...t, enCours: { ...t.enCours, images: t.enCours.images.slice(c.fichiers.length), ligne: { ...t.enCours.ligne, imagesAbsentes: t.enCours.ligne.imagesAbsentes + absentes } } };
  }
  return travaux.deposer(await marquer(client, await ranger(t)));
}
