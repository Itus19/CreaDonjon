import { useTranslations } from "next-intl";
import { INTRIGUE_TEMPLATES } from "@/src/core/intrigues/gabarits";
import type { IntrigueBlockData } from "@/src/core/schemas/blocks/intrigue";

/**
 * V3.2-109 — le bloc « Intrigue » en lecture, pour le MJ seulement (toujours
 * réservé au MJ, et écarté des liens publics). Il ne s'édite pas : le moteur
 * le fait avancer chaque semaine de jeu.
 */
export default function IntrigueView({ data }: { data: IntrigueBlockData }) {
  const t = useTranslations("fiche.intrigue");
  const template = INTRIGUE_TEMPLATES.find((g) => g.key === data.templateKey);
  if (!template) return <p className="text-sm text-ink-soft">{t("gabaritInconnu")}</p>;
  const etape = template.stages[data.stage];
  const roles = template.roles.map((r) => (data.roles[r.key] ? r.label : t("roleVide", { role: r.label }))).join(", ");
  return (
    <div className="flex flex-col gap-2 text-sm">
      <p className="text-xs text-ink-soft">{t("avertissement")}</p>
      {/* V3.2-111 : le nom et la phrase donnés par l'IA, sinon ceux du gabarit. */}
      <p className="font-semibold text-ink">{data.dressing?.name ?? template.label}</p>
      <p className="text-ink-soft">{data.dressing?.summary ?? template.summary}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{t("statut")}</dt>
        <dd className="text-ink">{t(`statuts.${data.status}`)}</dd>
        {data.status === "active" && etape && (
          <>
            <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{t("etape")}</dt>
            <dd className="text-ink">{t("etapeEnCours", { etape: etape.label, numero: data.stage + 1, total: template.stages.length, fin: data.stageEndsWeek })}</dd>
          </>
        )}
        <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{t("roles")}</dt>
        <dd className="text-ink">{roles}</dd>
        <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{t("semaines")}</dt>
        <dd className="font-mech text-ink">{data.endedWeek === null ? t("depuis", { debut: data.startedWeek }) : t("entre", { debut: data.startedWeek, fin: data.endedWeek })}</dd>
      </dl>
    </div>
  );
}
