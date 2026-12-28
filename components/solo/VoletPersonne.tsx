"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { revelerImage } from "@/components/shared/revelerImage";
import type { WoundState } from "@/src/core/rules/combatPlayerView";

import { AvatarPresent, NomVu, libellePerception } from "@/components/solo/RondsPresents";
import { ZONE_LABELS } from "@/components/solo/ScenePanel";
import VoletLecture from "@/components/solo/VoletLecture";
import EnversToi from "@/components/solo/EnversToi";
import { useSoloContexte } from "@/components/solo/SoloContexte";
import type { SceneView } from "@/lib/solo/types";

/**
 * ADR 0120 (V3.2-60, première étape) — Le volet d'une personne présente,
 * ouvert par un clic sur son visage dans le rail de jeu.
 *
 * Ce qu'il montre aujourd'hui, avec ce que le serveur sait déjà donner : le
 * grand anneau d'attitude PERÇUE (ADR 0111 : des crans, jamais la valeur
 * ressentie), le nom, la distance, l'humeur de la scène, « Envers toi » en
 * barres continues avec zone floue (V3.2-61, `EnversToi`),
 * puis sa page du wiki en entier, en vue joueur (`VoletLecture`).
 *
 * V3.2-60 : le portrait du wiki dans l'anneau, l'état visible (blessure en
 * mot, conditions, humeur), jamais les PV.
 *
 * V3.2-62 : la fiche découverte (CA estimée, bourse en mots) vient avec la
 * page du wiki ; pendant un combat, la page passe avant « Envers toi » et la
 * fiche en tête de la page.
 *
 * V3.2-63 : la psyché découverte vient aussi avec la page (`PublicPsycheView`).
 */
/** ADR 0120 : un mot et une pastille de couleur, jamais les PV. */
const BLESSURE: Record<WoundState, { mot: string; couleur: string }> = {
  unhurt: { mot: "Indemne", couleur: "var(--success)" },
  hurt: { mot: "Blessé·e", couleur: "oklch(0.80 0.14 95)" },
  bloodied: { mot: "En sang", couleur: "var(--danger)" },
  down: { mot: "À terre", couleur: "var(--ink-muted)" },
};

/** Le grand anneau, avec le portrait du wiki dedans quand la fiche en a un (les initiales restent dessous tant qu'il charge, ou s'il manque). */
function GrandAnneau({ id, nom, perception, esquisse, inconnu, portrait }: { id: string | null; nom: string; perception: SceneView["present"][number]["perception"]; esquisse: boolean; inconnu: boolean; portrait: boolean }) {
  const [echec, setEchec] = useState(false);
  return (
    <div className="relative size-[116px]">
      <AvatarPresent nom={nom} perception={perception ?? null} esquisse={esquisse} inconnu={inconnu} taille={116} />
      {portrait && id && !echec && (
        // Le cercle intérieur de l'anneau : r = 14 sur 44, soit 74 px sur 116.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={revelerImage}
          src={`/api/entities/${id}/portrait`}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setEchec(true)}
          className="absolute left-1/2 top-1/2 size-[74px] -translate-x-1/2 -translate-y-1/2 rounded-full object-cover"
        />
      )}
    </div>
  );
}

export default function VoletPersonne({
  worldSlug,
  personne,
  esquisse,
  enCombat = false,
}: {
  worldSlug: string;
  personne?: SceneView["present"][number];
  esquisse?: SceneView["sketches"][number];
  /** V3.2-62 : en combat, la fiche découverte passe en tête. */
  enCombat?: boolean;
}) {
  const { parlerA } = useSoloContexte();
  const t = useTranslations("solo.conversation");
  const nom = personne?.name ?? esquisse?.name ?? "";
  const id = personne?.entityId ?? esquisse?.id;
  const inconnu = personne?.inconnu === true || esquisse?.inconnu === true;
  const perception = personne?.perception ?? null;
  const zone = personne?.zone ?? esquisse?.zone ?? "near";
  const humeur = personne?.disposition ?? esquisse?.disposition ?? null;
  const attitude = libellePerception(perception);
  const pageWiki = personne?.slug ? (
    <section className="flex flex-col gap-2 border-t border-edge pt-3">
      <VoletLecture worldSlug={worldSlug} cible={{ type: "fiche", cle: personne.slug }} ficheEnTete={enCombat} />
    </section>
  ) : null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col items-center gap-2 text-center">
        <GrandAnneau key={personne?.entityId ?? nom} id={personne?.entityId ?? null} nom={nom} perception={perception} esquisse={esquisse !== undefined} inconnu={inconnu} portrait={personne?.hasPortrait === true} />
        <NomVu nom={nom} inconnu={inconnu} className="font-chrome text-lg font-semibold text-ink" />
        <span className="text-xs text-ink-muted">{ZONE_LABELS[zone]}</span>
        {(personne?.etat || humeur) && (
          <ul className="flex flex-wrap justify-center gap-1.5" aria-label="État visible">
            {personne?.etat && (
              <li className="inline-flex items-center gap-1.5 rounded-full border border-edge-strong px-2.5 py-0.5 text-xs text-ink">
                <span className="size-2 rounded-full" style={{ background: BLESSURE[personne.etat.blessure].couleur }} aria-hidden="true" />
                {BLESSURE[personne.etat.blessure].mot}
              </li>
            )}
            {personne?.etat?.conditions.map((c) => (
              <li key={c} className="rounded-full border border-edge-strong px-2.5 py-0.5 text-xs text-ink">
                {c}
              </li>
            ))}
            {humeur && <li className="rounded-full border border-edge-strong px-2.5 py-0.5 text-xs text-ink-soft">{humeur}</li>}
          </ul>
        )}
        {parlerA && id && (
          <button type="button" onClick={() => parlerA({ id, nom })} className="min-h-11 rounded-full border border-accent px-4 py-1 text-sm text-accent transition-colors hover:bg-panel-raised md:min-h-8">
            {t("parler")}
          </button>
        )}
      </div>

      {enCombat && pageWiki}

      {personne?.envers !== undefined ? (
        <EnversToi envers={personne.envers} appelle={personne.appelle ?? null} />
      ) : (
        <section className="flex flex-col gap-1">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Envers toi</h3>
          <p className="text-sm text-ink">{attitude ?? "Rien de perceptible pour l'instant."}</p>
        </section>
      )}

      {esquisse && <p className="text-sm text-ink-soft">{esquisse.trait}. Pas encore de page au wiki : « garder cette fiche » dans Présents lui en donne une.</p>}

      {!enCombat && pageWiki}
    </div>
  );
}
