"use client";

import { useTranslations } from "next-intl";
import { AREA_SHAPES, type EffectArea } from "@/src/core/schemas/rule-blocks/effectVocabulary";
import { mesuresDeZone, metresEcrits, zoneDeForme } from "@/lib/ui/editeurDeFiche";
import { ChampNombre, Pastille, Pastilles } from "@/components/rules/editeur/Pastilles";

/**
 * V4-63 — la primitive `Area` (esquisse B) : la forme en pastilles, ses
 * mesures en mètres, et un petit dessin à l'échelle qui se redessine quand on
 * tape la taille (on voit tout de suite un rayon pris pour un diamètre). Une
 * case de 1,50 m sert d'étalon.
 */
export default function ChampZone({ valeur, onChange }: { valeur: EffectArea | undefined; onChange: (z: EffectArea | undefined) => void }) {
  const t = useTranslations("regles.editeur.zone");
  const mesures = valeur ? mesuresDeZone(valeur.shape) : [];
  return (
    <div className="flex flex-col gap-2">
      <Pastilles
        libelle={t("titre")}
        valeur={valeur?.shape ?? "aucune"}
        options={[{ value: "aucune" as const, label: t("aucune") }, ...AREA_SHAPES.map((f) => ({ value: f, label: t(`formes.${f}`) }))]}
        onChange={(v) => onChange(v === "aucune" ? undefined : zoneDeForme(valeur, v))}
      />
      {valeur && (
        <div className="flex flex-wrap items-end gap-3">
          {mesures.map((m) => (
            <ChampNombre
              key={m}
              libelle={t(`mesures.${m}`)}
              suffixe="m"
              valeur={m === "largeur" ? valeur.width : m === "hauteur" ? valeur.height : valeur.size}
              onChange={(n) => {
                if (n === undefined) return;
                onChange(m === "largeur" ? { ...valeur, width: n } : m === "hauteur" ? { ...valeur, height: n } : { ...valeur, size: n });
              }}
            />
          ))}
          {valeur.shape !== "emanation" && (
            <Pastilles
              libelle={t("depuis")}
              valeur={valeur.origin}
              options={[
                { value: "self", label: t("origines.self") },
                { value: "point", label: t("origines.point") },
              ]}
              onChange={(origin) => onChange({ ...valeur, origin })}
            />
          )}
          <Pastille active={valeur.chosen === true} onClick={() => onChange(valeur.chosen ? { ...valeur, chosen: undefined } : { ...valeur, chosen: true })}>
            {t("auChoix")}
          </Pastille>
          <DessinDeZone zone={valeur} />
        </div>
      )}
    </div>
  );
}

const LARGEUR = 132;
const HAUTEUR = 88;

/** Vue de dessus, à l'échelle : la source (cercle plein) quand la zone part de soi, une croix quand elle se pose en un point. */
export function DessinDeZone({ zone }: { zone: EffectArea }) {
  const t = useTranslations("regles.editeur.zone");
  const etendue = zone.shape === "sphere" || zone.shape === "emanation" || zone.shape === "cylinder" ? zone.size * 2 : zone.size;
  const k = Math.min(6, (LARGEUR - 24) / Math.max(etendue, 1.5), (HAUTEUR - 16) / Math.max(zone.shape === "line" ? (zone.width ?? 1.5) : etendue, 1.5));
  const cx = zone.shape === "cone" || zone.shape === "line" ? 12 : LARGEUR / 2;
  const cy = HAUTEUR / 2;
  const trait = { fill: "none", stroke: "var(--accent)", strokeWidth: 1.5 } as const;
  const case15 = 1.5 * k;
  return (
    <figure className="flex flex-col items-center gap-0.5" aria-label={t("dessin")}>
      <svg width={LARGEUR} height={HAUTEUR} viewBox={`0 0 ${LARGEUR} ${HAUTEUR}`} className="rounded-md border border-edge/60">
        {(zone.shape === "sphere" || zone.shape === "emanation" || zone.shape === "cylinder") && <circle cx={cx} cy={cy} r={zone.size * k} {...trait} strokeDasharray={zone.shape === "emanation" ? "3 2" : undefined} />}
        {zone.shape === "cube" && <rect x={cx - (zone.size * k) / 2} y={cy - (zone.size * k) / 2} width={zone.size * k} height={zone.size * k} {...trait} />}
        {zone.shape === "cone" && <polygon points={`${cx},${cy} ${cx + zone.size * k},${cy - (zone.size * k) / 2} ${cx + zone.size * k},${cy + (zone.size * k) / 2}`} {...trait} />}
        {zone.shape === "line" && <rect x={cx} y={cy - ((zone.width ?? 1.5) * k) / 2} width={zone.size * k} height={(zone.width ?? 1.5) * k} {...trait} />}
        {zone.origin === "self" || zone.shape === "emanation" ? (
          <circle cx={cx} cy={cy} r={3} fill="var(--ink)" />
        ) : (
          <path d={`M${cx - 3} ${cy - 3} L${cx + 3} ${cy + 3} M${cx - 3} ${cy + 3} L${cx + 3} ${cy - 3}`} stroke="var(--ink)" strokeWidth={1.4} />
        )}
        <rect x={LARGEUR - case15 - 4} y={HAUTEUR - case15 - 4} width={case15} height={case15} fill="none" stroke="var(--ink-muted)" strokeWidth={1} />
      </svg>
      <figcaption className="text-[10px] text-ink-muted">
        {t("etalon")}
        {zone.shape === "cylinder" && zone.height ? ` · ${t("hauteurDe", { m: metresEcrits(zone.height) })}` : ""}
      </figcaption>
    </figure>
  );
}
