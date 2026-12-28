import type { MorceauDeRecit } from "@/src/core/ai/conteuse";
import type { NarrationTourResponse, RaisonSansNarration } from "@/lib/solo/types";

/**
 * V3.2-273 (ADR 0146) — un tour solo répond en deux temps, dans une seule
 * requête : une première ligne porte le tour joué (faits, changements, heure)
 * dès que le moteur a fini ; une seconde porte le récit, quand le modèle a
 * répondu. Le format est du JSON par ligne (`application/x-ndjson`).
 *
 * Pourquoi une seule requête plutôt qu'un second appel (`.../raconter`) :
 * la narration garde en mémoire tout ce que le moteur a établi pendant la
 * requête (les faits ajoutés après le tour : quêtes, indices, dissimulation),
 * que le journal ne porte pas tous ; et une fonction Vercel de moins par tour.
 *
 * L'ordre de la règle 8 est celui du code : la première ligne part avant que
 * `raconter` soit seulement appelé.
 *
 * V4-18 (ADR 0148, point 7) : entre les deux, des lignes « morceau » portent le
 * récit à mesure qu'il s'écrit. Ce sont des aperçus : la ligne du récit fait foi.
 *
 * Ce module ne dépend ni de Next ni de React : la route l'utilise pour écrire,
 * l'écran pour lire, et le test les fait se parler.
 */

export const TYPE_EN_DEUX_TEMPS = "application/x-ndjson";

type LigneDuRecit = { temps: "morceau"; morceau: MorceauDeRecit } | { temps: "recit"; recit: NarrationTourResponse };
type Ligne<T> = { temps: "tour"; tour: T } | LigneDuRecit;

/** Raconte, et passe chaque morceau du récit à `emettre` dès qu'il existe. */
type Raconter = (emettre: (morceau: MorceauDeRecit) => void) => Promise<NarrationTourResponse>;

/** Le récit quand rien n'a pu le produire : le tour reste joué, l'écran dit pourquoi. */
export function recitManque(raison: RaisonSansNarration, detail?: string): NarrationTourResponse {
  return { narration: null, time: null, sansNarration: raison, ...(detail ? { sansNarrationDetail: detail } : {}) };
}

/**
 * Écrit la réponse : le tour tout de suite, le récit quand `raconter` rend.
 * `raconter` ne devrait pas jeter (la narration est best-effort) ; s'il le
 * fait quand même, la seconde ligne le dit au lieu de couper la réponse.
 */
export function reponseEnDeuxTemps<T>(tour: T, raconter: Raconter): Response {
  return reponseEnLignes<T>([{ temps: "tour", tour }], raconter);
}

/** V4-18 — la même réponse sans la ligne du tour, quand il est déjà à l'écran (`.../raconter`). */
export function reponseDuRecit(raconter: Raconter): Response {
  return reponseEnLignes<never>([], raconter);
}

function reponseEnLignes<T>(premieres: Ligne<T>[], raconter: Raconter): Response {
  const encodeur = new TextEncoder();
  // L'écran a pu partir (onglet fermé) : on n'écrit plus, mais le récit va au bout et s'enregistre.
  let ecoute = true;
  const flux = new ReadableStream<Uint8Array>({
    async start(controleur) {
      const ecrire = (ligne: Ligne<T>) => {
        if (ecoute) controleur.enqueue(encodeur.encode(`${JSON.stringify(ligne)}\n`));
      };
      for (const ligne of premieres) ecrire(ligne);
      let recit: NarrationTourResponse;
      try {
        recit = await raconter((morceau) => ecrire({ temps: "morceau", morceau }));
      } catch (erreur) {
        console.error("Récit du tour impossible après la première ligne", erreur);
        recit = recitManque("echec");
      }
      ecrire({ temps: "recit", recit });
      if (ecoute) controleur.close();
    },
    cancel() {
      ecoute = false;
    },
  });
  return new Response(flux, {
    status: 200,
    headers: {
      "Content-Type": `${TYPE_EN_DEUX_TEMPS}; charset=utf-8`,
      "Cache-Control": "no-store",
      // Un mandataire qui garderait la première ligne en tampon annulerait tout l'intérêt.
      "X-Accel-Buffering": "no",
    },
  });
}

