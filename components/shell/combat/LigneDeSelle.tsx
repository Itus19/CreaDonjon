"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import RangeeDAction, { PASTILLE_DE_CHOIX } from "@/components/shell/initiative/RangeeDAction";
import { jouerGesteDeSelle, type GesteDeSelle } from "@/lib/ui/initiativeApi";
import type { SelleDuVolet } from "@/lib/ui/selleDuVolet";

/**
 * V4-188 (esquisse 1A) — la ligne du combat monté, sous les actions de base :
 * à pied, « Monter ▸ » déplie les montures possibles ; en selle,
 * « Descendre » et, la monture contrôlée, ses trois pastilles (Foncer, Se
 * désengager, Esquiver) ; le MJ bascule la monture Contrôlée / Libre. Le
 * serveur arbitre (distance, taille, mouvement, une fois par tour).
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
  const [retour, setRetour] = useState<{ texte: string; erreur: boolean } | null>(null);

  async function jouer(geste: GesteDeSelle, opts: { montureId?: string } = {}) {
    setOccupe(true);
    setRetour(null);
    try {
      const r = await jouerGesteDeSelle(campaignId, combatId, { participantId, geste, ...(opts.montureId ? { montureId: opts.montureId } : {}) }, t("erreur"));
      setRetour({ texte: r.fait, erreur: false });
      setOuvert(false);
      apresGeste?.();
    } catch (e) {
      console.error("Geste de selle en échec", e);
      setRetour({ texte: e instanceof Error ? e.message : t("erreur"), erreur: true });
    } finally {
      setOccupe(false);
    }
  }

  // Une monture ne montre sa ligne qu'au MJ (la bascule) ; à pied sans monture possible, rien.
  if (selle.kind === "monture" && !estMj) return null;
  if (selle.kind === "a_pied" && selle.montures.length === 0) return null;

  const bascule = (controlee: boolean) => (
    <span className="flex gap-1" role="group" aria-label={t("mode")}>
      {([true, false] as const).map((c) => (
        <button key={String(c)} type="button" disabled={occupe || controlee === c} aria-pressed={controlee === c} onClick={() => void jouer(c ? "controlee" : "libre")} className={`${PASTILLE_DE_CHOIX} ${controlee === c ? "border-accent bg-accent/10 text-accent" : ""}`}>
          {t(c ? "controlee" : "libre")}
        </button>
      ))}
    </span>
  );
  const ordres = selle.kind === "cavalier" && selle.controlee;
  const resultat = retour ? { faits: [retour.texte], erreur: retour.erreur } : null;

  if (selle.kind === "a_pied") {
    return (
      <RangeeDAction
        nom={t("monterNom")}
        detail={t("monterTexte")}
        detailEntier
        boutons={[{ libelle: <>{t("monter")} ▸</>, onClick: () => setOuvert((o) => !o), inactif: occupe, deplie: ouvert }]}
        titreDuChoix={t("quelleMonture")}
        resultat={resultat}
      >
        {ouvert && (
          <div className="flex flex-wrap gap-1.5">
            {selle.montures.map((m) => (
              <button key={m.id} type="button" disabled={occupe} onClick={() => void jouer("monter", { montureId: m.id })} className={PASTILLE_DE_CHOIX}>
                {m.label}
              </button>
            ))}
          </div>
        )}
      </RangeeDAction>
    );
  }
  return (
    <RangeeDAction
      nom={selle.kind === "cavalier" ? t("enSelle", { monture: selle.monture.label }) : t("porte", { cavalier: selle.cavalier.label })}
      detail={selle.controlee ? t("controleeTexte") : t("libreTexte")}
      detailEntier
      boutons={selle.kind === "cavalier" ? [{ libelle: t("descendre"), onClick: () => void jouer("descendre"), inactif: occupe }] : []}
      titreDuChoix={selle.kind === "cavalier" && ordres ? t("ordres", { monture: selle.monture.label }) : t("mode")}
      resultat={resultat}
    >
      {/* Les ordres et le mode restent en vue : aucun toucher de plus qu'avant (V4-188). */}
      {(ordres || estMj) && (
        <div className="flex flex-wrap gap-x-3 gap-y-1.5">
          {ordres && (
            <span className="flex flex-wrap gap-1">
              {(["dash", "disengage", "dodge"] as const).map((g) => (
                <button key={g} type="button" disabled={occupe} onClick={() => void jouer(g)} className={PASTILLE_DE_CHOIX}>
                  {t(`ordre.${g}`)}
                </button>
              ))}
            </span>
          )}
          {estMj && bascule(selle.controlee)}
        </div>
      )}
    </RangeeDAction>
  );
}
