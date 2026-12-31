"use client";

import { useTranslations } from "next-intl";
import { ABILITY_LABELS } from "@/src/core/rules/abilities";
import type { Ability } from "@/src/core/rules/sheet";
import { formatFormulaNode } from "@/src/core/formula";
import type { EffectNode } from "@/src/core/rules/triggers";
import type { ActivationBlockData, CoverageBlockData, DurableEffect, RuleResourcesBlockData } from "@/src/core/schemas/rule-blocks/playable";
import type { RollOptionsBlockData } from "@/src/core/schemas/rule-blocks/rollOptions";
import { libelleFr } from "@/lib/ui/briquesRegle";
import { usagesParNiveau } from "@/src/core/rules/usageTable";
import ProgressionTable from "@/components/rules/layouts/ProgressionTable";
import type { FormulaNode } from "@/src/core/formula/ast";
import type { EffectsBlockData } from "@/src/core/schemas/rule-blocks/spellBlocks";
import { CONDITION_LABELS_FR, CREATURE_TYPE_LABELS_FR, DAMAGE_TYPE_LABELS_FR } from "@/src/i18n/fr";

type Traduire = ReturnType<typeof useTranslations>;

/** Un petit libellé en capitales, comme `lbl` de la planche. */
function Etiquette({ children }: { children: React.ReactNode }) {
  return <span className="text-xs font-medium uppercase tracking-wide text-ink-muted">{children}</span>;
}

function Puce({ children, pointille }: { children: React.ReactNode; pointille?: boolean }) {
  return (
    <span className={`shrink-0 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs text-ink-soft ${pointille ? "border-dashed border-danger" : "border-edge"}`}>{children}</span>
  );
}

function dureeTexte(d: DurableEffect["duration"], t: Traduire): string {
  if (d.unit === "until_turn_end") return t(`lecture.duree.until_turn_end_${d.which}`, { qui: t(`sujet.${d.whose}`) });
  if (d.unit === "until_rest" || d.unit === "permanent") return t(`lecture.duree.${d.unit}`);
  return t(`lecture.duree.${d.unit}`, { n: d.amount });
}

function finTexte(f: DurableEffect["ends_on"][number], t: Traduire): string {
  return f.event === "dismissed" || f.event === "shaken" || f.event === "source_incapacitated" || f.event === "turn_end_in_bright_light" ? t(`evenements.${f.event}`) : `${t(`evenements.${f.event}`)} (${t(`sujet.${f.subject}`)})`;
}

/** V4-55 : le DD de sorts se dit en mots, une formule se lit telle quelle. */
function ddTexte(dc: FormulaNode, t: Traduire): string {
  return dc.op === "ref" && dc.name === "spell_save_dc" ? t("lecture.ddSorts") : t("lecture.dd", { dd: formatFormulaNode(dc) });
}

/** V4-55 : un type de dégâts, un état, en français (les clés sont en minuscules, les états du SRD capitalisés). */
function degatsTexte(type: string | undefined): string | undefined {
  return type ? (DAMAGE_TYPE_LABELS_FR[type.toLowerCase()] ?? type) : undefined;
}
function etatTexte(cle: string): string {
  return CONDITION_LABELS_FR[cle.charAt(0).toUpperCase() + cle.slice(1)] ?? cle;
}

/** V4-55 : « la moitié de 8d6 » plutôt que `floor(8d6 / 2)`, la forme d'une sauvegarde réussie à demi-dégâts. */
function montantTexte(amount: FormulaNode, t: Traduire): string {
  if (amount.op === "floor" && amount.args.length === 1) {
    const d = amount.args[0]!;
    if (d.op === "div" && d.args.length === 2 && d.args[1]!.op === "num" && d.args[1]!.value === 2) return t("lecture.moitieDe", { montant: formatFormulaNode(d.args[0]!) });
  }
  return formatFormulaNode(amount);
}

