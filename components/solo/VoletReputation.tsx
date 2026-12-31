"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import CarteAGestes from "@/components/solo/CarteAGestes";
import TonLogis from "@/components/solo/TonLogis";
import type { LigneDeBruit } from "@/src/i18n/bruitsFr";
import type { LigneDeLangue } from "@/src/i18n/languesFr";
import type { LigneDeCoutume } from "@/src/i18n/coutumesFr";
import OngletGuilde from "@/components/solo/OngletGuilde";
import Tabs, { TabPanel } from "@/components/shared/Tabs";
import type { VueDeLaGuilde } from "@/src/i18n/guildeFr";
import type { LigneDeBien } from "@/src/i18n/biensFr";
import type { LigneDEmploi } from "@/src/i18n/emploiFr";
import type { LigneDeDelegation } from "@/src/i18n/delegationFr";
import type { LigneDeGouvernement } from "@/src/i18n/gouvernementFr";
import type { LigneDeCredit } from "@/src/i18n/creditFr";
import type { LigneDeDevoir } from "@/src/i18n/devoirsFr";
import type { LigneDuSavoir } from "@/src/i18n/etudesFr";
import type { LigneDeMetier } from "@/src/i18n/metierFr";
import type { VueDuLogis } from "@/src/i18n/logementFr";
import type { LigneDeMaison } from "@/src/i18n/maisonFr";
import type { LigneDeMilieu } from "@/src/i18n/milieuxFr";

/**
 * Redéclaré ici : `TaReputation` (src/server/services/reputation.ts) est
 * 'server-only' et ne peut pas être importé dans un composant client.
 */
type Bande = "inconnu" | "on_en_parle" | "connu" | "celebre" | "legendaire";
type TaReputation = {
  villes: { cityId: string; nom: string; bande: Bande; rumeurs: { deedId: string; version: string }[]; surnom?: string }[];
  /** V4-331 : vide dans un monde où la parenté est restée simple. */
  maison: LigneDeMaison[];
  /** V4-351 : absent hors d'une ville, ou là où les prix sont restés ceux des règles. */
  logis: VueDuLogis | null;
  /** V4-339 : vide tant qu'il n'a rencontré aucun milieu de l'ombre. */
  milieux: LigneDeMilieu[];
  /** V4-342 : ce que le pouvoir lui demande, et ce qu'il a promis ; vide dans un monde simple. */
  devoirs: LigneDeDevoir[];
  travail: LigneDeMetier[];
  savoir: LigneDuSavoir[];
  /** V4-348 : vide là où la parole est restée simple. */
  bruits: LigneDeBruit[];
  langues: LigneDeLangue[];
  /** V4-355 : `null` dans un monde sans guilde : le volet reste d'un seul tenant. */
  guilde: VueDeLaGuilde | null;
  biens: LigneDeBien[];
  gens: LigneDEmploi[];
  confies: LigneDeDelegation[];
  gouverne: LigneDeGouvernement[];
  credit: LigneDeCredit[];
  tenue: LigneDeCoutume[];
};

type Etat = { statut: "chargement" } | { statut: "erreur" } | { statut: "pret"; donnees: TaReputation };

/**
 * V3.2-169 — Le volet « Ta réputation » du solo : par ville, la renommée en
 * mots puis les rumeurs que le personnage a entendues, telles qu'on les lui a
 * racontées (déformations comprises). Jamais de chiffre ni de véracité : le
 * serveur ne les envoie pas (règle 5).
 *
 * Lu une fois, à l'ouverture du volet (un geste, docs/CABLAGE.md C1) ; aucun sondage.
 */
