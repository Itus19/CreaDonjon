"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import Checkbox from "@/components/shared/Checkbox";
import RuleEntryAutocomplete from "@/components/blocks/RuleEntryAutocomplete";
import type { ActionEntry, ActionsBlockData, LegendaryActionsBlockData } from "@/src/core/schemas/rule-blocks";
import {
  CREATURE_ACTION_COSTS,
  CREATURE_COMMON_ACTIONS,
  type CreatureActionPlay,
  type CreatureMove,
  type CreatureSpellcasting,
  type Multiattack,
} from "@/src/core/schemas/rule-blocks/creatureBlocks";
import { ACTIVATION_TARGET_KINDS } from "@/src/core/schemas/rule-blocks/playable";
import { ABILITIES, ABILITY_LABELS, type Ability } from "@/src/core/rules/sheet";
import { avecGenreCible, FORMES_ZONE, nouvelEffet, numeroterEffets, type BrouillonActivation, type GenreCible } from "@/lib/ui/briquesRegle";
import { actionNeuve, brouillonVersEffetsDAction, effetsDActionVersBrouillon } from "@/lib/ui/creatureEditeur";
import { ListeEffets } from "@/components/rules/briques/BriqueEffet";
import ChampFormule from "@/components/rules/briques/ChampFormule";
import { CarteBrique, ChampListe, ChampTexte, FournisseurBriques, type ContexteBriquesValeur } from "@/components/rules/briques/ContexteBriques";
import { useContexteEditeur, type PropsEditeurDeBloc } from "@/components/rules/editeur/contexte";
import { ChampNombre, Pastille, Pastilles } from "@/components/rules/editeur/Pastilles";
import UsageCreature from "@/components/rules/editeur/UsageCreature";

const champ = "rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none";
const titre = "text-xs font-medium uppercase tracking-wide text-ink-muted";
const SPELLS = ["spell"] as const;

type Play = CreatureActionPlay;

/** Une copie sans cette clé (un champ facultatif qu'on enlève). */
function sansCle<T extends object>(o: T, k: keyof T): T {
  const c = { ...o };
  delete c[k];
  return c;
}

/** Un champ facultatif posé ou enlevé de `play`. */
function avec<K extends keyof Play>(play: Play, cle: K, valeur: Play[K] | undefined): Play {
  const suivant: Play = { ...play, [cle]: valeur };
  if (valeur === undefined) delete suivant[cle];
  return suivant;
}

/**
 * Ce que fait l'action, en briques (cibles, puis effets : attaque, sauvegarde,
 * dégâts, état imposé…), comme les effets d'un sort. Rien ne se réécrit tant
 * qu'on n'y touche pas : une action du SRD rouverte garde ses effets tels quels.
 */
