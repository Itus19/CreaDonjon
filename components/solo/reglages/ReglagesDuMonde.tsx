"use client";

import { useTranslations } from "next-intl";
import Choix from "./Choix";
import { REGLAGES_PAR_DEFAUT, type ReglagesDuMonde as Reglages } from "@/src/core/worldgen/reglagesDuMonde";

const POLITIQUES = ["simple", "alive"] as const;
/** Les crans qui changent quelque chose aujourd'hui ; les autres attendent les corps de plusieurs villes (V4-279). */
const GUILDES = ["none", "small", "everywhere"] as const;

/**
 * V4-277 — Ce que l'histoire d'un monde simule : au départ (« Nouvelle partie »,
 * l'histoire se calcule avec) et en cours de partie (volet « Réglages », vaut
 * dès l'année suivante). Contrôlé, comme `ReglagesPartie`.
 */
export default function ReglagesDuMonde({ valeurs, onChange, occupe }: { valeurs: Reglages; onChange: (patch: Reglages) => void; occupe: boolean }) {
  const t = useTranslations("partie.histoire");
  const v = { ...REGLAGES_PAR_DEFAUT, ...valeurs };
  const guilde = v.guilde === "mercenary" ? "none" : v.guilde === "regional" ? "small" : v.guilde;
  return (
    <>
      <Choix libelle={t("politique.titre")} options={POLITIQUES.map((x) => ({ valeur: x, texte: t(`politique.${x}`) }))} actuelle={v.politique} aide={t(`politique.${v.politique}Aide`)} occupe={occupe} onChange={(politique) => onChange({ politique })} />
      <Choix libelle={t("diplomatie.titre")} options={POLITIQUES.map((x) => ({ valeur: x, texte: t(`diplomatie.${x}`) }))} actuelle={v.diplomatie} aide={t(`diplomatie.${v.diplomatie}Aide`)} occupe={occupe} onChange={(diplomatie) => onChange({ diplomatie })} />
      <Choix libelle={t("parente.titre")} options={POLITIQUES.map((x) => ({ valeur: x, texte: t(`parente.${x}`) }))} actuelle={v.parente} aide={t(`parente.${v.parente}Aide`)} occupe={occupe} onChange={(parente) => onChange({ parente })} />
      <Choix libelle={t("ombre.titre")} options={POLITIQUES.map((x) => ({ valeur: x, texte: t(`ombre.${x}`) }))} actuelle={v.ombre} aide={t(`ombre.${v.ombre}Aide`)} occupe={occupe} onChange={(ombre) => onChange({ ombre })} />
      <Choix libelle={t("travail.titre")} options={POLITIQUES.map((x) => ({ valeur: x, texte: t(`travail.${x}`) }))} actuelle={v.travail} aide={t(`travail.${v.travail}Aide`)} occupe={occupe} onChange={(travail) => onChange({ travail })} />
      <Choix libelle={t("finances.titre")} options={POLITIQUES.map((x) => ({ valeur: x, texte: t(`finances.${x}`) }))} actuelle={v.finances} aide={t(`finances.${v.finances}Aide`)} occupe={occupe} onChange={(finances) => onChange({ finances })} />
      <Choix libelle={t("savoirs.titre")} options={POLITIQUES.map((x) => ({ valeur: x, texte: t(`savoirs.${x}`) }))} actuelle={v.savoirs} aide={t(`savoirs.${v.savoirs}Aide`)} occupe={occupe} onChange={(savoirs) => onChange({ savoirs })} />
      <Choix libelle={t("guilde.titre")} options={GUILDES.map((x) => ({ valeur: x, texte: t(`guilde.${x}`) }))} actuelle={guilde} aide={t(`guilde.${guilde}Aide`)} occupe={occupe} onChange={(g) => onChange({ guilde: g })} />
    </>
  );
}
