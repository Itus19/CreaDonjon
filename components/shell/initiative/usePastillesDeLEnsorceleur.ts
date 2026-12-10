"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import { metamagie, metamagiesConnues, TYPES_TRANSMUTABLES, type MetamagieId } from "@/src/core/rules/ensorceleur";
import { PREFIXE_METAMAGIE } from "@/lib/ui/jetCibleOutil";
import type { GenreJetCible } from "@/lib/ui/initiative";
import type { PastilleDeJet } from "@/lib/ui/outilDes";

/**
 * V4-134 (esquisses 1A et 2A) — la Métamagie de l'ensorceleur dans l'outil de dés d'un sort ciblé :
 * les options qu'il a choisies, avec leur coût, en pastilles du lancer ; Sort ciblé devient le bouton
 * « Relancer l'attaque » du résultat d'un raté. Partagé par l'outil Initiative et par la fiche.
 *
 * À la table, un jet vise une cible : Sort jumelé ne s'y propose pas (la seconde cible se lance à part).
 * Le serveur revérifie tout (options connues, sort qui s'y prête, points, une seule par sort).
 */
const PAR_GENRE: Record<MetamagieId, (g: GenreJetCible) => boolean> = {
  careful: (g) => g === "spell_save",
  heightened: (g) => g === "spell_save",
  empowered: (g) => g === "spell_attack" || g === "spell_save",
  transmuted: (g) => g === "spell_attack" || g === "spell_save",
  distant: () => true,
  extended: () => true,
  quickened: () => true,
  subtle: () => true,
  seeking: () => false,
  twinned: () => false,
};

export function usePastillesDeLEnsorceleur(choices: Readonly<Record<string, unknown>> | undefined): {
  pour: (genre: GenreJetCible) => PastilleDeJet[];
  relanceCiblee: string | undefined;
} {
  const t = useTranslations("initiative");
  return useMemo(() => {
    const connues = choices ? metamagiesConnues(choices) : [];
    const pour = (genre: GenreJetCible): PastilleDeJet[] =>
      connues
        .filter((id) => PAR_GENRE[id](genre))
        .flatMap((id): PastilleDeJet[] =>
          id === "transmuted"
            ? TYPES_TRANSMUTABLES.map((type) => ({ id: `${PREFIXE_METAMAGIE}transmuted:${type}`, libelle: t("metamagieTransmute", { type: t(`typeDegats.${type}`) }), detail: t("metamagieDetail.transmuted") }))
            : [{ id: `${PREFIXE_METAMAGIE}${id}`, libelle: t("metamagieCout", { nom: t(`metamagie.${id}`), n: metamagie(id).cout }), detail: t(`metamagieDetail.${id}`) }]
        );
    return { pour, relanceCiblee: connues.includes("seeking") ? t("relanceCiblee") : undefined };
  }, [choices, t]);
}