function EffetsDAction({ play, onChange, onErreurs }: { play: Play; onChange: (p: Play) => void; onErreurs: (e: string[]) => void }) {
  const t = useTranslations("regles.briques");
  const { regles, selection } = useContexteEditeur();
  const [etat, setEtat] = useState(() => effetsDActionVersBrouillon(play));
  const [survol, setSurvol] = useState<string | null>(null);
  const etats = useMemo(() => regles.filter((r) => r.entryType === "condition").map((r) => ({ value: r.key, label: r.name })), [regles]);
  const nomsEtats = useMemo(() => Object.fromEntries(etats.map((e) => [e.value, e.label])), [etats]);
  const a = etat.activation;
  const cibles = a.cibles;

  function maj(activation: BrouillonActivation) {
    const brouillon = { ...etat.brouillon, activations: [activation] };
    setEtat({ brouillon, activation });
    const r = brouillonVersEffetsDAction(brouillon, activation, nomsEtats);
    if (!r.ok) {
      onErreurs(r.erreurs);
      return;
    }
    onErreurs([]);
    onChange(avec(avec(play, "targets", r.targets), "effects", r.effects));
  }
  const contexte: ContexteBriquesValeur = {
    selection,
    survol,
    setSurvol,
    etats,
    ressources: [],
    numeros: numeroterEffets([a.effets]),
    creerEffet: (entree) => nouvelEffet(entree, etat.brouillon),
    utilisations: [],
  };

  return (
    <FournisseurBriques value={contexte}>
      <div className="flex flex-col gap-3">
        <CarteBrique uid={`${a.uid}:cibles`} titre={t("cibles")}>
          <div className="grid gap-3 sm:grid-cols-2">
            <ChampListe
              libelle={t("qui")}
              valeur={cibles.kind}
              options={ACTIVATION_TARGET_KINDS.map((k) => ({ value: k, label: t(`genresCible.${k}`) }))}
              onChange={(v) => maj({ ...a, cibles: avecGenreCible(cibles, (ACTIVATION_TARGET_KINDS.find((k) => k === v) ?? cibles.kind) as GenreCible) })}
            />
            <ChampFormule facultatif libelle={t("nombreCibles")} valeur={cibles.nombre} onChange={(nombre) => maj({ ...a, cibles: { ...cibles, nombre } })} />
          </div>
          {cibles.zone && (
            <div className="grid gap-3 rounded-md border border-edge/60 p-2 sm:grid-cols-3">
              <ChampListe
                libelle={t("zoneCible.forme")}
                valeur={cibles.zone.forme}
                options={FORMES_ZONE.map((f) => ({ value: f, label: t(`zoneCible.formes.${f}`) }))}
                onChange={(v) => {
                  const forme = FORMES_ZONE.find((f) => f === v);
                  if (forme && cibles.zone) maj({ ...a, cibles: { ...cibles, zone: { ...cibles.zone, forme } } });
                }}
              />
              <ChampTexte
                libelle={cibles.zone.forme === "sphere" ? t("zoneCible.rayon") : cibles.zone.forme === "cube" ? t("zoneCible.cote") : t("zoneCible.longueur")}
                valeur={cibles.zone.taille}
                onChange={(taille) => cibles.zone && maj({ ...a, cibles: { ...cibles, zone: { ...cibles.zone, taille } } })}
                mecanique
              />
              <ChampListe
                libelle={t("zoneCible.origine")}
                valeur={cibles.zone.origine}
                options={[
                  { value: "self", label: t("zoneCible.depuisSoi") },
                  { value: "point", label: t("zoneCible.enUnPoint") },
                ]}
                onChange={(v) => cibles.zone && maj({ ...a, cibles: { ...cibles, zone: { ...cibles.zone, origine: v === "point" ? "point" : "self" } } })}
              />
            </div>
          )}
          <Checkbox checked={cibles.doitVoir} onChange={() => maj({ ...a, cibles: { ...cibles, doitVoir: !cibles.doitVoir } })} label={t("doitVoir")} />
        </CarteBrique>
        <ListeEffets effets={a.effets} onChange={(effets) => maj({ ...a, effets })} />
      </div>
    </FournisseurBriques>
  );
}

