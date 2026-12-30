import { useTranslations } from "next-intl";

/** V4-316 — Sous une scène, ce qui lui permet de dire un détail sensible : « D'où ça vient : la nuit, dedans, sans lumière ». */
export default function CausesDuDetail({ causes }: { causes: readonly string[] }) {
  const t = useTranslations("solo");
  return <p className="text-xs text-ink-muted">{t("causes", { causes: causes.join(" ; ") })}</p>;
}
