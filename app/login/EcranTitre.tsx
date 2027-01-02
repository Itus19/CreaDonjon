"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { CadreTitre, PANNEAU_VERRE, TITRE_PANNEAU } from "@/components/brand/CadreTitre";
import { clearCachedGet } from "@/components/shell/useCachedGet";
import { cheminInvitation, type PanneauTitre } from "@/lib/ui/ecranTitre";
import type { AppLogoKey } from "@/src/core/brand/identity";
import { createAccount, login, requestResetAction, type ActionState, type RequestResetState } from "./actions";

const etatInitial: ActionState = null;
const etatInitialOubli: RequestResetState = null;

const CHAMP =
  "rounded-xl border border-edge bg-panel-sunken px-3 py-2.5 text-sm text-ink outline-none focus:border-accent";
const LABEL = "flex flex-col gap-1.5 text-sm text-ink-soft";
const BOUTON_PLEIN =
  "rounded-full bg-accent px-4 py-2.5 text-sm font-bold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50 motion-reduce:transition-none";
const BOUTON_LIEN = "self-start text-sm text-ink-muted hover:text-ink";
const PILULE =
  "rounded-full border border-edge-strong bg-panel px-4 py-3.5 text-base font-semibold text-ink backdrop-blur-md transition-[transform,border-color] duration-150 hover:scale-[1.03] hover:border-accent motion-reduce:transition-none motion-reduce:hover:scale-100";

interface EcranTitreProps {
  name: string;
  tagline: string;
  logoKey: AppLogoKey;
  logoUrl: string | null;
  /** Sur l'app installée (V4-4), l'adresse du portail, où se crée un compte ; `null` ailleurs. */
  portail: string | null;
  /** L'adresse des parties de la machine (V5-72) ; `null` quand il n'y en a pas. */
  machine: string | null;
}

/**
 * Écran-titre (V3.1-85) : le nom et le logo de l'application, puis un menu de
 * trois pilules ; choisir en ouvre le panneau à la place du menu. La création
 * mène toujours à un compte « tag » (nom + mot de passe, aucun email) ; `/signup`
 * (compte à email) n'est pas lié d'ici.
 */
export function EcranTitre({ name, tagline, logoKey, logoUrl, portail, machine }: EcranTitreProps) {
  const t = useTranslations("ecranTitre");
  const [panneau, setPanneau] = useState<PanneauTitre>("menu");
  const searchParams = useSearchParams();
  const lienInvalide = searchParams.get("error") === "lien-invalide";

  // Point de passage obligé entre deux comptes (audit F-17) : le cache de
  // `useCachedGet` vit au niveau du module et survit aux navigations douces,
  // donc à `logout`/`login`. Le vider ici garantit qu'un compte ne voit jamais,
  // même fugacement, les données du précédent.
  useEffect(() => {
    clearCachedGet();
  }, []);

  const titres: Record<Exclude<PanneauTitre, "menu">, string> = {
    connexion: t("titreConnexion"),
    creation: t("titreCreation"),
    oubli: t("titreOubli"),
    invitation: t("titreInvitation"),
  };

  return (
    <CadreTitre
      identite={{ name, tagline, logoKey, logoUrl }}
      message={lienInvalide && <p className="mt-3 text-center text-sm text-danger">{t("lienInvalideRefaire")}</p>}
    >
        {panneau === "menu" ? (
          <nav aria-label={t("titreMenu")} className="flex w-[300px] max-w-full flex-col gap-3 md:w-[340px]">
            <button
              type="button"
              onClick={() => setPanneau("connexion")}
              className={`${PILULE} !border-accent !bg-accent !text-accent-ink`}
            >
              {t("seConnecter")}
            </button>
            {portail ? (
              <a href={`${portail}/login`} className={`${PILULE} text-center`}>
                {t("creerCompteSurLePortail")}
              </a>
            ) : (
              <button type="button" onClick={() => setPanneau("creation")} className={PILULE}>
                {t("creerCompte")}
              </button>
            )}
            <button type="button" onClick={() => setPanneau("invitation")} className={PILULE}>
              {t("lienInvitation")}
            </button>
            {machine && (
              <a href={machine} className={`${PILULE} text-center`}>
                {t("jouerIci")}
              </a>
            )}
          </nav>
        ) : (
          <section className={PANNEAU_VERRE}>
            <button type="button" onClick={() => setPanneau("menu")} className="self-start text-sm text-accent hover:text-accent-hover">
              {t("menu")}
            </button>
            <h2 className={TITRE_PANNEAU}>{titres[panneau]}</h2>
            {panneau === "connexion" && <PanneauConnexion onOubli={() => setPanneau("oubli")} />}
            {panneau === "creation" && <PanneauCreation />}
            {panneau === "oubli" && <PanneauOubli onRetour={() => setPanneau("connexion")} />}
            {panneau === "invitation" && <PanneauInvitation />}
          </section>
        )}
    </CadreTitre>
  );
}