/** La multiattaque (brique F2) : des pas, chacun « n attaques parmi… » les autres actions. Variantes, remplacement et capacités citées se gardent. */
function EditeurMultiattaque({ ma, voisines, onChange }: { ma: Multiattack; voisines: readonly { id: string; name: string }[]; onChange: (m: Multiattack | undefined) => void }) {
  const t = useTranslations("regles.editeur.creature.multiattaque");
  const option = ma.options[0]!;
  const majPas = (steps: Multiattack["options"][number]["steps"]) => (steps.length === 0 ? onChange(undefined) : onChange({ ...ma, options: [{ ...option, steps }, ...ma.options.slice(1)] }));
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-edge/60 p-2">
      <span className={titre}>{t("titre")}</span>
      {option.steps.map((pas, i) => (
        <div key={i} className="flex flex-wrap items-end gap-2">
          <ChampNombre libelle={t("nombre")} entier valeur={pas.count} onChange={(n) => n !== undefined && majPas(option.steps.map((x, k) => (k === i ? { ...x, count: Math.min(12, n) } : x)))} />
          <div className="flex flex-col gap-1">
            <span className="text-xs text-ink-soft">{t("parmi")}</span>
            <div className="flex flex-wrap gap-1.5">
              {voisines.map((v) => {
                const pris = pas.attacks.includes(v.id);
                return (
                  <Pastille
                    key={v.id}
                    active={pris}
                    onClick={() => {
                      const attacks = pris ? pas.attacks.filter((x) => x !== v.id) : [...pas.attacks, v.id].slice(0, 6);
                      if (attacks.length > 0) majPas(option.steps.map((x, k) => (k === i ? { ...x, attacks } : x)));
                    }}
                  >
                    {v.name || v.id}
                  </Pastille>
                );
              })}
            </div>
          </div>
          <button type="button" onClick={() => majPas(option.steps.filter((_, k) => k !== i))} className="pb-1 text-xs text-ink-muted hover:text-danger">
            {t("retirerPas")}
          </button>
        </div>
      ))}
      {voisines.length > 0 && option.steps.length < 6 && (
        <button type="button" onClick={() => majPas([...option.steps, { attacks: [voisines[0]!.id], count: 1 }])} className="w-fit text-xs text-accent hover:underline">
          {t("ajouterPas")}
        </button>
      )}
      {(ma.options.length > 1 || ma.replace || ma.uses) && <p className="text-xs text-ink-muted">{t("garde")}</p>}
    </div>
  );
}

/** L'incantation d'une créature (brique F4) : caractéristique, DD et attaque, et chaque sort par sa fiche, à volonté ou x par jour. */
function EditeurIncantation({ inc, onChange }: { inc: CreatureSpellcasting; onChange: (i: CreatureSpellcasting | undefined) => void }) {
  const t = useTranslations("regles.editeur.creature.incantation");
  const { worldSlug } = useContexteEditeur();
  const majSort = (i: number, patch: Partial<CreatureSpellcasting["spells"][number]>) => onChange({ ...inc, spells: inc.spells.map((s, k) => (k === i ? { ...s, ...patch } : s)) });
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-edge/60 p-2">
      <span className={titre}>{t("titre")}</span>
      <Pastilles libelle={t("caracteristique")} valeur={inc.ability} options={ABILITIES.map((a) => ({ value: a, label: ABILITY_LABELS[a] }))} onChange={(ability: Ability) => onChange({ ...inc, ability })} />
      <div className="flex flex-wrap items-end gap-3">
        <ChampNombre libelle={t("dd")} entier valeur={inc.dc} onChange={(dc) => onChange(dc === undefined ? sansCle(inc, "dc") : { ...inc, dc })} />
        <ChampNombre libelle={t("attaque")} entier valeur={inc.attack_bonus} onChange={(n) => onChange(n === undefined ? sansCle(inc, "attack_bonus") : { ...inc, attack_bonus: n })} />
      </div>
      {inc.spells.map((s, i) => (
        <div key={`${s.key}:${i}`} className="flex flex-wrap items-end gap-2">
          <RuleEntryAutocomplete worldSlug={worldSlug} entryTypes={SPELLS} value={s.key} onChange={(key) => key && majSort(i, { key })} className={`${champ} w-56`} />
          <Pastilles
            libelle={t("usage")}
            valeur={s.uses === null ? "libre" : "jour"}
            options={[
              { value: "libre", label: t("aVolonte") },
              { value: "jour", label: t("parJour") },
            ]}
            onChange={(v) => majSort(i, { uses: v === "libre" ? null : (s.uses ?? 1) })}
          />
          {s.uses !== null && <ChampNombre libelle={t("fois")} entier valeur={s.uses} onChange={(n) => n !== undefined && majSort(i, { uses: Math.min(20, n) })} />}
          <button type="button" onClick={() => (inc.spells.length > 1 ? onChange({ ...inc, spells: inc.spells.filter((_, k) => k !== i) }) : onChange(undefined))} className="pb-1 text-xs text-ink-muted hover:text-danger">
            {t("retirer")}
          </button>
        </div>
      ))}
      <button type="button" onClick={() => onChange({ ...inc, spells: [...inc.spells, { key: "light", uses: null }] })} className="w-fit text-xs text-accent hover:underline">
        {t("ajouterSort")}
      </button>
    </div>
  );
}