function decrire(e: EffectNode, durables: ReadonlyMap<string, DurableEffect>, t: Traduire, nomsUtilisations: ReadonlyMap<string, string> = new Map()): { titre: string; detail?: string; dure?: boolean } {
  switch (e.action) {
    case "saving_throw":
      return { titre: t("lecture.sauvegarde", { carac: ABILITY_LABELS[e.ability as Ability] ?? e.ability }), detail: ddTexte(e.dc, t) };
    case "attack":
      return { titre: t("lecture.attaque", { source: e.source, portee: e.reach }), detail: t("lecture.bonusAttaque", { bonus: formatFormulaNode(e.bonus) }) };
    case "deal_damage":
      return { titre: t("lecture.degats", { montant: montantTexte(e.amount, t) }), detail: degatsTexte(e.damage_type) };
    case "heal":
      return { titre: e.full ? t("lecture.soinsTotal") : t("lecture.soins", { montant: formatFormulaNode(e.amount) }) };
    case "hp_threshold":
      return { titre: t("lecture.seuilPv", { max: formatFormulaNode(e.max) }) };
    case "kill":
      return { titre: t("lecture.mort") };
    case "stabilize":
      return { titre: t("lecture.stabiliser") };
    case "temp_hp":
      return { titre: t("lecture.pvTemporaires", { montant: formatFormulaNode(e.amount) }) };
    case "apply_condition":
      return { titre: t("lecture.appliquerEtat", { etat: etatTexte(e.key) }) };
    case "remove_condition":
      return { titre: e.reaction ? t("lecture.retirerEtatParReaction", { etat: etatTexte(e.key) }) : t("lecture.retirerEtat", { etat: etatTexte(e.key) }) };
    case "apply_effect": {
      const d = durables.get(e.effect);
      if (!d) return { titre: t("lecture.appliquerEtat", { etat: e.effect }) };
      const fin = d.ends_on.length > 0 ? ` · ${t("lecture.priseFin", { quand: d.ends_on.map((f) => finTexte(f, t)).join(", ") })}` : "";
      // V3.1-197 : le JS répété, et l'utilisation qu'accorde le jeton (par son libellé).
      const js = d.repeat_save ? ` · ${t("lecture.jsRepete", { carac: ABILITY_LABELS[d.repeat_save.ability as Ability] })}` : "";
      const jeton = d.token ? ` · ${t("lecture.accorde", { utilisation: nomsUtilisations.get(d.token.grants) ?? d.token.grants })}` : "";
      return {
        titre: t("lecture.appliquerEtat", { etat: d.conditions.length > 0 ? d.conditions.map(etatTexte).join(", ") : libelleFr(d.label) }),
        detail: `${t("lecture.dureeDe", { duree: dureeTexte(d.duration, t) })}${d.concentration ? ` · ${t("concentration")}` : ""}${fin}${js}${jeton}`,
        dure: true,
      };
    }
    case "apply_modifier":
      return { titre: t("lecture.modificateur", { libelle: e.modifier.label }) };
    case "grant_budget":
      return { titre: t("lecture.budget", { genre: t(`budget.${e.kind}`), montant: formatFormulaNode(e.amount) }) };
    case "move":
      // V4-113 (C11) : pousser ou attirer de X m.
      if ("forced" in e) return { titre: t(e.forced.direction === "away" ? "lecture.pousse" : "lecture.attire", { m: e.forced.metres }), ...(e.forced.max_size ? { detail: t("lecture.tailleMax", { taille: e.forced.max_size }) } : {}) };
      return { titre: t("lecture.deplacement", { zone: t(`zones.${e.zone}`) }) };
    case "roll":
      return { titre: t("lecture.jet", { libelle: e.label }), detail: formatFormulaNode(e.formula) };
    case "forget":
      return { titre: t("lecture.oublier") };
    case "call_weather":
      return { titre: t(`lecture.ciel_${e.sky}`) };
    case "narrate_hint":
      return { titre: t("lecture.indication"), detail: e.text };
    case "reveal":
      // V4-112 (C16) : la magie, des créatures par type, les poisons et maladies.
      if (e.what === "concealed" || e.what === "mind") return { titre: t(e.what === "mind" ? "lecture.lirePensees" : "lecture.voirATravers", { m: e.range_m }) };
      if (e.what === "creatures") return { titre: e.creature_types ? t("lecture.reveleCreatures", { m: e.range_m, types: e.creature_types.join(", ") }) : t("lecture.reveleToutesCreatures", { m: e.range_m }) };
      return { titre: t(e.what === "poison_disease" ? "lecture.revelePoison" : "lecture.revele", { m: e.range_m }) };
    case "raise_dead": {
      // V4-112 (C17)
      const delai = `${e.within.amount} ${e.within.unit}`;
      const pv = e.full_hp ? t("lecture.relevePvTous") : t("lecture.relevePv", { pv: e.hp ? formatFormulaNode(e.hp) : "1" });
      return { titre: t("lecture.releve", { delai }), detail: [pv, ...(e.penalty ? [t("lecture.releveMalus", { n: e.penalty })] : [])].join(" ; ") };
    }
    case "end_effect": {
      // V4-112 (C20)
      const liste = [...(e.conditions ?? []), ...(e.tags ?? [])].join(", ");
      if (e.spells) return { titre: t("lecture.finDesSorts", { niveau: formatFormulaNode(e.spells.max_level) }), ...(liste ? { detail: liste } : {}) };
      return { titre: t("lecture.finDEffets", { portee: t(e.which === "one" ? "lecture.finUn" : "lecture.finTous"), liste }) };
    }
    case "roll_table":
      // V4-114 (G4) : le dé et ses entrées.
      return { titre: t("lecture.tableTiree", { de: e.die, nom: e.label }), detail: e.entries.map((x) => `${x.from === x.to ? x.from : `${x.from}-${x.to}`} : ${x.label}`).join(" ; ") };
    case "teleport": {
      // V4-113 (C12) : un lieu décrit, l'échange de places, les compagnons.
      const titre = e.swap_with ? t("lecture.echangePlaces", { m: e.range_m }) : t(e.to === "described" ? "lecture.teleporteDecrit" : "lecture.teleporte", { m: e.range_m });
      return { titre, ...(e.companions ? { detail: t("lecture.compagnons", { n: e.companions }) } : {}) };
    }
    // V4-116 (G1, G2, G3) : objet du monde, illusion à percer, voyage lointain.
    case "object_effect":
      return { titre: t(`lecture.objet_${e.op}`), ...(e.suppress_minutes ? { detail: t("lecture.objetVerrouReprime", { min: e.suppress_minutes }) } : e.max_size_m ? { detail: t("lecture.objetTaille", { m: e.max_size_m }) } : {}) };
    case "create_illusion":
      return { titre: t(`lecture.illusion_${e.sense}`, { m: e.size_m }), detail: t("lecture.illusionDd", { dd: formatFormulaNode(e.dc) }) };
    // V4-195 (Glyphe de garde) : un piège posé dans le lieu, avec les chiffres du lanceur.
    case "set_trap":
      return { titre: t("lecture.poserPiege"), detail: t("lecture.poserPiegeDetail", { dd: formatFormulaNode(e.dc), des: formatFormulaNode(e.dice), type: e.damage_type }) };
    case "age":
      return { titre: t("lecture.vieillit", { n: e.years }) };
    case "rewind_round":
      return { titre: t("lecture.retourDUnRound") };
    case "transmute":
      return { titre: t("lecture.transmute", { n: e.pounds }) };
    case "travel_far":
      return { titre: t(`lecture.voyage_${e.to}`, { n: e.travelers }), ...(e.familiarity ? { detail: t("lecture.voyageFamiliarite") } : {}) };
    case "transfer_effect":
      return { titre: t(e.when_bearer === "down" ? "lecture.transfereSiTombe" : "lecture.transfere", { effet: durables.get(e.effect) ? libelleFr(durables.get(e.effect)!.label) : e.effect }) };
    case "spend_resource":
      return { titre: t("lecture.depense", { montant: formatFormulaNode(e.amount), cle: e.key }) };
    case "grant_inspiration":
      return { titre: t("lecture.inspiration") };
    case "give_item":
      return { titre: t("lecture.donneObjet", { objet: e.item }) };
    case "cast_spell":
      return { titre: t("lecture.lancerSort", { sort: e.spell }), ...(e.free ? { detail: t("lecture.sansEmplacement") } : {}) };
    case "transform":
      return { titre: t("lecture.forme", { forme: e.form }), detail: t(`lecture.modeForme.${e.mode}`) };
    case "summon":
      return { titre: t("lecture.invoquer", { creature: e.creature }), ...(e.count ? { detail: formatFormulaNode(e.count) } : {}) };
    case "fill_reservoir":
      return { titre: t("lecture.remplirReservoir"), detail: `${e.mode === "set" ? "=" : "+"} ${formatFormulaNode(e.amount)} (max ${formatFormulaNode(e.max)})` };
    case "restore_resource":
      return { titre: t("lecture.regagner", { ressource: nomsUtilisations.get(e.key) ?? e.key }), detail: e.all ? t("lecture.tout") : formatFormulaNode(e.amount ?? { op: "num", value: 0 }) };
  }
}

