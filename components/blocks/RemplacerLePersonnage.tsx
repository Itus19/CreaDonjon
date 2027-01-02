"use client";

import { useEffect, useState, type ComponentProps } from "react";
import { useTranslations } from "next-intl";
import { remplacerParUneNaissanceAction } from "@/app/m/[worldSlug]/(monde)/f/[entitySlug]/actions";
import CharacterCreatorWizard from "@/components/blocks/CharacterCreatorWizard";
import CreationSansClasse from "@/components/blocks/CreationSansClasse";
import { BOUTON } from "@/components/blocks/creationSansClasse/commun";
import type { FoiProposee } from "@/src/core/worldgen/foisDuMonde";
import type { NaissanceProposee } from "@/src/server/services/naissanceChoisie";

type ModeEntite = NonNullable<ComponentProps<typeof CharacterCreatorWizard>["entityMode"]>;
type Propose = { naissance: NaissanceProposee | null; fois: FoiProposee[] };

/**
 * « Remplacer le personnage de cette fiche », depuis une page du wiki :
 * l'assistant ordinaire, ou l'écran des règles sans classes (V5-26).
 * Coût (docs/QUOTAS.md) : une lecture à l'ouverture, jamais répétée.
 */
export default function RemplacerLePersonnage({ worldSlug, entityMode }: { worldSlug: string; entityMode: ModeEntite }) {
  const t = useTranslations("naissance");
  const [propose, setPropose] = useState<Propose | "erreur" | null>(null);
  useEffect(() => {
    let annule = false;
    fetch(`/api/worlds/${worldSlug}/naissance`)
      .then((r) => (r.ok ? (r.json() as Promise<Propose>) : Promise.reject(new Error(`naissance : ${r.status}`))))
      .then((lu) => !annule && setPropose(lu))
      .catch((e: unknown) => {
        console.error("Règles de naissance non lues", e);
        if (!annule) setPropose("erreur");
      });
    return () => {
      annule = true;
    };
  }, [worldSlug]);

  if (propose === null || propose === "erreur")
    return (
      <div className="flex flex-col items-start gap-3 text-sm text-ink-muted">
        <p role={propose ? "alert" : "status"}>{t(propose ? "reglesNonLues" : "reglesEnLecture")}</p>
        <button type="button" className={BOUTON} onClick={entityMode.onCancel}>
          {t("annuler")}
        </button>
      </div>
    );
  if (!propose.naissance) return <CharacterCreatorWizard worldSlug={worldSlug} entityMode={entityMode} />;
  return (
    <CreationSansClasse
      worldSlug={worldSlug}
      proposee={propose.naissance}
      foi={{ fois: propose.fois }}
      nomInitial={entityMode.initialName}
      sansDescription
      onCancel={entityMode.onCancel}
      onCreate={async (slug, input) => {
        const r = await remplacerParUneNaissanceAction(slug, { ...input, ouvert: { entityId: entityMode.entityId, version: entityMode.expectedVersion } });
        if ("error" in r) return r;
        entityMode.onDone({ name: r.name, version: r.version });
      }}
    />
  );
}
