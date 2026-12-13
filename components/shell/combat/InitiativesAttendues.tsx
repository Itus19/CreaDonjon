"use client";

import { useTranslations } from "next-intl";
import SaisieVraiDe from "@/components/shell/sauvegarde/SaisieVraiDe";

const BOUTON = "min-h-9 rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:border-accent hover:text-accent disabled:opacity-50";

/**
 * V4-166 — pendant les jets d'initiative, dans l'onglet « En attente » de l'écran de bataille : chaque PJ dont
 * l'initiative manque, avec les deux entrées de tout jet (l'app lance, ou le dé jeté à la table). Le dé nu
 * part au serveur, qui ajoute le modificateur ; « modificateur inclus » écrit le total tel quel. L'ancienne
 * ligne du suivi offrait « … » pour ça ; l'ordre du tour de l'écran de bataille n'a pas de « … ».
 * Aucune lecture ici : tout vient de l'appelant (CABLAGE C1).
 */
export default function InitiativesAttendues({
  lignes,
  occupe,
  onLancer,
  onDe,
  onTotal,
}: {
  lignes: readonly { id: string; label: string }[];
  occupe: boolean;
  onLancer: (id: string) => void;
  onDe: (id: string, natural: number) => void;
  onTotal: (id: string, total: number) => void;
}) {
  const t = useTranslations("bataille.attente");
  return (
    <ul className="flex flex-col gap-2">
      {lignes.map((l) => (
        <li key={l.id} className="flex flex-col gap-1.5 rounded-r-lg border-l-2 border-accent bg-panel-raised/60 px-2.5 py-2" data-testid="initiative-attendue">
          <div className="flex flex-wrap items-center gap-2">
            <b className="min-w-0 flex-1 text-sm text-ink">{l.label}</b>
            <button type="button" disabled={occupe} onClick={() => onLancer(l.id)} className={BOUTON}>
              {t("lancerPour")}
            </button>
          </div>
          <SaisieVraiDe desactive={occupe} aide={false} onValider={(valeur, inclus) => (inclus ? onTotal(l.id, valeur) : onDe(l.id, valeur))} />
        </li>
      ))}
    </ul>
  );
}
