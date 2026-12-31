"use client";

import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "@/components/shared/Lien";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useModalKeyboard } from "@/components/shared/useModalKeyboard";

/**
 * V3.2-240 (ADR 0140) — l'onglet « Sauvegarde » du volet d'une partie solo :
 * enregistrer la partie dans un fichier, la reprendre depuis un fichier.
 * Esquisse A, choisie par l'auteur le 7 décembre.
 *
 * Tout passe par `/api/solo/sauvegarde` (V3.2-238 et 239) : le moteur et ses
 * garde-fous (propriétaire, plus récente gagne, jamais de fusion) restent
 * côté serveur ; l'écran ne fait que montrer le verdict. Aucun chargement
 * au montage (C1) : tout suit un geste.
 *
 * Après une reprise, `router.refresh()` (C5) : la liste « En solo » de
 * l'accueil, sa carte et ce volet dépendent tous de la partie reprise.
 */

interface VersionInfo {
  turn: number;
  date: string | null;
}

type Verdict = { gameId: string; fichier: VersionInfo; ici: VersionInfo };

type Reponse =
  | { status: "reprise"; gameId: string }
  | { status: "copie"; gameId: string; worldSlug: string }
  | ({ status: "identiques" | "plus_ancienne" | "divergentes" } & Verdict);

type Message = { ton: "ok" | "erreur" | "avertissement"; texte: string; lien?: { href: string; libelle: string } };

interface Enregistrement {
  save: unknown;
  warnings: string[];
  suggestedFilename: string;
}

