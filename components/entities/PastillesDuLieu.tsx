"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { poserParticularitesAction } from "@/app/m/[worldSlug]/(monde)/f/[entitySlug]/actions";
import type { PlaceTraitsBlockData } from "@/src/core/schemas/blocks/placeTraits";

/**
 * V4-196 (esquisse 4 A, choisie par l'auteur le 18 décembre 2026) — deux
 * pastilles dans l'en-tête d'une page de lieu, sous les alias : « Autre
 * plan » (Changement de plan y mène) et « Cercle de téléportation » (un
 * cercle permanent dont on apprend la séquence). Un clic les allume ou les
 * éteint ; l'écriture passe par le bloc `place_traits` de la page.
 */
export default function PastillesDuLieu({ worldSlug, entityId, initial }: { worldSlug: string; entityId: string; initial: PlaceTraitsBlockData }) {
  const t = useTranslations("fiche.entete");
  const [traits, setTraits] = useState({ other_plane: initial.other_plane, teleport_circle: initial.teleport_circle });
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function basculer(cle: "other_plane" | "teleport_circle") {
    const avant = traits;
    const apres = { ...traits, [cle]: !traits[cle] };
    setTraits(apres);
    setOccupe(true);
    setErreur(null);
    const r = await poserParticularitesAction(worldSlug, { entityId, traits: apres });
    setOccupe(false);
    if ("error" in r) {
      setTraits(avant);
      setErreur(r.error);
    }
  }

  const pastille = (cle: "other_plane" | "teleport_circle", libelle: string, aide: string) => (
    <button
      type="button"
      disabled={occupe}
      aria-pressed={traits[cle]}
      title={aide}
      onClick={() => void basculer(cle)}
      className={
        traits[cle]
          ? "rounded-full border border-accent bg-accent/15 px-2.5 py-1 font-semibold text-accent disabled:opacity-60"
          : "rounded-full border border-edge px-2.5 py-1 text-ink-soft transition-colors hover:border-accent hover:text-accent disabled:opacity-60"
      }
    >
      <span aria-hidden="true">{traits[cle] ? "◉" : "○"}</span> {libelle}
    </button>
  );

  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
      <span className="mr-1 w-20 shrink-0 text-xs uppercase tracking-wider text-ink-muted">{t("lieu")}</span>
      {pastille("other_plane", t("autrePlan"), t("autrePlanAide"))}
      {pastille("teleport_circle", t("cercle"), t("cercleAide"))}
      {erreur && <span className="text-danger">{erreur}</span>}
    </div>
  );
}
