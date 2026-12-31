"use client";

import Link from "@/components/shared/Lien";
import { useTranslations } from "next-intl";

/**
 * Tete des trois barres laterales (Monde, Regles, MJ) depuis V2.1-16 :
 * un bouton de sortie, le nom du monde, et sous lui le nom de la campagne
 * quand il y en a une. C'est ce qui reste de l'en-tete supprime.
 *
 * Meme disposition que le wiki public (`BookSkin.tsx`), qui n'a jamais eu
 * d'en-tete : le titre vit en tete du sommaire. La coquille joueur avait
 * deja pris ce chemin sur retour utilisateur ("retirer cette barre en haut
 * et tout mettre sur la side bar") ; les trois dernieres sections s'y
 * rangent a leur tour, et la coquille cesse d'avoir deux modeles.
 *
 * Le nom de la campagne n'est passe que par l'ecran MJ — c'est la seule
 * section ou l'en-tete l'affichait.
 */
export default function WorldSidebarHeader({
  worldSlug,
  worldName,
  campaignName,
}: {
  worldSlug: string;
  worldName: string;
  campaignName?: string | null;
}) {
  const t = useTranslations("shell");
  return (
    // Le bouton sort du flux (retour utilisateur) pour que le nom du monde
    // soit centre sur la barre laterale ENTIERE, et non sur ce qui reste a
    // droite du bouton — un `flex-1 text-center` l'aurait decale de la
    // moitie du bouton. Le rembourrage symetrique `px-10` reserve sa place
    // des deux cotes : 30px de bouton, puis 10px de garde avant le texte.
    <div className="relative">
      {/* Remplace le lien texte "Mes mondes" de l'en-tete (retour
          utilisateur : "juste un bouton avec un symbole de sortie"). Le
          libelle survit en infobulle et en nom accessible — un glyphe seul
          n'est pas un nom. */}
      <Link
        href="/"
        title={t("mesMondes")}
        aria-label={t("mesMondes")}
        className="absolute left-0 top-1/2 -translate-y-1/2 rounded-full border border-edge p-1.5 text-ink-muted transition-colors hover:bg-panel-raised hover:text-ink"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-4 w-4"
          aria-hidden="true"
        >
          <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" />
          <path d="M10 8l-4 4 4 4" />
          <path d="M6 12h10" />
        </svg>
      </Link>

      <div className="min-w-0 px-10 text-center">
        <Link
          href={`/m/${worldSlug}`}
          className="block truncate font-chrome text-sm font-semibold text-ink transition-colors hover:text-accent"
        >
          {worldName}
        </Link>
        {campaignName && <span className="block truncate text-xs text-ink-muted">{campaignName}</span>}
      </div>
    </div>
  );
}

/**
 * En-tete des trois barres du MJ dans le rail (V3.1-27) : la marque du monde
 * (carre de 26 px, initiale) puis, rail deplie, l'en-tete habituel. Rail
 * replie, la marque reste seule. La marque est masquee sous 768 px, ou le
 * tiroir garde son en-tete d'avant, sans rien de plus.
 */
export function EnTeteRail({
  worldSlug,
  worldName,
  campaignName,
  replie,
}: {
  worldSlug: string;
  worldName: string;
  campaignName?: string | null;
  replie: boolean;
}) {
  const initiale = worldName.trim().charAt(0).toUpperCase() || "?";
  return (
    <div className="md:flex md:items-center md:gap-2.5 md:px-[5px] md:py-2">
      <Link
        href={`/m/${worldSlug}`}
        title={worldName}
        aria-label={worldName}
        className="hidden h-[26px] w-[26px] shrink-0 items-center justify-center rounded-lg bg-accent text-xs font-bold text-accent-ink md:flex"
      >
        {initiale}
      </Link>
      {!replie && (
        <div className="min-w-0 md:flex-1">
          <WorldSidebarHeader worldSlug={worldSlug} worldName={worldName} campaignName={campaignName} />
        </div>
      )}
    </div>
  );
}
