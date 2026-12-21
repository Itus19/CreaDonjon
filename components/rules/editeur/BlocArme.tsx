"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import Dropdown from "@/components/shared/Dropdown";
import type { WeaponBlockData } from "@/src/core/schemas/rule-blocks";
import { formatFormulaNode, parseFormula } from "@/src/core/formula";
import { DAMAGE_TYPE_LABELS_FR } from "@/src/i18n/fr";
import { erreurFormule } from "@/lib/ui/briquesRegle";
import { proposerArme } from "@/lib/ui/regleApi";
import { armeDepuisProposition, DEGATS_COURANTS, TYPES_DEGATS_ARME } from "@/lib/ui/objetsEditeur";
import { useContexteEditeur, type PropsEditeurDeBloc } from "@/components/rules/editeur/contexte";
import { Pastille, Pastilles } from "@/components/rules/editeur/Pastilles";
import { ChampDistance, ChampPoids, ChampPrix } from "@/components/rules/editeur/ChampsObjet";

const champ = "rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none";

/** Un champ de dés : le texte se garde tant qu'il ne se lit pas (« 1d »), la fiche ne change qu'avec une formule valide. */
function ChampDes({
  libelle,
  valeur,
  onChange,
  onErreur,
  vide,
}: {
  libelle: string;
  valeur: string;
  onChange: (texte: string) => void;
  onErreur: (e: string | null) => void;
  /** Le champ peut rester vide (dégâts à deux mains). */
  vide?: boolean;
}) {
  const [texte, setTexte] = useState(valeur);
  const [vu, setVu] = useState(valeur);
  if (valeur !== vu) {
    setVu(valeur);
    setTexte(valeur);
  }
  const erreur = vide && texte.trim() === "" ? null : erreurFormule(texte);
  return (
    <div className="flex flex-col gap-1">
      <label className="flex flex-col gap-1 text-xs text-ink-soft">
        {libelle}
        <input
          value={texte}
          onChange={(e) => {
            const v = e.target.value;
            setTexte(v);
            const err = vide && v.trim() === "" ? null : erreurFormule(v);
            onErreur(err);
            if (!err) onChange(v);
          }}
          className={`${champ} w-28 font-mech`}
        />
      </label>
      <div className="flex flex-wrap gap-1">
        {DEGATS_COURANTS.map((d) => (
          <Pastille
            key={d}
            active={texte.trim() === d}
            role="radio"
            onClick={() => {
              setTexte(d);
              onErreur(null);
              onChange(d);
            }}
          >
            {d}
          </Pastille>
        ))}
      </div>
      {erreur && texte !== "" && <span className="text-xs text-danger">{erreur}</span>}
    </div>
  );
}

/**
 * V4-63, PR 5 — une arme (`weapon`, V1-D4), comme l'ancien formulaire (retiré) :
 * catégorie et portée en pastilles, dés de dégâts (les courants d'un clic),
 * type, dégâts à deux mains, propriétés et botte (de vraies fiches du monde,
 * jamais une liste figée), portée chiffrée, poids et prix. « Décrire l'arme »
 * garde l'assistance du modèle (V1-F2) : il remplit le bloc, rien ne s'écrit
 * avant « Enregistrer », et chaque champ qu'il a rempli est signalé.
 */
