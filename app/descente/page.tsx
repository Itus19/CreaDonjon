import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { origineDuCote } from "@/lib/poste/cote";
import { modePoste } from "@/lib/poste/mode";
import { zJeton } from "@/lib/poste/passage";
import { coteDeLaRequete } from "@/lib/supabase/cote";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { estFini, quiDonne, travaux, type LigneDeDescente } from "@/src/server/services/descente";
import Link from "@/components/shared/Lien";
import PasSuivant from "./PasSuivant";

const zParams = z.object({ travail: zJeton.optional(), arret: z.enum(["hors-ligne", "connexion", "autre-compte", "perimee", "echec"]).optional() });

/** V5-74 — où en est la descente des parties solo. Chaque affichage lance le pas suivant ; rien ne se lit en base ici. */
export default async function DescentePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!modePoste() || (await coteDeLaRequete()) !== "machine") notFound();
  const user = await getAuthUser(await createClient());
  if (!user) redirect("/login");
  const params = zParams.safeParse(await searchParams).data ?? {};
  const vu = params.travail ? travaux.regarder(params.travail) : null;
  const travail = vu?.userId === user.id ? vu : null;
  const arret = params.arret ?? (travail ? null : "perimee");
  const fini = travail !== null && estFini(travail);
  const t = await getTranslations("descente");
  const nom = (l: LigneDeDescente) => l.nom || t("partieInconnue");

  return (
    <main className="flex min-h-dvh items-center justify-center p-4 font-sans">
      <section className="flex w-full max-w-xl flex-col gap-3 rounded-2xl border border-edge bg-panel p-5">
        <h1 className="block-title text-xl text-ink">{t(arret ? "titreArret" : fini ? "titreFini" : "titre")}</h1>
        {arret && <p role="alert" className="text-sm text-danger">{t(`arrets.${arret}`)}</p>}
        {travail && !fini && (
          <p role="status" className="text-sm text-ink-soft">
            {travail.enCours
              ? t("images", { nom: nom(travail.enCours.ligne), faites: travail.enCours.nombre - travail.enCours.images.length, nombre: travail.enCours.nombre })
              : t("avance", { faites: travail.lignes.length, total: travail.total })}
          </p>
        )}
        {travail && travail.lignes.length > 0 && (
          <ul className="flex flex-col gap-2">
            {travail.lignes.map((l, i) => (
              <li key={i} className="border-b border-edge/30 pb-2 text-sm text-ink">
                {nom(l)}
                <span className={`block text-xs ${l.issue === "refusee" || l.issue === "echec" ? "text-danger" : "text-ink-muted"}`}>
                  {l.raison ?? t(l.sens === "monter" ? `issuesEnLigne.${l.issue}` : `issues.${l.issue}`, { tour: l.tour })}
                  {l.imagesAbsentes > 0 && ` ${t("imagesAbsentes", { nombre: l.imagesAbsentes })}`}
                </span>
              </li>
            ))}
          </ul>
        )}
        {travail && !fini ? (
          <PasSuivant adresse={`${origineDuCote(quiDonne(travail))}/auth/parties?pas=${params.travail}`} libelle={t("continuer")} />
        ) : (
          <Link href="/" className="self-start rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-ink transition-colors hover:bg-accent-hover">
            {t("voirMesParties")}
          </Link>
        )}
      </section>
    </main>
  );
}