export default function VoletReputation({ campaignId }: { campaignId: string }) {
  const t = useTranslations("solo.reputation");
  const tMaison = useTranslations("solo.maison");
  const tMilieux = useTranslations("solo.milieux");
  const tDevoirs = useTranslations("solo.devoirs");
  const tTenue = useTranslations("solo.tenue");
  const tBiens = useTranslations("solo.biens");
  const tConfies = useTranslations("solo.confies");
  const tGouverne = useTranslations("solo.gouverne");
  const tGens = useTranslations("solo.gens");
  const tCredit = useTranslations("solo.credit");
  const tMetier = useTranslations("solo.metier");
  const tSavoir = useTranslations("solo.savoir");
  const tGuilde = useTranslations("solo.guilde");
  const tBruits = useTranslations("solo.bruits");
  const tLangues = useTranslations("solo.langues");
  const [onglet, setOnglet] = useState<"parle" | "guilde">("parle");
  const [etat, setEtat] = useState<Etat>({ statut: "chargement" });

  useEffect(() => {
    let annule = false;
    fetch(`/api/campaigns/${campaignId}/solo/reputation`)
      .then(async (res) => {
        if (!res.ok) throw new Error(`Réponse ${res.status}`);
        const donnees = (await res.json()) as TaReputation;
        if (!annule) setEtat({ statut: "pret", donnees });
      })
      .catch((erreur: unknown) => {
        console.error("Volet Réputation illisible", erreur);
        if (!annule) setEtat({ statut: "erreur" });
      });
    return () => {
      annule = true;
    };
  }, [campaignId]);

  if (etat.statut === "chargement") return <p className="text-sm text-ink-muted">{t("chargement")}</p>;
  if (etat.statut === "erreur") return <p className="text-sm text-ink-muted">{t("erreur")}</p>;
  const { villes, tenue, biens, gens, confies, gouverne, credit, devoirs, travail, maison, logis, milieux, guilde, savoir, bruits, langues } = etat.donnees;
  const rien = villes.length === 0 && tenue.length === 0 && biens.length === 0 && gens.length === 0 && confies.length === 0 && gouverne.length === 0 && credit.length === 0 && devoirs.length === 0 && travail.length === 0 && savoir.length === 0 && maison.length === 0 && !logis && milieux.length === 0 && bruits.length === 0 && langues.length === 0;
  const parle = rien ? (
    <p className="text-sm text-ink-muted">{t("vide")}</p>
  ) : (
    <div className="flex flex-col gap-4">
      <CarteAGestes titre={tTenue("titre")} lignes={tenue} geste={(c) => tTenue(`gestes.${c}`)} />
      <CarteAGestes titre={tDevoirs("titre")} lignes={devoirs} geste={(c) => tDevoirs(`gestes.${c}`)} />
      <CarteAGestes titre={tMetier("titre")} lignes={travail} geste={(c) => tMetier(`gestes.${c}`)} />
      <CarteAGestes titre={tSavoir("titre")} lignes={savoir} geste={(c) => tSavoir(`gestes.${c}`)} />
      <CarteAGestes titre={tLangues("titre")} lignes={langues} geste={(c) => tLangues(`gestes.${c}`)} />
      <CarteAGestes titre={tBiens("titre")} lignes={biens} geste={(c) => tBiens(`gestes.${c}`)} />
      <CarteAGestes titre={tGens("titre")} lignes={gens} geste={(c) => tGens(`gestes.${c}`)} />
      <CarteAGestes titre={tConfies("titre")} lignes={confies} geste={(c) => tConfies(`gestes.${c}`)} />
      <CarteAGestes titre={tGouverne("titre")} lignes={gouverne} geste={(c) => tGouverne(`gestes.${c}`)} />
      <CarteAGestes titre={tCredit("titre")} lignes={credit} geste={(c) => tCredit(`gestes.${c}`)} />
      <CarteAGestes titre={tMaison("titre")} lignes={maison} geste={(c) => tMaison(`gestes.${c}`)} />
      {logis && <TonLogis logis={logis} />}
      <CarteAGestes titre={tMilieux("titre")} lignes={milieux} geste={(c) => tMilieux(`gestes.${c}`)} />
      <CarteAGestes titre={tBruits("titre")} lignes={bruits} geste={(c) => tBruits(`gestes.${c}`)} />
      {villes.length === 0 && <p className="text-sm text-ink-muted">{t("vide")}</p>}
      {villes.map((v) => (
        <section key={v.cityId} className="flex flex-col gap-2 rounded-xl border border-edge bg-panel p-3" aria-label={t("rumeursAria", { ville: v.nom })}>
          <h3 className="text-sm font-semibold text-ink">{v.nom}</h3>
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{t(`bande.${v.bande}`)}</p>
          {/* V3.2-170 : le surnom que la ville lui donne, une fois entendu. */}
          {v.surnom && <p className="text-sm italic text-ink">{t("surnom", { surnom: v.surnom })}</p>}
          {v.rumeurs.length > 0 && (
            <ul className="flex flex-col gap-1.5 text-sm text-ink-soft">
              {v.rumeurs.map((r) => (
                <li key={r.deedId}>«&nbsp;{r.version}&nbsp;»</li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
  if (!guilde) return parle;

  return (
    <div className="flex flex-col gap-3">
      <Tabs
        idPrefix="volet-reputation"
        aria-label={tGuilde("onglets.aria")}
        value={onglet}
        onChange={setOnglet}
        items={[
          { value: "parle", label: tGuilde("onglets.parle") },
          { value: "guilde", label: tGuilde("onglets.guilde") },
        ]}
      />
      <TabPanel idPrefix="volet-reputation" value={onglet}>
        {onglet === "parle" ? parle : <OngletGuilde guilde={guilde} />}
      </TabPanel>
    </div>
  );
}