function telecharger(nom: string, contenu: unknown) {
  const blob = new Blob([JSON.stringify(contenu)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nom;
  a.click();
  URL.revokeObjectURL(url);
}

const TONS: Record<Message["ton"], string> = {
  ok: "border-success",
  erreur: "border-danger",
  avertissement: "border-accent",
};

export default function PanneauSauvegarde({ campaignId }: { campaignId: string }) {
  const t = useTranslations("sauvegarde");
  const router = useRouter();
  const choisir = useRef<HTMLInputElement>(null);
  const [occupe, setOccupe] = useState<"enregistrer" | "reprendre" | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const [enAttente, setEnAttente] = useState<Enregistrement | null>(null);
  const [divergence, setDivergence] = useState<{ fichier: unknown; verdict: Verdict } | null>(null);
  const [survol, setSurvol] = useState(false);

  async function enregistrer() {
    setOccupe("enregistrer");
    setMessage(null);
    setEnAttente(null);
    try {
      const res = await fetch(`/api/solo/sauvegarde?campaignId=${encodeURIComponent(campaignId)}`);
      const corps = (await res.json().catch(() => null)) as (Enregistrement & { error?: string }) | null;
      if (!res.ok || !corps) {
        setMessage({ ton: "erreur", texte: corps?.error ?? t("echecEnregistrer") });
        return;
      }
      if (corps.warnings.length > 0) {
        setEnAttente(corps);
        return;
      }
      finirEnregistrement(corps);
    } catch (erreur) {
      console.error("Enregistrement de la sauvegarde :", erreur);
      setMessage({ ton: "erreur", texte: t("echecEnregistrer") });
    } finally {
      setOccupe(null);
    }
  }

  function finirEnregistrement(corps: Enregistrement) {
    telecharger(corps.suggestedFilename, corps.save);
    setEnAttente(null);
    setMessage({ ton: "ok", texte: t("enregistree", { nom: corps.suggestedFilename }) });
  }

  /** Envoie le fichier ; `choix` tranche une divergence déjà montrée à la personne. */
  async function envoyer(fichier: unknown, choix?: "fichier" | "copie") {
    setOccupe("reprendre");
    setMessage(null);
    try {
      const res = await fetch("/api/solo/sauvegarde", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ save: fichier, ...(choix ? { choice: choix } : {}) }),
      });
      // Une réponse qui n'est pas du JSON : l'hébergeur a coupé la requête avant l'app (corps trop gros).
      const corps = (await res.json().catch(() => null)) as (Reponse & { error?: string }) | { error?: string } | null;
      if (res.status === 413 || corps === null) {
        setMessage({ ton: "erreur", texte: t("tropGros") });
        return;
      }
      if (!res.ok || !("status" in corps)) {
        setMessage({ ton: "erreur", texte: ("error" in corps && corps.error) || t("echecReprendre") });
        return;
      }
      afficher(fichier, corps);
    } catch (erreur) {
      console.error("Reprise de la sauvegarde :", erreur);
      setMessage({ ton: "erreur", texte: t("echecReprendre") });
    } finally {
      setOccupe(null);
    }
  }

  /** Une partie reprise ou copiée change la liste « En solo », sa carte et ce volet : le serveur les rend à nouveau (C5). */
  function actualiserLaListe() {
    router.refresh();
  }

  function afficher(fichier: unknown, reponse: Reponse) {
    setDivergence(null);
    switch (reponse.status) {
      case "reprise":
        setMessage({ ton: "ok", texte: t("reprise", { tour: tourDe(fichier) }) });
        actualiserLaListe();
        return;
      case "copie":
        setMessage({ ton: "ok", texte: t("copie"), lien: { href: `/m/${reponse.worldSlug}/joueur/solo`, libelle: t("ouvrirCopie") } });
        actualiserLaListe();
        return;
      case "identiques":
        setMessage({ ton: "ok", texte: t("identiques", { tour: reponse.ici.turn }) });
        return;
      case "plus_ancienne":
        setMessage({ ton: "avertissement", texte: t("plusAncienne", { fichier: reponse.fichier.turn, ici: reponse.ici.turn }) });
        return;
      case "divergentes":
        setDivergence({ fichier, verdict: reponse });
        return;
    }
  }

  async function lire(fichier: File | undefined) {
    if (!fichier) return;
    setMessage(null);
    let contenu: unknown;
    try {
      contenu = JSON.parse(await fichier.text());
    } catch (erreur) {
      console.error("Lecture du fichier de sauvegarde :", erreur);
      setMessage({ ton: "erreur", texte: t("fichierIllisible") });
      return;
    }
    await envoyer(contenu);
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-ink">{t("enregistrerTitre")}</h3>
        <p className="text-sm text-ink-muted">{t("enregistrerNote")}</p>
        {enAttente ? (
          <div className="flex flex-col gap-2">
            {enAttente.warnings.map((w) => (
              <p key={w} className="rounded-r-lg border-l-[3px] border-accent bg-panel-sunken px-3 py-1.5 text-sm text-ink">
                {w}
              </p>
            ))}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => finirEnregistrement(enAttente)}
                className="rounded-full bg-accent px-4 py-1.5 text-sm font-medium text-accent-ink transition-colors hover:bg-accent-hover"
              >
                {t("enregistrerQuandMeme")}
              </button>
              <button
                type="button"
                onClick={() => setEnAttente(null)}
                className="rounded-full border border-edge px-4 py-1.5 text-sm text-ink transition-colors hover:bg-panel-raised"
              >
                {t("annuler")}
              </button>
            </div>
          </div>
        ) : (
          <div>
            <button
              type="button"
              disabled={occupe !== null}
              onClick={enregistrer}
              className="rounded-full bg-accent px-4 py-1.5 text-sm font-medium text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50"
            >
              {occupe === "enregistrer" ? t("enregistrement") : t("enregistrer")}
            </button>
          </div>
        )}
      </section>

      <hr className="border-edge" />

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-ink">{t("reprendreTitre")}</h3>
        <p className="text-sm text-ink-muted">{t("reprendreNote")}</p>
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setSurvol(true);
          }}
          onDragLeave={() => setSurvol(false)}
          onDrop={(e) => {
            e.preventDefault();
            setSurvol(false);
            void lire(e.dataTransfer.files[0]);
          }}
          className={`rounded-lg border-[1.5px] border-dashed p-4 text-center text-sm transition-colors ${
            survol ? "border-accent bg-accent/10 text-ink" : "border-edge-strong text-ink-muted"
          }`}
        >
          {occupe === "reprendre" ? (
            t("lecture")
          ) : (
            <>
              {t("deposer")}{" "}
              <button type="button" onClick={() => choisir.current?.click()} className="text-accent underline underline-offset-2">
                {t("choisir")}
              </button>
              .
            </>
          )}
          <input
            ref={choisir}
            type="file"
            accept=".json,application/json"
            className="hidden"
            aria-label={t("reprendreTitre")}
            onChange={(e) => {
              void lire(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </div>
      </section>

      {message && (
        <p role="status" className={`rounded-r-lg border-l-[3px] bg-panel-sunken px-3 py-1.5 text-sm text-ink ${TONS[message.ton]}`}>
          {message.texte}
          {message.lien && (
            <>
              {" "}
              <Link href={message.lien.href} className="text-accent underline underline-offset-2">
                {message.lien.libelle}
              </Link>
            </>
          )}
        </p>
      )}

      {divergence && (
        <DialogueDivergence
          verdict={divergence.verdict}
          occupe={occupe === "reprendre"}
          onGarderIci={() => {
            setDivergence(null);
            setMessage({ ton: "ok", texte: t("gardeIci") });
          }}
          onGarderFichier={() => void envoyer(divergence.fichier, "fichier")}
          onGarderLesDeux={() => void envoyer(divergence.fichier, "copie")}
          onAnnuler={() => setDivergence(null)}
        />
      )}
    </div>
  );
}

/** Le numéro de tour que dit l'en-tête d'un fichier déjà lu ; 0 si l'en-tête est étrange (le serveur l'a validé avant). */
function tourDe(fichier: unknown): number {
  const entete = fichier !== null && typeof fichier === "object" ? (fichier as { header?: { turn?: unknown } }).header : undefined;
  return typeof entete?.turn === "number" ? entete.turn : 0;
}

function Cote({ titre, info, libelleDate }: { titre: string; info: VersionInfo; libelleDate: (date: string) => string }) {
  const t = useTranslations("sauvegarde");
  return (
    <div className="rounded-lg border border-edge bg-panel-sunken p-3">
      <p className="text-xs font-bold uppercase tracking-widest text-ink-muted">{titre}</p>
      <p className="font-display text-2xl text-ink">{t("tour", { tour: info.turn })}</p>
      <p className="text-xs text-ink-muted">{info.date ? libelleDate(info.date) : t("aucunTour")}</p>
    </div>
  );
}

/**
 * La divergence : le fichier et la partie ont chacun avancé depuis la même
 * version. On dit les deux tours et les deux dates, on propose les trois
 * issues, on ne fusionne jamais (ADR 0140, point 4). Même patron de voile
 * que `ConfirmDialog`, dont les deux boutons ne suffisent pas ici.
 */
function DialogueDivergence({
  verdict,
  occupe,
  onGarderIci,
  onGarderFichier,
  onGarderLesDeux,
  onAnnuler,
}: {
  verdict: Verdict;
  occupe: boolean;
  onGarderIci: () => void;
  onGarderFichier: () => void;
  onGarderLesDeux: () => void;
  onAnnuler: () => void;
}) {
  const t = useTranslations("sauvegarde");
  const format = useFormatter();
  const panneau = useRef<HTMLDivElement>(null);
  useModalKeyboard({ open: true, onClose: onAnnuler, panelRef: panneau });
  const date = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "long", timeStyle: "short" });
  const choix = "rounded-lg border border-edge bg-panel px-3 py-2 text-left text-sm text-ink transition-colors hover:bg-panel-raised disabled:opacity-50";

  return createPortal(
    <div className="voile-floute fixed inset-0 z-[1100] flex items-center justify-center bg-scrim p-4" onClick={onAnnuler} role="dialog" aria-modal="true" aria-label={t("divergenceTitre")}>
      <div
        ref={panneau}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-[18px] border border-edge-strong bg-panel-raised p-4 shadow-2xl outline-none backdrop-blur-[var(--blur)]"
      >
        <h2 className="text-sm font-semibold text-ink">{t("divergenceTitre")}</h2>
        <p className="mt-1.5 text-sm text-ink-muted">{t("divergenceIntro")}</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Cote titre={t("leFichier")} info={verdict.fichier} libelleDate={(d) => t("enregistreLe", { date: date(d) })} />
          <Cote titre={t("laPartie")} info={verdict.ici} libelleDate={(d) => t("dernierTourLe", { date: date(d) })} />
        </div>
        <div className="mt-3 flex flex-col gap-1.5">
          <button type="button" disabled={occupe} onClick={onGarderIci} className={choix}>
            {t("garderIci")}
            <span className="block text-xs text-ink-muted">{t("garderIciNote")}</span>
          </button>
          <button type="button" disabled={occupe} onClick={onGarderFichier} className={choix}>
            {t("garderFichier")}
            <span className="block text-xs text-ink-muted">{t("garderFichierNote")}</span>
          </button>
          <button type="button" disabled={occupe} onClick={onGarderLesDeux} className={`${choix} border-accent`}>
            {t("garderLesDeux")}
            <span className="block text-xs text-ink-muted">{t("garderLesDeuxNote")}</span>
          </button>
        </div>
        <div className="mt-3 flex justify-end">
          <button type="button" onClick={onAnnuler} className="rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel">
            {t("annuler")}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
