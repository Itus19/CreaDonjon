import { useTranslations } from "next-intl";
import type { SceneView } from "@/lib/solo/types";

/**
 * V4-225 (esquisse A) — Au cran « sans récit », personne ne décrit le lieu :
 * ce bloc montre ce que le wiki en laisse voir au personnage (description,
 * pièces, sorties, présents connus), tel que le serveur l'a déjà filtré
 * (règle 5). Il ne ferait que doubler le récit aux autres crans : la page ne
 * lui donne rien alors.
 */
export default function LieuSansRecit({ scene }: { scene: SceneView }) {
  const t = useTranslations("solo");
  const lieu = scene.lieu;
  if (!lieu) return null;
  const presents = scene.present.filter((p) => !p.inconnu).map((p) => p.name);
  const nInconnus = scene.present.filter((p) => p.inconnu).length;
  const heure = `${String(scene.time.hour).padStart(2, "0")} h ${String(scene.time.minute).padStart(2, "0")}`;
  return (
    <section className="flex flex-col gap-1 border-l-2 border-accent pl-3 text-sm text-ink-soft" aria-label={t("sansRecit.lieu")}>
      <h3 className="text-sm font-semibold text-ink">{scene.roomName ? `${scene.locationName} · ${scene.roomName}` : scene.locationName}</h3>
      {lieu.description && <p>{lieu.description}</p>}
      {presents.length + nInconnus > 0 && (
        <p>
          <span className="font-medium text-ink">{t("sansRecit.presents")}</span> {[...presents, ...(nInconnus > 0 ? [t("sansRecit.inconnus", { n: nInconnus })] : [])].join(" · ")}
        </p>
      )}
      {lieu.pieces.length > 0 && (
        <p>
          <span className="font-medium text-ink">{t("sansRecit.pieces")}</span> {lieu.pieces.join(" · ")}
        </p>
      )}
      {lieu.sorties.length > 0 && (
        <p>
          <span className="font-medium text-ink">{t("sansRecit.sorties")}</span> {lieu.sorties.join(" · ")}
        </p>
      )}
      <p className="text-xs text-ink-muted">{heure}</p>
    </section>
  );
}
