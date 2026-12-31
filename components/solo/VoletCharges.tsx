"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import CarteAGestes from "@/components/solo/CarteAGestes";
import FenetreDuPouvoir from "@/components/solo/TableauDuPouvoir";
import { useSoloContexte } from "@/components/solo/SoloContexte";
import { useLectureDuVolet } from "@/components/solo/useLectureDuVolet";
import type { VueDeCharge } from "@/src/server/services/charges";

type Montre = Pick<VueDeCharge, "ici" | "nom" | "ville" | "ecran" | "delegue" | "membres" | "compte" | "aVoir">;

/** Ce que la carte et l'écran disent d'une charge, au même endroit : son genre, sa ville, qui s'en occupe, sa saison. */
function Entete({ charge }: { charge: Montre }) {
  const t = useTranslations("solo.charges");
  const { delegue, compte, membres } = charge;
  const prise = charge.aVoir.includes("taken");
  return (
    <>
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-semibold text-ink">{charge.nom}</span>
        <span className="shrink-0 text-xs text-ink-muted">{t(`genre.${charge.ecran}`)}</span>
      </span>
      <span className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-xs text-ink-soft">
        <span>{charge.ville}</span>
        {membres !== null && <span>{t("membres", { n: membres })}</span>}
        {!prise && <span>{delegue ? t("confieA", { nom: delegue.nom, consigne: t(`consigne.${delegue.consigne}`) }) : t(charge.ici ? "parToi" : "parPersonne")}</span>}
        {compte && <span className="tabular-nums text-ink">{t("solde", { perte: String(compte.perte), montant: compte.solde })}</span>}
        {charge.aVoir.length > 0 && <span className="rounded-full border border-accent px-2 text-ink">{t("signe")}</span>}
      </span>
    </>
  );
}

/** Le compte de la saison en cours. Chaque montant vient du moteur, déjà écrit : l'écran n'additionne rien. */
function Compte({ compte }: { compte: NonNullable<VueDeCharge["compte"]> }) {
  const t = useTranslations("solo.charges");
  const cote = (titre: string, vide: string, lignes: typeof compte.recettes) => (
    <tbody>
      <tr>
        <th colSpan={2} scope="colgroup" className="pt-2 text-left text-xs font-semibold uppercase tracking-wide text-ink-muted">{titre}</th>
      </tr>
      {lignes.length === 0 && (
        <tr>
          <td colSpan={2} className="text-ink-muted">{vide}</td>
        </tr>
      )}
      {lignes.map((l) => (
        <tr key={l.quoi}>
          <th scope="row" className="text-left font-normal">{t(`lignes.${l.quoi}`)}</th>
          <td className="text-right tabular-nums text-ink">{l.montant}</td>
        </tr>
      ))}
    </tbody>
  );
  return (
    <section className="flex flex-col gap-1 rounded-xl border border-edge bg-panel p-3" aria-label={t("compte")}>
      <h3 className="text-sm font-semibold text-ink">{t("compte")}</h3>
      <table className="w-full text-sm text-ink-soft">
        {cote(t("entre"), t("rienNEntre"), compte.recettes)}
        {cote(t("sort"), t("rienNeSort"), compte.couts)}
        <tfoot>
          <tr className="border-t border-edge">
            <th scope="row" className="pt-1 text-left font-semibold text-ink">{t("total")}</th>
            <td className="pt-1 text-right font-semibold tabular-nums text-ink">{`${compte.perte ? "−" : "+"} ${compte.solde}`}</td>
          </tr>
        </tfoot>
      </table>
      <p className="text-xs text-ink-muted">{t(`caisse.${compte.caisse}`)}</p>
    </section>
  );
}

