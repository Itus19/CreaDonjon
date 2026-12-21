"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import CreerUneFiche from "@/components/rules/editeur/CreerUneFiche";
import { Pastilles } from "@/components/rules/editeur/Pastilles";

const TYPES_D_OBJET = ["item", "magic_item", "armor", "mount"] as const;
type TypeDObjet = (typeof TYPES_D_OBJET)[number];

/**
 * V4-63, PR 5 — « Créer un objet » : le type de la fiche d'abord (objet,
 * objet magique, armure, monture ; l'arme a son outil), puis l'éditeur de
 * fiche sur une fiche vide de ce type. Changer de type repart d'une fiche vide.
 */
export default function CreerUnObjet({ worldSlug, onDone }: { worldSlug: string; onDone?: () => void }) {
  const t = useTranslations("regles.editeur.objet");
  const [type, setType] = useState<TypeDObjet>("magic_item");
  return (
    <div className="flex flex-col gap-3">
      <Pastilles libelle={t("typeDeFiche")} valeur={type} options={TYPES_D_OBJET.map((v) => ({ value: v, label: t(`types.${v}`) }))} onChange={setType} />
      <CreerUneFiche key={type} worldSlug={worldSlug} entryType={type} onDone={onDone} />
    </div>
  );
}
