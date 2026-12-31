"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { useDiceRoll } from "@/components/shell/DiceRollPanel";
import { envoyerMonInitiative, ErreurInitiative, lireMesOptionsDInitiative, type OptionDInitiativeVue } from "@/lib/ui/combatJoueur";
import { demandeDInitiative } from "@/lib/ui/demande";
import type { JetAffiche } from "@/lib/ui/outilDes";
import { pileDeLaPage, type DemandeDeTable } from "@/lib/ui/pileDeLaTable";
import { corpsDInitiative } from "@/lib/ui/reponsesDeDemande";
import { useDeposer } from "./useDeposer";

const ZoneResultatDuJet = dynamic(() => import("@/components/shell/OutilDes").then((m) => m.ZoneResultatDuJet));

/** Le jet affiché : la valeur vient du SERVEUR ; le dé n'est montré que si la joueuse l'a lu elle-même sur un vrai d20. */
function jetDepuisInitiative(total: number, natural: number | null, libelle: string): JetAffiche {
  return {
    id: crypto.randomUUID(),
    who: "",
    what: libelle,
    chips: [],
    total,
    dc: null,
    dcPrivate: false,
    verdict: null,
    naturalD20: natural,
    secret: false,
    groups: natural === null ? [] : [{ faces: 20, rolls: [natural] }],
    pair: null,
    createdAt: new Date().toISOString(),
  };
}

const AUCUNE: DemandeDeTable[] = [];

/**
 * V3.1-38, sur la carte commune depuis V4-203 — « le combat commence » : la joueuse lance son initiative (le
 * SERVEUR tire le d20, règle 8) ou donne son vrai dé. Montée tant que l'initiative manque ET tant que son résultat
 * se lit : `onValidation` puis `onTermine` bornent ce second temps chez le parent.
 */
export default function DemandeDInitiative({
  campaignId,
  combatId,
  attendue,
  onValidation,
  onTermine,
  onEnvoyee,
}: {
  campaignId: string;
  combatId: string;
  /** L'initiative manque encore ; `false` pendant qu'on lit le résultat. */
  attendue: boolean;
  onValidation: () => void;
  onTermine: () => void;
  /** L'initiative est écrite : le parent relit la vue sans attendre le signal. */
  onEnvoyee: () => void;
}) {
  const t = useTranslations("demande");
  // V4-197 (Embuscade) : les cases avant le jet, décochées ; lues une fois à l'ouverture.
  const [options, setOptions] = useState<OptionDInitiativeVue[]>([]);
  useEffect(() => {
    let vivant = true;
    lireMesOptionsDInitiative(campaignId, combatId)
      .then((o) => {
        if (vivant) setOptions(o);
      })
      .catch((e: unknown) => console.error("Options d'initiative non lues", e));
    return () => {
      vivant = false;
    };
  }, [campaignId, combatId]);

  // V3.1-144 : le résultat se lit déjà ici ; le même jet reçu en direct n'ouvre pas l'outil de dés par-dessus la fiche.
  const { retenirJetsEnDirect } = useDiceRoll();
  useEffect(() => retenirJetsEnDirect(), [retenirJetsEnDirect]);

  const demandes = useMemo<DemandeDeTable[]>(
    () =>
      attendue
        ? [
            {
              vue: demandeDInitiative({ combatId, qui: null, options }, t),
              dejaRepondu: t("dejaRepondu.mj"),
              envoyer: async (r) => {
                const ecrite = await envoyerMonInitiative(campaignId, combatId, corpsDInitiative(r)).catch((e: unknown) => {
                  console.error("Initiative non envoyée", e);
                  throw new ErreurInitiative(t("erreurs.initiative"));
                });
                const jet = jetDepuisInitiative(ecrite.initiative, ecrite.natural, t("genres.initiative"));
                onValidation();
                onEnvoyee();
                return { titre: t("suites.initiative", { total: ecrite.initiative }), contenu: <ZoneResultatDuJet jet={jet} enCours={false} />, onFermee: onTermine };
              },
            },
          ]
        : AUCUNE,
    [attendue, campaignId, combatId, options, onValidation, onEnvoyee, onTermine, t]
  );
  useDeposer(pileDeLaPage, "initiative", demandes);
  return null;
}
