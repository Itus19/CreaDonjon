import { useTranslations } from "next-intl";
import type { KnownPricesBlockData } from "@/src/core/schemas/blocks/knownPrices";
import { formatCpFr } from "@/src/i18n/fr";
import { etatDeLaDenreeFr, LOTS_FR, nomDeLaDenreeFr, niveauSeulFr } from "@/src/i18n/denreesFr";

/**
 * V4-86 (esquisse A) — le bloc « Cours connus » d'une ville : ce que le personnage a appris du prix des denrées
 * là-bas, et quand. Un souvenir, pas le prix du jour ; le moteur l'écrit, il ne s'édite pas.
 */
export default function KnownPricesView({ data }: { data: KnownPricesBlockData }) {
  const t = useTranslations("solo.coursConnus");
  const lignes = data.entries.filter((e) => LOTS_FR[e.good]).sort((a, b) => b.day - a.day);
  if (lignes.length === 0) return <p className="text-sm text-ink-muted">{t("vide")}</p>;
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-left text-xs text-ink-muted">
          <th className="py-1 pr-2 font-medium">{t("denree")}</th>
          <th className="py-1 pr-2 font-medium">{t("savoir")}</th>
          <th className="py-1 font-medium">{t("date")}</th>
        </tr>
      </thead>
      <tbody>
        {lignes.map((e) => {
          const cher = e.level === "rare" || e.level === "penurie";
          const bon = e.level === "abondant" || e.level === "surabondant";
          return (
            <tr key={e.good} className="border-b border-edge/20 last:border-b-0" title={etatDeLaDenreeFr(e.good, e.level)}>
              <td className="py-0.5 pr-2 text-ink">{nomDeLaDenreeFr(e.good)}</td>
              <td className={`py-0.5 pr-2 ${cher ? "text-danger" : bon ? "text-success" : "text-ink-soft"}`}>
                {e.price_cp !== null && e.level !== "penurie" ? <span className="font-mech">{t("prix", { prix: formatCpFr(e.price_cp), lot: LOTS_FR[e.good].un.toLowerCase() })}</span> : niveauSeulFr(e.good, e.level)}
              </td>
              <td className="py-0.5 text-xs text-ink-muted">
                {e.date ?? t("jour", { jour: e.day })}, {t(e.source === "seen" ? "vu" : "entendu")}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
