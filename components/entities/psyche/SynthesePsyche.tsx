import Link from "next/link";
import { useTranslations } from "next-intl";
import PersonalityRadar from "@/components/entities/psyche/PersonalityRadar";
import WorldviewRadar from "@/components/entities/psyche/WorldviewRadar";
import { CentresInteret } from "@/components/entities/psyche/CentresInteret";
import { PERSONALITY_POLE_KEYS, WORLDVIEW_POLE_KEYS, type PersonalityPoleKey, type WorldviewPoleKey } from "@/src/core/psyche/keys";
import { orientationText } from "@/src/core/psyche/orientation";
import type { PersonalityBlockData } from "@/src/core/schemas/blocks/personality";
import type { WorldviewBlockData } from "@/src/core/schemas/blocks/worldview";
import { PERSONALITY_POLES_FR, WORLDVIEW_POLES_FR } from "@/src/i18n/fr";
import { penchantIntime, polesMarques } from "@/lib/ui/synthesePsyche";

const BOUTON = "rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-ink transition-colors hover:bg-accent-hover";
const BOUTON_DISCRET = "rounded-full border border-edge px-4 py-2 text-sm text-ink transition-colors hover:bg-panel-raised";
const TITRE = "text-xs font-semibold uppercase tracking-wider text-ink-muted";
const HORIZONS = ["life", "arc", "session"] as const;

/**
 * V3.2-134 — la synthèse qui clôt le questionnaire de psyché : le caractère
 * (identité de la fiche), le tempérament et les convictions en radars et en
 * bandes nommées, les aspirations, les centres d'intérêt et l'intimité, sur
 * un seul écran. Lecture seule : tout se corrige ensuite sur la fiche.
 *
 * Réservé à qui peut modifier la fiche (la page le vérifie) : l'intimité et
 * les vraies valeurs des intérêts y figurent, comme dans l'éditeur.
 * Sans état ni crochet client : rendu côté serveur.
 */
export default function SynthesePsyche({
  nom,
  identite,
  personnalite,
  convictions,
  suiteHref,
  ficheHref,
  suiteEstFiche,
}: {
  nom: string;
  /** Espèce, classes, historique, pronoms : déjà résolus en libellés. */
  identite: string[];
  personnalite: PersonalityBlockData | null;
  convictions: WorldviewBlockData | null;
  suiteHref: string;
  ficheHref: string;
  suiteEstFiche: boolean;
}) {
  const t = useTranslations("fiche.psyche.synthese");
  const tq = useTranslations("fiche.psyche.questionnaire");
  const ti = useTranslations("fiche.psyche.intimite");
  const tr = useTranslations("fiche.psyche");

  const valeursP = Object.fromEntries((personnalite?.poles ?? []).map((p) => [p.key, p.value])) as Partial<Record<PersonalityPoleKey, number>>;
  const valeursV = Object.fromEntries((convictions?.poles ?? []).map((p) => [p.key, p.value])) as Partial<Record<WorldviewPoleKey, number>>;
  const temperament = polesMarques(PERSONALITY_POLE_KEYS, PERSONALITY_POLES_FR, valeursP);
  const croyances = polesMarques(WORLDVIEW_POLE_KEYS, WORLDVIEW_POLES_FR, valeursV);
  const prioritaires = (personnalite?.priority ?? []).map((k) => PERSONALITY_POLES_FR[k].label);
  const aspirations = HORIZONS.flatMap((h) => (personnalite?.aspirations ?? []).filter((a) => a.horizon === h).map((a) => ({ horizon: h, text: a.text })));
  const intimite = personnalite?.intimacy ?? null;
  const penchant = (valeur: number, gauche: string, droite: string) => {
    const p = penchantIntime(valeur);
    if (!p) return null;
    const cote = p.cote === "gauche" ? gauche : droite;
    return p.net ? cote : t("plutot", { cote: cote.toLowerCase() });
  };
  const lignesIntimite = intimite
    ? [
        intimite.situation ? ti(`situations.${intimite.situation}`) : null,
        orientationText(intimite.orientation.sexual.genders, intimite.orientation.romantic.genders, intimite.orientation),
        penchant(intimite.modesty, ti("pudeur"), ti("liberte")),
        penchant(intimite.commitment, ti("engagement"), ti("legerete")),
        penchant(intimite.nudity_self, t("nuditePersoGene"), t("nuditePersoAise")),
        penchant(intimite.nudity_seen, t("nuditeVueSurprise"), t("nuditeVueHabitude")),
      ].filter((l): l is string => Boolean(l))
    : [];

  return (
    <section className="flex flex-col gap-5 rounded-lg border border-edge bg-panel p-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-base font-semibold text-ink">{t("titre", { nom })}</h1>
        <p className="text-sm text-ink-soft">{t("intro")}</p>
      </div>

      {identite.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className={TITRE}>{t("caractere")}</span>
          <p className="text-sm text-ink">{identite.join(" · ")}</p>
        </div>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <span className={TITRE}>{tq("temperament")}</span>
          {personnalite && <PersonalityRadar poles={personnalite.poles} label={tr("radarLabel")} />}
          <p className="text-sm text-ink">{temperament.join(", ") || tq("rienDeMarque")}</p>
          {prioritaires.length > 0 && <p className="text-xs text-ink-muted">{t("prioritaires", { poles: prioritaires.join(", ") })}</p>}
        </div>
        <div className="flex flex-col gap-2">
          <span className={TITRE}>{tq("convictions")}</span>
          {convictions && <WorldviewRadar poles={convictions.poles} label={t("radarConvictions")} />}
          <p className="text-sm text-ink">{croyances.join(", ") || tq("rienDeMarque")}</p>
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <span className={TITRE}>{tq("aspirations")}</span>
        {aspirations.length === 0 ? (
          <p className="text-sm text-ink-muted">{tq("rienDeMarque")}</p>
        ) : (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            {aspirations.map((a, i) => (
              <div key={i} className="contents">
                <dt className="text-ink-muted">{t(`horizons.${a.horizon}`)}</dt>
                <dd className="text-ink">{a.text}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>

      <CentresInteret entries={personnalite?.interests ?? []} />

      {lignesIntimite.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className={TITRE}>{ti("titre")}</span>
          <p className="text-sm text-ink">{lignesIntimite.join(" · ")}</p>
        </div>
      )}

      <p className="text-xs text-ink-muted">{t("corriger")}</p>
      <div className="flex flex-wrap gap-2">
        <Link href={suiteHref} className={BOUTON}>
          {t("continuer")}
        </Link>
        {!suiteEstFiche && (
          <Link href={ficheHref} className={BOUTON_DISCRET}>
            {t("ouvrirFiche")}
          </Link>
        )}
      </div>
    </section>
  );
}