export default function BlocArme({ data, onChange, onErreurs }: PropsEditeurDeBloc) {
  const t = useTranslations("regles.editeur.arme");
  const { regles, worldSlug } = useContexteEditeur();
  const d = data as WeaponBlockData;
  const proprietes = useMemo(() => regles.filter((r) => r.key.startsWith("weapon-property-")), [regles]);
  const bottes = useMemo(() => regles.filter((r) => r.key.startsWith("weapon-mastery-")), [regles]);
  const [erreurs, setErreurs] = useState<Record<string, string | null>>({});
  const [description, setDescription] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [refus, setRefus] = useState<string | null>(null);
  const [remplis, setRemplis] = useState<ReadonlySet<string>>(new Set());

  function erreur(cle: string, e: string | null) {
    const suivantes = { ...erreurs, [cle]: e };
    setErreurs(suivantes);
    onErreurs(Object.values(suivantes).filter((x): x is string => !!x));
  }
  function maj(suivant: WeaponBlockData, touche?: string) {
    if (touche && remplis.has(touche)) setRemplis(new Set([...remplis].filter((x) => x !== touche)));
    onChange(suivant);
  }
  function sans<K extends keyof WeaponBlockData>(cle: K, valeur: WeaponBlockData[K] | undefined): WeaponBlockData {
    const suivant: WeaponBlockData = { ...d, [cle]: valeur };
    if (valeur === undefined) delete suivant[cle];
    return suivant;
  }
  const signal = (cle: string) => (remplis.has(cle) ? <span className="ml-1 rounded-full bg-accent/15 px-1.5 text-xs text-accent">{t("parLeModele")}</span> : null);

  async function decrire() {
    if (!description.trim()) return;
    setEnCours(true);
    setRefus(null);
    const r = await proposerArme(worldSlug, description.trim());
    setEnCours(false);
    if (!r.ok) {
      setRefus(r.message);
      return;
    }
    const { arme, remplis: champs } = armeDepuisProposition(d, r.valeur);
    setRemplis(new Set(champs));
    setErreurs({});
    onErreurs([]);
    onChange(arme);
  }

  const typeDegats = d.damage.type ?? "";
  const autresTypes = Object.keys(DAMAGE_TYPE_LABELS_FR).filter((k) => !(TYPES_DEGATS_ARME as readonly string[]).includes(k));
  const basculerPropriete = (cle: string) => {
    const deja = d.properties.some((p) => p.key === cle);
    maj({ ...d, properties: deja ? d.properties.filter((p) => p.key !== cle) : [...d.properties, { kind: "rule", key: cle }] });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 rounded-lg border border-edge/60 bg-panel-sunken p-2">
        <label className="flex flex-col gap-1 text-xs text-ink-soft">
          {t("decrire")}
          <textarea value={description} rows={2} maxLength={2000} placeholder={t("decrireExemple")} onChange={(e) => setDescription(e.target.value)} className={`${champ} w-full`} />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void decrire()}
            disabled={enCours || !description.trim()}
            className="rounded-md border border-edge px-2.5 py-1 text-xs text-ink hover:border-edge-strong disabled:opacity-50"
          >
            {enCours ? t("remplissage") : t("remplir")}
          </button>
          <span className="text-xs text-ink-muted">{t("decrireAide")}</span>
        </div>
        {refus && <p className="text-xs text-danger">{refus}</p>}
      </div>

      <div className="flex flex-wrap gap-4">
        <div>
          <Pastilles
            libelle={t("categorie")}
            valeur={d.category}
            options={[
              { value: "simple", label: t("courante") },
              { value: "martial", label: t("deGuerre") },
            ]}
            onChange={(category) => maj({ ...d, category }, "category")}
          />
          {signal("category")}
        </div>
        <div>
          <Pastilles
            libelle={t("genre")}
            valeur={d.is_ranged ? "distance" : "contact"}
            options={[
              { value: "contact", label: t("contact") },
              { value: "distance", label: t("distance") },
            ]}
            onChange={(v) => maj({ ...d, is_ranged: v === "distance" }, "is_ranged")}
          />
          {signal("is_ranged")}
        </div>
      </div>

      <div className="flex flex-wrap items-start gap-4">
        <div>
          <ChampDes
            libelle={t("degats")}
            valeur={formatFormulaNode(d.damage.dice)}
            onErreur={(e) => erreur("degats", e)}
            onChange={(texte) => maj({ ...d, damage: { ...d.damage, dice: parseFormula(texte) } }, "damage")}
          />
          {signal("damage")}
        </div>
        <label className="flex flex-col gap-1 text-xs text-ink-soft">
          {t("typeDegats")}
          <Dropdown
            value={typeDegats}
            options={[
              { value: "", label: t("sansType") },
              ...[...TYPES_DEGATS_ARME, ...autresTypes].map((k) => ({ value: k, label: DAMAGE_TYPE_LABELS_FR[k] ?? k })),
              ...(typeDegats && !DAMAGE_TYPE_LABELS_FR[typeDegats] ? [{ value: typeDegats, label: typeDegats }] : []),
            ]}
            onChange={(v) => {
              const damage: WeaponBlockData["damage"] = { ...d.damage, type: v };
              if (!v) delete damage.type;
              maj({ ...d, damage }, "damage");
            }}
            aria-label={t("typeDegats")}
            triggerClassName="w-40 rounded-md border border-edge bg-transparent px-2 py-1.5 text-sm text-ink outline-none"
          />
        </label>
        <div>
          <ChampDes
            libelle={t("deuxMains")}
            vide
            valeur={d.versatile_damage ? formatFormulaNode(d.versatile_damage) : ""}
            onErreur={(e) => erreur("deuxMains", e)}
            onChange={(texte) => maj(sans("versatile_damage", texte.trim() ? parseFormula(texte) : undefined), "versatile_damage")}
          />
          {signal("versatile_damage")}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-ink-soft">{t("proprietes")}</span>
        <div className="flex flex-wrap gap-1.5">
          {proprietes.map((p) => (
            <Pastille key={p.key} active={d.properties.some((x) => x.key === p.key)} onClick={() => basculerPropriete(p.key)}>
              {p.name}
            </Pastille>
          ))}
          {d.properties
            .filter((p) => !proprietes.some((x) => x.key === p.key))
            .map((p) => (
              <Pastille key={p.key} active onClick={() => basculerPropriete(p.key)}>
                {p.key}
              </Pastille>
            ))}
        </div>
      </div>

      {bottes.length > 0 && (
        <Pastilles
          libelle={t("botte")}
          valeur={d.mastery?.key ?? ""}
          options={[{ value: "", label: t("aucune") }, ...bottes.map((b) => ({ value: b.key, label: b.name }))]}
          onChange={(cle) => maj(sans("mastery", cle ? { kind: "rule", key: cle } : undefined))}
        />
      )}

      <div className="flex flex-wrap items-end gap-3">
        {d.is_ranged || d.range || d.properties.some((p) => p.key === "weapon-property-thrown") ? (
          <>
            <ChampDistance
              libelle={t("porteeNormale")}
              valeur={d.range?.normal}
              onChange={(q) => maj(sans("range", q ? { ...(d.range ?? {}), normal: q } : undefined))}
            />
            <ChampDistance
              libelle={t("porteeLongue")}
              valeur={d.range?.long}
              onChange={(q) => {
                if (!d.range) return;
                const range = { ...d.range, long: q };
                if (!q) delete range.long;
                maj({ ...d, range });
              }}
            />
          </>
        ) : null}
        <div>
          <ChampPoids valeur={d.weight} onChange={(q) => maj(sans("weight", q), "weight")} />
          {signal("weight")}
        </div>
        <div>
          <ChampPrix valeur={d.cost} onChange={(q) => maj(sans("cost", q), "cost")} />
          {signal("cost")}
        </div>
      </div>
    </div>
  );
}