function PanneauConnexion({ onOubli }: { onOubli: () => void }) {
  const t = useTranslations("ecranTitre");
  const [etat, action, enCours] = useActionState(login, etatInitial);
  // React vide un formulaire `action` après chaque envoi : le nom est gardé ici
  // pour qu'une faute de mot de passe ne le fasse pas retaper. Jamais le mot de passe.
  const [identifiant, setIdentifiant] = useState("");
  return (
    <form action={action} className="flex flex-col gap-3">
      <label className={LABEL}>
        {t("identifiant")}
        <input
          name="identifier"
          type="text"
          required
          autoComplete="username"
          value={identifiant}
          onChange={(e) => setIdentifiant(e.target.value)}
          className={CHAMP}
        />
      </label>
      <label className={LABEL}>
        {t("motDePasse")}
        <input name="password" type="password" required autoComplete="current-password" className={CHAMP} />
      </label>
      {etat?.error && <p className="text-sm text-danger">{etat.error}</p>}
      <button type="submit" disabled={enCours} className={BOUTON_PLEIN}>
        {enCours ? t("connexionEnCours") : t("seConnecter")}
      </button>
      <button type="button" onClick={onOubli} className={BOUTON_LIEN}>
        {t("oubliLien")}
      </button>
    </form>
  );
}

function PanneauCreation() {
  const t = useTranslations("ecranTitre");
  const [etat, action, enCours] = useActionState(createAccount, etatInitial);
  const [nom, setNom] = useState("");
  return (
    <form action={action} className="flex flex-col gap-3">
      <label className={LABEL}>
        {t("nom")}
        <input
          name="handleName"
          type="text"
          required
          maxLength={40}
          autoComplete="nickname"
          value={nom}
          onChange={(e) => setNom(e.target.value)}
          className={CHAMP}
        />
      </label>
      <label className={LABEL}>
        {t("motDePasse")}
        <input
          name="password"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          placeholder={t("motDePasseCreation")}
          className={CHAMP}
        />
      </label>
      <p className="text-xs leading-relaxed text-ink-muted">{t("noteCreation")}</p>
      {etat?.error && <p className="text-sm text-danger">{etat.error}</p>}
      <button type="submit" disabled={enCours} className={BOUTON_PLEIN}>
        {enCours ? t("creationEnCours") : t("creerMonCompte")}
      </button>
    </form>
  );
}

function PanneauOubli({ onRetour }: { onRetour: () => void }) {
  const t = useTranslations("ecranTitre");
  const [etat, action, enCours] = useActionState(requestResetAction, etatInitialOubli);
  const envoyee = etat !== null && "success" in etat;
  return (
    <div className="flex flex-col gap-3">
      {envoyee ? (
        <p role="status" className="rounded-2xl border border-accent/50 bg-accent/10 px-3 py-2.5 text-sm leading-relaxed text-ink">
          {t("demandeEnvoyee")}
        </p>
      ) : (
        <form action={action} className="flex flex-col gap-3">
          <p className="text-xs leading-relaxed text-ink-muted">{t("noteOubli")}</p>
          <label className={LABEL}>
            {t("identifiant")}
            <input name="identifier" type="text" required autoComplete="username" className={CHAMP} />
          </label>
          {etat !== null && "error" in etat && <p className="text-sm text-danger">{etat.error}</p>}
          <button type="submit" disabled={enCours} className={BOUTON_PLEIN}>
            {enCours ? t("envoiEnCours") : t("envoyerDemande")}
          </button>
        </form>
      )}
      <button type="button" onClick={onRetour} className={BOUTON_LIEN}>
        {t("revenirConnexion")}
      </button>
    </div>
  );
}

function PanneauInvitation() {
  const t = useTranslations("ecranTitre");
  const router = useRouter();
  const [invalide, setInvalide] = useState(false);
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const chemin = cheminInvitation(String(new FormData(e.currentTarget).get("lien") ?? ""));
        if (chemin === null) {
          setInvalide(true);
          return;
        }
        setInvalide(false);
        router.push(chemin);
      }}
    >
      <label className={LABEL}>
        {t("champLien")}
        <input name="lien" type="text" required autoComplete="off" onChange={() => setInvalide(false)} className={CHAMP} />
      </label>
      {invalide && <p className="text-sm text-danger">{t("lienInvalide")}</p>}
      <button type="submit" className={BOUTON_PLEIN}>
        {t("ouvrirInvitation")}
      </button>
    </form>
  );
}
