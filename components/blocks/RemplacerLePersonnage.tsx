"use client";

import type { ComponentProps } from "react";
import { useTranslations } from "next-intl";
import { remplacerParUneNaissanceAction } from "@/app/m/[worldSlug]/(monde)/f/[entitySlug]/actions";
import CharacterCreatorWizard from "@/components/blocks/CharacterCreatorWizard";
import CreationSansClasse from "@/components/blocks/CreationSansClasse";
import { BOUTON } from "@/components/blocks/creationSansClasse/commun";
import type { ReglesDeNaissance } from "@/lib/ui/naissanceApi";

type ModeEntite = NonNullable<ComponentProps<typeof CharacterCreatorWizard>["entityMode"]>;

/**
 * « Remplacer le personnage de cette fiche », depuis une page du wiki :
 * l'assistant ordinaire, ou l'écran des règles sans classes (V5-26).
 * `propose` : les règles du monde, lues au clic qui ouvre cet écran ; `null` le temps de la lecture.
 */
export default function RemplacerLePersonnage({ worldSlug, propose, entityMode }: { worldSlug: string; propose: ReglesDeNaissance | "erreur" | null; entityMode: ModeEntite }) {
  const t = useTranslations("naissance");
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
