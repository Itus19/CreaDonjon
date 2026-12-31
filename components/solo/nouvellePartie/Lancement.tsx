"use client";

import { useTranslations } from "next-intl";

/** Ce qui s'affiche au bas de l'écran : `lancement` dit qu'un lancement a échoué, et qu'il se refait tel quel. */
export type Erreur = { message: string; lancement: boolean };

/**
 * V4-421 — le bouton qui lance la partie, et ce qui s'est mal passé. Un
 * lancement est une seule écriture : s'il échoue, rien n'est gardé, les choix
 * restent à l'écran et le même bouton le refait.
 */
export default function Lancement({ erreur, pret, occupe, onLancer }: { erreur: Erreur | null; pret: boolean; occupe: boolean; onLancer: () => void }) {
  const t = useTranslations("partie");
  return (
    <>
      {erreur && (
        <p role="alert" className="text-sm text-danger">
          {erreur.lancement ? t("nouvelle.echec", { raison: erreur.message }) : erreur.message}
        </p>
      )}
      <button
        type="button"
        disabled={!pret}
        aria-disabled={occupe}
        onClick={onLancer}
        className="w-fit rounded-full bg-accent px-6 py-3 text-base font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50"
      >
        {occupe ? t("nouvelle.lancement") : erreur?.lancement ? t("nouvelle.reessayer") : t("nouvelle.lancer")}
      </button>
    </>
  );
}
