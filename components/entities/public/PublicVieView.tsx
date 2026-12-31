import { useTranslations } from "next-intl";
import type { FaitDeSaVie } from "@/src/server/services/mainSurLesVies";

/**
 * V4-361 (esquisse A) — « Ce qui lui est arrivé », dans le wiki d'une partie
 * solo : les faits de vie que le personnage a appris, datés à la saison, le
 * plus récent d'abord. Le serveur n'envoie rien de ce qui se cache
 * (`ceQuiLuiEstArrive`). Mêmes titres et filets que les blocs du wiki.
 */
export default function PublicVieView({ view }: { view: FaitDeSaVie[] }) {
  const t = useTranslations("solo.vies");
  return (
    <div className="border-b border-edge/60 py-4 last:border-b-0">
      <h3 className="block-title mb-2">{t("titre")}</h3>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        {view.map(({ quand, texte }) => (
          <div key={`${quand}-${texte}`} className="contents">
            <dt className="text-xs leading-5 text-ink-muted">{quand}</dt>
            <dd className="text-ink">{texte}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
