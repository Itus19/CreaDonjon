"use client";

import PastilleObjetInconnu, { type GesteDIdentification } from "@/components/blocks/PastilleObjetInconnu";
import { estNonIdentifie, potionInconnueVue } from "@/src/core/rules/identification";

import type { InventoryBlockData, InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { lbToKg, type EncumbranceResult } from "@/src/core/rules/encumbrance";
import { itemLabel, itemRef } from "@/components/blocks/inventoryItem";
import { refIdentity, useReferenceChips, type ResolvedChipView } from "@/components/blocks/useReferenceChips";
import { ChampChoixRecu, PuceChoixRecu } from "@/components/blocks/ChoixRecu";
import { ligneAvecLeRecu, recuDeLaLigne } from "@/lib/blocks/objetRecu";
import type { BlockReference } from "@/src/core/schemas/blocks/reference";
import type { ItemReceives } from "@/src/core/schemas/rule-blocks/blocks";
import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { CurrencySystem } from "@/src/core/rules/currency";
import { piecesAffichees } from "@/lib/ui/monnaie";
import Checkbox from "@/components/shared/Checkbox";
import { JaugeCirculaire } from "./FicheJouableEnTete";
import { flasqueDHuile, lumiereDeLObjet, peutAllumer, type LumiereDObjet } from "@/src/core/rules/lumieres";

/** V4-187 (esquisse A) : les lumières allumées du sac, par ligne, et le geste qui les change. */
export interface LumieresDuSac {
  allumees: Readonly<Record<string, { minutes: number | null; capuchonBaisse: boolean }>>;
  /** Rend le message d'un refus, ou `null`. */
  onGeste: (ligneId: string, geste: "allumer" | "eteindre" | "capuchon") => Promise<string | null>;
  occupe?: boolean;
}

/** La clé de règle d'une ligne du sac, pour savoir si elle s'allume. */
function cleDeRegle(item: InventoryItem): string | null {
  const ref = itemRef(item);
  return ref?.kind === "rule" ? ref.key : null;
}

/** V4-187 (esquisse A) : la pastille de flamme d'une lumière du sac. */
function PastilleDeFlamme({ lumiere, allumee, manque, occupe, onGeste }: { lumiere: LumiereDObjet; allumee: { minutes: number | null; capuchonBaisse: boolean } | undefined; /** Ce qui manque pour l'allumer (boîte d'allume-feu, huile) ; `null` : rien. */ manque: string | null; occupe: boolean; onGeste: (geste: "allumer" | "eteindre" | "capuchon") => void }) {
  if (!allumee) {
    return (
      <button
        type="button"
        disabled={manque !== null || occupe}
        title={manque ?? (lumiere.huile ? "Allumer (action Bonus en combat, une flasque d'huile)" : "Allumer (action Bonus en combat)")}
        onClick={() => onGeste("allumer")}
        className="rounded-full border border-accent/60 px-2 py-0.5 text-xs text-accent disabled:cursor-not-allowed disabled:opacity-40"
      >
        Allumer
      </button>
    );
  }
  return (
    <span className="flex items-center gap-1">
      {lumiere.capuchon && (
        <button type="button" disabled={occupe} onClick={() => onGeste("capuchon")} className="rounded-full border border-edge px-2 py-0.5 text-xs text-ink-soft disabled:opacity-40" title="Action Bonus en combat">
          {allumee.capuchonBaisse ? "Relever le capuchon" : "Baisser le capuchon"}
        </button>
      )}
      <button
        type="button"
        disabled={occupe}
        title="Éteindre"
        onClick={() => onGeste("eteindre")}
        className="rounded-full border border-accent bg-accent/15 px-2 py-0.5 text-xs font-semibold text-accent disabled:opacity-40"
      >
        Allumée{allumee.minutes !== null ? ` · ${allumee.minutes} min` : ""} <span aria-hidden="true">✕</span>
      </button>
    </span>
  );
}

/**
 * V3-D5 — L'onglet Sac de la fiche jouable étroite.
 *
 * Aucun composant existant à réutiliser ici : contrairement à Actions et
 * Magie, le ticket ne demande pas `InventoryPanel` tel quel (718 lignes
 * d'édition complète — ajout d'objets, conteneurs, dépense de monnaie —
 * pensées pour la fiche complète, pas pour 280 px). Il demande une
 * ouverture précise (bourse + charge sur une ligne) que rien n'a
 * aujourd'hui ; le reste — équiper — reste la même mutation que
 * `InventoryPanel.updateInventoryItem`, recopiée à l'identique plutôt que
 * réimportée : un composant de 718 lignes pour une seule fonction de dix.
 */

function displayName(item: InventoryItem, itemChips: Map<string, ResolvedChipView>): string {
  const ref = itemRef(item);
  if (ref) {
    const chip = itemChips.get(refIdentity(ref));
    if (chip?.found) return chip.name;
  }
  return itemLabel(item) || "Objet";
}

export default function FicheJouableSac({
  worldSlug,
  objetsMagiques,
  inventory,
  onUpdateInventory,
  itemChips,
  encumbrance,
  currencySystem,
  lumieres,
  identification,
}: {
  worldSlug: string;
  /** V4-59 (esquisse B) : ce que reçoit chaque fiche magique du sac, pour la puce « Choisir le sort ». */
  objetsMagiques: Readonly<Record<string, { receives?: ItemReceives }>>;
  inventory: InventoryBlockData | undefined;
  onUpdateInventory: (data: InventoryBlockData) => void;
  itemChips: Map<string, ResolvedChipView>;
  encumbrance: EncumbranceResult;
  /** V3.1-219 (ADR 0102) : le système monétaire du monde. */
  currencySystem: CurrencySystem;
  /** V4-187 (esquisse A) : la pastille de flamme ; absente, aucune (fiche sans partie). */
  lumieres?: LumieresDuSac;
  /** V4-95 (esquisse A) : « Étudier » et « Goûter » un objet non identifié ; rend le fait (ou le refus) à afficher. */
  identification?: { occupe: boolean; onGeste: (itemId: string, geste: GesteDIdentification) => Promise<string> };
}) {
  const items = useMemo(() => inventory?.items ?? [], [inventory]);
  const tm = useTranslations("fiche.monnaie");
  const pieces = piecesAffichees(inventory?.currency ?? { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 }, currencySystem, useLocale());

  const [choixOuvert, setChoixOuvert] = useState<string | null>(null);
  const [refusDeLumiere, setRefusDeLumiere] = useState<string | null>(null);
  const [faitDIdentification, setFaitDIdentification] = useState<{ itemId: string; texte: string } | null>(null);
  const allumeFeu = useMemo(() => peutAllumer(items.map((i) => ({ ref: cleDeRegle(i) }))), [items]);
  const huile = useMemo(() => items.map((i) => ({ id: i.id, ref: cleDeRegle(i), qty: i.qty })), [items]);
  // V4-59 : le sort inscrit et la fiche magique posée sur la base se nomment entre parenthèses.
  const precisions = useMemo(() => items.flatMap((it) => [it.spell, it.magic]).filter((r): r is BlockReference => r !== undefined), [items]);
  const chipsPrecision = useReferenceChips(worldSlug, precisions);

  function patchItem(itemId: string, patch: Partial<InventoryItem>) {
    const base = inventory ?? { __v: 1 as const, items: [], containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } };
    onUpdateInventory({
      ...base,
      items: base.items.map((it) => (it.id === itemId ? ({ ...it, ...patch } as InventoryItem) : it)),
    });
  }

  function toggleEquipped(itemId: string) {
    const item = items.find((it) => it.id === itemId);
    patchItem(itemId, { equipped: !item?.equipped });
  }

  function precisionDe(item: InventoryItem): string | null {
    const r = item.spell ?? item.magic;
    if (!r) return null;
    const chip = chipsPrecision.get(refIdentity(r));
    return chip?.found ? chip.name : r.kind === "rule" ? r.key : null;
  }

  const pctCharge = encumbrance.capacity > 0 ? Math.round((encumbrance.carried / encumbrance.capacity) * 100) : 0;
  // Le moteur compte en livres (unité du SRD) ; l'écran affiche des kg, comme l'onglet Inventaire.
  const porteKg = lbToKg(encumbrance.carried);
  const capaciteKg = lbToKg(encumbrance.capacity);

  return (
    <div className="flex flex-col gap-2">
      {/* La bourse et la charge, sur une seule ligne : les deux choses
          qu'on vient y vérifier en jouant (auteur, 23 septembre). */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1">
          {pieces.map((p) => (
            <span
              key={p.key}
              title={p.status === "outside" ? tm("horsSysteme") : p.status === "unknown" ? tm("inconnue") : p.label}
              className={`rounded-full border border-edge px-2 py-0.5 text-xs ${p.amount > 0 ? "text-ink" : "text-ink-muted"} ${p.status !== "known" ? "italic" : ""}`}
            >
              {p.amount} {p.abbr}
              {p.status !== "known" && <span aria-hidden="true"> ?</span>}
            </span>
          ))}
        </div>

        {/* Le poids arrondi au kilo pour l'affichage : `23,5` mesure 25 px
            dans l'anneau, `24` en mesure 14 — la valeur exacte reste dans
            l'infobulle. */}
        <JaugeCirculaire
          petite
          valeur={
            <span className="flex flex-col items-center leading-none">
              <span>{Math.round(porteKg)}</span>
              <span className="w-3.5 border-t border-ink-muted" />
              <span className="text-ink-muted">{Math.round(capaciteKg)}</span>
            </span>
          }
          pct={pctCharge}
          ton={encumbrance.tier === "none" ? "accent" : "danger"}
          titre={`Charge : ${porteKg.toLocaleString("fr-FR")} / ${capaciteKg.toLocaleString("fr-FR")} kg${encumbrance.tier !== "none" ? " — encombré" : ""}`}
        />
      </div>

      {items.length === 0 && <p className="text-sm text-ink-muted">Le sac est vide.</p>}
      {items.map((item) => {
        const recu = recuDeLaLigne(item, objetsMagiques);
        const ref = itemRef(item);
        const precision = precisionDe(item);
        return (
          <div key={item.id} className="flex flex-col gap-1.5 rounded-md border border-edge p-2">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-sm text-ink">{displayName(item, itemChips)}</span>
                {precision && <span className="truncate text-xs text-ink-muted">({precision})</span>}
                {item.qty !== 1 && <span className="text-xs text-ink-muted">× {item.qty}</span>}
                {(estNonIdentifie(item) || item.curse_known) && (
                  <PastilleObjetInconnu
                    inconnu={estNonIdentifie(item)}
                    maudit={item.curse_known === true}
                    peutGouter={potionInconnueVue(item)}
                    {...(identification ? { occupe: identification.occupe, onGeste: (g: GesteDIdentification) => void identification.onGeste(item.id, g).then((texte) => setFaitDIdentification({ itemId: item.id, texte })) } : {})}
                  />
                )}
                {faitDIdentification?.itemId === item.id && <span className="text-xs text-ink-soft">{faitDIdentification.texte}</span>}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {(() => {
                  const lumiere = lumieres ? lumiereDeLObjet(cleDeRegle(item)) : null;
                  if (!lumiere || !lumieres) return null;
                  return (
                    <PastilleDeFlamme
                      lumiere={lumiere}
                      allumee={lumieres.allumees[item.id]}
                      manque={!allumeFeu ? "Il faut une boîte d'allume-feu" : flasqueDHuile(lumiere, huile) === undefined ? "Il faut une flasque d'huile" : null}
                      occupe={lumieres.occupe ?? false}
                      onGeste={(geste) => {
                        setRefusDeLumiere(null);
                        void lumieres.onGeste(item.id, geste).then(setRefusDeLumiere);
                      }}
                    />
                  );
                })()}
                {recu && <PuceChoixRecu recoit={recu} ouvert={choixOuvert === item.id} onBasculer={() => setChoixOuvert((o) => (o === item.id ? null : item.id))} />}
                <Checkbox aria-label={`Équiper ${displayName(item, itemChips)}`} checked={item.equipped ?? false} onChange={() => toggleEquipped(item.id)} />
              </div>
            </div>
            {recu && ref && choixOuvert === item.id && (
              <ChampChoixRecu
                worldSlug={worldSlug}
                recoit={recu}
                onChoisir={(cle) => {
                  setChoixOuvert(null);
                  patchItem(item.id, ligneAvecLeRecu(recu, ref, cle));
                }}
              />
            )}
          </div>
        );
      })}
      {refusDeLumiere && (
        <p role="alert" className="text-xs text-danger">
          {refusDeLumiere}
        </p>
      )}
      {items.length > 0 && <p className="text-xs text-ink-muted">La case équipe l&apos;objet — une arme équipée entre dans Actions.</p>}
    </div>
  );
}
