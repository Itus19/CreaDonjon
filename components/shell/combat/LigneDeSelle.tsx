"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import RangeeDAction, { PastilleDeChoix, type BoutonDeRangee, type ResultatDeRangee } from "@/components/shell/initiative/RangeeDAction";
import { jouerGesteDeSelle, type GesteDeSelle } from "@/lib/ui/initiativeApi";
import type { SelleDuVolet } from "@/lib/ui/selleDuVolet";

/**
 * V4-188 (esquisse 1A), sur la rangée commune depuis V4-206 — le combat monté, sous les actions de base : à pied,
 * « Monter ▸ » propose les montures possibles ; en selle, « Descendre » et, la monture contrôlée, ses trois ordres
 * (Foncer, Se désengager, Esquiver), toujours en vue ; le MJ bascule la monture Contrôlée / Libre. Le serveur
 * arbitre (distance, taille, mouvement, une fois par tour).
 */
export default function LigneDeSelle({
  campaignId,
  combatId,
  participantId,
  selle,
  estMj,
  apresGeste,
}: {
  campaignId: string;
  combatId: string;
  participantId: string;
  selle: SelleDuVolet;
  estMj: boolean;
  apresGeste?: () => void;
}) {
  const t = useTranslations("voletCombat.selle");
  const [occupe, setOccupe] = useState(false);
  const [ouvert, setOuvert] = useState(false);
  const [resultat, setResultat] = useState<ResultatDeRangee | null>(null);

  async function jouer(geste: GesteDeSelle, montureId?: string) {
    setOccupe(true);
    setResultat(null);
    try {
      const r = await jouerGesteDeSelle(campaignId, combatId, { participantId, geste, ...(montureId ? { montureId } : {}) }, t("erreur"));
      setResultat({ faits: [r.fait], erreur: false });
      setOuvert(false);
      apresGeste?.();
    } catch (e) {
      console.error("Geste de selle en échec", e);
      setResultat({ faits: [e instanceof Error ? e.message : t("erreur")], erreur: true });
    } finally {
      setOccupe(false);
    }
  }

  // Une monture ne montre sa ligne qu'au MJ (la bascule) ; à pied sans monture possible, rien.
  if (selle.kind === "monture" && !estMj) return null;
  if (selle.kind === "a_pied" && selle.montures.length === 0) return null;

  const bouton = (geste: GesteDeSelle, libelle: string, plus: { montureId?: string; actif?: boolean } = {}) => (
    <PastilleDeChoix key={plus.montureId ?? geste} actif={plus.actif} inactif={occupe} onClick={() => !plus.actif && void jouer(geste, plus.montureId)}>
      {libelle}
    </PastilleDeChoix>
  );

  let nom: string;
  let texte: string;
  let titre = t("mode");
  let choix: ReactNode = null;
  const boutons: BoutonDeRangee[] = [];
  if (selle.kind === "a_pied") {
    nom = t("monterNom");
    texte = t("monterTexte");
    titre = t("quelleMonture");
    boutons.push({ libelle: <>{t("monter")} ▸</>, onClick: () => setOuvert((o) => !o), inactif: occupe, deplie: ouvert });
    if (ouvert) choix = <div className="flex flex-wrap gap-1.5">{selle.montures.map((m) => bouton("monter", m.label, { montureId: m.id }))}</div>;
  } else {
    const { controlee } = selle;
    nom = selle.kind === "cavalier" ? t("enSelle", { monture: selle.monture.label }) : t("porte", { cavalier: selle.cavalier.label });
    texte = t(controlee ? "controleeTexte" : "libreTexte");
    const ordres = selle.kind === "cavalier" && controlee;
    if (selle.kind === "cavalier") {
      boutons.push({ libelle: t("descendre"), onClick: () => void jouer("descendre"), inactif: occupe });
      if (ordres) titre = t("ordres", { monture: selle.monture.label });
    }
    if (ordres || estMj)
      choix = (
        <>
          {ordres && <div className="flex flex-wrap gap-1.5">{(["dash", "disengage", "dodge"] as const).map((g) => bouton(g, t(`ordre.${g}`)))}</div>}
          {estMj && (
            <div role="group" aria-label={t("mode")} className="flex flex-wrap gap-1.5">
              {bouton("controlee", t("controlee"), { actif: controlee })}
              {bouton("libre", t("libre"), { actif: !controlee })}
            </div>
          )}
        </>
      );
  }

  return (
    <RangeeDAction nom={nom} texte={texte} boutons={boutons} titreDuChoix={titre} resultat={resultat}>
      {choix}
    </RangeeDAction>
  );
}
