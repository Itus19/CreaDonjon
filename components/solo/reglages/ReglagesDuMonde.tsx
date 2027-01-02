"use client";

import { useTranslations } from "next-intl";
import Choix from "./Choix";
import ReglagesDesDonjons from "./ReglagesDesDonjons";
import { CRANS_DE_LANGUES } from "@/src/core/worldgen/parlers";
import { CRANS_DES_RITES } from "@/src/core/worldgen/parente";
import { CRANS_DE_PERSONNES } from "@/src/core/worldgen/sieges";
import { CRANS_DES_VIES } from "@/src/core/worldgen/filDeVieEtat";
import { corpsPermis, CRANS_DE_GUILDE } from "@/src/core/worldgen/guilde";
import { CRANS_DES_EVEILS, CRANS_DU_BUTIN } from "@/src/core/worldgen/world";
import { JEUX_DE_RANGS } from "@/src/core/rules/rangs";
import { reglagesMasques, valeurPermise } from "@/src/core/campaigns/registreDesReglages";
import type { ContenuDuRuleset } from "@/src/core/rules/profil";
import { CRANS_DES_DENREES } from "@/src/core/worldgen/world";
import { REGLAGES_PAR_DEFAUT, type ReglagesDuMonde as Reglages } from "@/src/core/worldgen/reglagesDuMonde";

const POLITIQUES = ["simple", "alive"] as const;

/**
 * V4-277 — Ce que l'histoire d'un monde simule : au départ (« Nouvelle partie »,
 * l'histoire se calcule avec) et en cours de partie (volet « Réglages », vaut
 * dès l'année suivante). Contrôlé, comme `ReglagesPartie`. V4-417 : au départ,
 * `contenu` retire ce que le jeu de règles ne permet pas.
 */
