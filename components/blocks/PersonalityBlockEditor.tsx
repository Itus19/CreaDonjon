"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import Link from "@/components/shared/Lien";
import PersonalityRadar from "@/components/entities/psyche/PersonalityRadar";
import PoleBars from "@/components/entities/psyche/PoleBars";
import SouvenirsPsyche, {
  type SouvenirsPsycheHandle,
} from "@/components/entities/psyche/SouvenirsPsyche";
import {
  AspirationsColonnes,
  FaconDeParler,
  LignesEtLimites,
} from "@/components/entities/psyche/PersonnaliteChamps";
import { ARCHETYPES_DE_DEPART } from "@/src/core/worldgen/archetypes";
import {
  archetypeDeVie,
  archetypeDuMetier,
} from "@/src/core/worldgen/lifeArchetype";
import {
  PERSONALITY_POLE_KEYS,
  type PersonalityPoleKey,
} from "@/src/core/psyche/keys";
import { CentresInteret, IntimiteChamps } from "@/components/entities/psyche/CentresInteret";
import type { PersonalityBlockData } from "@/src/core/schemas/blocks/personality";
import {
  PERSONALITY_POLE_DESCRIPTIONS_FR,
  PERSONALITY_POLES_FR,
} from "@/src/i18n/fr";
import {
  annoncePrioritaires,
  basculerPrioritaire,
  poleVise,
} from "@/lib/ui/psycheBloc";

/**
 * Bloc `personality` (V2-H1, refait en V3.1-70 « A ») : en tête, côte à côte,
 * le radar (la bande nommée à chaque sommet) et les six barres bipolaires pour
 * régler, avec la ★ des deux pôles prioritaires ; puis les aspirations en trois
 * colonnes, ce qu'il ne fera jamais / fera à contrecœur, la façon de parler et
 * les souvenirs repliables. Aucun nombre à l'écran : la valeur exacte n'est
 * qu'au survol, pour le MJ.
 *
 * Les pôles ne changent JAMAIS par `onChange` (sauvegarde générique
 * silencieuse) — uniquement par la route `personality-event`, barre ou
 * souvenir, même chemin d'écriture.
 */
