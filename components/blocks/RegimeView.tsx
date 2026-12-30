import { useTranslations } from "next-intl";
import { REGIME_AGGREGATES, effectiveEquilibrium, type RegimeBlockData } from "@/src/core/worldgen/regime";
import { motDeLAxe } from "@/src/core/worldgen/direLaContestation";
import { CLES_D_AXES } from "@/src/core/worldgen/regimeAxes";
import { TRACES } from "@/src/core/worldgen/reponses";
import { INTEREST_LABELS_FR } from "@/src/core/psyche/interests";

/**
 * V3.2-33 — le bloc « Régime » en lecture, pour le MJ seulement : la RLS ne
 * l'envoie jamais à un joueur (bloc toujours réservé au MJ). L'équilibre
 * montré est l'équilibre effectif, groupes d'intérêt et répression compris ;
 * la valeur du dernier choc s'affiche quand il y en a eu un.
 */
export default function RegimeView({ data }: { data: RegimeBlockData }) {
  const t = useTranslations("fiche.regime");
  const equilibre = effectiveEquilibrium(data);
  const groupes = data.interestGroups.length === 0 ? t("aucun") : data.interestGroups.map((g) => t("groupeEntre", { cle: g.key, satisfaction: g.satisfaction })).join(", ");
  return (
    <div className="flex flex-col gap-2 text-sm">
      <p className="text-xs text-ink-soft">{t("avertissement")}</p>
      <dl className="grid grid-cols-[auto_1fr_auto] gap-x-4 gap-y-1">
        <div className="contents" aria-hidden="true">
          <span />
          <span className="text-xs text-ink-muted">{t("equilibre")}</span>
          <span className="text-xs text-ink-muted">{data.asOfWeek !== null ? t("dernierChoc", { semaine: data.asOfWeek }) : ""}</span>
        </div>
        {REGIME_AGGREGATES.map((a) => (
          <div key={a} className="contents">
            <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{t(`agregats.${a}`)}</dt>
            <dd className="font-mech text-ink">{equilibre[a]}</dd>
            <dd className="font-mech text-ink-soft">{data.asOfWeek !== null ? data.current[a] : ""}</dd>
          </div>
        ))}
        <div className="contents">
          <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{t("groupes")}</dt>
          <dd className="col-span-2 text-ink">{groupes}</dd>
        </div>
        {data.norms.length > 0 && (
          <div className="contents">
            <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{t("normes")}</dt>
            <dd className="col-span-2 text-ink">{data.norms.map((n) => `${INTEREST_LABELS_FR[n.key]} ${n.value > 0 ? "+" : ""}${n.value}`).join(", ")}</dd>
          </div>
        )}
        {CLES_D_AXES.filter((a) => data.power?.axes[a]).map((a) => (
          <div key={a} className="contents">
            <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{t(`axes.${a}`)}</dt>
            <dd className="col-span-2 text-ink">{motDeLAxe(a, data.power!.axes[a]!)}</dd>
          </div>
        ))}
        {(data.power?.laws.length ?? 0) > 0 && (
          <div className="contents">
            <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{t("lois")}</dt>
            <dd className="col-span-2 text-ink">{data.power!.laws.map((l) => `${TRACES[l.law].nom} (${t(l.posed ? "posee" : "retiree").toLowerCase()})`).join(", ")}</dd>
          </div>
        )}
      </dl>
    </div>
  );
}