export default function ReglagesDuMonde({ valeurs, contenu, onChange, occupe }: { valeurs: Reglages; contenu?: ContenuDuRuleset; onChange: (patch: Reglages) => void; occupe: boolean }) {
  const t = useTranslations("partie.histoire");
  const v = { ...REGLAGES_PAR_DEFAUT, ...valeurs };
  const masques = reglagesMasques(valeurs);
  const permise = (cle: keyof Reglages) => (x: string) => contenu === undefined || valeurPermise(contenu, cle, x);
  return (
    <>
      <Choix libelle={t("politique.titre")} options={POLITIQUES.map((x) => ({ valeur: x, texte: t(`politique.${x}`) }))} actuelle={v.politique} aide={t(`politique.${v.politique}Aide`)} occupe={occupe} onChange={(politique) => onChange({ politique })} />
      <Choix libelle={t("diplomatie.titre")} options={POLITIQUES.map((x) => ({ valeur: x, texte: t(`diplomatie.${x}`) }))} actuelle={v.diplomatie} aide={t(`diplomatie.${v.diplomatie}Aide`)} occupe={occupe} onChange={(diplomatie) => onChange({ diplomatie })} />
      <Choix libelle={t("parente.titre")} options={POLITIQUES.map((x) => ({ valeur: x, texte: t(`parente.${x}`) }))} actuelle={v.parente} aide={t(`parente.${v.parente}Aide`)} occupe={occupe} onChange={(parente) => onChange({ parente })} />
      {v.parente === "alive" && <Choix libelle={t("rites.titre")} options={CRANS_DES_RITES.map((x) => ({ valeur: x, texte: t(`rites.${x}`) }))} actuelle={v.rites} aide={t(`rites.${v.rites}Aide`)} occupe={occupe} onChange={(rites) => onChange({ rites })} />}
      <Choix libelle={t("ombre.titre")} options={POLITIQUES.map((x) => ({ valeur: x, texte: t(`ombre.${x}`) }))} actuelle={v.ombre} aide={t(`ombre.${v.ombre}Aide`)} occupe={occupe} onChange={(ombre) => onChange({ ombre })} />
      <Choix libelle={t("travail.titre")} options={POLITIQUES.map((x) => ({ valeur: x, texte: t(`travail.${x}`) }))} actuelle={v.travail} aide={t(`travail.${v.travail}Aide`)} occupe={occupe} onChange={(travail) => onChange({ travail })} />
      <Choix libelle={t("finances.titre")} options={POLITIQUES.map((x) => ({ valeur: x, texte: t(`finances.${x}`) }))} actuelle={v.finances} aide={t(`finances.${v.finances}Aide`)} occupe={occupe} onChange={(finances) => onChange({ finances })} />
      <Choix libelle={t("savoirs.titre")} options={POLITIQUES.map((x) => ({ valeur: x, texte: t(`savoirs.${x}`) }))} actuelle={v.savoirs} aide={t(`savoirs.${v.savoirs}Aide`)} occupe={occupe} onChange={(savoirs) => onChange({ savoirs })} />
      <Choix libelle={t("coutumes.titre")} options={POLITIQUES.map((x) => ({ valeur: x, texte: t(`coutumes.${x}`) }))} actuelle={v.coutumes} aide={t(`coutumes.${v.coutumes}Aide`)} occupe={occupe} onChange={(coutumes) => onChange({ coutumes })} />
      <Choix libelle={t("parole.titre")} options={POLITIQUES.map((x) => ({ valeur: x, texte: t(`parole.${x}`) }))} actuelle={v.parole} aide={t(`parole.${v.parole}Aide`)} occupe={occupe} onChange={(parole) => onChange({ parole })} />
      <Choix libelle={t("fois.titre")} options={POLITIQUES.map((x) => ({ valeur: x, texte: t(`fois.${x}`) }))} actuelle={v.fois} aide={t(`fois.${v.fois}Aide`)} occupe={occupe} onChange={(fois) => onChange({ fois })} />
      <Choix libelle={t("langues.titre")} options={CRANS_DE_LANGUES.filter(permise("langues")).map((x) => ({ valeur: x, texte: t(`langues.${x}`) }))} actuelle={v.langues} aide={t(`langues.${v.langues}Aide`)} occupe={occupe} onChange={(langues) => onChange({ langues })} />
      <Choix libelle={t("personnes.titre")} options={CRANS_DE_PERSONNES.map((x) => ({ valeur: x, texte: t(`personnes.${x}`) }))} actuelle={v.personnes} aide={t(`personnes.${v.personnes}Aide`)} occupe={occupe} onChange={(personnes) => onChange({ personnes })} />
      <Choix libelle={t("vies.titre")} options={CRANS_DES_VIES.map((x) => ({ valeur: x, texte: t(`vies.${x}`) }))} actuelle={v.vies} aide={t(`vies.${v.vies}Aide`)} occupe={occupe} onChange={(vies) => onChange({ vies })} />
      <Choix libelle={t("services.titre")} options={POLITIQUES.filter(permise("services")).map((x) => ({ valeur: x, texte: t(`services.${x}`) }))} actuelle={v.services} aide={t(`services.${v.services}Aide`)} occupe={occupe} onChange={(services) => onChange({ services })} />
      {!masques.has("denrees") && <Choix libelle={t("denrees.titre")} options={CRANS_DES_DENREES.map((x) => ({ valeur: x, texte: t(`denrees.${x}`) }))} actuelle={v.denrees} aide={t(`denrees.${v.denrees}Aide`)} occupe={occupe} onChange={(denrees) => onChange({ denrees })} />}
      <Choix libelle={t("butin.titre")} options={CRANS_DU_BUTIN.filter(permise("butin")).map((x) => ({ valeur: x, texte: t(`butin.${x}`) }))} actuelle={v.butin} aide={t(`butin.${v.butin}Aide`)} occupe={occupe} onChange={(butin) => onChange({ butin })} />
      {v.butin === "assembled" && <Choix libelle={t("eveils.titre")} options={CRANS_DES_EVEILS.map((x) => ({ valeur: x, texte: t(`eveils.${x}`) }))} actuelle={v.eveils} aide={t(`eveils.${v.eveils}Aide`)} occupe={occupe} onChange={(eveils) => onChange({ eveils })} />}
      <Choix libelle={t("guilde.titre")} options={CRANS_DE_GUILDE.map((x) => ({ valeur: x, texte: t(`guilde.${x}`) }))} actuelle={v.guilde} aide={t(corpsPermis(v.guilde) && v.diplomatie === "simple" ? "guilde.sansAlliances" : `guilde.${v.guilde}Aide`)} occupe={occupe} onChange={(g) => onChange({ guilde: g })} />
      {v.guilde !== "none" && v.guilde !== "mercenary" && (
        <Choix libelle={t("rangs.titre")} options={JEUX_DE_RANGS.map((x) => ({ valeur: x, texte: t(`rangs.${x}`) }))} actuelle={v.rangs} aide={t(`rangs.${v.rangs}Aide`)} occupe={occupe} onChange={(rangs) => onChange({ rangs })} />
      )}
      <ReglagesDesDonjons valeurs={valeurs} occupe={occupe} onChange={onChange} />
    </>
  );
}