/** Les numéros des effets d'une activation, dans l'ordre de lecture (branches comprises). */
function numeroter(listes: readonly (readonly EffectNode[])[]): Map<EffectNode, number> {
  const numeros = new Map<EffectNode, number>();
  const parcourir = (liste: readonly EffectNode[]) => {
    for (const e of liste) {
      numeros.set(e, numeros.size + 1);
      if (e.action === "saving_throw") {
        parcourir(e.on_fail ?? []);
        parcourir(e.on_pass ?? []);
      }
      if (e.action === "attack") {
        parcourir(e.on_hit ?? []);
        parcourir(e.on_miss ?? []);
      }
      if (e.action === "hp_threshold") {
        parcourir(e.on_under ?? []);
        parcourir(e.on_over ?? []);
      }
    }
  };
  listes.forEach(parcourir);
  return numeros;
}

function LigneEffet({ numero, effet, durables, t, noms }: { numero: number; effet: EffectNode; durables: ReadonlyMap<string, DurableEffect>; t: Traduire; noms?: ReadonlyMap<string, string> }) {
  const d = decrire(effet, durables, t, noms);
  return (
    <div className="flex items-center gap-3 rounded-lg border border-edge bg-panel-sunken p-3">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-edge font-mech text-xs text-ink-soft">{numero}</span>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm font-medium text-ink">{d.titre}</span>
        {d.detail && <span className="text-xs text-ink-soft">{d.detail}</span>}
      </div>
      {d.dure && <Puce>{t("lecture.effetQuiDure")}</Puce>}
    </div>
  );
}

