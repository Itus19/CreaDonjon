import type { EncashedTurnResponse, NarrationTourResponse, OffreInspirationResponse, PendingTurnResponse, TurnOutcome } from "@/lib/solo/types";
import { ErreurLancer } from "@/lib/ui/outilDes";
import { messageErreur, posterJet } from "@/lib/ui/outilDesApi";
import { recevoirMorceau, suivreRecit } from "@/lib/solo/recitEnCours";
import { enDeuxPromesses, lireLeRecit } from "@/lib/solo/tourEnDeuxTemps";

/**
 * Appels réseau de l'écran solo qui partent d'un geste (V3.1-36), sortis des
 * composants : aucun effet de montage ici (cliquet du câblage, docs/CABLAGE.md §6).
 */

/**
 * « Lancer » dans l'outil de dés, pour la demande posée : le SERVEUR tire le dé et
 * encaisse (comme les boutons de la fiche), le client ne décrit que qui joue.
 * Échec : une `ErreurLancer` dont le message est affiché dans l'outil.
 *
 * V3.2-20 : `narrer: false` rend le dé sans attendre le modèle ; le récit se
 * demande ensuite à `raconterTour`.
 */
export async function encaisserDepuisFiche(corps: { entityId: string; campaignId: string; worldSlug: string; narrer?: boolean }): Promise<EncashedTurnResponse> {
  const res = await posterJet("/api/solo/tour/encaisser-fiche", corps);
  if (!res.ok) throw new ErreurLancer(await messageErreur(res, "Le jet n'a pas pu être encaissé."));
  return (await res.json()) as EncashedTurnResponse;
}

/**
 * V4-119 (esquisse B) — le jet de la pastille : comme `encaisserDepuisFiche`
 * sans récit, mais le serveur peut s'arrêter sur le dé pour proposer la
 * relance par l'Inspiration héroïque (`inspiration`).
 */
export async function encaisserDepuisPastille(corps: { entityId: string; campaignId: string; worldSlug: string }): Promise<EncashedTurnResponse | OffreInspirationResponse> {
  const res = await posterJet("/api/solo/tour/encaisser-fiche", { ...corps, narrer: false, offrirInspiration: true });
  if (!res.ok) throw new ErreurLancer(await messageErreur(res, "Le jet n'a pas pu être encaissé."));
  return (await res.json()) as EncashedTurnResponse | OffreInspirationResponse;
}

/** V4-119 (esquisse B) — « Relancer » (le serveur dépense l'inspiration et relance) ou « Garder ». Le récit se demande ensuite, comme après un jet. */
export async function deciderInspiration(corps: { entityId: string; campaignId: string; worldSlug: string; relancer: boolean }): Promise<EncashedTurnResponse> {
  const res = await posterJet("/api/solo/tour/inspiration", corps);
  if (!res.ok) throw new ErreurLancer(await messageErreur(res, "Le jet n'a pas pu être joué."));
  return (await res.json()) as EncashedTurnResponse;
}

/**
 * V3.2-20 — le récit d'un jet déjà encaissé avec `narrer: false`. Ne jette
 * jamais : un échec réseau ou un refus rend une narration absente avec sa
 * raison, comme un tour que le modèle n'a pas raconté (V3.1-223).
 */
export async function raconterTour(eventId: string, corps: { entityId: string; campaignId: string; worldSlug: string }): Promise<NarrationTourResponse> {
  try {
    const res = await fetch(`/api/solo/tour/${eventId}/raconter`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corps),
    });
    if (!res.ok) {
      // V3.2-278 : un corps qui n'est pas du JSON (page 404 de Next, et non le refus de la route) laisse au moins son statut à l'écran.
      const corpsErreur = (await res.json().catch(() => null)) as { error?: string } | null;
      return { narration: null, time: null, sansNarration: "echec", sansNarrationDetail: corpsErreur?.error ?? `Le serveur a répondu ${res.status}.` };
    }
    // V4-18 : le récit s'écrit dans le fil à mesure qu'il arrive.
    return await suivreRecit(lireLeRecit(res, recevoirMorceau));
  } catch (erreur) {
    console.error("Récit du jet impossible", erreur);
    return { narration: null, time: null, sansNarration: "echec" };
  }
}

/**
 * V3.2-24 — les deux gestes secondaires de la pastille, sur la phrase de la
 * demande posée : « Sans jet » (le tour se joue sans dé, la demande part) et
 * « Changer » (un autre test de la fiche, au même DD, que le moteur avait
 * fixé). Tous deux passent par la route du tour ordinaire, `corrected` vrai :
 * le joueur a tranché, le modèle n'est pas reconsulté.
 */
export async function rejouerDemande(corps: {
  entityId: string;
  campaignId: string;
  worldSlug: string;
  text: string;
  choice:
    | { kind: "free"; sansJet: true }
    | { kind: "skill_check" | "ability_check" | "saving_throw"; actionId: string; targetId: string | null; advantage: "normal" | "advantage" | "disadvantage"; dc: number | null };
}): Promise<{ tour: TurnOutcome | PendingTurnResponse; recit: Promise<NarrationTourResponse | null> }> {
  const res = await fetch("/api/solo/tour", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...corps, corrected: true }),
  });
  if (!res.ok) throw new ErreurLancer(await messageErreur(res, "Le tour n'a pas pu être joué."));
  // V3.2-273 (ADR 0146) : le tour tout de suite, le récit quand le modèle a fini.
  return lireTourSolo<TurnOutcome | PendingTurnResponse>(res);
}

/** V4-18 — la réponse d'un tour, avec son récit montré dans le fil à mesure qu'il s'écrit. */
export async function lireTourSolo<T>(res: Response): Promise<{ tour: T; recit: Promise<NarrationTourResponse | null> }> {
  const { tour, recit } = await enDeuxPromesses<T>(res, recevoirMorceau);
  return { tour, recit: suivreRecit(recit) };
}
