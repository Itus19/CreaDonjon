import { useState } from "react";
import type { RemoteFeedMessage } from "@/src/core/remote/feed";
import { nonLusDuFil } from "@/lib/ui/filMele";

/**
 * V4-165 — le nombre de messages de la table que la personne n'a pas encore
 * vus sur l'onglet « Fil » de l'écran de bataille. Est « vu » tout ce qui
 * existe quand l'écran s'ouvre, puis tout ce qui arrive pendant que l'onglet
 * « Fil » est ouvert. Un état local : le dernier lu noté côté serveur
 * (`useTableADistance`) ne distingue pas les onglets de l'écran. Aucune lecture.
 */
export function useNonLusDuFil(feed: readonly RemoteFeedMessage[], ongletOuvert: boolean): number {
  const dernier = feed.reduce((m, x) => Math.max(m, x.seq), 0);
  const [vuJusqua, setVuJusqua] = useState(dernier);
  // Onglet ouvert : tout ce qui existe est lu (ajustement pendant le rendu, sans effet).
  if (ongletOuvert && vuJusqua !== dernier) setVuJusqua(dernier);
  return ongletOuvert ? 0 : nonLusDuFil(feed, vuJusqua);
}
