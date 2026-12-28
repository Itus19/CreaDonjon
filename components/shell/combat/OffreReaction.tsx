"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { deDeLOrdre, estUnOrdreDeDeplacement } from "@/src/core/rules/ordreALAllie";
import { regleQuiAttire, regleQuiVenge, regleQuiRattrape } from "@/src/core/rules/reactionsAuxEvenements";
import SaisieDeLaTable from "@/components/shell/SaisieDeLaTable";
import type { DeSaisiUi } from "@/lib/ui/deDeLaTable";
import { ErreurDeReponse, estUnRefusDejaRepondu } from "@/lib/ui/demandesDeReponse";
import { candidatsDuSoin, placesDeDanse, repondreReactionTable, type ChoixDeDanse, type ChoixDuSoin, type PlacesDeDanse } from "@/lib/ui/reactionTableApi";
import { regleQuiSoigne } from "@/src/core/rules/soinDeFin";
import CarteDeDanse from "@/components/shell/combat/CarteDeDanse";

/**
 * V4-109 (esquisse A, choix de l'auteur) — une réaction à un événement offerte
 * à la table (Représailles : un monstre vient de toucher le personnage au
 * contact), sous la ligne de qui peut réagir : dans le suivi d'initiative du
 * MJ (`vue="mj"`), dans l'écran de combat de la joueuse (`vue="joueuse"`).
 * Deux boutons : « Frapper … » (le serveur lance l'attaque et ses dégâts,
 * règle 8) ou « Pas cette fois ». L'offre ne vaut que le tour du coup ; la
 * réponse la retire, et l'écran se relit par son canal habituel.
 */
