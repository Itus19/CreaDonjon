import { Suspense } from "react";
import { modePoste, urlDuPortail } from "@/lib/poste/mode";
import { getAppIdentity } from "@/src/server/services/appIdentity";
import { getTranslations } from "next-intl/server";
import { CadreTitre, PANNEAU_VERRE, TITRE_PANNEAU } from "@/components/brand/CadreTitre";
import { laMachineEstPrete, origineDuCote } from "@/lib/poste/cote";
import { coteDeLaRequete } from "@/lib/supabase/cote";
import { EcranTitre } from "./EcranTitre";

/**
 * Écran-titre (V3.1-85). Composant serveur : l'identité de l'application
 * (nom, phrase, logo) arrive avec la page, sans aucun chargement côté client
 * (CABLAGE C1). Le `Suspense` sert au `useSearchParams` du composant client.
 */
export default async function LoginPage() {
  const { name, tagline, logoKey, logoUrl } = await getAppIdentity();
  if (modePoste() && (await coteDeLaRequete()) === "machine") {
    const t = await getTranslations("cote");
    return (
      <CadreTitre identite={{ name, tagline, logoKey, logoUrl }}>
        <section className={PANNEAU_VERRE}>
          <h2 className={TITRE_PANNEAU}>{t("machine")}</h2>
          <p className="text-sm text-ink-soft">{t("premiereFois")}</p>
          <a href={`${origineDuCote("table")}/auth/machine`} className="rounded-full bg-accent px-4 py-2.5 text-center text-sm font-bold text-accent-ink transition-colors hover:bg-accent-hover motion-reduce:transition-none">
            {t("direQuiJeSuis")}
          </a>
        </section>
      </CadreTitre>
    );
  }
  return (
    <Suspense fallback={null}>
      <EcranTitre name={name} tagline={tagline} logoKey={logoKey} logoUrl={logoUrl} portail={modePoste() ? urlDuPortail() : null} machine={modePoste() && laMachineEstPrete() ? `${origineDuCote("machine")}/` : null} />
    </Suspense>
  );
}