/**
 * Lit la réponse d'un tour, quelle que soit sa forme.
 *
 * - En deux temps : `surTour` reçoit le tour dès sa ligne, et la promesse
 *   rend le récit. Une coupure après le tour rend un récit manqué (`echec`),
 *   jamais une erreur : le tour, lui, est joué et affiché.
 * - En un temps (demande de jet posée, fenêtre de réaction, tour sans
 *   fournisseur, hors campagne) : `surTour` reçoit le corps, la promesse
 *   rend `null`.
 *
 * L'appelant a déjà vérifié `res.ok`. Si la réponse se coupe AVANT la ligne
 * du tour, la fonction jette : rien n'est arrivé, l'appelant le traite comme
 * un échec réseau.
 */
export async function lireEnDeuxTemps<T>(res: Response, surTour: (tour: T) => void, surMorceau: (morceau: MorceauDeRecit) => void = () => {}): Promise<NarrationTourResponse | null> {
  const type = res.headers.get("Content-Type") ?? "";
  if (!type.startsWith(TYPE_EN_DEUX_TEMPS) || !res.body) {
    surTour((await res.json()) as T);
    return null;
  }
  return lireLignes<T>(res.body, surTour, surMorceau, false);
}

/** V4-18 — Lit `reponseDuRecit`. Une coupure rend un récit manqué, jamais une erreur : le tour est déjà joué. */
export async function lireLeRecit(res: Response, surMorceau: (morceau: MorceauDeRecit) => void): Promise<NarrationTourResponse> {
  return res.body ? lireLignes<never>(res.body, () => {}, surMorceau, true) : recitManque("echec");
}

async function lireLignes<T>(corps: ReadableStream<Uint8Array>, surTour: (tour: T) => void, surMorceau: (morceau: MorceauDeRecit) => void, tourDejaLa: boolean): Promise<NarrationTourResponse> {
  const lecteur = corps.getReader();
  const decodeur = new TextDecoder();
  let tampon = "";
  let tourRecu = tourDejaLa;
  try {
    for (;;) {
      const { done, value } = await lecteur.read();
      if (value) tampon += decodeur.decode(value, { stream: true });
      let fin = tampon.indexOf("\n");
      while (fin >= 0) {
        const brut = tampon.slice(0, fin).trim();
        tampon = tampon.slice(fin + 1);
        fin = tampon.indexOf("\n");
        if (brut.length === 0) continue;
        const ligne = JSON.parse(brut) as Ligne<T>;
        if (ligne.temps === "tour") {
          tourRecu = true;
          surTour(ligne.tour);
        } else if (ligne.temps === "morceau") {
          surMorceau(ligne.morceau);
        } else {
          return ligne.recit;
        }
      }
      if (done) break;
    }
  } catch (erreur) {
    if (!tourRecu) throw erreur;
    console.error("Réponse du tour coupée avant le récit", erreur);
    return recitManque("echec");
  }
  if (!tourRecu) throw new Error("Réponse du tour vide.");
  return recitManque("echec");
}

/**
 * La même lecture, en deux promesses : `tour` se résout dès la première ligne
 * (ou le corps JSON entier), `recit` quand le récit arrive (`null` pour une
 * réponse en un temps). C'est la forme dont l'écran se sert : il affiche le
 * tour, relit le fil, puis attend le récit avec l'attente visible.
 */
export function enDeuxPromesses<T>(res: Response, surMorceau?: (morceau: MorceauDeRecit) => void): Promise<{ tour: T; recit: Promise<NarrationTourResponse | null> }> {
  return new Promise((resoudre, rejeter) => {
    let tourRecu = false;
    const recit: Promise<NarrationTourResponse | null> = lireEnDeuxTemps<T>(res, (tour) => {
      tourRecu = true;
      resoudre({ tour, recit });
    }, surMorceau);
    // Après le tour, `lireEnDeuxTemps` ne jette plus (il rend un récit manqué) : seul un échec AVANT le tour arrive ici.
    recit.catch((erreur: unknown) => {
      if (!tourRecu) rejeter(erreur);
    });
  });
}
