"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { resoudreLaChute } from "@/lib/ui/planCombatApi";
import FenetreDeDemande from "./FenetreDeDemande";

export interface ChuteEnAttente {
  id: string;
  label: string;
  metres: number;
  des: number;
}

const BOUTON = "min-h-11 rounded-full border border-edge px-4 py-1 text-sm text-ink transition-colors hover:border-accent hover:text-accent disabled:opacity-50";
const BOUTON_FORT = "min-h-11 rounded-full border border-accent bg-accent px-4 py-1 text-sm text-panel transition-colors disabled:opacity-50";

/**
 * V4-182 (esquisse A) — une créature en l'air devenue À terre ou neutralisée tombe : la fenêtre du MJ
 * (celle des demandes) dit « Chute de 6 m : 2d6 contondants » ; les dés de l'app (lancés par le
 * serveur), le total des vrais dés, ou « se pose sans dommage » (vol stationnaire). « Plus tard »
 * la ferme jusqu'à ce que la chute change. Rien n'est lu ici : les chutes viennent des lignes du combat.
 * La même fenêtre chez la joueuse (son PJ seulement) : la première réponse compte, l'autre côté lit « déjà résolue ».
 */
export default function FenetreDeChute({
  campaignId,
  combatId,
  chutes,
  onResolue,
  vue = "mj",
}: {
  campaignId: string;
  combatId: string;
  chutes: readonly ChuteEnAttente[];
  onResolue: () => void;
  /** V4-182 (esquisse A) : chez la joueuse, la feuille du bas et « Tu tombes » ; « se pose sans dommage » reste au MJ. */
  vue?: "mj" | "joueuse";
}) {
  const t = useTranslations("fenetreChute");
  const [ecartees, setEcartees] = useState<ReadonlySet<string>>(new Set());
  const [total, setTotal] = useState("");
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [fait, setFait] = useState<string | null>(null);
  const cle = (c: ChuteEnAttente) => `${c.id}:${c.metres}`;
  const chute = chutes.find((c) => !ecartees.has(cle(c)));
  if (!chute && !fait) return null;

  async function resoudre(choix: Parameters<typeof resoudreLaChute>[3]) {
    if (!chute) return;
    setOccupe(true);
    setErreur(null);
    try {
      const r = await resoudreLaChute(campaignId, combatId, chute.id, choix, t("erreur"));
      setFait(choix.resolution === "poser" ? t("pose", { nom: chute.label }) : t("tombe", { nom: chute.label, total: r.total }));
      setTotal("");
      onResolue();
    } catch (e) {
      console.error("Chute en échec", e);
      setErreur(e instanceof Error ? e.message : t("erreur"));
    } finally {
      setOccupe(false);
    }
  }

  const fermer = () => {
    if (fait) {
      setFait(null);
      return;
    }
    if (chute) setEcartees((s) => new Set([...s, cle(chute)]));
  };
  const saisi = Number(total);
  const totalValide = chute !== undefined && total !== "" && Number.isInteger(saisi) && saisi >= chute.des && saisi <= chute.des * 6;

  return (
    <FenetreDeDemande variante={vue === "mj" ? "modale" : "feuille"} titre={chute && !fait ? (vue === "mj" ? t("titre", { nom: chute.label }) : t("titreJoueuse")) : t("titreFait")} refus={null} termine={fait !== null} onPlusTard={fermer}>
      {fait ? (
        <p role="status" className="text-sm text-ink">
          {fait}
        </p>
      ) : (
        chute && (
          <div className="flex flex-col gap-3" data-testid="fenetre-chute">
            <p className="text-sm text-ink">{chute.des > 0 ? t("degats", { m: String(chute.metres).replace(".", ","), des: chute.des }) : t("sansDegats", { m: String(chute.metres).replace(".", ",") })}</p>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" disabled={occupe} onClick={() => void resoudre({ resolution: "rouler" })} className={BOUTON_FORT}>
                {chute.des > 0 ? t("lancer", { des: chute.des }) : t("tomber")}
              </button>
              {chute.des > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <input
                    type="number"
                    inputMode="numeric"
                    min={chute.des}
                    max={chute.des * 6}
                    value={total}
                    onChange={(e) => setTotal(e.target.value)}
                    aria-label={t("total")}
                    placeholder={t("total")}
                    className="min-h-11 w-36 rounded-lg border border-edge bg-panel px-2 text-sm text-ink"
                  />
                  <button type="button" disabled={occupe || !totalValide} onClick={() => void resoudre({ resolution: "saisir", total: saisi })} className={BOUTON}>
                    {t("valider")}
                  </button>
                </span>
              )}
              {vue === "mj" && (
                <button type="button" disabled={occupe} onClick={() => void resoudre({ resolution: "poser" })} className={BOUTON}>
                  {t("poser")}
                </button>
              )}
            </div>
            {erreur && (
              <p role="alert" className="text-xs text-danger">
                {erreur}
              </p>
            )}
          </div>
        )
      )}
    </FenetreDeDemande>
  );
}
