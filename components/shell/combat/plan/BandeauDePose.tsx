"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import Checkbox from "@/components/shared/Checkbox";
import {
  apercuZone,
  casesEntre,
  etapeDeLaPose,
  etapesZone,
  longueurRestante,
  objetDOrigineDe,
  posePrete,
  prisParLaPose,
  refusDArrivee,
  zoneDeLaPose,
  type JetonPlan,
  type PoseDeZone,
  type PoseDuPlan,
  type ZoneDurable,
} from "@/lib/ui/planCombat";
import { peintureChangee } from "@/lib/ui/plan/peinture";
import { BOUTON_PETIT } from "./dessin";
import type { PeintureDuPlan } from "./outilDuPlan";

export interface BandeauDePoseProps {
  pose: PoseDuPlan;
  jetons: readonly JetonPlan[];
  zones: readonly ZoneDurable[];
  /** V4-182 : le saut n'a pas la place de son élan. */
  sansElan: boolean;
  onChanger: (pose: PoseDuPlan) => void;
  onAnnuler: () => void;
  onValider: () => void;
}

/**
 * V4-209 — le mode de pose, le même pour tous les outils, sous le plan : la consigne, ce qui est pris avant de
 * valider, « Annuler » à gauche, « Valider » à droite. Une zone y ajoute ses réglages (l'étape à reprendre, son
 * point de départ, les créatures à garder).
 */
export default function BandeauDePose({ pose, jetons, zones, sansElan, onChanger, onAnnuler, onValider }: BandeauDePoseProps) {
  const consigne = useConsigne(pose, jetons, zones);
  const apercu = useApercu(pose, jetons, zones, sansElan);
  const demande = pose.genre === "zone" || pose.genre === "teleportation" ? pose.demande : null;
  return (
    <Bandeau consigne={consigne} apercu={apercu} erreur={demande?.erreur ?? null} occupe={demande?.envoi ?? false} pret={posePrete(pose, { jetons, zones })} onAnnuler={onAnnuler} onValider={onValider}>
      {pose.genre === "zone" && <ReglagesDeZone pose={pose} jetons={jetons} onChanger={onChanger} />}
    </Bandeau>
  );
}

/** V4-210 — le même bandeau pour une peinture : la consigne de l'outil, ce qui change, « Annuler », « Valider ». */
export function BandeauDePeinture({ peinture }: { peinture: PeintureDuPlan }) {
  const t = useTranslations("planCombat");
  const { bilan, occupe } = peinture;
  const change = peintureChangee(bilan);
  const compte = (["peintes", "effacees"] as const).filter((k) => bilan[k] > 0).map((k) => t(`peinture.${k}`, { n: bilan[k] }));
  return (
    <Bandeau
      consigne={t(`peinture.${peinture.genre}.consigne`)}
      apercu={{ texte: change ? compte.join(" · ") : t("peinture.rien"), refus: false }}
      erreur={peinture.erreur}
      occupe={occupe}
      pret={change && !occupe}
      onAnnuler={peinture.onAnnuler}
      onValider={peinture.onValider}
    />
  );
}

interface Apercu {
  texte: string;
  refus: boolean;
}

/** Le bandeau nu ; V5-14 : les retouches de la carte s'en servent aussi. */
export function Bandeau({ consigne, apercu, erreur, occupe, pret, onAnnuler, onValider, children }: { consigne: string; apercu: Apercu | null; erreur: string | null; occupe: boolean; pret: boolean; onAnnuler: () => void; onValider: () => void; children?: ReactNode }) {
  const t = useTranslations("planCombat");
  return (
    <div role="group" aria-label={t("pose.titre")} data-testid="bandeau-de-pose" className="flex shrink-0 flex-col gap-1.5 rounded-xl border border-accent bg-accent/10 px-2.5 py-1.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <div className="flex min-w-40 flex-1 flex-col text-xs" aria-live="polite">
          <p className="text-ink">{consigne}</p>
          {apercu && (
            <p className={apercu.refus ? "text-danger" : "text-ink-soft"} data-testid="pose-apercu">
              {apercu.texte}
            </p>
          )}
        </div>
        <span className="ml-auto flex shrink-0 items-center gap-2">
          <button type="button" className={BOUTON_PETIT} disabled={occupe} onClick={onAnnuler}>
            {t("pose.annuler")}
          </button>
          <button
            type="button"
            className="min-h-11 rounded-full bg-accent px-4 py-1 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50"
            disabled={!pret}
            onClick={onValider}
          >
            {t("pose.valider")}
          </button>
        </span>
      </div>
      {children}
      {erreur && (
        <p role="alert" className="text-xs text-danger">
          {erreur}
        </p>
      )}
    </div>
  );
}