export default function PersonalityBlockEditor({
  blockId,
  version,
  entityId,
  worldSlug,
  data,
  onChange,
  onBlockRefreshed,
  onEnregistrer,
  isGm = false,
  nonAuteur = false,
  metier = null,
}: {
  blockId: string;
  version: number;
  entityId: string;
  worldSlug: string;
  data: PersonalityBlockData;
  onChange: (data: PersonalityBlockData) => void;
  onBlockRefreshed: (fresh: {
    id: string;
    data: unknown;
    version: number;
  }) => void;
  /** Écrit TOUT DE SUITE ce contenu (chemin d'enregistrement du bloc) et répond `true` si le serveur l'a accepté. Absent (éditeur plein écran) : la pastille ne change que le brouillon. */
  onEnregistrer?: (data: PersonalityBlockData) => Promise<boolean>;
  /** Le MJ voit la valeur exacte d'un pôle au survol ; un joueur n'en voit jamais. */
  isGm?: boolean;
  /** Le lecteur n'est pas l'auteur du bloc : « Privé » ne lui est pas proposé. */
  nonAuteur?: boolean;
  /** V3.2-37 : le métier écrit dans l'infobox de la fiche, d'où se déduit l'archétype de vie. */
  metier?: string | null;
}) {
  const t = useTranslations("fiche.psyche");
  const [sliderPending, setSliderPending] = useState(false);
  const [sliderError, setSliderError] = useState<string | null>(null);
  const souvenirsRef = useRef<SouvenirsPsycheHandle>(null);
  // Position en cours de glissement, remontée à chaque pixel (avant tout appel
  // réseau) : sans cela, le radar n'a que la valeur enregistrée.
  const [liveOverride, setLiveOverride] = useState<
    Partial<Record<PersonalityPoleKey, number>>
  >({});
  // La donnée la plus fraîche : une pastille qui attend le serveur ne doit pas
  // écraser, en revenant en arrière, ce qui a été tapé pendant ce temps.
  const dataRef = useRef(data);
  useLayoutEffect(() => {
    dataRef.current = data;
  });

  function handleLiveChange(key: PersonalityPoleKey, value: number | null) {
    setLiveOverride((prev) => {
      if (value === null) {
        if (!(key in prev)) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      }
      return { ...prev, [key]: value };
    });
  }

  const radarPoles = data.poles.map((p) => ({
    ...p,
    value: liveOverride[p.key] ?? p.value,
  }));
  const archetype = archetypeDeVie({ routine: data.routine, metier });
  const deduit = metier ? archetypeDuMetier(metier) : null;
  const libelleDeduit =
    ARCHETYPES_DE_DEPART.find((a) => a.key === deduit)?.label ??
    t("archetype.resteOuIlEst");

  async function commitSlider(key: PersonalityPoleKey, delta: number) {
    setSliderPending(true);
    setSliderError(null);
    const summary = t("reglageManuel", {
      pole: poleVise(PERSONALITY_POLES_FR[key], delta),
    });
    const res = await fetch(`/api/blocks/${blockId}/personality-event`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        version,
        summary,
        deltas: { [key]: delta },
        occurredAtIngame: null,
      }),
    });
    setSliderPending(false);
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      setSliderError(body?.error ?? t("erreurPole"));
      return;
    }
    const body = (await res.json()) as {
      block: { id: string; data: unknown; version: number };
    };
    onBlockRefreshed(body.block);
    souvenirsRef.current?.recharger();
  }

  /**
   * Visibilité d'UNE aspiration : l'écran suit aussitôt, le bloc est écrit par
   * le chemin d'enregistrement habituel, l'ancienne valeur revient si le
   * serveur refuse. `true` si l'écriture a réussi (la pastille l'annonce).
   */
  async function changerVisibilite(
    id: string,
    niveau: string,
  ): Promise<boolean> {
    const avant = dataRef.current.aspirations.find(
      (a) => a.id === id,
    )?.visibility;
    if (!avant) return false;
    const visibility = { level: niveau as typeof avant.level, scopeId: null };
    const apres: PersonalityBlockData = {
      ...dataRef.current,
      aspirations: dataRef.current.aspirations.map((a) =>
        a.id === id ? { ...a, visibility } : a,
      ),
    };
    onChange(apres);
    if (!onEnregistrer) return true;
    const ok = await onEnregistrer(apres);
    if (!ok) {
      onChange({
        ...dataRef.current,
        aspirations: dataRef.current.aspirations.map((a) =>
          a.id === id ? { ...a, visibility: avant } : a,
        ),
      });
    }
    return ok;
  }

  const annonce = annoncePrioritaires(
    data.priority,
    (k) => PERSONALITY_POLES_FR[k].radar,
  );
  const texteAnnonce =
    annonce.cle === "aucun"
      ? t("annonce.aucun")
      : annonce.cle === "un"
        ? t("annonce.un", { premier: annonce.premier })
        : t("annonce.deux", {
            premier: annonce.premier,
            second: annonce.second,
          });

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 items-center gap-4 @2xl/bloc:grid-cols-[minmax(0,26rem)_1fr]">
        <div className="flex flex-col items-center gap-2">
          <PersonalityRadar
            poles={radarPoles}
            archetype={archetype}
            label={t("radarLabel")}
          />
          <label className="flex w-full max-w-xs min-w-0 flex-col gap-1 text-xs text-ink-soft">
            {t("archetype.libelle")}
            <select
              value={data.routine ?? ""}
              onChange={(e) =>
                onChange({
                  ...data,
                  routine: e.target.value === "" ? null : e.target.value,
                })
              }
              className="rounded-md border border-edge bg-transparent px-2 py-1.5 text-sm text-ink outline-none"
            >
              <option value="">
                {t("archetype.deduit", { archetype: libelleDeduit })}
              </option>
              {ARCHETYPES_DE_DEPART.map((a) => (
                <option key={a.key} value={a.key}>
                  {a.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="flex flex-col gap-2">
          <PoleBars
            keys={PERSONALITY_POLE_KEYS}
            table={PERSONALITY_POLES_FR}
            descriptions={PERSONALITY_POLE_DESCRIPTIONS_FR}
            poles={data.poles}
            onCommit={commitSlider}
            onLiveChange={handleLiveChange}
            occupe={sliderPending}
            valeurExacte={isGm}
            prioritaires={data.priority}
            onEtoile={(key) =>
              onChange({
                ...data,
                priority: basculerPrioritaire(data.priority, key),
              })
            }
          />
          <p role="status" className="text-xs text-ink-muted">
            {texteAnnonce}
          </p>
          {sliderError && <p className="text-xs text-danger">{sliderError}</p>}
        </div>
      </div>

      <AspirationsColonnes
        aspirations={data.aspirations}
        onChange={(aspirations) => onChange({ ...data, aspirations })}
        onVisibilite={changerVisibilite}
        nonAuteur={nonAuteur}
      />

      <CentresInteret entries={data.interests} onChange={(interests) => onChange({ ...data, interests })} voirFacades={isGm} />

      <IntimiteChamps value={data.intimacy} onChange={(intimacy) => onChange({ ...data, intimacy })} />

      <LignesEtLimites
        lines={data.lines}
        limits={data.limits}
        onLines={(lines) => onChange({ ...data, lines })}
        onLimits={(limits) => onChange({ ...data, limits })}
      />

      <FaconDeParler
        register={data.speech.register}
        voice={data.speech.voice}
        tics={data.speech.tics}
        onVoice={(voice) =>
          onChange({ ...data, speech: { ...data.speech, voice } })
        }
        onRegister={(register) =>
          onChange({ ...data, speech: { ...data.speech, register } })
        }
        onTics={(tics) =>
          onChange({ ...data, speech: { ...data.speech, tics } })
        }
      />

      {/* V3.2-36 : repasser le questionnaire de psyché ; il montre un aperçu avant d'écraser. */}
      <Link href={`/m/${worldSlug}/questionnaire/${entityId}`} className="self-start text-xs text-accent transition-colors hover:text-accent-hover hover:underline">
        {t("questionnaire.bouton")}
      </Link>

      <SouvenirsPsyche
        genre="personality"
        entityId={entityId}
        blockId={blockId}
        version={version}
        worldSlug={worldSlug}
        valeursActuelles={Object.fromEntries(
          data.poles.map((p) => [p.key, p.value]),
        )}
        onBlockRefreshed={onBlockRefreshed}
        ref={souvenirsRef}
      />
    </div>
  );
}
