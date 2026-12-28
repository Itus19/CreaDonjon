"use client";

import { useTranslations } from "next-intl";
import { initiales, type JetonPlan, type JetonPose } from "@/lib/ui/planCombat";
import { RAYON_JETON, type Dessin } from "./dessin";

/** Cible de toucher d'un jeton : 44 px de diamètre au moins (charte, §4). */
const RAYON_TOUCHER = 22;
/** V4-166 : en deçà de cet écart horizontal (px) entre deux jetons à la même hauteur, leurs noms se chevauchent. */
const ECART_DES_NOMS = 96;

const COULEURS: Record<JetonPlan["camp"], { rond: string; texte: string }> = {
  ally: { rond: "fill-accent stroke-accent", texte: "fill-accent-ink" },
  enemy: { rond: "fill-danger stroke-danger", texte: "fill-accent-ink" },
  neutral: { rond: "fill-panel-raised stroke-edge-strong", texte: "fill-ink" },
};

export interface CalqueJetonsProps extends Pick<Dessin, "ecran"> {
  poses: readonly JetonPose[];
  choisi: string | null;
  survol: string | null;
  onSurvol: (maj: (avant: string | null) => string | null) => void;
  glisseId: string | null;
  /** V4-155 : les cases qu'il reste au jeton glissé ; `null` : on ne sait pas. */
  restant: number | null;
  moiId: string | null;
  deplacable: (id: string) => boolean;
  /** Dans la zone qu'on pose : un anneau vert. */
  dedans: ReadonlySet<string>;
  /** V4-108 (esquisse A des épargnées) : les jetons qu'une zone épargne portent un anneau pointillé vert. */
  epargnes: ReadonlySet<string>;
}

export default function CalqueJetons({ poses, choisi, survol, onSurvol, glisseId, restant, moiId, deplacable, dedans, epargnes, ecran }: CalqueJetonsProps) {
  const t = useTranslations("planCombat");
  return (
    <>
      {poses.map((j) => {
        const s = ecran(j.pos);
        const c = COULEURS[j.camp];
        const enGlisse = glisseId === j.id;
        // V4-166 : deux jetons voisins (plan dézoomé, téléphone) mêlaient leurs noms. Le nom d'un jeton qui a un
        // voisin trop proche se tait, sauf s'il est actif, choisi ou survolé ; l'initiale et la bulle restent.
        const nomVisible =
          j.actif || choisi === j.id || survol === j.id || enGlisse ||
          !poses.some((o) => {
            if (o.id === j.id) return false;
            const v = ecran(o.pos);
            return Math.abs(v.x - s.x) < ECART_DES_NOMS && Math.abs(v.y - s.y) < RAYON_JETON * 2 + 8;
          });
        return (
          <g
            key={j.id}
            data-jeton={j.id}
            transform={`translate(${s.x} ${s.y})`}
            opacity={j.abattu ? 0.45 : 1}
            onPointerEnter={(e) => e.pointerType === "mouse" && onSurvol(() => j.id)}
            onPointerLeave={() => onSurvol((v) => (v === j.id ? null : v))}
            className={deplacable(j.id) ? "cursor-grab" : "cursor-pointer"}
          >
            <title>{j.discret ? `${j.label} (${t(j.discret === "invisible" ? "invisible" : "cache")})` : j.label}</title>
            {/* La cible de toucher : 44 px au moins, invisible. */}
            <circle r={RAYON_TOUCHER} className="fill-transparent" />
            {j.actif && <circle r={RAYON_JETON + 5} className="fill-none stroke-ink" strokeWidth={2} />}
            {dedans.has(j.id) && <circle r={RAYON_JETON + 5} className="fill-none stroke-success" strokeWidth={3} />}
            {epargnes.has(j.id) && <circle r={RAYON_JETON + 5} className="fill-none stroke-success" strokeWidth={2} strokeDasharray="3 3" data-epargne={j.id} />}
            {choisi === j.id && <circle r={RAYON_JETON + 8} className="fill-none stroke-ink-soft" strokeWidth={1.5} strokeDasharray="3 3" />}
            <circle
              r={enGlisse ? RAYON_JETON + 3 : RAYON_JETON}
              className={c.rond}
              strokeWidth={j.discret || j.id === moiId ? 3 : 1}
              strokeDasharray={j.discret ? "4 3" : undefined}
              fillOpacity={j.discret ? 0.55 : undefined}
            />
            <text textAnchor="middle" dominantBaseline="central" className={`${c.texte} pointer-events-none text-xs font-semibold`}>
              {initiales(j.label)}
            </text>
            {/* V4-182 (esquisse A) : en l'air, sa hauteur en badge (« ↑6 », « ↑4,5 »). */}
            {j.hauteur != null && j.hauteur > 0 && (() => {
              const texte = t("badgeHauteur", { m: String(j.hauteur).replace(".", ",") });
              const largeur = 10 + texte.length * 7;
              return (
                <g transform={`translate(${RAYON_JETON * 0.85} ${-RAYON_JETON * 0.85})`} className="pointer-events-none" data-testid="badge-hauteur">
                  <rect x={-largeur / 2} y={-9} width={largeur} height={18} rx={9} className="fill-panel stroke-accent" strokeWidth={1} />
                  <text textAnchor="middle" dominantBaseline="central" className="fill-accent text-xs font-semibold">
                    {texte}
                  </text>
                </g>
              );
            })()}
            {enGlisse && restant !== null && (
              <text y={-RAYON_JETON - 10} textAnchor="middle" className={`pointer-events-none text-xs font-semibold ${restant < 0 ? "fill-danger" : "fill-ink"}`} data-testid="plan-restant">
                {restant < 0 ? t("casesAuDela", { n: -restant }) : t("casesRestantes", { n: restant })}
              </text>
            )}
            {nomVisible && (
              <text y={RAYON_JETON + 13} textAnchor="middle" className="pointer-events-none fill-ink text-xs">
                {j.label}
              </text>
            )}
          </g>
        );
      })}
    </>
  );
}
