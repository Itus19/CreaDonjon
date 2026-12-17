"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import ActionsMenu from "@/components/shared/ActionsMenu";
import { jouerGesteDeSelle, type GesteDeSelle } from "@/lib/ui/initiativeApi";
import type { SelleDuVolet } from "@/lib/ui/selleDuVolet";

/**
 * V4-188 (esquisse 1A) — la ligne du combat monté, sous les actions de base :
 * à pied, « Monter… » ouvre la liste des montures possibles ; en selle,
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
  classeBouton,
  apresGeste,
}: {
  campaignId: string;
  combatId: string;
  participantId: string;
  selle: SelleDuVolet;
  estMj: boolean;
  classeBouton: string;
  apresGeste?: () => void;
}) {
  const t = useTranslations("voletCombat.selle");
  const [occupe, setOccupe] = useState(false);
  const [retour, setRetour] = useState<{ texte: string; erreur: boolean } | null>(null);

  async function jouer(geste: GesteDeSelle, opts: { qui?: string; montureId?: string } = {}) {
    setOccupe(true);
    setRetour(null);
    try {
      const r = await jouerGesteDeSelle(campaignId, combatId, { participantId: opts.qui ?? participantId, geste, ...(opts.montureId ? { montureId: opts.montureId } : {}) }, t("erreur"));
      setRetour({ texte: r.fait, erreur: false });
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

  const pastille = (actif: boolean) =>
    `shrink-0 rounded-full border px-3 py-1 text-xs transition-colors disabled:opacity-50 ${actif ? "border-accent bg-accent/10 text-accent" : "border-edge text-ink hover:border-accent hover:text-accent"}`;
  const bascule = (controlee: boolean, qui: string) =>
    estMj ? (
      <span className="flex gap-1" role="group" aria-label={t("mode")}>
        <button type="button" disabled={occupe || controlee} aria-pressed={controlee} onClick={() => void jouer("controlee", { qui })} className={pastille(controlee)}>
          {t("controlee")}
        </button>
        <button type="button" disabled={occupe || !controlee} aria-pressed={!controlee} onClick={() => void jouer("libre", { qui })} className={pastille(!controlee)}>
          {t("libre")}
        </button>
      </span>
    ) : null;

  return (
    <li className="flex flex-col gap-1 border-b border-edge/40 pb-2 last:border-b-0" data-testid="ligne-de-selle">
      <div className="flex flex-wrap items-start gap-2">
        <span className="flex min-w-36 flex-1 flex-col gap-0.5">
          <b className="text-sm text-ink">
            {selle.kind === "a_pied" ? t("monterNom") : selle.kind === "cavalier" ? t("enSelle", { monture: selle.monture.label }) : t("porte", { cavalier: selle.cavalier.label })}
          </b>
          <span className="text-xs leading-relaxed text-ink-muted">
            {selle.kind === "a_pied" ? t("monterTexte") : selle.controlee ? t("controleeTexte") : t("libreTexte")}
          </span>
        </span>
        {selle.kind === "a_pied" && (
          <ActionsMenu
            label={t("monter")}
            aria-label={t("monterNom")}
            triggerClassName={classeBouton}
            items={selle.montures.map((m) => ({ label: t("monterSur", { monture: m.label }), onSelect: () => void jouer("monter", { montureId: m.id }) }))}
          />
        )}
        {selle.kind === "cavalier" && (
          <button type="button" disabled={occupe} onClick={() => void jouer("descendre")} className={classeBouton}>
            {t("descendre")}
          </button>
        )}
      </div>
      {selle.kind === "cavalier" && selle.controlee && (
        <span className="flex flex-wrap gap-1" role="group" aria-label={t("ordres", { monture: selle.monture.label })}>
          {(["dash", "disengage", "dodge"] as const).map((g) => (
            <button key={g} type="button" disabled={occupe} onClick={() => void jouer(g)} className={pastille(false)}>
              {t(`ordre.${g}`)}
            </button>
          ))}
        </span>
      )}
      {selle.kind === "cavalier" && bascule(selle.controlee, participantId)}
      {selle.kind === "monture" && bascule(selle.controlee, participantId)}
      {retour && (
        <p role={retour.erreur ? "alert" : "status"} className={`text-xs ${retour.erreur ? "text-danger" : "text-ink-muted"}`}>
          {retour.texte}
        </p>
      )}
    </li>
  );
}
