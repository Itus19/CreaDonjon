"use client";

import Link from "@/components/shared/Lien";
import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import type { ConversationVue } from "@/lib/solo/types";

/**
 * V4-230 (esquisse A, ADR 0183) — Parler à un présent : ses sujets, au-dessus de
 * la barre de saisie, là où la réplique vient de s'écrire. Un sujet neuf porte un
 * point d'accent ; un sujet abordé s'estompe, et le choisir encore insiste.
 *
 * Tout arrive avec la réponse du tour : aucune requête ici (docs/QUOTAS.md). La
 * barre reste libre : une phrase tapée mène au même échange. L'écran ne sait ni
 * ce qui est tu, ni combien de questions il reste (règle 5).
 *
 * Pendant un tour, les boutons s'éteignent par `aria-disabled` et non `disabled` :
 * au clavier, le focus reste sur la liste d'un échange à l'autre.
 */
export default function SujetsDeConversation({
  conversation,
  worldSlug,
  occupe,
  prendreLeFocus,
  onChoisir,
  onFermer,
}: {
  conversation: ConversationVue;
  worldSlug: string;
  occupe: boolean;
  /** Ouverte depuis le visage de la personne : le clavier arrive sur le premier sujet. Une phrase tapée garde le sien. */
  prendreLeFocus: boolean;
  onChoisir: (sujet: ConversationVue["sujets"][number]) => void;
  onFermer: () => void;
}) {
  const t = useTranslations("solo.conversation");
  const { npc, sujets, salut, note, conge, appris, sansTour } = conversation;
  const cadre = useRef<HTMLElement>(null);
  useEffect(() => {
    if (prendreLeFocus) cadre.current?.querySelector<HTMLButtonElement>("button[data-sujet]")?.focus();
  }, [prendreLeFocus, npc.id]);

  return (
    <section
      ref={cadre}
      aria-label={t("avec", { nom: npc.nom })}
      onKeyDown={(e) => {
        if (e.key === "Escape") onFermer();
      }}
      className="mb-1.5 flex flex-col gap-2 rounded-lg border border-edge bg-panel px-4 py-3"
    >
      <div className="flex min-w-0 items-center justify-between gap-3">
        <h2 className="min-w-0 truncate font-chrome text-sm font-semibold text-ink">{t(conge ? "conge" : "avec", { nom: npc.nom })}</h2>
        <button type="button" onClick={onFermer} className="min-h-11 shrink-0 rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised md:min-h-0">
          {t(conge ? "fermer" : "prendreConge")}
        </button>
      </div>
      <div role="status" className="flex flex-col gap-1 text-sm text-ink-soft empty:hidden">
        {salut && <p>{salut}</p>}
        {note && <p>{note}</p>}
        {sansTour && !salut && !note && <p>{t("sansTour")}</p>}
        {conge && <p>{t("congeSuite")}</p>}
        {appris && (
          <p>
            {t("appris")}{" "}
            {appris.map((page, i) => (
              <span key={page.slug}>
                {i > 0 && ", "}
                <Link href={`/m/${worldSlug}/joueur/wiki/${page.slug}`} prefetch={false} className="text-link-entity hover:underline">
                  {page.nom}
                </Link>
              </span>
            ))}
          </p>
        )}
      </div>
      {sujets.length > 0 && (
        <ul className="zone-defilante flex max-h-36 flex-wrap gap-1.5">
          {sujets.map((sujet) => {
            const neuf = sujet.etat === "neuf";
            return (
              <li key={sujet.cle}>
                <button
                  type="button"
                  data-sujet={sujet.cle}
                  aria-disabled={occupe}
                  onClick={() => {
                    if (!occupe) onChoisir(sujet);
                  }}
                  title={neuf ? undefined : t("insister")}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors aria-disabled:cursor-default aria-disabled:opacity-50 md:min-h-8 ${neuf ? "border-edge-strong text-ink" : "border-edge text-ink-muted"} ${occupe ? "" : "hover:bg-panel-raised"}`}
                >
                  {neuf && <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-accent" />}
                  {sujet.libelle}
                  <span className="sr-only"> ({t(neuf ? "neuf" : "aborde")})</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
