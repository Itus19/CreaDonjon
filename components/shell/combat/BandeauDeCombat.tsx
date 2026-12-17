"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import ActionsMenu from "@/components/shared/ActionsMenu";
import AnneauPv from "@/components/shell/initiative/AnneauPv";
import { CROIX } from "@/components/blocks/EtatsEnCours";
import { Bouclier, JaugeCirculaire } from "@/components/solo/FicheJouableEnTete";
import { conditionLabel } from "@/src/core/rules/weaponMastery";
import { fractionsAnneauPv, libelleMetres, visibiliteDuGeste, type CapsuleTour, type DroitsVolet } from "@/lib/ui/voletDeCombat";

/**
 * V4-157 — le haut du volet de combat : le bandeau fusionné choisi par l'auteur
 * (nom et identité, « Finir le tour » à droite, bouclier de CA, PV en anneau,
 * épuisement et inspiration en jauges, flèches ▲▼ à côté), puis la capsule du
 * tour et la capsule des états. Maquette validée le 12 décembre 2026.
 *
 * Aucune donnée n'est chargée ici : tout arrive en props, et chaque geste
 * remonte par un rappel (la fiche écrit par la route existante, puis se relit).
 * Un geste interdit garde sa place (`visibility: hidden`) : les jauges ne bougent pas.
 */

const BOUTON_FLECHE =
  "flex h-5 w-5 items-center justify-center rounded border border-edge text-xs leading-none text-ink-muted transition-colors hover:border-accent hover:text-accent disabled:opacity-40";

/** Les deux flèches ▲▼ d'une jauge : toujours dans le flux, masquées quand le geste est interdit. */
function Fleches({ jauge, permis, occupe, onDelta }: { jauge: string; permis: boolean; occupe: boolean; onDelta: (delta: number) => void }) {
  const t = useTranslations("voletCombat");
  return (
    <span className="flex flex-col gap-0.5 pt-1" style={{ visibility: visibiliteDuGeste(permis) }}>
      <button type="button" disabled={occupe || !permis} onClick={() => onDelta(1)} aria-label={t("plus", { jauge })} title={t("plus", { jauge })} className={BOUTON_FLECHE}>
        ▲
      </button>
      <button type="button" disabled={occupe || !permis} onClick={() => onDelta(-1)} aria-label={t("moins", { jauge })} title={t("moins", { jauge })} className={BOUTON_FLECHE}>
        ▼
      </button>
    </span>
  );
}

export interface JaugeChiffree {
  valeur: number;
  max: number;
}

export interface BandeauDeCombatProps {
  nom: string;
  identite: string;
  ca: number;
  pv: { current: number; max: number; temp: number };
  /** `null` : la créature n'a pas cette jauge (un monstre n'a ni épuisement ni inspiration). */
  epuisement: JaugeChiffree | null;
  inspiration: JaugeChiffree | null;
  droits: DroitsVolet;
  occupe: boolean;
  onPv: (delta: number) => void;
  onEpuisement: (delta: number) => void;
  onInspiration: (delta: number) => void;
  /** Absent hors combat, ou quand ce n'est pas le tour de cette créature : le bouton ne s'affiche pas. */
  onFinir?: () => void;
  /** V4-170 : l'écran d'une joueuse (« Finir mon tour ») plutôt que celui du MJ (« Finir le tour »). */
  finirMonTour?: boolean;
  /** V4-170 : la joueuse a demandé la fin de son tour ; l'écran du MJ va la passer. Le bouton devient une pastille éteinte, à la même place. */
  finDemandee?: boolean;
  /** Ce qu'il reste à faire ce tour (action, attaques, bonus, mouvement) : s'il y en a, « Finir le tour » demande confirmation. */
  reste?: Array<"action" | "bonus" | "attaques" | "mouvement">;
  /** Le bouton « ··· » des corrections rares : la logique est celle de V4-160 ; sans rappel, il reste posé mais éteint. */
  corrections?: { visible: boolean; onOuvrir?: () => void };
}