/** L'écran d'une fonction : ce qui attend, le compte, les décisions que chaque système propose déjà, et qui s'en occupe. */
export function EcranDeCharge({ charge, peser }: { charge: VueDeCharge; /** V4-300 : ouvre le tableau des décisions. */ peser?: () => void }) {
  const t = useTranslations("solo.charges");
  const tBiens = useTranslations("solo.biens");
  const tGens = useTranslations("solo.gens");
  const tGouverne = useTranslations("solo.gouverne");
  const tConfies = useTranslations("solo.confies");
  const tCommerce = useTranslations("fabrication.gestesDuCommerce");
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1 px-1">
        <Entete charge={charge} />
      </div>
      {(charge.aVoir.length > 0 || charge.du || charge.coffre) && (
        <ul className="flex flex-col gap-1 px-1 text-sm text-ink">
          {charge.aVoir.map((r) => (
            <li key={r}>{r === "due" && charge.du ? t("du", { montant: charge.du }) : t(`aVoir.${r}`)}</li>
          ))}
          {charge.coffre && <li>{t("coffre", { montant: charge.coffre })}</li>}
        </ul>
      )}
      {charge.compte ? <Compte compte={charge.compte} /> : <p className="px-1 text-sm text-ink-muted">{charge.ici ? t("sansCompte") : t("loin", { ville: charge.ville })}</p>}
      {charge.ici && peser && !charge.aVoir.includes("taken") && (
        <button type="button" onClick={peser} className="self-start rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-ink transition-colors hover:bg-accent-hover">{t("peser")}</button>
      )}
      <CarteAGestes titre={t("decisions")} lignes={charge.biens} geste={(c) => tBiens(`gestes.${c}`)} />
      <CarteAGestes titre={t("decisions")} lignes={charge.commerce} geste={(c) => tCommerce(c)} />
      <CarteAGestes titre={t("decisions")} lignes={charge.gens} geste={(c) => tGens(`gestes.${c}`)} />
      <CarteAGestes titre={t("decisions")} lignes={charge.gouverne} geste={(c) => tGouverne(`gestes.${c}`)} />
      <CarteAGestes titre={t("confier")} lignes={charge.confies} geste={(c) => tConfies(`gestes.${c}`)} />
    </div>
  );
}

/** Les cartes du volet, une par fonction. */
export function ListeDesCharges({ charges, ouvrir }: { charges: readonly VueDeCharge[]; ouvrir: (id: string) => void }) {
  const t = useTranslations("solo.charges");
  return (
    <section className="flex flex-col gap-3" aria-label={t("titre")}>
      <h3 className="text-sm font-semibold text-ink">{t("titre")}</h3>
      <ul className="flex flex-col gap-2">
        {charges.map((c) => (
          <li key={c.id}>
            <button type="button" onClick={() => ouvrir(c.id)} aria-label={t("ouvrir", { nom: c.nom, ville: c.ville })} className="flex w-full flex-col gap-1 rounded-xl border border-edge bg-panel p-3 text-left transition-colors hover:bg-panel-raised motion-reduce:transition-none">
              <Entete charge={c} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * V4-299 (`specs/societes.md` §12.15, esquisse A) — « Mes charges » : une carte
 * par fonction tenue ; un clic ouvre son écran. L'entrée du rail n'existe que
 * si le personnage tient quelque chose. Un geste s'écrit dans « Que
 * fais-tu ? » : il joue un tour, comme partout.
 *
 * Lu à l'ouverture (docs/CABLAGE.md C1), relu après un tour s'il reste ouvert.
 */
export default function VoletCharges({ campaignId }: { campaignId: string }) {
  const t = useTranslations("solo.charges");
  const { heure } = useSoloContexte();
  const [ouverte, setOuverte] = useState<string | null>(null);
  const [pese, setPese] = useState(false);
  const etat = useLectureDuVolet<{ charges: VueDeCharge[] }>(`/api/campaigns/${campaignId}/solo/charges`, heure ? `${heure.day}:${heure.hour}:${heure.minute}` : null);

  if (etat.statut !== "pret") return <p className="text-sm text-ink-muted">{t(etat.statut)}</p>;
  const { charges } = etat.donnees;
  if (charges.length === 0) return <p className="text-sm text-ink-muted">{t("vide")}</p>;
  const charge = charges.find((c) => c.id === ouverte);
  if (charge)
    return (
      <div className="flex flex-col gap-3">
        <button type="button" onClick={() => setOuverte(null)} className="self-start rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised">
          <span aria-hidden="true">← </span>
          {t("retour")}
        </button>
        <EcranDeCharge charge={charge} peser={() => setPese(true)} />
        {pese && <FenetreDuPouvoir url={`/api/campaigns/${campaignId}/solo/charges/tableau?id=${encodeURIComponent(charge.id)}`} onFermer={() => setPese(false)} />}
      </div>
    );
  return <ListeDesCharges charges={charges} ouvrir={setOuverte} />;
}
