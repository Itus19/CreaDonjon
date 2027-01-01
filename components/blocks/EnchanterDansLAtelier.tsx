"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import ProgressionTable from "@/components/rules/layouts/ProgressionTable";
import { lireEnchantable } from "@/lib/ui/atelierApi";
import type { GesteDEnchantement } from "@/src/core/butin/enchanter";
import { formatCpFr } from "@/src/i18n/fr";
import type { ChoixDEnchantement, EnchantementVu } from "@/src/server/services/enchantement";

const BOUTON = "min-h-11 rounded-full border border-edge px-2.5 py-1 text-xs text-ink transition-colors hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-edge disabled:hover:text-ink md:min-h-0";
const CHAMP = "min-h-11 w-fit max-w-full rounded-md border border-edge bg-panel-sunken px-2 py-1 text-xs text-ink md:min-h-0";
const signe = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);
const simple = (t: string) => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
/** Au-delà, on cherche plutôt qu'on ne parcourt. */
const LIGNES = 12;

/**
 * V4-412 (specs/butin-procedural.md §10) — « Enchanter », dans l'onglet Atelier : on choisit un objet du sac, on voit ce
 * qu'il porte (à défaire, à étudier) puis les magies à sa portée, avec leurs journées, leurs matières et leur jet. Ce
 * qui ne se peut pas reste montré avec sa raison, en bas. `onGeste` reçoit le geste (la table) et sa phrase (le solo).
 * Coût (docs/QUOTAS.md) : une lecture quand on choisit un objet, et après chaque geste ; jamais en sondage.
 */
