import "server-only";
import type { AiUsagePurpose } from "@/src/server/repos/aiUsage";
import { AiProviderError } from "./provider";

/**
 * V4-26 (ADR 0148) — Une seule demande à la fois vers un modèle local, le
 * récit d'abord.
 *
 * LM Studio ou Ollama ne servent bien qu'une demande : deux appels lancés
 * ensemble se partagent la machine, et le récit dépasse son délai. Chaque
 * serveur local a donc sa file (`AiProvider.file`), où l'on passe par rang :
 *
 *  1. `recit` : le tour attend (récit, classement, passages du wiki du tour) ;
 *  2. `attendu` : une personne attend la réponse devant l'écran ;
 *  3. `fond` : personne n'attend (habillage, portrait, indexation).
 *
 * Un appel qui attend trop longtemps s'abandonne ; le récit, jamais : ce qui
 * le précède a déjà son propre délai. Et un travail de fond en cours est
 * interrompu quand le récit arrive. Un fournisseur distant n'a pas de file.
 *
 * La file vit dans la mémoire du serveur : un modèle local n'est joignable que
 * depuis le poste, où l'app est un seul processus.
 */
export type RangDAppel = "recit" | "attendu" | "fond";

const ORDRE: Record<RangDAppel, number> = { recit: 0, attendu: 1, fond: 2 };

const RANG_PAR_MOTIF: Record<AiUsagePurpose, RangDAppel> = {
  solo_turn: "recit",
  solo_rephrase: "recit",
  solo_classify: "recit",
  solo_gm_question: "attendu",
  solo_epilogue: "attendu",
  structure_rule: "attendu",
  assist_writing: "attendu",
  generator_prose: "attendu",
  summarize: "attendu",
  dress_intrigue: "fond",
  generate_npc: "fond",
  embed: "fond",
};
export const rangDuMotif = (motif: AiUsagePurpose): RangDAppel => RANG_PAR_MOTIF[motif];

/** Combien de temps un appel attend son tour, en millisecondes ; `null` : autant qu'il faut. */
export const ATTENTE_MAX_MS: Record<RangDAppel, number | null> = { recit: null, attendu: 90_000, fond: 20_000 };

/** L'appel n'a pas eu son tour, ou l'a cédé au récit. Il n'a rien coûté au modèle ; il est journalisé comme les autres (règle 13). */
export class ModeleOccupeError extends AiProviderError {
  constructor(message: string) {
    super("delai", message, "Le modèle local est déjà occupé par une autre demande.");
    this.name = "ModeleOccupeError";
  }
}

interface EnAttente {
  rang: RangDAppel;
  partir: () => void;
}
interface FileDAttente {
  enCours: { rang: RangDAppel; ceder: AbortController } | null;
  attente: EnAttente[];
}

/**
 * Next peut charger ce module une fois par route : la file se range sur
 * `globalThis`, sinon deux routes auraient chacune la leur.
 */
const CLE = Symbol.for("creadonjon.ia.files");
const files = ((globalThis as { [CLE]?: Map<string, FileDAttente> })[CLE] ??= new Map<string, FileDAttente>());

function suivant(cle: string, file: FileDAttente): void {
  if (file.enCours) return;
  if (file.attente.length === 0) {
    files.delete(cle);
    return;
  }
  // Le meilleur rang, et le plus ancien à rang égal.
  const meilleur = file.attente.reduce((a, b) => (ORDRE[b.rang] < ORDRE[a.rang] ? b : a));
  file.attente.splice(file.attente.indexOf(meilleur), 1);
  meilleur.partir();
}

/**
 * Joue `appel` à son tour dans la file `cle`. `appel` reçoit un signal qui
 * tombe quand un travail de fond doit céder sa place au récit.
 */
export async function aSonTour<T>(cle: string, rang: RangDAppel, appel: (ceder: AbortSignal) => Promise<T>, attenteMax: number | null = ATTENTE_MAX_MS[rang]): Promise<T> {
  let file = files.get(cle);
  if (!file) files.set(cle, (file = { enCours: null, attente: [] }));
  const laFile = file;
  const ceder = new AbortController();

  await new Promise<void>((resolve, reject) => {
    let minuterie: ReturnType<typeof setTimeout> | undefined;
    const place: EnAttente = {
      rang,
      partir: () => {
        clearTimeout(minuterie);
        laFile.enCours = { rang, ceder };
        resolve();
      },
    };
    laFile.attente.push(place);
    if (attenteMax !== null) {
      minuterie = setTimeout(() => {
        laFile.attente.splice(laFile.attente.indexOf(place), 1);
        reject(new ModeleOccupeError(`Appel abandonné après ${Math.round(attenteMax / 1000)} s dans la file du modèle local`));
      }, attenteMax);
    }
    if (rang === "recit" && laFile.enCours?.rang === "fond") laFile.enCours.ceder.abort();
    suivant(cle, laFile);
  });

  try {
    return await appel(ceder.signal);
  } catch (erreur) {
    if (ceder.signal.aborted) throw new ModeleOccupeError("Travail de fond interrompu : le récit passe devant");
    throw erreur;
  } finally {
    laFile.enCours = null;
    suivant(cle, laFile);
  }
}
