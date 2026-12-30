"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import Interrupteur from "@/components/rules/Interrupteur";
import CranDuRecit from "./CranDuRecit";
import {
  MATURE_CONTENTS,
  MATURE_TONES,
  RECIT_PERSONNES,
  REGISTRE_MAX,
  STYLE_MATURE_MAX,
  type MatureContent,
  type RecitPersonne,
  type RecitSettings,
} from "@/src/core/campaigns/recit";
import { VOIX_ECRITES } from "@/src/core/plume/voix";
import { DESTINIES, INTRIGUE_DENSITIES } from "@/src/core/intrigues/settings";
import { PALIERS_DE_VIE, SERVICES_SRD } from "@/src/core/rules/servicesSrd";
import { formatCpFr } from "@/src/i18n/fr";
import { ROAD_DANGERS } from "@/src/core/voyage/imprevus";
import type { CampaignTableSettings, CampaignTableSettingsPatch } from "@/src/core/campaigns/tableSettings";

/** Ce que l'écran règle : tout ce qui se change aussi en cours de partie (V3.2-105). */
export type ValeursReglagesPartie = Pick<
  CampaignTableSettings,
  "recit" | "solo_show_outcome" | "solo_permadeath" | "solo_hunger_thirst" | "solo_lifestyle" | "solo_costly_components" | "solo_intrigue_density" | "solo_destiny" | "solo_road_danger"
>;

/**
 * V3.2-91 / V3.2-105 — Les réglages d'une partie solo, un seul composant pour
 * deux écrans : « Nouvelle partie » (avant que la partie existe, l'état reste
 * local) et le volet « Réglages » de l'écran solo (chaque geste s'enregistre).
 * Règle de l'auteur : tout réglage choisi au départ se change en cours de
 * partie. Ce qui ne se change plus (graine, monde de départ) arrive par
 * `lectureSeule`, affiché sans commande.
 *
 * Le composant est contrôlé : il rend `valeurs` et appelle `onChange` avec un
 * réglage partiel, au geste pour les interrupteurs, en quittant le champ pour
 * les deux textes (pas une écriture par frappe dans le volet).
 */
