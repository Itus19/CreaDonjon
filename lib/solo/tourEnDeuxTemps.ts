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
 * Ce module ne dépend ni de Next ni de React : la route l'utilise pour écrire,
 * l'écran pour lire, et le test les fait se parler.
 */

export const TYPE_EN_DEUX_TEMPS = "application/x-ndjson";

type Ligne<T> = { temps: "tour"; tour: T } | { temps: "recit"; recit: NarrationTourResponse };

/** Le récit quand rien n'a pu le produire : le tour reste joué, l'écran dit pourquoi. */
export function recitManque(raison: RaisonSansNarration, detail?: string): NarrationTourResponse {
  return { narration: null, time: null, sansNarration: raison, ...(detail ? { sansNarrationDetail: detail } : {}) };
}

/**
 * Écrit la réponse : le tour tout de suite, le récit quand `raconter` rend.
 * `raconter` ne devrait pas jeter (la narration est best-effort) ; s'il le
 * fait quand même, la seconde ligne le dit au lieu de couper la réponse.
 */
export function reponseEnDeuxTemps<T>(tour: T, raconter: () => Promise<NarrationTourResponse>): Response {
  const encodeur = new TextEncoder();
  const ecrire = (controleur: ReadableStreamDefaultController<Uint8Array>, ligne: Ligne<T>) => controleur.enqueue(encodeur.encode(`${JSON.stringify(ligne)}\n`));
  const flux = new ReadableStream<Uint8Array>({
    async start(controleur) {
      ecrire(controleur, { temps: "tour", tour });
      let recit: NarrationTourResponse;
      try {
        recit = await raconter();
      } catch (erreur) {
        console.error("Récit du tour impossible après la première ligne", erreur);
        recit = recitManque("echec");
      }
      ecrire(controleur, { temps: "recit", recit });
      controleur.close();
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
export async function lireEnDeuxTemps<T>(res: Response, surTour: (tour: T) => void): Promise<NarrationTourResponse | null> {
  const type = res.headers.get("Content-Type") ?? "";
  if (!type.startsWith(TYPE_EN_DEUX_TEMPS) || !res.body) {
    surTour((await res.json()) as T);
    return null;
  }
  const lecteur = res.body.getReader();
  const decodeur = new TextDecoder();
  let tampon = "";
  let tourRecu = false;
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
export function enDeuxPromesses<T>(res: Response): Promise<{ tour: T; recit: Promise<NarrationTourResponse | null> }> {
  return new Promise((resoudre, rejeter) => {
    let tourRecu = false;
    const recit: Promise<NarrationTourResponse | null> = lireEnDeuxTemps<T>(res, (tour) => {
      tourRecu = true;
      resoudre({ tour, recit });
    });
    // Après le tour, `lireEnDeuxTemps` ne jette plus (il rend un récit manqué) : seul un échec AVANT le tour arrive ici.
    recit.catch((erreur: unknown) => {
      if (!tourRecu) rejeter(erreur);
    });
  });
}
