"use client";

import { BAND_TIERS } from "@/src/core/psyche/bands";
import type { AxePercu, EnversToi as Envers } from "@/src/core/psyche/enversToi";
import type { RelationshipAxisKey } from "@/src/core/psyche/keys";
import { RELATIONSHIP_AXES_FR } from "@/src/i18n/fr";
import { COULEUR, ROSE } from "@/components/solo/RondsPresents";

/** Position sur la barre, en pourcentage, d'une valeur −100..100. */
const pos = (v: number) => (Math.max(-100, Math.min(100, v)) + 100) / 2;

/** L'amitié se lit sur le dégradé des sept crans de l'anneau ; les autres axes sur un fond neutre, l'attirance vers le rose. */
const FOND_AMITIE = `linear-gradient(90deg, ${BAND_TIERS.map((b, i) => `${COULEUR[b]} ${Math.round((i / (BAND_TIERS.length - 1)) * 100)}%`).join(", ")})`;
const FOND_NEUTRE = "linear-gradient(90deg, color-mix(in oklch, var(--ink-muted) 25%, var(--panel-raised)), var(--panel-raised) 50%, color-mix(in oklch, var(--ink-muted) 25%, var(--panel-raised)))";
const FOND_ROSE = `linear-gradient(90deg, oklch(0.55 0.08 250), var(--panel-raised) 50%, ${ROSE})`;
const FOND_INCONNU = "repeating-linear-gradient(90deg, var(--edge) 0 6px, transparent 6px 10px)";

function fond(axis: RelationshipAxisKey): string {
  if (axis === "friendship_hostility") return FOND_AMITIE;
  if (axis === "attraction_repulsion") return FOND_ROSE;
  return FOND_NEUTRE;
}

/**
 * Une barre continue (V3.2-61, maquette « Volet d'une personne ») : le pôle
 * négatif à gauche, le positif à droite, un trait au milieu, la zone floue
 * autour du curseur. Un axe inconnu : barre en pointillés et « ? ».
 */
function Barre({ axe }: { axe: AxePercu }) {
  const noms = RELATIONSHIP_AXES_FR[axe.axis];
  const titre = axe.axis === "attraction_repulsion" ? <span style={{ color: ROSE }}>{noms.short}</span> : noms.short;
  if (axe.valeur === null) {
    return (
      <div className="flex flex-col gap-1">
        <div className="flex justify-between gap-2 text-xs">
          <span className="font-medium text-ink">{titre}</span>
          <span className="text-ink-muted">?</span>
        </div>
        <div className="h-2 rounded-full" style={{ background: FOND_INCONNU }} aria-hidden="true" />
        <div className="flex justify-between text-xs text-ink-muted">
          <span>{noms.negative}</span>
          <span>{noms.positive}</span>
        </div>
      </div>
    );
  }
  const gauche = pos(axe.valeur - axe.flou);
  const largeur = pos(axe.valeur + axe.flou) - gauche;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex justify-between gap-2 text-xs">
        <span className="font-medium text-ink">{titre}</span>
        <span className="text-ink">{axe.mot}</span>
      </div>
      <div
        role="meter"
        aria-label={`${noms.short} : ${axe.mot ?? ""}`}
        aria-valuemin={-100}
        aria-valuemax={100}
        aria-valuenow={axe.valeur}
        aria-valuetext={axe.mot ?? undefined}
        className="relative h-2 rounded-full"
        style={{ background: fond(axe.axis) }}
      >
        <span className="absolute -bottom-[3px] -top-[3px] left-1/2 w-px bg-ink-muted opacity-50" aria-hidden="true" />
        <span
          className="absolute -bottom-1 -top-1 rounded-full border"
          style={{ left: `${gauche}%`, width: `${largeur}%`, background: "color-mix(in oklch, var(--ink) 20%, transparent)", borderColor: "color-mix(in oklch, var(--ink) 50%, transparent)" }}
          aria-hidden="true"
        />
        <span
          className="absolute top-1/2 -ml-[7px] -mt-[7px] size-3.5 rounded-full border-[3px] border-panel-sunken bg-ink"
          style={{ left: `${pos(axe.valeur)}%`, boxShadow: "0 0 0 1px var(--edge-strong)" }}
          aria-hidden="true"
        />
      </div>
      <div className="flex justify-between text-xs text-ink-muted">
        <span>{noms.negative}</span>
        <span>{noms.positive}</span>
      </div>
    </div>
  );
}

/**
 * V3.2-61 (ADR 0120 §6) — « Envers toi » dans le volet d'une personne : ce
 * qu'elle laisse voir, sept barres continues avec leur zone floue,
 * l'attirance toujours dite (« rien de perceptible » sinon), et comment elle
 * t'appelle. Les valeurs arrivent arrondies à 5 avec la scène ; rien de ce
 * qu'elle ressent derrière une façade n'est dans la page.
 */
export default function EnversToi({ envers, appelle }: { envers: Envers | null; appelle: string | null }) {
  return (
    <section className="flex flex-col gap-2.5 rounded-xl border border-edge bg-panel-sunken px-3 py-2.5">
      <h3 className="flex items-baseline justify-between gap-2 text-xs font-semibold uppercase tracking-wide text-ink-soft">
        Envers toi <span className="text-xs font-normal normal-case tracking-normal text-ink-muted">ce que cette personne laisse voir</span>
      </h3>
      {envers === null ? (
        <p className="text-sm text-ink-muted">Rien de perceptible pour l&apos;instant.</p>
      ) : (
        <>
          {envers.axes.map((axe) => (
            <Barre key={axe.axis} axe={axe} />
          ))}
          {envers.attirance ? (
            <Barre axe={envers.attirance} />
          ) : (
            <div className="flex justify-between gap-2 text-xs">
              <span className="font-medium" style={{ color: ROSE }}>
                {RELATIONSHIP_AXES_FR.attraction_repulsion.short}
              </span>
              <span className="text-ink-muted">rien de perceptible</span>
            </div>
          )}
        </>
      )}
      {appelle && (
        <div className="flex justify-between gap-2 text-xs">
          <span className="font-medium text-ink">T&apos;appelle</span>
          <span className="text-ink">« {appelle} »</span>
        </div>
      )}
      <p className="text-xs italic text-ink-muted">Ce que tu perçois. Une personne peut feindre.</p>
    </section>
  );
}
