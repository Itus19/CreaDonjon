"use client";

import { useEffect } from "react";
import { partRemplie } from "@/lib/ui/curseur";

/** Recalcule la part remplie d'un curseur (`--rempli`), lue par la piste ambre de app/globals.css. */
function remplir(curseur: HTMLInputElement) {
  curseur.style.setProperty("--rempli", `${partRemplie(curseur.value, curseur.min, curseur.max)}%`);
}

function tousLesCurseurs(racine: ParentNode) {
  racine.querySelectorAll<HTMLInputElement>('input[type="range"]').forEach(remplir);
}

/**
 * V3.2-209 — la piste de tout curseur de l'app se remplit d'ambre jusqu'à la
 * pastille (variante B choisie par l'auteur sur esquisses). Le CSS ne connaît
 * pas la valeur d'un `<input type="range">` : ce composant, posé une fois dans
 * le layout racine, la recopie dans `--rempli`. Un seul écouteur `input` pour
 * le glissement, et un observateur pour les curseurs qui apparaissent ou dont
 * React change la valeur sans glissement (un réglage rechargé). Ne rend rien.
 */
export default function RemplissageCurseurs() {
  useEffect(() => {
    function surSaisie(evenement: Event) {
      const cible = evenement.target;
      if (cible instanceof HTMLInputElement && cible.type === "range") remplir(cible);
    }
    tousLesCurseurs(document);
    const observateur = new MutationObserver((changements) => {
      for (const changement of changements) {
        const noeud = changement.target;
        if (changement.type === "attributes") {
          if (noeud instanceof HTMLInputElement && noeud.type === "range") remplir(noeud);
        } else {
          changement.addedNodes.forEach((ajout) => {
            if (ajout instanceof HTMLInputElement && ajout.type === "range") remplir(ajout);
            else if (ajout instanceof Element) tousLesCurseurs(ajout);
          });
        }
      }
    });
    observateur.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["value", "min", "max"] });
    document.addEventListener("input", surSaisie, { passive: true });
    return () => {
      observateur.disconnect();
      document.removeEventListener("input", surSaisie);
    };
  }, []);
  return null;
}
