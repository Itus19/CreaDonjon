"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { armeDePacte, type DemandeArmeDePacte } from "@/lib/ui/activationApi";
import { ErreurLancer } from "@/lib/ui/outilDes";
import { ARMES_DE_PACTE_INVOCABLES } from "@/src/core/rules/pacteDeLaLame";
import type { ActiveDurableEffect } from "@/src/core/rules/durableEffects";

const CARTE = "flex flex-col gap-2 rounded-md border border-edge/60 bg-panel-raised px-2.5 py-2.5";
const BOUTON_PRINCIPAL =
  "min-h-11 shrink-0 rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50";
const BOUTON_SECONDAIRE = "min-h-11 rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised disabled:opacity-50";
const SELECT = "min-h-11 rounded-md border border-edge bg-panel px-3 py-1 text-sm text-ink";

type TypeChoisi = "necrotic" | "psychic" | "radiant" | null;
const TYPES: readonly TypeChoisi[] = [null, "necrotic", "psychic", "radiant"];

/** Une arme tenue de la fiche : de quoi la nommer et savoir si on peut la lier (corps à corps). */
export interface ArmeTenue {
  id: string;
  nom: string;
  distance: boolean;
}

/** Le lien en cours : l'effet `pact-weapon[-type]` de la règle du Pacte de la lame, lié à une arme (`item:<id>`). */
function lienDePacte(effets: readonly ActiveDurableEffect[]): ActiveDurableEffect | null {
  return effets.find((e) => e.ruleKey === "pact-of-the-blade" && e.effectId.startsWith("pact-weapon")) ?? null;
}

/**
 * V4-137 (esquisse 1A) — la carte « Arme de pacte » de l'onglet Actions : invoquer
 * une arme de corps à corps ou lier une arme tenue, choisir le type de dégâts,
 * puis « Action Bonus » ; « Rompre » défait le lien. Rien n'est chargé : l'arme
 * et le lien viennent de ce que la fiche a déjà ; le serveur revérifie tout.
 */
export default function CarteArmeDePacte(p: {
  entityId: string;
  campaignId: string;
  armes: readonly ArmeTenue[];
  effets: readonly ActiveDurableEffect[];
  /** Après un geste réussi : la fiche se relit (comme les autres activations). */
  apres: () => void;
  busy: boolean;
}) {
  const t = useTranslations("fiche.activation");
  const tp = useTranslations("fiche.activation.pacte");
  const [mode, setMode] = useState<"invoquer" | "lier">("invoquer");
  const [cleInvoquee, setCleInvoquee] = useState("");
  const [arme, setArme] = useState("");
  const [type, setType] = useState<TypeChoisi>(null);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const invocables = [...ARMES_DE_PACTE_INVOCABLES].map((cle) => ({ cle, nom: tp(`armes.${cle}`) })).sort((a, b) => a.nom.localeCompare(b.nom));
  const liables = p.armes.filter((a) => !a.distance);
  const lien = lienDePacte(p.effets);
  const itemLie = lien?.item?.startsWith("item:") ? lien.item.slice(5) : null;
  const nomLie = (itemLie ? p.armes.find((a) => a.id === itemLie)?.nom : undefined) ?? tp("armeLiee");

  const choisie = mode === "invoquer" ? cleInvoquee : arme;
  const occupe = p.busy || envoi;

  async function envoyer(corps: DemandeArmeDePacte) {
    setEnvoi(true);
    setErreur(null);
    try {
      await armeDePacte(p.entityId, corps, t("erreur"));
      p.apres();
    } catch (e) {
      if (e instanceof ErreurLancer) setErreur(e.message);
      else {
        console.error("Arme de pacte non posée", e);
        setErreur(t("erreur"));
      }
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <div className={CARTE} data-testid="carte-arme-de-pacte">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="break-words text-sm font-semibold text-ink">{tp("titre")}</span>
          <span className="break-words text-xs text-ink-muted">{tp("action")}</span>
        </div>
        <button
          type="button"
          className={BOUTON_PRINCIPAL}
          disabled={occupe || choisie === ""}
          onClick={() =>
            void envoyer(
              mode === "invoquer"
                ? { geste: "invoquer", campaignId: p.campaignId, weaponKey: cleInvoquee, type }
                : { geste: "lier", campaignId: p.campaignId, itemId: arme, type },
            )
          }
        >
          {tp("action")}
        </button>
      </div>

      <div className="flex flex-wrap gap-1" role="group" aria-label={tp("mode")}>
        {(["invoquer", "lier"] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            onClick={() => setMode(m)}
            className={`min-h-11 rounded-full border px-3 py-1 text-xs ${mode === m ? "border-accent text-accent" : "border-edge text-ink-muted"}`}
          >
            {tp(m)}
          </button>
        ))}
      </div>

      {mode === "invoquer" ? (
        <select aria-label={tp("choisirArme")} value={cleInvoquee} onChange={(e) => setCleInvoquee(e.target.value)} className={SELECT}>
          <option value="">{tp("choisirArme")}</option>
          {invocables.map((a) => (
            <option key={a.cle} value={a.cle}>
              {a.nom}
            </option>
          ))}
        </select>
      ) : liables.length === 0 ? (
        <p className="text-xs text-ink-muted">{tp("aucuneArme")}</p>
      ) : (
        <select aria-label={tp("choisirArmeSac")} value={arme} onChange={(e) => setArme(e.target.value)} className={SELECT}>
          <option value="">{tp("choisirArmeSac")}</option>
          {liables.map((a) => (
            <option key={a.id} value={a.id}>
              {a.nom}
            </option>
          ))}
        </select>
      )}

      <div className="flex flex-wrap gap-1" role="group" aria-label={tp("typeDegats")}>
        {TYPES.map((ty) => (
          <button
            key={ty ?? "arme"}
            type="button"
            aria-pressed={type === ty}
            onClick={() => setType(ty)}
            className={`min-h-11 rounded-full border px-3 py-1 text-xs ${type === ty ? "border-accent text-accent" : "border-edge text-ink-muted"}`}
          >
            {ty === null ? tp("typeArme") : tp(ty)}
          </button>
        ))}
      </div>

      {lien && (
        <div className="flex flex-wrap items-center gap-2 border-t border-accent/40 pt-2">
          <span className="min-w-0 flex-1 break-words text-sm text-ink">{tp("liee", { arme: nomLie })}</span>
          <button type="button" className={BOUTON_SECONDAIRE} disabled={occupe} onClick={() => void envoyer({ geste: "rompre", campaignId: p.campaignId })}>
            {tp("rompre")}
          </button>
        </div>
      )}

      <p className="text-xs text-ink-muted">{tp("note")}</p>
      {erreur && <p className="text-xs text-danger">{erreur}</p>}
    </div>
  );
}