/** Le déplacement que l'action donne : des mètres, ou toute ou la moitié de sa Vitesse ; les drapeaux fins se gardent. */
function EditeurDeplacement({ mv, onChange }: { mv: CreatureMove; onChange: (m: CreatureMove | undefined) => void }) {
  const t = useTranslations("regles.editeur.creature.deplacement");
  const genre = mv.metres !== undefined ? "metres" : mv.speed_fraction === 0.5 ? "moitie" : "vitesse";
  const sansPart = sansCle(sansCle(mv, "metres"), "speed_fraction");
  return (
    <div className="flex flex-wrap items-end gap-3 rounded-lg border border-edge/60 p-2">
      <Pastilles
        libelle={t("titre")}
        valeur={genre}
        options={[
          { value: "vitesse", label: t("toute") },
          { value: "moitie", label: t("moitie") },
          { value: "metres", label: t("metres") },
        ]}
        onChange={(v) => onChange(v === "metres" ? { ...sansPart, metres: 9 } : { ...sansPart, speed_fraction: v === "moitie" ? 0.5 : 1 })}
      />
      {mv.metres !== undefined && <ChampNombre libelle={t("distance")} suffixe="m" valeur={mv.metres} onChange={(n) => n !== undefined && onChange({ ...mv, metres: Math.min(150, n) })} />}
      <div className="flex gap-1.5 pb-0.5">
        <Pastille active={mv.teleport === true} onClick={() => onChange(mv.teleport ? sansCle(mv, "teleport") : { ...mv, teleport: true })}>
          {t("teleport")}
        </Pastille>
        <Pastille active={mv.toward_enemy === true} onClick={() => onChange(mv.toward_enemy ? sansCle(mv, "toward_enemy") : { ...mv, toward_enemy: true })}>
          {t("versEnnemi")}
        </Pastille>
      </div>
      <button type="button" onClick={() => onChange(undefined)} className="pb-1 text-xs text-ink-muted hover:text-danger">
        {t("retirer")}
      </button>
    </div>
  );
}

