"use client";

import { useEffect, useState } from "react";

export type Lecture<T> = { statut: "chargement" } | { statut: "erreur" } | { statut: "pret"; donnees: T };

/**
 * Lire ce qu'un volet du rail de jeu montre, quand on l'ouvre (docs/CABLAGE.md
 * C1, cas « à la demande ») ; aucun sondage. `repere` : quand il change, on relit
 * sans rien effacer (l'heure du jeu, après un tour joué volet ouvert). Une
 * relecture ratée garde ce qui était affiché, et le dit dans la console.
 */
export function useLectureDuVolet<T>(url: string, repere: string | number | null = null): Lecture<T> {
  const [etat, setEtat] = useState<Lecture<T>>({ statut: "chargement" });
  useEffect(() => {
    let annule = false;
    fetch(url)
      .then(async (res) => {
        if (!res.ok) throw new Error(`Réponse ${res.status}`);
        const donnees = (await res.json()) as T;
        if (!annule) setEtat({ statut: "pret", donnees });
      })
      .catch((erreur: unknown) => {
        console.error("Volet illisible", url, erreur);
        if (!annule) setEtat((avant) => (avant.statut === "pret" ? avant : { statut: "erreur" }));
      });
    return () => {
      annule = true;
    };
  }, [url, repere]);
  return etat;
}
