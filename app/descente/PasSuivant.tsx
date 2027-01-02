"use client";

import { useEffect } from "react";

/** Lance le pas suivant sans laisser de trace dans l'historique : « précédent » ne rejoue pas un jeton déjà pris. Le lien reste pour qui n'avance pas tout seul. */
export default function PasSuivant({ adresse, libelle }: { adresse: string; libelle: string }) {
  useEffect(() => window.location.replace(adresse), [adresse]);
  return (
    <a href={adresse} className="self-start text-sm text-accent hover:text-accent-hover">
      {libelle}
    </a>
  );
}