function CarteAction({
  action,
  legendaire,
  voisines,
  onChange,
  onRetirer,
  onErreurs,
}: {
  action: ActionEntry;
  legendaire: boolean;
  voisines: readonly { id: string; name: string }[];
  onChange: (a: ActionEntry) => void;
  onRetirer: () => void;
  onErreurs: (e: string[]) => void;
}) {
  const t = useTranslations("regles.editeur.creature");
  const play: Play = action.play ?? { cost: legendaire ? "legendary" : "action" };
  const [effetsOuverts, setEffetsOuverts] = useState(() => (play.effects?.length ?? 0) > 0);
  const majPlay = (p: Play) => onChange({ ...action, play: p });
  const metre = (n: number | undefined) => (n === undefined ? undefined : { value: n, unit: "m" as const });

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-edge/60 p-3">
      <div className="flex items-end gap-2">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs text-ink-soft">
          {t("nomAction")}
          <input value={action.name} maxLength={120} onChange={(e) => onChange({ ...action, name: e.target.value })} className={`${champ} w-full`} />
        </label>
        <button type="button" onClick={onRetirer} className="pb-1.5 text-xs text-ink-muted hover:text-danger">
          {t("retirer")}
        </button>
      </div>
      <label className="flex flex-col gap-1 text-xs text-ink-soft">
        {t("texte")}
        <textarea value={action.description} rows={3} maxLength={4000} onChange={(e) => onChange({ ...action, description: e.target.value })} className={`${champ} w-full`} />
      </label>

      {legendaire ? (
        <Pastilles
          libelle={t("coutLegendaire")}
          valeur={play.legendary_cost ?? 1}
          options={[1, 2, 3].map((n) => ({ value: n, label: t("utilisations", { n }) }))}
          onChange={(n) => majPlay(avec({ ...play, cost: "legendary" }, "legendary_cost", n > 1 ? n : undefined))}
        />
      ) : (
        <Pastilles
          libelle={t("cout")}
          valeur={play.cost}
          options={CREATURE_ACTION_COSTS.filter((c) => c !== "legendary").map((c) => ({ value: c, label: t(`couts.${c}`) }))}
          onChange={(cost) => majPlay({ ...play, cost })}
        />
      )}
      <UsageCreature usage={play.usage} onChange={(u) => majPlay(avec(play, "usage", u))} />

      <div className="flex flex-wrap items-end gap-3">
        <ChampNombre libelle={t("allonge")} suffixe="m" valeur={play.reach?.value} onChange={(n) => majPlay(avec(play, "reach", metre(n)))} />
        <ChampNombre libelle={t("porteeNormale")} suffixe="m" valeur={play.range?.normal.value} onChange={(n) => majPlay(avec(play, "range", n === undefined ? undefined : { ...play.range, normal: metre(n)! }))} />
        {play.range && (
          <ChampNombre
            libelle={t("porteeLongue")}
            suffixe="m"
            valeur={play.range.long?.value}
            onChange={(n) => {
              const range = { ...play.range!, long: metre(n) };
              if (n === undefined) delete range.long;
              majPlay({ ...play, range });
            }}
          />
        )}
      </div>

      <div className="flex flex-col gap-2">
        <span className={titre}>{t("ceQueFaitLAction")}</span>
        {effetsOuverts ? (
          <EffetsDAction play={play} onChange={majPlay} onErreurs={onErreurs} />
        ) : (
          <button type="button" onClick={() => setEffetsOuverts(true)} className="w-fit rounded-full border border-edge px-3 py-1 text-xs text-ink">
            {t("decrireEffets")}
          </button>
        )}
      </div>

      {play.multiattack && <EditeurMultiattaque ma={play.multiattack} voisines={voisines} onChange={(m) => majPlay(avec(play, "multiattack", m))} />}
      {play.spellcasting && <EditeurIncantation inc={play.spellcasting} onChange={(i) => majPlay(avec(play, "spellcasting", i))} />}
      {play.moves && <EditeurDeplacement mv={play.moves} onChange={(m) => majPlay(avec(play, "moves", m))} />}

      <div className="flex flex-col gap-1">
        <span className="text-xs text-ink-soft">{t("actionsCommunes")}</span>
        <div className="flex flex-wrap gap-1.5">
          {CREATURE_COMMON_ACTIONS.map((c) => {
            const prise = play.takes?.includes(c) === true;
            return (
              <Pastille
                key={c}
                active={prise}
                onClick={() => {
                  const takes = prise ? (play.takes ?? []).filter((x) => x !== c) : [...(play.takes ?? []), c];
                  majPlay(avec(play, "takes", takes.length > 0 ? takes : undefined));
                }}
              >
                {t(`communes.${c}`)}
              </Pastille>
            );
          })}
          <Pastille active={play.no_combat_effect === true} onClick={() => majPlay(avec(play, "no_combat_effect", play.no_combat_effect ? undefined : true))}>
            {t("sansEffetEnCombat")}
          </Pastille>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {!play.multiattack && voisines.length > 0 && (
          <button type="button" onClick={() => majPlay({ ...play, multiattack: { options: [{ steps: [{ attacks: [voisines[0]!.id], count: 2 }] }] } })} className="text-xs text-accent hover:underline">
            {t("ajouterMultiattaque")}
          </button>
        )}
        {!play.spellcasting && (
          <button type="button" onClick={() => majPlay({ ...play, spellcasting: { ability: "cha", spells: [{ key: "light", uses: null }] } })} className="text-xs text-accent hover:underline">
            {t("ajouterIncantation")}
          </button>
        )}
        {!play.moves && (
          <button type="button" onClick={() => majPlay({ ...play, moves: { speed_fraction: 1 } })} className="text-xs text-accent hover:underline">
            {t("ajouterDeplacement")}
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * V4-63, PR 6 — les actions d'une créature (`actions`, et `legendary_actions`
 * avec ses utilisations par round), ADR 0160 : une carte par action, son nom
 * et son texte, son coût, son usage borné, l'allonge et la portée, ce qu'elle
 * fait en briques, et selon le cas sa multiattaque, son incantation, le
 * déplacement qu'elle donne, les actions communes qu'elle fait prendre. Les
 * champs qu'aucune carte ne montre (bonus d'attaque et dégâts lus à l'import,
 * drapeaux fins d'un déplacement) se gardent.
 */
function BlocActions({ data, onChange, onErreurs, legendaire }: PropsEditeurDeBloc & { legendaire: boolean }) {
  const t = useTranslations("regles.editeur.creature");
  const { blocs } = useContexteEditeur();
  const d = (data as (ActionsBlockData & Partial<Pick<LegendaryActionsBlockData, "uses">>) | null) ?? { actions: [] };
  const [erreursParAction, setErreursParAction] = useState<Record<string, string[]>>({});
  // La multiattaque cite les actions de la fiche (et non ses actions légendaires) par leur identifiant.
  const actionsDeLaFiche = (blocs.find((b) => b.block_type === "actions")?.data as ActionsBlockData | null)?.actions ?? [];
  const pris = [...actionsDeLaFiche, ...d.actions].map((a) => a.id ?? "");

  function maj(suivant: typeof d, erreurs = erreursParAction) {
    const toutes = [...(suivant.actions.some((a) => a.name.trim() === "") ? [t("actionSansNom")] : []), ...Object.values(erreurs).flat()];
    onErreurs(toutes);
    onChange(suivant);
  }
  const erreursDe = (cle: string) => (e: string[]) => {
    const suivantes = { ...erreursParAction, [cle]: e };
    setErreursParAction(suivantes);
    onErreurs([...(d.actions.some((a) => a.name.trim() === "") ? [t("actionSansNom")] : []), ...Object.values(suivantes).flat()]);
  };

  return (
    <div className="flex flex-col gap-3">
      {legendaire && (
        <div className="flex flex-wrap items-end gap-3">
          <ChampNombre
            libelle={t("utilisationsParRound")}
            entier
            valeur={d.uses?.count}
            onChange={(n) => {
              const suivant = { ...d, uses: n === undefined ? undefined : { ...(d.uses ?? {}), count: Math.min(10, n) } };
              if (n === undefined) delete suivant.uses;
              maj(suivant);
            }}
          />
          {d.uses && (
            <ChampNombre
              libelle={t("dansSonRepaire")}
              entier
              valeur={d.uses.lair_count}
              onChange={(n) => {
                const uses = { ...d.uses!, lair_count: n === undefined ? undefined : Math.min(10, n) };
                if (n === undefined) delete uses.lair_count;
                maj({ ...d, uses });
              }}
            />
          )}
        </div>
      )}
      {d.actions.map((a, i) => (
        <CarteAction
          key={a.id ?? i}
          action={a}
          legendaire={legendaire}
          voisines={actionsDeLaFiche.filter((x) => x.id && x.id !== a.id).map((x) => ({ id: x.id!, name: x.name }))}
          onChange={(n) => maj({ ...d, actions: d.actions.map((x, k) => (k === i ? n : x)) })}
          onRetirer={() => {
            const sans = { ...erreursParAction };
            delete sans[a.id ?? String(i)];
            setErreursParAction(sans);
            maj({ ...d, actions: d.actions.filter((_, k) => k !== i) }, sans);
          }}
          onErreurs={erreursDe(a.id ?? String(i))}
        />
      ))}
      <button type="button" onClick={() => maj({ ...d, actions: [...d.actions, actionNeuve(pris, legendaire)] })} className="w-fit rounded-full border border-edge px-3 py-1 text-xs text-ink hover:border-edge-strong">
        {legendaire ? t("ajouterActionLegendaire") : t("ajouterAction")}
      </button>
    </div>
  );
}

export function BlocActionsCreature(props: PropsEditeurDeBloc) {
  return <BlocActions {...props} legendaire={false} />;
}

export function BlocActionsLegendaires(props: PropsEditeurDeBloc) {
  return <BlocActions {...props} legendaire />;
}
