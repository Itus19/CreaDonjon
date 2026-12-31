"use client";

import { useEffect, useState } from "react";

/**
 * Polarite inversee de `useCollapsedGroups.ts` (retour utilisateur : "par
 * defaut, les categories de regles dans la sidebar sont fermees") — celui-ci
 * memorise quelles categories sont REPLIEES (defaut : aucune, tout ouvert),
 * celui-la memorise quelles categories sont DEPLIEES (defaut : aucune, tout
 * ferme). Necessaire ici specifiquement : les cles de categorie n'existent
 * qu'une fois `entries` charge (fetch client asynchrone), un
 * `defaultCollapsed` fige au montage comme celui de `useCollapsedGroups`
 * ne pourrait jamais les connaitre a temps.
 */
export function useExpandedGroups(storageKey: string) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- lecture de localStorage, disponible seulement cote client, au premier montage
        setExpanded(new Set(JSON.parse(raw)));
      }
    } catch (erreur) {
      // Stockage indisponible (navigation privee stricte) : tout reste ferme.
      console.error("Lecture de l'état de la barre de règles impossible", erreur);
    }
  }, [storageKey]);

  function toggle(key: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      try {
        window.localStorage.setItem(storageKey, JSON.stringify([...next]));
      } catch (erreur) {
        // Rien a faire si le stockage est indisponible : le depli reste actif pour cette session.
        console.error("Enregistrement de l'état de la barre de règles impossible", erreur);
      }
      return next;
    });
  }

  return { isExpanded: (key: string) => expanded.has(key), toggle };
}