export default function OffreReaction({
  campaignId,
  combatId,
  reactorId,
  sourceId,
  regle,
  reacteur,
  source,
  vue,
  onRepondu,
  onDejaRepondu,
  deDeLaTable = false,
}: {
  campaignId: string;
  combatId: string;
  reactorId: string;
  sourceId: string;
  regle: string;
  reacteur: string;
  source: string;
  vue: "mj" | "joueuse";
  onRepondu?: () => void;
  /** V4-162 : la première réponse a gagné, l'autre côté a déjà répondu (409). La fenêtre qui porte l'offre affiche le refus et se ferme. */
  onDejaRepondu?: () => void;
  /** V4-162 : ajoute « Dé de la table » (un d20 saisi seul ; le serveur lance les dés de l'arme). */
  deDeLaTable?: boolean;
}) {
  const t = useTranslations("reactionTable");
  // V4-109 : Contresort d'un monstre sur le sort suspendu d'un personnage (MJ seul), ou Représailles.
  const contresort = regle === "counterspell";
  // V4-197 (Instruction, Manœuvre tactique) : un ordre reçu d'un allié (frapper avec le dé de l'ordre, ou se replacer).
  const facesDeLOrdre = deDeLOrdre(regle);
  const ordreDeDeplacement = estUnOrdreDeDeplacement(regle);
  // V4-197 (Revitalisation) : rattraper une créature de son camp tombée à 0 PV (sa Réaction et une ressource).
  const rattrapage = regleQuiRattrape(regle) !== null;
  // V4-197 (Branches de l'arbre) : attirer la créature qui commence son tour (sa sauvegarde, lancée par le serveur).
  const attirance = regleQuiAttire(regle) !== null;
  // V4-197 (Vengeance aveuglante) : relever la créature qui va faire son jet contre la mort, puis l'éclat autour d'elle.
  const vengeance = regleQuiVenge(regle) !== null;
  // V4-197 (Illusion guérisseuse, esquisse A) : un effet du personnage prend fin et soigne la créature qu'il choisit.
  const soinDeFin = regleQuiSoigne(regle) !== null;
  const [soin, setSoin] = useState<ChoixDuSoin | null>(null);
  const [soignee, setSoignee] = useState<string>(sourceId);
  useEffect(() => {
    if (!soinDeFin) return;
    let vivant = true;
    candidatsDuSoin(campaignId, combatId, { reactorId, sourceId, regle })
      .then((c) => {
        if (vivant) setSoin(c);
      })
      .catch((e: unknown) => console.error("Choix du soin illisibles", e));
    return () => {
      vivant = false;
    };
  }, [campaignId, combatId, reactorId, sourceId, regle, soinDeFin]);
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  // V4-197 (Déplacement exaltant, esquisse B) : une offre qui est une danse porte ses places (une lecture à l'ouverture).
  const [danse, setDanse] = useState<PlacesDeDanse | null>(null);
  useEffect(() => {
    if (contresort || rattrapage || attirance || vengeance || soinDeFin) return;
    let vivant = true;
    placesDeDanse(campaignId, combatId, { reactorId, sourceId, regle })
      .then((p) => {
        if (vivant) setDanse(p);
      })
      .catch((e: unknown) => console.error("Places de la danse illisibles", e));
    return () => {
      vivant = false;
    };
  }, [campaignId, combatId, reactorId, sourceId, regle, contresort, rattrapage, attirance, vengeance, soinDeFin]);

  // V4-197 (Frappes agiles, esquisse A) : aux vrais dés, la danse qui frappe attend le d20 de la table.
  const [danseEnAttente, setDanseEnAttente] = useState<ChoixDeDanse | null>(null);

  async function repondre(reagir: boolean, tableDice?: readonly DeSaisiUi[], choixDeDanse?: ChoixDeDanse) {
    setBusy(true);
    setErreur(null);
    try {
      await repondreReactionTable(campaignId, combatId, { reactorId, sourceId, regle, reagir, ...(tableDice ? { tableDice } : {}), ...(choixDeDanse ? { danse: choixDeDanse } : {}), ...(soinDeFin ? { soigne: soignee } : {}) }, t("erreur"));
      onRepondu?.();
    } catch (e) {
      if (e instanceof ErreurDeReponse && estUnRefusDejaRepondu(e.statut) && onDejaRepondu) {
        onDejaRepondu();
        return;
      }
      console.error("Réponse à la réaction en échec", e);
      setErreur(e instanceof Error ? e.message : t("erreur"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div role="group" aria-label={t("aria", { source })} className="flex flex-col gap-1.5 rounded-r-lg border-l-2 border-accent bg-panel-raised/60 px-2.5 py-2" data-testid="offre-reaction">
      {danse ? (
        <CarteDeDanse
          ordre={ordreDeDeplacement}
          source={source}
          places={danse}
          busy={busy}
          onDanser={(choix) => (deDeLaTable && choix.frapper ? setDanseEnAttente(choix) : void repondre(true, undefined, choix))}
          onLaisser={() => void repondre(false, undefined, { barde: "rester", allie: null })}
        />
      ) : vue === "joueuse" && contresort ? (
        // V4-127 : le sort d'un monstre attend ; la joueuse contre elle-même (sa réaction et un emplacement).
        <>
          <p className="text-sm font-semibold text-accent">{t("questionJoueuseContresort", { source })}</p>
          <p className="text-xs text-ink-muted">{t("detailJoueuseContresort")}</p>
        </>
      ) : soinDeFin ? (
        <>
          <p className="text-sm font-semibold text-accent">{vue === "mj" ? t("soinMj", { reacteur, pv: soin?.montant ?? 0 }) : t("soin", { pv: soin?.montant ?? 0 })}</p>
          <div className="flex flex-wrap gap-1.5" role="radiogroup">
            {(soin?.candidats ?? [{ id: sourceId, label: source }]).map((c) => (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={soignee === c.id}
                onClick={() => setSoignee(c.id)}
                disabled={busy}
                className={`min-h-9 rounded-full border px-3 text-xs transition-colors ${soignee === c.id ? "border-accent bg-accent/10 text-accent" : "border-edge text-ink hover:bg-panel-raised"}`}
              >
                {c.label}
              </button>
            ))}
          </div>
          <p className="text-xs text-ink-muted">{t("soinDetail")}</p>
          <button
            type="button"
            onClick={() => void repondre(true)}
            disabled={busy}
            className="min-h-11 rounded-lg bg-accent px-3 py-1 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50"
          >
            {t("soinBouton", { cible: soin?.candidats.find((c) => c.id === soignee)?.label ?? source })}
          </button>
        </>
      ) : attirance ? (
        <>
          <p className="text-sm font-semibold text-accent">{vue === "mj" ? t("attirerMj", { source, reacteur }) : t("attirer", { source })}</p>
          <p className="text-xs text-ink-muted">{t("attirerDetail")}</p>
        </>
      ) : vengeance ? (
        <>
          <p className="text-sm font-semibold text-accent">{vue === "mj" ? t("vengerMj", { source, reacteur }) : t("venger", { source })}</p>
          <p className="text-xs text-ink-muted">{t("vengerDetail")}</p>
        </>
      ) : rattrapage ? (
        <>
          <p className="text-sm font-semibold text-accent">{vue === "mj" ? t("rattraperMj", { source, reacteur }) : t("rattraper", { source })}</p>
          <p className="text-xs text-ink-muted">{t("rattraperDetail")}</p>
        </>
      ) : facesDeLOrdre !== null || ordreDeDeplacement ? (
        <>
          <p className="text-sm font-semibold text-accent">
            {vue === "mj"
              ? t(ordreDeDeplacement ? "ordreSeReplacerMj" : "ordreFrapperMj", { source, reacteur, faces: facesDeLOrdre ?? 0 })
              : t(ordreDeDeplacement ? "ordreSeReplacer" : "ordreFrapper", { source, faces: facesDeLOrdre ?? 0 })}
          </p>
          <p className="text-xs text-ink-muted">{t("ordreDetail")}</p>
        </>
      ) : vue === "mj" ? (
        <p className="text-sm text-ink">{t(contresort ? "questionContresort" : "questionMj", { source, reacteur })}</p>
      ) : (
        <>
          <p className="text-sm font-semibold text-accent">{t("questionJoueuse", { source })}</p>
          <p className="text-xs text-ink-muted">{t("detailJoueuse")}</p>
        </>
      )}
      {!danse && !soinDeFin && (
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => void repondre(true)}
          disabled={busy}
          className="min-h-11 rounded-lg bg-accent px-3 py-1 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50"
        >
          {contresort ? t("contrer") : attirance ? t("attirerBouton", { source }) : rattrapage || vengeance ? t("relever", { source }) : ordreDeDeplacement ? t("seReplacer") : t("frapper", { source })}
        </button>
        <button
          type="button"
          onClick={() => void repondre(false)}
          disabled={busy}
          className="min-h-11 rounded-lg border border-edge px-3 py-1 text-sm text-ink transition-colors hover:bg-panel-raised disabled:opacity-50"
        >
          {t("laisser")}
        </button>
      </div>
      )}
      {danse && danseEnAttente && <SaisieDeLaTable saisie={{ faces: 20, nombre: 1, d20: true }} avantage="normal" desactive={busy} onValider={(des) => void repondre(true, des, danseEnAttente)} />}
      {deDeLaTable && !contresort && !rattrapage && !attirance && !vengeance && !soinDeFin && !danse && <SaisieDeLaTable saisie={{ faces: 20, nombre: 1, d20: true }} avantage="normal" desactive={busy} onValider={(des) => void repondre(true, des)} />}
      {erreur && (
        <p role="alert" className="text-xs text-danger">
          {erreur}
        </p>
      )}
    </div>
  );
}