export default function EnchanterDansLAtelier({ entityId, campaignId, objets, occupe, onGeste }: { entityId: string; campaignId: string | null; objets: { itemId: string; nom: string }[]; occupe: boolean; onGeste: (geste: GesteDEnchantement, phrase: string) => void }) {
  const t = useTranslations("fabrication");
  const [choisi, setChoisi] = useState("");
  const [cherche, setCherche] = useState("");
  const [lu, setLu] = useState<EnchantementVu | { itemId: string; erreur: true } | null>(null);
  // `objets` est neuf à chaque relecture de l'atelier : la magie de l'objet choisi se relit avec lui.
  const itemId = objets.some((o) => o.itemId === choisi) ? choisi : "";
  useEffect(() => {
    if (itemId === "") return;
    let quitte = false;
    lireEnchantable(entityId, campaignId, itemId, t("erreurLecture"))
      .then((vu) => { if (!quitte) setLu(vu); })
      .catch((e: unknown) => {
        console.error("Enchantements non lus", itemId, e);
        if (!quitte) setLu({ itemId, erreur: true });
      });
    return () => { quitte = true; };
  }, [entityId, campaignId, itemId, objets, t]);

  const vu = itemId !== "" && lu?.itemId === itemId ? lu : null;
  const gemme = vu !== null && "gemme" in vu && vu.gemme;
  const mots = simple(cherche);
  const trouves = vu && "choix" in vu ? vu.choix.filter((c) => simple(`${c.nom} ${c.texte} ${c.competences}`).includes(mots)).sort((a, b) => Number(a.refus !== null) - Number(b.refus !== null)) : [];
  const jet = (c: ChoixDEnchantement, arcanes: number) => (c.sue ? t("enchanter.recette") : t("enchanter.jet", { signe: signe(arcanes), dd: c.dd }));

  return (
    <section aria-label={t("enchanter.titre")} className="flex flex-col gap-2">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{t("enchanter.titre")}</h3>
      <select aria-label={t("enchanter.quoi")} value={itemId} onChange={(e) => { setChoisi(e.target.value); setCherche(""); }} className={CHAMP}>
        <option value="">{t("enchanter.quoi")}</option>
        {objets.map((o) => <option key={o.itemId} value={o.itemId}>{o.nom}</option>)}
      </select>
      {itemId !== "" && vu === null && <p className="text-sm text-ink-muted">{t("chargement")}</p>}
      {vu && "erreur" in vu && <p role="alert" className="text-sm text-danger">{t("erreurLecture")}</p>}
      {vu && "choix" in vu && (
        <>
          <p className="text-xs text-ink-muted">{`${t("enchanter.reste", { reste: vu.reste })}. ${t(gemme ? "enchanter.rateGemme" : "enchanter.rate")}`}</p>
          {vu.refus && <p className="text-xs text-danger">{vu.refus}</p>}
          {vu.portees.length > 0 && (
            <ul aria-label={t("enchanter.porte")} className="flex flex-col gap-2">
              {vu.portees.map((m) => (
                <li key={m.key} className="flex flex-wrap items-center gap-2 rounded-xl border border-edge bg-panel-sunken px-2.5 py-1.5">
                  <span className="flex min-w-0 flex-1 basis-48 flex-col">
                    <b className="text-sm font-semibold text-ink">{m.nom}</b>
                    <small className="text-xs text-ink-muted">{m.texte}</small>
                    <small className={`text-xs ${m.defaire.refus ? "text-danger" : "text-ink-muted"}`}>{m.defaire.refus ?? m.defaire.prix}</small>
                  </span>
                  {m.etudier && (
                    <button type="button" className={BOUTON} disabled={occupe} onClick={() => onGeste({ kind: "etudier_magie", itemId, key: m.key }, m.etudier!.phrase)}>
                      {t("enchanter.etudier", { jours: m.etudier.jours })}
                    </button>
                  )}
                  <button type="button" className={BOUTON} disabled={occupe || m.defaire.refus !== null} onClick={() => onGeste({ kind: "desenchanter", itemId, key: m.key }, m.defaire.phrase)}>
                    {t("enchanter.defaire")}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {vu.refus === null && vu.choix.length > LIGNES && <input type="search" value={cherche} onChange={(e) => setCherche(e.target.value)} placeholder={t("enchanter.filtre")} aria-label={t("enchanter.filtre")} className={CHAMP} />}
          {vu.refus === null && trouves.length === 0 && <p className="text-sm text-ink-muted">{t("enchanter.rien")}</p>}
          {trouves.length > 0 && (
            <ProgressionTable
              columns={[
                { key: "magie", label: t("enchanter.colMagie") },
                { key: "travail", label: t("enchanter.colTravail"), align: "center" },
                { key: "matieres", label: t("enchanter.colMatieres"), align: "center" },
                { key: "geste", label: "", align: "center" },
              ]}
              rows={trouves.slice(0, LIGNES).map((c) => [
                {
                  key: "magie",
                  value: (
                    <span className={`flex flex-col ${c.refus ? "opacity-60" : ""}`}>
                      <span>{c.nom}</span>
                      <small className="text-xs text-ink-muted">{`${c.texte} · ${c.competences}`}</small>
                      <small className={`text-xs ${c.refus ? "text-danger" : "text-ink-muted"}`}>{c.refus ?? jet(c, vu.arcanes)}</small>
                    </span>
                  ),
                },
                { key: "travail", value: <small className="text-xs">{c.prix}</small> },
                { key: "matieres", value: c.matieresCp > 0 ? formatCpFr(c.matieresCp) : "—" },
                {
                  key: "geste",
                  value: (
                    <button type="button" className={BOUTON} disabled={occupe || c.refus !== null} title={c.refus ?? undefined} onClick={() => onGeste({ kind: "enchanter", itemId, key: c.key, ...(c.set ? { set: c.set } : {}) }, c.phrase)}>
                      {t("enchanter.poser")}
                    </button>
                  ),
                },
              ])}
            />
          )}
          {trouves.length > LIGNES && <p className="text-xs text-ink-muted">{t("enchanter.autres", { n: trouves.length - LIGNES })}</p>}
        </>
      )}
    </section>
  );
}
