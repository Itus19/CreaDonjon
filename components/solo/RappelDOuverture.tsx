import { getTranslations } from "next-intl/server";

/**
 * V4-322 — « La dernière fois » : le rappel que le moteur compose quand on
 * rouvre une partie. Même forme que l'ouverture d'une partie dans le fil
 * (`Fil.tsx`) : un petit titre et le liseré du récit. Rendu serveur, sans
 * retenir la page (sous `Suspense`) ; `null` : la partie vient d'être jouée.
 */
export default async function RappelDOuverture({ rappel }: { rappel: Promise<string | null> }) {
  const [texte, t] = await Promise.all([rappel, getTranslations("solo.rappel")]);
  if (!texte) return null;
  return (
    <section className="mt-3 flex flex-col gap-2" aria-label={t("titre")}>
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{t("titre")}</p>
      <p className="max-w-[110ch] border-l-2 border-gm pl-3 text-base leading-relaxed text-ink">{texte}</p>
    </section>
  );
}
