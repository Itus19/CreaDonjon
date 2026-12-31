"use client";

import { useTranslations } from "next-intl";
import { BoutonPetit } from "@/components/rules/briques/ContexteBriques";
import { remplacerA, retirerA } from "@/lib/ui/briquesRegle";
import { REGIME_AGGREGATES, type InterestGroup, type InterestNorm, type RegimeAggregate, type RegimeBlockData } from "@/src/core/worldgen/regime";
import { motDeLAxe } from "@/src/core/worldgen/direLaContestation";
import { CATALOGUE_DES_CORPS } from "@/src/core/worldgen/corps";
import { CORPS_A_POSER, PACTES_A_POSER, type CorpsAPoser, type CorpsEcrit, type PacteAPoser, type PacteEcrit } from "@/src/core/worldgen/diplomatieEnVille";
import { CATALOGUE_DES_PACTES } from "@/src/core/worldgen/pactes";
import { LOIS_A_POSER, type PouvoirEcrit } from "@/src/core/worldgen/politiqueEnVille";
import { AXES_DU_REGIME, CLES_D_AXES, type AxeDuRegime } from "@/src/core/worldgen/regimeAxes";
import { TRACES } from "@/src/core/worldgen/reponses";
import { AXES_DES_FINANCES, type AxeDesFinances } from "@/src/i18n/financesFr";
import { INTEREST_KEYS, INTEREST_LABELS_FR, type InterestKey } from "@/src/core/psyche/interests";

const CHAMP = "w-full rounded-md border border-edge bg-transparent px-2 py-1.5 text-sm text-ink outline-none";

/** Un entier de −100 à +100, ou rien : une saisie hors bornes est ignorée, comme dans le bloc « Ville ». */
function borne(valeur: string): number | null {
  const n = Number(valeur);
  return Number.isInteger(n) && n >= -100 && n <= 100 ? n : null;
}

/**
 * V3.2-33 — le bloc « Régime » d'une ville, réservé au MJ. Le MJ règle
 * l'équilibre des sept agrégats et les groupes d'intérêt ; la valeur du jour,
 * elle, ne se saisit pas : les événements et les intrigues la déplacent, et
 * elle revient seule vers l'équilibre (`worldgen/regime.ts`).
 */