function useConsigne(pose: PoseDuPlan, jetons: readonly JetonPlan[], zones: readonly ZoneDurable[]): string {
  const t = useTranslations("planCombat");
  switch (pose.genre) {
    case "zone": {
      const etape = etapeDeLaPose(pose);
      if (!etape) return t("pose.depuisSoi");
      return t(pose[etape] && !pose.choix ? "pose.ajuster" : `etape.${etape}`);
    }
    case "teleportation":
      return t("pose.arrivee", { m: pose.demande.porteeM });
    case "saut":
      return t("pose.saut", { nom: jetons.find((j) => j.id === pose.jetonId)?.label ?? "" });
    case "direction": {
      const zone = zones.find((z) => z.id === pose.zoneId);
      const nom = (zone?.faisceau ? jetons.find((j) => j.id === zone.ancreId)?.label : null) ?? zone?.label ?? "";
      return t(zone?.faisceau ? "lanterneConsigne" : zone?.ligne?.angle == null ? "ventConsigne" : "ventConsigneTourner", { nom });
    }
    case "mur": {
      const zone = zones.find((z) => z.id === pose.zoneId);
      const nom = zone?.label ?? "";
      const mur = zone?.mur;
      if (mur?.formeLibre) {
        if (pose.coudes.length === 0) return t("murEtape.debut", { nom });
        const reste = longueurRestante(pose.coudes, mur.tailleMax);
        return reste === 0 ? t("pose.coudesComplets", { nom }) : t("murCoudes", { nom, n: Math.max(0, pose.coudes.length - 2), reste });
      }
      const anneau = mur?.forme === "anneau";
      if (!pose.a) return t(anneau ? "murEtape.centre" : "murEtape.debut", { nom });
      if (!pose.b) return t(anneau ? "murEtape.bord" : "murEtape.fin", { nom });
      return t(mur?.repousseALaPose ? "pose.ajusterMurQuiPousse" : anneau ? "pose.ajusterBord" : "pose.ajusterFin");
    }
  }
}

/** Ce que la pose ferait, dit avant de valider ; `null` tant que rien n'est touché. */
function useApercu(pose: PoseDuPlan, jetons: readonly JetonPlan[], zones: readonly ZoneDurable[], sansElan: boolean): Apercu | null {
  const t = useTranslations("planCombat");
  if (pose.genre === "teleportation") {
    const refus = refusDArrivee(pose, jetons);
    if (refus) return { texte: t(`pose.refus.${refus}`), refus: true };
    return pose.point ? { texte: t("pose.libre"), refus: false } : null;
  }
  if (pose.genre === "saut") {
    const de = jetons.find((j) => j.id === pose.jetonId)?.pos;
    if (!de || !pose.vers) return null;
    const { cases, metres } = casesEntre(de, pose.vers);
    const distance = t("casesEtMetres", { cases, n: metres });
    return sansElan ? { texte: `${distance} · ${t("elanSansPlace")}`, refus: true } : { texte: distance, refus: false };
  }
  const pris = prisParLaPose(pose, { jetons, zones });
  if (pris) return { texte: t("pose.pris", { n: pris.length }), refus: false };
  if (pose.genre === "zone") {
    const apercu = apercuZone({ zone: zoneDeLaPose(pose, jetons), jetons, point: pose.point, aim: pose.aim });
    if (apercu.etat === "incomplet" && (apercu.manque === "out_of_range" || apercu.manque === "no_position")) return { texte: t(`manque.${apercu.manque}`), refus: true };
  }
  return null;
}

const CHOIX = "min-h-11 rounded-full border px-3 py-1 text-xs disabled:opacity-50";
const allume = (oui: boolean) => (oui ? "border-accent text-accent" : "border-edge text-ink-muted");

function ReglagesDeZone({ pose, jetons, onChanger }: { pose: PoseDeZone; jetons: readonly JetonPlan[]; onChanger: (pose: PoseDuPlan) => void }) {
  const t = useTranslations("planCombat");
  const { spec, choisir, envoi } = pose.demande;
  const etapes = etapesZone(spec);
  const objet = objetDOrigineDe(pose, jetons);
  const pris = prisParLaPose(pose, { jetons, zones: [] }) ?? [];
  const nom = (id: string) => jetons.find((j) => j.id === id)?.label ?? id;
  const toutesRetirees = choisir && pris.length > 0 && pris.every((id) => pose.retirees.includes(id));
  return (
    <>
      {(etapes.length > 1 || objet) && (
        <div className="flex flex-wrap items-center gap-1">
          {etapes.length > 1 &&
            etapes.map((e) => (
              <button key={e} type="button" aria-pressed={etapeDeLaPose(pose) === e} disabled={envoi} onClick={() => onChanger({ ...pose, choix: e })} className={`${CHOIX} ${allume(etapeDeLaPose(pose) === e)}`}>
                {t(`poser.${e}`)}
              </button>
            ))}
          {objet && (
            <div className="flex flex-wrap items-center gap-1" role="radiogroup" aria-label={t("depuis")}>
              <span className="text-xs text-ink-muted">{t("depuis")}</span>
              {[false, true].map((depuisObjet) => (
                <button
                  key={String(depuisObjet)}
                  type="button"
                  role="radio"
                  aria-checked={pose.depuisObjet === depuisObjet}
                  disabled={envoi}
                  onClick={() => onChanger({ ...pose, depuisObjet })}
                  className={`${CHOIX} ${allume(pose.depuisObjet === depuisObjet)}`}
                >
                  {depuisObjet ? nom(objet) : t("depuisMoi")}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {pris.length > 0 && (
        <ul className="zone-defilante flex max-h-28 flex-wrap gap-x-4 gap-y-1 text-sm text-ink" aria-label={t("dedansTitre", { n: pris.length })}>
          {pris.map((id) => (
            <li key={id} className="flex items-center gap-2">
              {choisir && (
                <Checkbox
                  checked={!pose.retirees.includes(id)}
                  onChange={() => onChanger({ ...pose, retirees: pose.retirees.includes(id) ? pose.retirees.filter((x) => x !== id) : [...pose.retirees, id] })}
                  aria-label={t("garderCible", { nom: nom(id) })}
                  disabled={envoi}
                />
              )}
              {nom(id)}
            </li>
          ))}
        </ul>
      )}
      {toutesRetirees && <p className="text-xs text-ink-muted">{t("garderUneCible")}</p>}
    </>
  );
}
