"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import Checkbox from "@/components/shared/Checkbox";
import type { EffectsBlockData } from "@/src/core/schemas/rule-blocks/spellBlocks";
import { EFFECT_TARGET_KINDS } from "@/src/core/schemas/rule-blocks/effectVocabulary";
import { avecGenreCible, nouvelEffet, nouvelleVariante, numeroterEffets, remplacerA, retirerA, type BrouillonActivation, type GenreCible } from "@/lib/ui/briquesRegle";
import { brouillonVersEffetsDeSort, effetsDeSortVersBrouillon } from "@/lib/ui/effetsDeSort";
import { ListeEffets } from "@/components/rules/briques/BriqueEffet";
import ChampFormule from "@/components/rules/briques/ChampFormule";
import { BoutonPetit, CarteBrique, ChampListe, ChampTexte, FournisseurBriques, type ContexteBriquesValeur } from "@/components/rules/briques/ContexteBriques";
import { useContexteEditeur, type PropsEditeurDeBloc } from "@/components/rules/editeur/contexte";

/** Qui un sort vise : la portée et la zone sont dans l'incantation, pas ici. */
const GENRES = EFFECT_TARGET_KINDS.filter((k) => k !== "area");

/**
 * V4-63 — ce que fait un sort (bloc `effects` v2, ADR 0152), saisi avec les
 * briques de l'éditeur d'aptitudes (`ListeEffets`, palette « Ajouter ▸ »).
 * Le bloc n'est réécrit qu'une fois qu'on a touché à ses briques : une fiche
 * ouverte puis enregistrée sans y toucher garde sa donnée telle quelle, même
 * les champs que la carte ne montre pas encore.
 */
export default function BlocEffets({ data, onChange, onErreurs }: PropsEditeurDeBloc) {
  const t = useTranslations("regles.briques");
  const te = useTranslations("regles.editeur.effets");
  const { regles, selection } = useContexteEditeur();
  const [etat, setEtat] = useState(() => effetsDeSortVersBrouillon(data as EffectsBlockData | null));
  const [survol, setSurvol] = useState<string | null>(null);
  const a = etat.activation;

  const etats = useMemo(() => regles.filter((r) => r.entryType === "condition").map((r) => ({ value: r.key, label: r.name })), [regles]);
  const nomsEtats = useMemo(() => Object.fromEntries(etats.map((e) => [e.value, e.label])), [etats]);
  const sorts = useMemo(() => regles.filter((r) => r.entryType === "spell").map((r) => ({ key: r.key, name: r.name })), [regles]);
  void sorts;

  function maj(activation: BrouillonActivation) {
    const brouillon = { ...etat.brouillon, activations: [activation] };
    setEtat({ ...etat, brouillon, activation });
    const r = brouillonVersEffetsDeSort(brouillon, activation, etat.conserve, nomsEtats);
    if (r.ok) {
      onErreurs([]);
      onChange(r.data);
    } else onErreurs(r.erreurs);
  }

  const contexte: ContexteBriquesValeur = {
    selection,
    survol,
    setSurvol,
    etats,
    ressources: [],
    numeros: numeroterEffets([a.effets, ...a.variantes.map((v) => v.effets)]),
    creerEffet: (entree) => nouvelEffet(entree, etat.brouillon),
    utilisations: [],
  };
  const cibles = a.cibles;

  return (
    <FournisseurBriques value={contexte}>
      <div className="flex flex-col gap-3">
        <CarteBrique uid={`${a.uid}:cibles`} titre={t("cibles")}>
          <div className="grid gap-3 sm:grid-cols-2">
            <ChampListe
              libelle={t("qui")}
              valeur={cibles.kind === "area" ? "creature" : cibles.kind}
              options={GENRES.map((k) => ({ value: k, label: t(`genresCible.${k}`) }))}
              onChange={(v) => maj({ ...a, cibles: avecGenreCible(cibles, (GENRES.find((k) => k === v) ?? "creature") as GenreCible) })}
            />
            <ChampFormule facultatif libelle={t("nombreCibles")} valeur={cibles.nombre} onChange={(nombre) => maj({ ...a, cibles: { ...cibles, nombre } })} />
          </div>
          <Checkbox checked={cibles.doitVoir} onChange={() => maj({ ...a, cibles: { ...cibles, doitVoir: !cibles.doitVoir } })} label={t("doitVoir")} />
          <p className="text-xs text-ink-muted">{te("porteeAilleurs")}</p>
        </CarteBrique>

        <ListeEffets effets={a.effets} onChange={(effets) => maj({ ...a, effets })} />

        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium uppercase tracking-wide text-ink-muted">{te("variantes")}</span>
          <p className="text-xs text-ink-muted">{te("variantesAide")}</p>
          {a.variantes.map((v, k) => {
            const majV = (n: typeof v) => maj({ ...a, variantes: remplacerA(a.variantes, k, n) });
            return (
              <CarteBrique
                key={v.uid}
                uid={v.uid}
                titre={v.label.trim() || t("nouvelleVariante")}
                actions={
                  <BoutonPetit onClick={() => maj({ ...a, variantes: retirerA(a.variantes, k) })} danger>
                    {t("retirer")}
                  </BoutonPetit>
                }
              >
                <ChampTexte libelle={t("libelleVariante")} valeur={v.label} onChange={(label) => majV({ ...v, label })} />
                <ListeEffets effets={v.effets} onChange={(effets) => majV({ ...v, effets })} />
              </CarteBrique>
            );
          })}
          <div className="w-fit">
            <BoutonPetit onClick={() => maj({ ...a, variantes: [...a.variantes, { ...nouvelleVariante(a), cout: null }] })}>{t("ajouterVariante")}</BoutonPetit>
          </div>
        </div>
      </div>
    </FournisseurBriques>
  );
}