export default function RegimeBlockEditor({ data, onChange }: { data: RegimeBlockData; onChange: (d: RegimeBlockData) => void }) {
  const t = useTranslations("fiche.regime");

  const majEquilibre = (a: RegimeAggregate, v: number) => onChange({ ...data, equilibrium: { ...data.equilibrium, [a]: v } });
  const groupes = data.interestGroups;
  const majGroupes = (liste: InterestGroup[]) => onChange({ ...data, interestGroups: liste });
  // V3.2-40 : les normes de la ville sur les centres d'intérêt ; une norme à zéro n'est pas gardée.
  const normes = data.norms;
  const majNormes = (liste: InterestNorm[]) => onChange({ ...data, norms: liste.filter((n) => n.value !== 0) });
  const libres = INTEREST_KEYS.filter((k) => !normes.some((n) => n.key === k));

  // V4-277 : le pouvoir écrit à la main ; tout laissé à l'histoire, le champ disparaît du bloc.
  const pouvoir = data.power ?? { axes: {}, laws: [] };
  const majPouvoir = (p: PouvoirEcrit) => {
    onChange({ ...data, power: Object.values(p.axes).every((v) => v === undefined) && p.laws.length === 0 && !p.pacts?.length && !p.bodies?.length ? undefined : p });
  };
  const majAxe = (axe: AxeDuRegime, valeur: string) => {
    const axes = { ...pouvoir.axes, [axe]: valeur === "" ? undefined : valeur } as PouvoirEcrit["axes"];
    majPouvoir({ ...pouvoir, axes });
  };
  // V4-342 : l'impôt et les armes écrits à la main ; rien d'écrit, les champs disparaissent du bloc.
  const ecrites: Partial<Record<AxeDesFinances, string>> = { ...data.fiscal, ...data.arms };
  const majFinances = (axe: AxeDesFinances, valeur: string) => {
    const champ = axe === "levy" || axe === "command" ? "arms" : "fiscal";
    const { [axe]: _avant, ...autres } = { ...data[champ] } as Record<string, string>;
    void _avant;
    const reste = valeur === "" ? autres : { ...autres, [axe]: valeur };
    onChange({ ...data, [champ]: Object.keys(reste).length === 0 ? undefined : reste });
  };
  // V4-279 : les pactes de cet État et les corps qui siègent ici.
  const pactes = pouvoir.pacts ?? [];
  const majPactes = (liste: PacteEcrit[]) => majPouvoir({ ...pouvoir, pacts: liste });
  const corps = pouvoir.bodies ?? [];
  const majCorps = (liste: CorpsEcrit[]) => majPouvoir({ ...pouvoir, bodies: liste });
  const corpsLibres = CORPS_A_POSER.filter((k) => !corps.some((c) => c.body === k));
  const majuscule = (s: string) => `${s[0]!.toUpperCase()}${s.slice(1)}`;
  const loisLibres = LOIS_A_POSER.filter((k) => !pouvoir.laws.some((l) => l.law === k));

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-ink-soft">{t("avertissement")}</p>
      <div className="flex flex-col gap-2">
        <span className="text-xs text-ink-soft">
          {t("equilibre")} · {t("aideEquilibre")}
        </span>
        <div className="grid grid-cols-2 gap-2 @md:grid-cols-4">
          {REGIME_AGGREGATES.map((a) => (
            <label key={a} className="flex min-w-0 flex-col gap-1 text-xs text-ink-soft">
              {t(`agregats.${a}`)}
              <input
                type="number"
                min={-100}
                max={100}
                step={1}
                value={data.equilibrium[a]}
                onChange={(e) => {
                  const v = borne(e.target.value);
                  if (v !== null) majEquilibre(a, v);
                }}
                className={`${CHAMP} font-mech`}
              />
            </label>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-xs text-ink-soft">
          {t("groupes")} · {t("aideGroupes")}
        </span>
        {groupes.map((g, i) => (
          <div key={i} className="grid grid-cols-[1fr_6rem_auto] items-end gap-2">
            <input aria-label={t("groupe")} value={g.key} onChange={(e) => majGroupes(remplacerA(groupes, i, { ...g, key: e.target.value }))} className={CHAMP} />
            <input
              aria-label={t("satisfaction")}
              type="number"
              min={-100}
              max={100}
              step={1}
              value={g.satisfaction}
              onChange={(e) => {
                const v = borne(e.target.value);
                if (v !== null) majGroupes(remplacerA(groupes, i, { ...g, satisfaction: v }));
              }}
              className={`${CHAMP} font-mech`}
            />
            <button type="button" onClick={() => majGroupes(retirerA(groupes, i))} className="pb-2 text-xs text-danger hover:underline">
              {t("retirer")}
            </button>
          </div>
        ))}
        {groupes.length < 4 && (
          <div>
            <BoutonPetit onClick={() => majGroupes([...groupes, { key: "", satisfaction: 0 }])}>{t("ajouterGroupe")}</BoutonPetit>
          </div>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-xs text-ink-soft">
          {t("normes")} · {t("aideNormes")}
        </span>
        {normes.map((n, i) => (
          <div key={n.key} className="grid grid-cols-[1fr_6rem_auto] items-end gap-2">
            <select
              aria-label={t("norme")}
              value={n.key}
              onChange={(e) => majNormes(remplacerA(normes, i, { ...n, key: e.target.value as InterestKey }))}
              className={CHAMP}
            >
              {[n.key, ...libres].map((k) => (
                <option key={k} value={k}>
                  {INTEREST_LABELS_FR[k]}
                </option>
              ))}
            </select>
            <input
              aria-label={t("valeurNorme")}
              type="number"
              min={-100}
              max={100}
              step={1}
              value={n.value}
              onChange={(e) => {
                const v = borne(e.target.value);
                if (v !== null && v !== 0) majNormes(remplacerA(normes, i, { ...n, value: v }));
              }}
              className={`${CHAMP} font-mech`}
            />
            <button type="button" onClick={() => majNormes(retirerA(normes, i))} className="pb-2 text-xs text-danger hover:underline">
              {t("retirer")}
            </button>
          </div>
        ))}
        {libres.length > 0 && (
          <div>
            <BoutonPetit onClick={() => majNormes([...normes, { key: libres[0], value: -50 }])}>{t("ajouterNorme")}</BoutonPetit>
          </div>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-xs text-ink-soft">
          {t("pouvoir")} · {t("aidePouvoir")}
        </span>
        <div className="grid grid-cols-1 gap-2 @md:grid-cols-2">
          {CLES_D_AXES.map((axe) => (
            <label key={axe} className="flex min-w-0 flex-col gap-1 text-xs text-ink-soft">
              {t(`axes.${axe}`)}
              <select value={pouvoir.axes[axe] ?? ""} onChange={(e) => majAxe(axe, e.target.value)} className={CHAMP}>
                <option value="">{t("calcule")}</option>
                {AXES_DU_REGIME[axe].map((v) => (
                  <option key={v} value={v}>
                    {motDeLAxe(axe, v)}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <span className="text-xs text-ink-soft">
          {t("finances")} · {t("aideFinances")}
        </span>
        <div className="grid grid-cols-1 gap-2 @md:grid-cols-2">
          {(Object.keys(AXES_DES_FINANCES) as AxeDesFinances[]).map((axe) => (
            <label key={axe} className="flex min-w-0 flex-col gap-1 text-xs text-ink-soft">
              {t(`axesDesFinances.${axe}`)}
              <select value={ecrites[axe] ?? ""} onChange={(e) => majFinances(axe, e.target.value)} className={CHAMP}>
                <option value="">{t("calcule")}</option>
                {Object.entries(AXES_DES_FINANCES[axe]).map(([v, mot]) => (
                  <option key={v} value={v}>
                    {mot}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        {pouvoir.laws.length > 0 && <span className="text-xs text-ink-soft">{t("lois")}</span>}
        {pouvoir.laws.map((l, i) => (
          <div key={l.law} className="grid grid-cols-[1fr_7rem_auto] items-end gap-2">
            <select aria-label={t("loi")} value={l.law} onChange={(e) => majPouvoir({ ...pouvoir, laws: remplacerA(pouvoir.laws, i, { ...l, law: e.target.value as typeof l.law }) })} className={CHAMP}>
              {[l.law, ...loisLibres].map((k) => (
                <option key={k} value={k}>
                  {TRACES[k].nom}
                </option>
              ))}
            </select>
            <select aria-label={t("sensLoi")} value={l.posed ? "posee" : "retiree"} onChange={(e) => majPouvoir({ ...pouvoir, laws: remplacerA(pouvoir.laws, i, { ...l, posed: e.target.value === "posee" }) })} className={CHAMP}>
              <option value="posee">{t("posee")}</option>
              <option value="retiree">{t("retiree")}</option>
            </select>
            <button type="button" onClick={() => majPouvoir({ ...pouvoir, laws: retirerA(pouvoir.laws, i) })} className="pb-2 text-xs text-danger hover:underline">
              {t("retirer")}
            </button>
          </div>
        ))}
        {loisLibres.length > 0 && (
          <div>
            <BoutonPetit onClick={() => majPouvoir({ ...pouvoir, laws: [...pouvoir.laws, { law: loisLibres[0]!, posed: true }] })}>{t("ajouterLoi")}</BoutonPetit>
          </div>
        )}
        <span className="text-xs text-ink-soft">
          {t("alliances")} · {t("aideAlliances")}
        </span>
        {pactes.map((p, i) => (
          <div key={i} className="grid grid-cols-[1fr_1fr_7rem_auto] items-end gap-2">
            <select aria-label={t("pacte")} value={p.pact} onChange={(e) => majPactes(remplacerA(pactes, i, { ...p, pact: e.target.value as PacteAPoser }))} className={CHAMP}>
              {PACTES_A_POSER.map((k) => (
                <option key={k} value={k}>
                  {majuscule(CATALOGUE_DES_PACTES[k].nom)}
                </option>
              ))}
            </select>
            <input aria-label={t("avecQui")} placeholder={t("avecQui")} value={p.with} onChange={(e) => majPactes(remplacerA(pactes, i, { ...p, with: e.target.value }))} className={CHAMP} />
            <select aria-label={t("sensPacte")} value={p.posed ? "tient" : "rompu"} onChange={(e) => majPactes(remplacerA(pactes, i, { ...p, posed: e.target.value === "tient" }))} className={CHAMP}>
              <option value="tient">{t("tient")}</option>
              <option value="rompu">{t("rompu")}</option>
            </select>
            <button type="button" onClick={() => majPactes(retirerA(pactes, i))} className="pb-2 text-xs text-danger hover:underline">
              {t("retirer")}
            </button>
          </div>
        ))}
        {corps.map((c, i) => (
          <div key={c.body} className="grid grid-cols-[1fr_7rem_auto] items-end gap-2">
            <select aria-label={t("corps")} value={c.body} onChange={(e) => majCorps(remplacerA(corps, i, { ...c, body: e.target.value as CorpsAPoser }))} className={CHAMP}>
              {[c.body, ...corpsLibres].map((k) => (
                <option key={k} value={k}>
                  {CATALOGUE_DES_CORPS[k].nom}
                </option>
              ))}
            </select>
            <select aria-label={t("sensCorps")} value={c.posed ? "tient" : "rompu"} onChange={(e) => majCorps(remplacerA(corps, i, { ...c, posed: e.target.value === "tient" }))} className={CHAMP}>
              <option value="tient">{t("siegeIci")}</option>
              <option value="rompu">{t("dissous")}</option>
            </select>
            <button type="button" onClick={() => majCorps(retirerA(corps, i))} className="pb-2 text-xs text-danger hover:underline">
              {t("retirer")}
            </button>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          {pactes.length < 12 && <BoutonPetit onClick={() => majPactes([...pactes, { pact: "trade", with: "", posed: true }])}>{t("ajouterPacte")}</BoutonPetit>}
          {corpsLibres.length > 0 && <BoutonPetit onClick={() => majCorps([...corps, { body: corpsLibres[0]!, posed: true }])}>{t("ajouterCorps")}</BoutonPetit>}
        </div>
      </div>
    </div>
  );
}