export default function BandeauDeCombat(p: BandeauDeCombatProps) {
  const t = useTranslations("voletCombat");
  const anneau = fractionsAnneauPv(p.pv);
  const libellePv = t("pvTitre", { pv: p.pv.current, max: p.pv.max });
  // Finir son tour avec une action, une attaque, une action bonus ou du mouvement non dépensés : une fenêtre demande confirmation.
  const [confirmer, setConfirmer] = useState(false);
  return (
    <div className="flex shrink-0 flex-col gap-2 rounded-lg border border-edge bg-panel-sunken px-3 py-2">
      <div className="flex items-start gap-1.5">
        <div className="min-w-0 flex-1">
          <div className="truncate font-chrome text-base font-medium text-ink">{p.nom}</div>
          <div className="truncate text-xs text-ink-muted">{p.identite}</div>
        </div>
        {p.corrections?.visible && (
          <button
            type="button"
            disabled={!p.corrections.onOuvrir}
            onClick={p.corrections.onOuvrir}
            title={t("correctionsTitre")}
            aria-label={t("corrections")}
            className="rounded-full border border-edge px-2 py-1 text-xs leading-none text-ink-muted transition-colors hover:border-accent hover:text-accent disabled:opacity-40"
          >
            ···
          </button>
        )}
        {p.onFinir && p.finDemandee && (
          <span title={t("finDemandeeTitre")} className="shrink-0 rounded-full border border-edge px-3 py-1 text-sm italic text-ink-muted">
            {t("finDemandee")}
          </span>
        )}
        {p.onFinir && !p.finDemandee && (
          <>
          <button
            type="button"
            disabled={p.occupe}
            onClick={() => (p.reste && p.reste.length > 0 ? setConfirmer(true) : p.onFinir?.())}
            className="shrink-0 rounded-full border border-accent bg-accent/10 px-3 py-1 text-sm text-accent transition-colors hover:bg-accent/20 disabled:opacity-50"
          >
            {p.finirMonTour ? t("finirMonTour") : t("finir")}
          </button>
          <ConfirmDialog
            open={confirmer}
            title={t("finirConfirmeTitre")}
            message={t("finirConfirmeMessage", { reste: (p.reste ?? []).map((r) => t(`finirReste.${r}`)).join(", ") })}
            confirmLabel={t("finirConfirmeOui")}
            cancelLabel={t("finirConfirmeNon")}
            onConfirm={() => {
              setConfirmer(false);
              p.onFinir?.();
            }}
            onCancel={() => setConfirmer(false)}
          />
          </>
        )}
      </div>

      <div className="flex items-start justify-start gap-3.5">
        <Bouclier valeur={p.ca} />

        <div className="flex items-start gap-0.5">
          <div className="flex flex-col items-center gap-0.5">
            <div className="relative h-12 w-12" title={libellePv}>
              {anneau && <AnneauPv fractions={anneau} taille="h-12 w-12" />}
              <span className="absolute inset-0 flex items-center justify-center text-xs font-medium text-ink">
                {p.pv.current}/{p.pv.max}
              </span>
            </div>
            <span className="text-xs text-ink-muted">
              {t("pv")}
              {p.pv.temp > 0 && <span className="ml-1 text-hp-temp">{t("pvTemp", { n: p.pv.temp })}</span>}
            </span>
          </div>
          <Fleches jauge={t("pv")} permis={p.droits.pv} occupe={p.occupe} onDelta={p.onPv} />
        </div>

        {p.epuisement && (
          <div className="flex items-start gap-0.5">
            <JaugeCirculaire
              libelle={t("epuisement")}
              valeur={`${p.epuisement.valeur}/${p.epuisement.max}`}
              pct={(100 * p.epuisement.valeur) / p.epuisement.max}
              ton="danger"
              titre={`${t("epuisement")} ${p.epuisement.valeur}/${p.epuisement.max}`}
            />
            <Fleches jauge={t("epuisement")} permis={p.droits.epuisement} occupe={p.occupe} onDelta={p.onEpuisement} />
          </div>
        )}

        {p.inspiration && (
          <div className="flex items-start gap-0.5">
            <JaugeCirculaire
              libelle={t("inspiration")}
              valeur={p.inspiration.valeur}
              pct={(100 * p.inspiration.valeur) / p.inspiration.max}
              titre={`${t("inspiration")} ${p.inspiration.valeur}/${p.inspiration.max}`}
            />
            <Fleches jauge={t("inspiration")} permis={p.droits.inspiration} occupe={p.occupe} onDelta={p.onInspiration} />
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * La capsule du tour : Action, Bonus, Réaction (un point plein tant qu'ils sont
 * disponibles), les attaques restantes de l'action Attaque ouverte, et le
 * mouvement restant (barre et « 7,5 / 10,5 m »). Le budget vient du serveur,
 * déjà lu par l'appelant : la capsule ne charge rien.
 */
export function CapsuleDuTour({ tour, reactionDepensee }: { tour: CapsuleTour; reactionDepensee: boolean | undefined }) {
  const t = useTranslations("voletCombat");
  const locale = useLocale();
  const point = (libelle: string, disponible: boolean) => (
    <span className={`inline-flex items-center gap-1 ${disponible ? "text-ink" : "text-ink-muted line-through"}`}>
      <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full border ${disponible ? "border-accent bg-accent" : "border-edge"}`} />
      {libelle}
      {!disponible && <span className="sr-only"> ({t("depensee")})</span>}
    </span>
  );
  return (
    <section aria-label={t("tourAria")} className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-full border border-edge bg-panel-sunken px-3 py-1.5 text-xs">
      {point(t("action"), tour.action)}
      {tour.attaques > 0 && <span className="rounded-full border border-accent px-2 text-accent">{t("attaques", { n: tour.attaques })}</span>}
      {point(t("bonus"), tour.bonus)}
      {reactionDepensee !== undefined && point(t("reaction"), !reactionDepensee)}
      {point(t("interaction"), tour.interaction)}
      <span className="flex-1" />
      <span role="img" aria-label={t("mouvement")} className="h-1.5 w-12 overflow-hidden rounded-full bg-panel">
        <span className="block h-full rounded-full bg-accent" style={{ width: `${tour.fraction}%` }} />
      </span>
      <b className="font-medium tabular-nums text-ink">{libelleMetres(tour.metresRestants, tour.metresTotal, locale)}</b>
    </section>
  );
}

/**
 * La capsule des états : une pastille par état avec « × » pour le retirer,
 * « + » pour en poser, « aucun » quand il n'y en a pas. Retirer et poser
 * gardent leur place quand le geste est interdit.
 */
export function CapsuleDesEtats({
  conditions,
  etatsDisponibles,
  permis,
  occupe,
  onRetirer,
  onAjouter,
  concentration,
  marques = [],
}: {
  conditions: string[];
  etatsDisponibles: string[];
  /** V4-188 (esquisse 3A) : des marques que le MJ pose comme un état (« Sous l'eau ») : la clé écrite, le libellé montré. */
  marques?: { cle: string; libelle: string }[];
  permis: boolean;
  occupe: boolean;
  onRetirer: (nom: string) => void;
  onAjouter: (nom: string) => void;
  /** V4-166 : le sort tenu en concentration, en pastille ; la croix la rompt quand `onRompre` est là (un PJ). */
  concentration?: { sort: string; onRompre?: () => void } | null;
}) {
  const t = useTranslations("voletCombat");
  const dejaPoses = new Set(conditions.map((c) => c.toLowerCase()));
  const aPoser = etatsDisponibles.filter((nom) => !dejaPoses.has(nom.toLowerCase()));
  const items = [
    ...aPoser.map((nom) => ({ label: nom, onSelect: () => onAjouter(nom) })),
    ...marques.filter((m) => !dejaPoses.has(m.cle)).map((m) => ({ label: m.libelle, onSelect: () => onAjouter(m.cle) })),
  ];
  return (
    <section className="flex shrink-0 flex-wrap items-center gap-1.5 rounded-2xl border border-edge bg-panel-sunken px-3 py-1.5 text-xs">
      <span className="font-bold uppercase tracking-wide text-ink-muted">{t("etats")}</span>
      {conditions.length === 0 && !concentration && <span className="text-ink-muted">{t("aucun")}</span>}
      {concentration && (
        <span className="inline-flex items-center gap-1 rounded-full border border-accent py-0.5 pl-2.5 pr-1.5 text-accent" data-testid="pastille-concentration">
          {t("concentration", { sort: concentration.sort })}
          {concentration.onRompre && (
            <button type="button" disabled={occupe} onClick={concentration.onRompre} title={t("rompreConcentration", { sort: concentration.sort })} aria-label={t("rompreConcentration", { sort: concentration.sort })} className={CROIX}>
              ×
            </button>
          )}
        </span>
      )}
      {conditions.map((etat) => (
        <span key={etat} className="inline-flex items-center gap-1 rounded-full border border-danger py-0.5 pl-2.5 pr-1.5 text-danger">
          {conditionLabel(etat)}
          <button
            type="button"
            disabled={occupe || !permis}
            onClick={() => onRetirer(etat)}
            title={t("retirerEtat", { nom: conditionLabel(etat) })}
            aria-label={t("retirerEtat", { nom: conditionLabel(etat) })}
            className={CROIX}
            style={{ visibility: visibiliteDuGeste(permis) }}
          >
            ×
          </button>
        </span>
      ))}
      <span style={{ visibility: visibiliteDuGeste(permis) }}>
        <ActionsMenu
          label="+"
          aria-label={t("ajouterEtat")}
          triggerClassName="rounded-full border border-edge px-2 py-0.5 text-ink transition-colors hover:bg-panel-raised"
          items={items.length === 0 ? [{ label: t("aucunEtatAPoser"), onSelect: () => {} }] : items}
        />
      </span>
    </section>
  );
}