/** Les effets numérotés à travers les branches de sauvegarde : « si la cible échoue », « si elle réussit ». */
function ListeLecture({
  effets,
  numeros,
  durables,
  t,
  noms,
}: {
  effets: readonly EffectNode[];
  numeros: ReadonlyMap<EffectNode, number>;
  durables: ReadonlyMap<string, DurableEffect>;
  t: Traduire;
  /** V3.1-197 : le libellé de chaque utilisation, pour dire ce qu'un jeton accorde. */
  noms?: ReadonlyMap<string, string>;
}) {
  return (
    <div className="flex flex-col gap-2">
      {effets.map((e, i) => {
        const numero = numeros.get(e) ?? 0;
        return (
          <div key={i} className="flex flex-col gap-2">
            <LigneEffet numero={numero} effet={e} durables={durables} t={t} noms={noms} />
            {e.action === "saving_throw" && e.on_fail && e.on_fail.length > 0 && (
              <div className="ml-6 flex flex-col gap-2 border-l-2 border-dashed border-edge pl-4">
                <Etiquette>{t("lecture.siEchec")}</Etiquette>
                <ListeLecture effets={e.on_fail} numeros={numeros} durables={durables} t={t} noms={noms} />
              </div>
            )}
            {e.action === "saving_throw" && e.on_pass && e.on_pass.length > 0 && (
              <div className="ml-6 flex flex-col gap-2 border-l-2 border-dashed border-edge pl-4">
                <Etiquette>{t("lecture.siReussite")}</Etiquette>
                <ListeLecture effets={e.on_pass} numeros={numeros} durables={durables} t={t} noms={noms} />
              </div>
            )}
            {/* V4-104 : les branches d'un jet d'attaque, à la même place que celles d'une sauvegarde. */}
            {e.action === "attack" && e.on_hit && e.on_hit.length > 0 && (
              <div className="ml-6 flex flex-col gap-2 border-l-2 border-dashed border-edge pl-4">
                <Etiquette>{t("lecture.siTouche")}</Etiquette>
                <ListeLecture effets={e.on_hit} numeros={numeros} durables={durables} t={t} noms={noms} />
              </div>
            )}
            {e.action === "attack" && e.on_miss && e.on_miss.length > 0 && (
              <div className="ml-6 flex flex-col gap-2 border-l-2 border-dashed border-edge pl-4">
                <Etiquette>{t("lecture.siRate")}</Etiquette>
                <ListeLecture effets={e.on_miss} numeros={numeros} durables={durables} t={t} noms={noms} />
              </div>
            )}
            {/* V4-151 : les deux branches du seuil de points de vie, à la même place. */}
            {e.action === "hp_threshold" && e.on_under && e.on_under.length > 0 && (
              <div className="ml-6 flex flex-col gap-2 border-l-2 border-dashed border-edge pl-4">
                <Etiquette>{t("lecture.siSousSeuil", { max: formatFormulaNode(e.max) })}</Etiquette>
                <ListeLecture effets={e.on_under} numeros={numeros} durables={durables} t={t} noms={noms} />
              </div>
            )}
            {e.action === "hp_threshold" && e.on_over && e.on_over.length > 0 && (
              <div className="ml-6 flex flex-col gap-2 border-l-2 border-dashed border-edge pl-4">
                <Etiquette>{t("lecture.siAuDessus")}</Etiquette>
                <ListeLecture effets={e.on_over} numeros={numeros} durables={durables} t={t} noms={noms} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Cout({ cout, t }: { cout: ActivationBlockData["activations"][number]["cost"]; t: Traduire }) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-edge bg-panel-sunken p-3">
      <Etiquette>{t("cout")}</Etiquette>
      <span className="text-sm text-ink">{t(`actions.${cout.action}`)}</span>
      {cout.resources.map((r, i) => (
        <span key={i} className="font-mech text-xs text-ink-soft">
          − {formatFormulaNode(r.amount)} {r.key}
        </span>
      ))}
    </div>
  );
}

function LectureActivation({ data, t }: { data: ActivationBlockData; t: Traduire }) {
  const durables = new Map(data.durable_effects.map((d) => [d.id, d]));
  const noms = new Map(data.activations.map((a) => [a.id, libelleFr(a.label)]));
  return (
    <div className="flex flex-col gap-5">
      {data.activations.map((a) => {
        const numeros = numeroter([a.effects, ...(a.variants ?? []).map((v) => v.effects)]);
        const cibles = a.targets;
        return (
          <div key={a.id} className="flex flex-col gap-3">
            <span className="text-sm font-semibold text-ink">{libelleFr(a.label)}</span>
            <div className="grid gap-3 sm:grid-cols-2">
              <Cout cout={a.cost} t={t} />
              <div className="flex flex-col gap-1 rounded-lg border border-edge bg-panel-sunken p-3">
                <Etiquette>{t("cibles")}</Etiquette>
                <span className="text-sm text-ink">
                  {t(`genresCible.${cibles.kind}`)}
                  {cibles.range ? `, ${cibles.range.value} m` : ""}
                  {cibles.must_see ? ` · ${t("lecture.visibles")}` : ""}
                </span>
                {cibles.count && <span className="font-mech text-xs text-ink-soft">{formatFormulaNode(cibles.count)}</span>}
              </div>
            </div>
            {a.effects.length > 0 && (
              <div className="flex flex-col gap-2">
                <Etiquette>{t("lecture.effetsSurCible")}</Etiquette>
                <ListeLecture effets={a.effects} numeros={numeros} durables={durables} t={t} noms={noms} />
              </div>
            )}
            {(a.variants ?? []).map((v) => (
              <div key={v.id} className="flex flex-col gap-2 rounded-lg border border-edge p-3">
                <span className="text-sm font-medium text-ink">{t("lecture.variante", { nom: libelleFr(v.label) })}</span>
                {v.cost && <Cout cout={v.cost} t={t} />}
                <ListeLecture effets={v.effects} numeros={numeros} durables={durables} t={t} noms={noms} />
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}

function LectureRessources({ data, t }: { data: RuleResourcesBlockData; t: Traduire }) {
  return (
    <div className="flex flex-col gap-2">
      {data.resources.map((r) => {
        // V4-56 (esquisse A) : un maximum qui ne suit que le niveau se lit en « tableau soigné », palier de départ en or.
        const paliers = usagesParNiveau(r.max);
        return (
          <div key={r.key} className="flex flex-col gap-2 rounded-lg border border-edge bg-panel-sunken p-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="min-w-0 flex-1 text-sm font-medium text-ink">{libelleFr(r.label)}</span>
              {!paliers && <span className="font-mech text-xs text-ink-soft">{t("lecture.maximum", { formule: formatFormulaNode(r.max) })}</span>}
              <Puce>{t(`recharges.${r.recharge}`)}</Puce>
            </div>
            {paliers && (
              <ProgressionTable
                columns={[
                  { key: "niveau", label: t("lecture.niveau"), align: "center" },
                  { key: "usages", label: t("lecture.usages"), align: "center" },
                ]}
                rows={paliers.map((p) => [
                  { key: "niveau", value: p.level },
                  { key: "usages", value: p.value },
                ])}
                highlightRow={0}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

function LectureCouverture({ data, t }: { data: CoverageBlockData; t: Traduire }) {
  return (
    <div className="flex flex-col gap-2">
      {data.gaps.map((g, i) => (
        <div key={i} className="flex items-center gap-3 rounded-lg border border-dashed border-danger p-3">
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="text-sm font-medium text-ink">« {g.text} »</span>
            <span className="text-xs text-ink-soft">{g.missing}</span>
          </div>
          <Puce pointille>{t("lecture.resteEnTexte")}</Puce>
        </div>
      ))}
    </div>
  );
}

/**
 * V4-55 — le bloc `effects` v2 d'un sort (la charge d'effets de l'ADR 0152) :
 * la même lecture que les effets d'une aptitude, précédée de qui est visé, des
 * variantes et du rebond. Le coût, la portée et la zone sont dans le bloc
 * Incantation, juste au-dessus.
 */
export function LectureEffetsDeSort({ data }: { data: EffectsBlockData }) {
  const t = useTranslations("regles.briques");
  const durables = new Map(data.durable_effects.map((d) => [d.id, d]));
  const variantes = data.variants ?? [];
  const numeros = numeroter([data.effects]);
  const filtre = data.targets.filter;
  const types = (liste: readonly string[] | undefined) => (liste ?? []).map((c) => CREATURE_TYPE_LABELS_FR[c] ?? c).join(", ");
  return (
    <div className="flex flex-col gap-3">
      <span className="text-sm text-ink-soft">
        <Etiquette>{t("cibles")}</Etiquette> {t(`genresCible.${data.targets.kind}`)}
        {filtre?.creature_types ? ` · ${t("lecture.seulement", { types: types(filtre.creature_types) })}` : ""}
        {filtre?.exclude_creature_types ? ` · ${t("lecture.sauf", { types: types(filtre.exclude_creature_types) })}` : ""}
      </span>
      {variantes.length > 1 && (
        <span className="text-sm text-ink-soft">{t("lecture.auChoix", { options: variantes.map((v) => degatsTexte(v.id) ?? libelleFr(v.label)).join(", ") })}</span>
      )}
      {data.effects.length > 0 ? (
        <ListeLecture effets={data.effects} numeros={numeros} durables={durables} t={t} />
      ) : (
        <span className="text-sm text-ink-muted">{t("lecture.aucunEffet")}</span>
      )}
      {data.leap && <span className="text-sm text-ink-soft">{t("lecture.rebond", { m: data.leap.range_m })}</span>}
    </div>
  );
}

/** V4-211 : ce que la règle propose de cocher au moment d'un jet. */
function LectureOptionsAuJet({ data }: { data: RollOptionsBlockData }) {
  const t = useTranslations("regles.editeur.optionsAuJet");
  return (
    <ul className="flex flex-col gap-2 text-sm">
      {data.options.map((o) => (
        <li key={o.id} className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="font-medium text-ink">{libelleFr(o.label)}</span>
          {o.rolls.map((r) => (
            <Puce key={r}>{t(`jets.${r}`)}</Puce>
          ))}
          {o.detail && <span className="text-ink-soft">{libelleFr(o.detail)}</span>}
        </li>
      ))}
    </ul>
  );
}

export const BLOCS_BRIQUES = ["resources", "activation", "roll_options", "coverage"] as const;

/** V3.1-132 — le rendu des blocs `resources`, `activation`, `roll_options` (V4-211) et `coverage` sur la fiche (planche « Fiche terminée »). */
export default function BriquesLecture({ blockType, data }: { blockType: (typeof BLOCS_BRIQUES)[number]; data: unknown }) {
  const t = useTranslations("regles.briques");
  if (blockType === "resources") return <LectureRessources data={data as RuleResourcesBlockData} t={t} />;
  if (blockType === "activation") return <LectureActivation data={data as ActivationBlockData} t={t} />;
  if (blockType === "roll_options") return <LectureOptionsAuJet data={data as RollOptionsBlockData} />;
  return <LectureCouverture data={data as CoverageBlockData} t={t} />;
}