export default function ReglagesPartie({
  valeurs,
  onChange,
  occupe = false,
  lectureSeule,
  avant,
}: {
  valeurs: ValeursReglagesPartie;
  onChange: (patch: CampaignTableSettingsPatch) => void;
  occupe?: boolean;
  /** Le volet : graine et monde de départ, lus sans se changer. */
  lectureSeule?: ReactNode;
  /** « Nouvelle partie » : la section Le monde, propre à l'écran de départ. */
  avant?: ReactNode;
}) {
  const t = useTranslations("partie");
  const { recit } = valeurs;
  const [registre, setRegistre] = useState(recit.registre);
  const libelles: Record<RecitPersonne, string> = { tu: t("recit.tu"), vous: t("recit.vous"), il: t("recit.il") };

  return (
    <div className="flex flex-col gap-3">
      {avant}
      {lectureSeule && <Section titre={t("monde.titre")}>{lectureSeule}</Section>}

      <Section titre={t("matures.titre")} aide={t("matures.aide")}>
        {(Object.keys(MATURE_CONTENTS) as MatureContent[]).map((contenu) => (
          <ContenuMature key={contenu} contenu={contenu} recit={recit} occupe={occupe} onChange={onChange} />
        ))}
      </Section>

      <Section titre={t("recit.titre")}>
        <CranDuRecit recit={recit} occupe={occupe} onChange={(patch) => onChange({ recit: patch })} />
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t("recit.personne")}>
          {RECIT_PERSONNES.map((p) => (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={recit.personne === p}
              disabled={occupe}
              onClick={() => p !== recit.personne && onChange({ recit: { personne: p } })}
              className={`rounded-full border px-3 py-1.5 text-sm transition-colors disabled:opacity-50 ${recit.personne === p ? "border-accent bg-accent/10 text-accent" : "border-edge text-ink hover:bg-panel-raised"}`}
            >
              {libelles[p]}
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-xs text-ink-muted">{t("recit.voix")}</span>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t("recit.voix")}>
            {VOIX_ECRITES.map((v) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={recit.voix === v}
                disabled={occupe}
                onClick={() => v !== recit.voix && onChange({ recit: { voix: v } })}
                className={`rounded-full border px-3 py-1.5 text-sm transition-colors disabled:opacity-50 ${recit.voix === v ? "border-accent bg-accent/10 text-accent" : "border-edge text-ink hover:bg-panel-raised"}`}
              >
                {t(`recit.voix_${v}`)}
              </button>
            ))}
          </div>
          <p className="text-xs text-accent">{t(`recit.voixAide_${recit.voix}`)}</p>
        </div>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-ink-muted">{t("recit.registre")}</span>
          <textarea
            value={registre}
            maxLength={REGISTRE_MAX}
            rows={4}
            onChange={(e) => setRegistre(e.target.value)}
            onBlur={() => registre !== recit.registre && onChange({ recit: { registre } })}
            className="rounded-md border border-edge bg-transparent px-2 py-1.5 text-sm text-ink outline-none"
          />
        </label>
        <Interrupteur
          actif={valeurs.solo_show_outcome}
          disabled={occupe}
          onChange={() => onChange({ solo_show_outcome: !valeurs.solo_show_outcome })}
          titre={t("recit.issue")}
          aide={t("recit.issueAide")}
        />
      </Section>

      <Section titre={t("jeu.titre")}>
        <Interrupteur
          actif={valeurs.solo_permadeath}
          disabled={occupe}
          onChange={() => onChange({ solo_permadeath: !valeurs.solo_permadeath })}
          titre={t("jeu.mort")}
          aide={valeurs.solo_permadeath ? t("jeu.mortDefinitive") : t("jeu.mortRevenir")}
        />
        <Interrupteur
          actif={valeurs.solo_hunger_thirst}
          disabled={occupe}
          onChange={() => onChange({ solo_hunger_thirst: !valeurs.solo_hunger_thirst })}
          titre={t("jeu.faim")}
          aide={t("jeu.faimAide")}
        />
        {/* V4-97 (esquisse A) — le train de vie du SRD, désactivé par défaut ; le prix d'un jour dans l'aide. */}
        <Choix
          libelle={t("jeu.trainDeVie")}
          options={(["off", ...PALIERS_DE_VIE] as const).map((p) => ({ valeur: p, texte: t(`jeu.trainDeVieNiveaux.${p}`) }))}
          actuelle={valeurs.solo_lifestyle ?? "off"}
          aide={valeurs.solo_lifestyle ? `${SERVICES_SRD.trainDeVieCp[valeurs.solo_lifestyle] === 0 ? "Gratuit" : `${formatCpFr(SERVICES_SRD.trainDeVieCp[valeurs.solo_lifestyle])} par jour`}. ${t("jeu.trainDeVieAide")}` : t("jeu.trainDeVieAideOff")}
          occupe={occupe}
          onChange={(p) => onChange({ solo_lifestyle: p === "off" ? null : p })}
        />
        {/* V3.2-230 (ADR 0139) — le monde donne le danger de chaque route, ce réglage le multiplie. */}
        <Choix
          libelle={t("jeu.routes")}
          options={ROAD_DANGERS.map((d) => ({ valeur: d, texte: t(`jeu.routesNiveaux.${d}`) }))}
          actuelle={valeurs.solo_road_danger}
          aide={t("jeu.routesAide")}
          occupe={occupe}
          onChange={(d) => onChange({ solo_road_danger: d })}
        />
      </Section>

      {/* V3.2-222 (esquisse B) — la magie à part : l'interrupteur des composantes coûteuses, et le rappel de ce qui est toujours vérifié. */}
      <Section titre={t("magie.titre")}>
        <Interrupteur
          actif={valeurs.solo_costly_components}
          disabled={occupe}
          onChange={() => onChange({ solo_costly_components: !valeurs.solo_costly_components })}
          titre={t("magie.composantes")}
          aide={valeurs.solo_costly_components ? t("magie.composantesActives") : t("magie.composantesCoupees")}
        />
        <p className="text-xs text-ink-muted">{t("magie.toujours")}</p>
      </Section>

      {/* V3.2-113 — densité d'intrigues et destinée : valent dès la semaine suivante, sans supprimer d'intrigue en cours. */}
      <Section titre={t("intrigues.titre")} aide={t("intrigues.aide")}>
        <Choix
          libelle={t("intrigues.densite")}
          options={INTRIGUE_DENSITIES.map((d) => ({ valeur: d, texte: t(`intrigues.densites.${d}`) }))}
          actuelle={valeurs.solo_intrigue_density}
          aide={t(`intrigues.densitesAide.${valeurs.solo_intrigue_density}`)}
          occupe={occupe}
          onChange={(d) => onChange({ solo_intrigue_density: d })}
        />
        <Choix
          libelle={t("intrigues.destinee")}
          options={DESTINIES.map((d) => ({ valeur: d, texte: t(`intrigues.destinees.${d}`) }))}
          actuelle={valeurs.solo_destiny}
          aide={t(`intrigues.destineesAide.${valeurs.solo_destiny}`)}
          occupe={occupe}
          onChange={(d) => onChange({ solo_destiny: d })}
        />
      </Section>
    </div>
  );
}

/**
 * V3.2-174 — Un contenu mature : l'interrupteur, puis, allumé, son ton
 * (pudique, romancé, cru) et le champ libre qui l'affine. Le ton s'enregistre
 * au geste, le texte en quittant le champ.
 */
function ContenuMature({
  contenu,
  recit,
  occupe,
  onChange,
}: {
  contenu: MatureContent;
  recit: RecitSettings;
  occupe: boolean;
  onChange: (patch: CampaignTableSettingsPatch) => void;
}) {
  const t = useTranslations("partie.matures");
  const champs = MATURE_CONTENTS[contenu];
  const actif = recit[champs.actif];
  const ton = recit[champs.ton];
  const [style, setStyle] = useState(recit[champs.style]);
  return (
    <div className="flex flex-col gap-2">
      <Interrupteur
        actif={actif}
        disabled={occupe}
        onChange={() => onChange({ recit: { [champs.actif]: !actif } })}
        titre={t(`${contenu}.titre`)}
        aide={t(`${contenu}.aide`)}
      />
      {actif && (
        <div className="flex flex-col gap-2 pl-1">
          <Choix
            libelle={t("ton")}
            options={MATURE_TONES.map((v) => ({ valeur: v, texte: t(`tons.${v}`) }))}
            actuelle={ton}
            aide={t(`${contenu}.tons.${ton}`)}
            occupe={occupe}
            onChange={(v) => onChange({ recit: { [champs.ton]: v } })}
          />
          <label className="flex flex-col gap-1">
            <span className="text-xs text-ink-muted">{t("precisions")}</span>
            <textarea
              value={style}
              maxLength={STYLE_MATURE_MAX}
              rows={3}
              placeholder={t(`${contenu}.exemple`)}
              onChange={(e) => setStyle(e.target.value)}
              onBlur={() => style !== recit[champs.style] && onChange({ recit: { [champs.style]: style } })}
              className="rounded-md border border-edge bg-transparent px-2 py-1.5 text-sm text-ink outline-none placeholder:text-ink-muted"
            />
          </label>
        </div>
      )}
    </div>
  );
}

/** Un choix parmi quelques valeurs, en pastilles (même recette que la personne du récit). */
function Choix<T extends string>({
  libelle,
  options,
  actuelle,
  aide,
  occupe,
  onChange,
}: {
  libelle: string;
  options: { valeur: T; texte: string }[];
  actuelle: T;
  aide: string;
  occupe: boolean;
  onChange: (valeur: T) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs text-ink-muted">{libelle}</span>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={libelle}>
        {options.map((o) => (
          <button
            key={o.valeur}
            type="button"
            role="radio"
            aria-checked={actuelle === o.valeur}
            disabled={occupe}
            onClick={() => o.valeur !== actuelle && onChange(o.valeur)}
            className={`rounded-full border px-3 py-1.5 text-sm transition-colors disabled:opacity-50 ${actuelle === o.valeur ? "border-accent bg-accent/10 text-accent" : "border-edge text-ink hover:bg-panel-raised"}`}
          >
            {o.texte}
          </button>
        ))}
      </div>
      <p className="text-xs text-ink-muted">{aide}</p>
    </div>
  );
}

/** Une section repliable, ouverte d'office : on lance en un clic, on regarde si l'on veut. */
export function Section({ titre, aide, children, ouverte = true }: { titre: string; aide?: string; children: ReactNode; ouverte?: boolean }) {
  return (
    <details open={ouverte} className="group rounded-lg border border-edge bg-panel">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-semibold text-ink">
        {titre}
        <span aria-hidden="true" className="text-xs text-ink-muted transition-transform group-open:rotate-90 motion-reduce:transition-none">
          ▸
        </span>
      </summary>
      <div className="flex flex-col gap-3 border-t border-edge px-4 py-3">
        {aide && <p className="text-xs text-ink-muted">{aide}</p>}
        {children}
      </div>
    </details>
  );
}
