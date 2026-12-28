"use client";

import { aLeVerbeParSesClasses, ciblesDuMot, VERBE_DE_LA_CREATION } from "@/src/core/rules/motsDePouvoir";
import { actionDeFiche } from "@/src/core/rules/actionDeCreature";
import { useEffect, useMemo, useState } from "react";
import { posterActionFiche } from "@/lib/ui/ficheDesApi";
import type { VueFormeSauvage } from "@/src/server/services/formesSauvagesALaTable";
import type { SortDInterventionALaTable } from "@/src/server/services/sortsDIntervention";
import { useTranslations } from "next-intl";
import { useDiceRoll } from "@/components/shell/DiceRollPanel";
import { useRuleEntryBlocks } from "@/components/blocks/useRuleEntryBlocks";
import { refIdentity, useReferenceChips } from "@/components/blocks/useReferenceChips";
import { zInventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import { zSpellcastingBlockData } from "@/src/core/schemas/blocks/spellcasting";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { estIncantation } from "@/src/core/rules/npcSpells";
import RangeesLancer from "./RangeesLancer";
import RangeesLegendaires from "./RangeesLegendaires";
import { legendairesDeLaLigne, type AttaqueLegendaire, type LegendairesDeLaLigne } from "@/lib/ui/legendairesALaTable";
import RangeeDegager from "./RangeeDegager";
import type { BlockReference } from "@/src/core/schemas/blocks/reference";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import type { Obstacle } from "@/src/core/rules/obstaclesDuCombat";
import type { ZoneDeSort } from "@/src/core/rules/npcSpells";
import type { ParticipantCharacteristics } from "@/src/server/services/combats";
import { useTextesJetCible } from "@/components/shell/useTextesJetCible";
import { actionsDeMonstre, choixDuMagicien, connaitLaCrosse, connaitLeCoupAuBut, interventionDivineProposee, sortsSansEmplacement, classerSort, ecoleDuSort, estUneArme, lancablesDeMonstre, zoneDuSort, type ActionAffichee, type DemandeJetCible, type GenreJetCible } from "@/lib/ui/initiative";
import type { BlocEntiteLu } from "@/lib/ui/initiativeApi";
import { PASTILLE_EPARGNE, PASTILLE_INTERVENTION, PASTILLE_SURCHARGE, preReglageCible, type ParametresJetCible } from "@/lib/ui/jetCibleOutil";
import { armeDuJet } from "@/lib/ui/armeDuJet";
import { usePastillesDeLEnsorceleur } from "@/components/shell/initiative/usePastillesDeLEnsorceleur";
import { usePastillesDuBarbare } from "@/components/shell/initiative/usePastillesDuBarbare";
import { usePastillesDuRodeur } from "@/components/shell/initiative/usePastillesDuRodeur";
import { porteursDuBouclierDuCombat, type PorteurDuBouclierUi } from "@/lib/ui/boucliersMaudits";
import { usePastillesDuMoine } from "@/components/shell/initiative/usePastillesDuMoine";
import RangeesPaumeVibratoire from "./RangeesPaumeVibratoire";
import { frappesDuDeluge, frappesRestantes, CREDO_ACCRU } from "@/src/core/rules/moine";
import { turnUsageOf } from "@/src/core/rules/rollWindow";
import type { PastilleDeJet } from "@/lib/ui/outilDes";
import { zCharacterBlockData } from "@/src/core/schemas/blocks/character";
import { aptitudesAtteintes, armesDesAptitudes, bottesEnPlusDesAptitudes, secondeLameOuverte, sousClassesDuPersonnage } from "@/lib/ui/armesDAptitudeALaTable";
import { armesAEnduireALaTable, cleMagiqueDe, objetsALaTable, objetsJetesALaTable, poisonsALaTable, sortsDesObjetsDuSac, type ChoixDeLancer } from "@/lib/ui/objetsALaTable";
import RangeesObjetsJetes from "./RangeesObjetsJetes";
import Dropdown from "@/components/shared/Dropdown";

/** Ce qu'on a lu d'un participant en le dépliant : son bloc de monstre, ou les blocs de sa fiche. */
export type DetailsParticipant =
  | { kind: "monstre"; caracteristiques: ParticipantCharacteristics; actions: ActionAffichee[]; /** V4-127 : les actions écrites, pour ce que le moteur lance. */ ecrites: { name: string; text: string }[] }
  | { kind: "personnage"; blocs: BlocEntiteLu[] }
  | { kind: "aucun" };

/**
 * V4-115 (F3, esquisse A) : ce que la ligne d'une créature montre de légendaire (budget, Résistances,
 * actions), lu dans sa fiche dépliée et les usages de sa ligne ; `null` pour une créature ordinaire.
 */
export function legendairesDesDetails(details: DetailsParticipant | "chargement" | "erreur" | undefined, resourcesUsed: unknown, conditions?: unknown): LegendairesDeLaLigne | null {
  if (details === undefined || details === "chargement" || details === "erreur") return null;
  if (details.kind === "monstre") {
    const c = details.caracteristiques;
    if (c.kind !== "monster") return null;
    return legendairesDeLaLigne({
      actions: (c.actions?.actions ?? []).map(actionDeFiche),
      legendaires: (c.legendaryActions?.actions ?? []).map(actionDeFiche),
      uses: c.legendaryActions?.uses,
      traits: (c.traits?.traits ?? []).map((x) => ({ name: x.name, text: x.description, ...(x.id ? { id: x.id } : {}), ...(x.usage ? { usage: x.usage } : {}) })),
      resourcesUsed,
      conditions,
    });
  }
  if (details.kind === "personnage") {
    const fiche = zStatblockBlockData.safeParse(details.blocs.find((b) => b.blockType === "statblock")?.data);
    if (!fiche.success) return null;
    return legendairesDeLaLigne({ actions: fiche.data.actions, legendaires: fiche.data.legendary_actions, traits: fiche.data.traits, resourcesUsed, conditions });
  }
  return null;
}

export function detailsDepuisCaracteristiques(c: ParticipantCharacteristics): DetailsParticipant {
  if (c.kind !== "monster") return { kind: "aucun" };
  const ecrites = [...(c.actions?.actions ?? []), ...(c.legendaryActions?.actions ?? [])].map(actionDeFiche);
  return { kind: "monstre", caracteristiques: c, actions: actionsDeMonstre(c), ecrites };
}

const BOUTON_JET =
  "rounded-full border border-edge px-2.5 py-1 text-xs text-ink transition-colors hover:border-accent hover:text-accent disabled:opacity-40 disabled:hover:border-edge disabled:hover:text-ink";

/** V4-129 : le second bouton « Sans emplacement », dans la teinte de l'accent (esquisse A). */
const BOUTON_JET_OR =
  "whitespace-nowrap rounded-full border border-accent/60 px-2.5 py-1 text-xs text-accent transition-colors hover:border-accent hover:bg-accent/10 disabled:opacity-40 disabled:hover:bg-transparent";

interface OuvrirJet {
  nom: string;
  titre: string;
  kind: GenreJetCible;
  action: DemandeJetCible["action"];
  formule: string | null;
  modifier?: number;
  touche: boolean;
  /** V4-129 : les choix du magicien au lancer (Surcharge, épargne), déjà traduits. */
  pastilles?: PastilleDeJet[];
  /** V4-130 : les effets du Coup brutal, proposés aux dégâts qui suivent une touche. */
  pastillesCoupBrutal?: PastilleDeJet[];
  /** V4-173 : Briseur de hordes et Proie supérieure du rôdeur Chasseur, à l'attaque d'arme. */
  rodeur?: ParametresJetCible["rodeur"];
  /** V4-172 : les techniques du moine, proposées aux dégâts qui suivent une touche. */
  pastillesDuMoine?: PastilleDeJet[];
  /** V4-134 : le bouton « Relancer l'attaque · Sort ciblé » d'une attaque de sort ratée. */
  relanceCiblee?: string;
  /** V4-144 : la zone d'un sort à sauvegarde ; « Cibler » coche alors plusieurs créatures. */
  zone?: ZoneDeSort | null;
  /** V4-151 : deux cibles cochées au plus (le Verbe de la création). */
  ciblesMax?: number;
  /** V4-175 : le test d'incantation de Dissipation de la magie, au vrai dé. */
  testDIncantation?: boolean;
  /** V4-175 : un sort de détection vise qui le lance, sans choix de cible. */
  soiSeul?: boolean;
  /** V4-175 (esquisse A) : un sort qui relève, son délai en minutes ; chaque cible porte sa pastille. */
  delaiMinutes?: number;
  /** V4-189 (esquisse A) : l'arme du jet (portée, munitions, « Assommer »). */
  arme?: ParametresJetCible["arme"];
}

/** Ouvre l'outil de dés (le même que partout) pré-rempli, avec « Cibler » parmi les participants. */
function useOuvrirJet(params: {
  acteur: CombatParticipantRow;
  participants: CombatParticipantRow[];
  campaignId: string;
  combatId: string;
  apresJet: () => void;
  /** V4-161 : les cases peintes du plan ; l'outil de dés en tire l'abri de la cible. */
  obstacles?: readonly Obstacle[];
}): (jet: OuvrirJet) => void {
  const t = useTranslations("initiative");
  const textes = useTextesJetCible();
  const { openDiceTool } = useDiceRoll();
  const { acteur, participants, campaignId, combatId, apresJet, obstacles } = params;

  return (jet) => {
    // V4-95 (esquisse A) : une attaque lit d'abord les porteurs du bouclier maudit (gardés 30 s), pour sa pastille.
    if (jet.kind === "attack") {
      void porteursDuBouclierDuCombat(campaignId, combatId).then((porteurs) => ouvrirAvec(jet, porteurs));
      return;
    }
    ouvrirAvec(jet, []);
  };

  function ouvrirAvec(jet: OuvrirJet, porteurs: readonly PorteurDuBouclierUi[]) {
    const acteurJet: DemandeJetCible["acteur"] =
      acteur.source_kind === "entity" && acteur.entity_id
        ? { kind: "character", entityId: acteur.entity_id }
        : { kind: "participant", participantId: acteur.id };
    openDiceTool(
      preReglageCible({
        titre: jet.titre,
        titreDegats: `${jet.nom} · ${t("degats")}`,
        kind: jet.kind,
        action: jet.action,
        acteur: acteurJet,
        nomActeur: acteur.label,
        formule: jet.formule,
        modifier: jet.modifier,
        touche: jet.touche,
        participants,
        campaignId,
        combatId,
        textes,
        apresJet,
        ...(obstacles ? { obstacles } : {}),
        ...(jet.pastilles && jet.pastilles.length > 0 ? { pastilles: jet.pastilles } : {}),
        ...(jet.pastillesCoupBrutal && jet.pastillesCoupBrutal.length > 0 ? { pastillesCoupBrutal: jet.pastillesCoupBrutal } : {}),
        ...(jet.rodeur ? { rodeur: jet.rodeur } : {}),
        ...(jet.pastillesDuMoine && jet.pastillesDuMoine.length > 0 ? { pastillesDuMoine: jet.pastillesDuMoine } : {}),
        ...(jet.relanceCiblee ? { relanceCiblee: jet.relanceCiblee } : {}),
        ...(jet.zone ? { zone: jet.zone } : {}),
        ...(jet.ciblesMax ? { ciblesMax: jet.ciblesMax } : {}),
        ...(jet.testDIncantation ? { testDIncantation: true } : {}),
        ...(jet.soiSeul ? { soiSeul: true } : {}),
        ...(jet.delaiMinutes !== undefined ? { delaiMinutes: jet.delaiMinutes } : {}),
        ...(jet.arme ? { arme: jet.arme } : {}),
        ...(porteurs.length > 0 ? { boucliers: { porteurs, libelle: (nom: string) => t("bouclierMaudit", { nom }) } } : {}),
      })
    );
  }
}

interface Contexte {
  acteur: CombatParticipantRow;
  participants: CombatParticipantRow[];
  worldSlug: string;
  campaignId: string;
  combatId: string;
  /** Le combat est commencé : les jets ciblés n'existent que pendant le combat. */
  enCours: boolean;
  apresJet: () => void;
  /** V4-115 : c'est le tour de ce participant (ses actions légendaires attendent). */
  sonTour: boolean;
  /** V4-172 : la date du tour en cours (`round:turn_index`) ; absente, le Déluge en cours n'est pas montré. */
  tour?: string;
  /** V4-161 : les cases peintes du plan (l'écran de bataille) ; absentes, l'outil de dés ne montre pas d'abri. */
  obstacles?: readonly Obstacle[];
}

/**
 * V4-171 (esquisse 3A, choix de l'auteur) — la rangée « Intervention divine » : la liste des sorts de clerc
 * permis se lit au toucher (une lecture, sur ce geste seul) ; choisir un sort ouvre l'outil de dés, l'action
 * marquée `divineIntervention` (sans emplacement ni composante matérielle). `castSpell` revérifie tout.
 */
function RangeeIntervention({ entityId, contexte, ouvrir }: { entityId: string; contexte: Contexte; ouvrir: ReturnType<typeof useOuvrirJet> }) {
  const t = useTranslations("initiative");
  const [liste, setListe] = useState<{ disponible: boolean; sorts: SortDInterventionALaTable[] } | "chargement" | "erreur" | null>(null);
  const indice = contexte.enCours ? undefined : t("jetsApresDebut");
  async function charger() {
    setListe("chargement");
    try {
      setListe(await posterActionFiche(entityId, "divine-intervention", { campaignId: contexte.campaignId }, t("erreurActions")));
    } catch (e) {
      console.error("Sorts de l'Intervention divine non lus", e);
      setListe("erreur");
    }
  }
  function lancer(s: SortDInterventionALaTable) {
    const action = { kind: "spell" as const, spellKey: s.key, slotLevel: s.level, divineIntervention: true as const };
    const libelle = s.genre === "spell_attack" ? t("touche") : s.genre === "spell_save" ? t("sauvegarde") : s.genre === "spell_effect" ? t("prononcer") : t("soin");
    ouvrir({ nom: s.label, titre: `${s.label} · ${t("interventionDivine")} · ${libelle}`, kind: s.genre, action, formule: null, touche: s.genre === "spell_attack", ...(s.area ? { zone: s.area } : {}) });
  }
  return (
    <Rangee nom={t("interventionDivine")} detail={t("interventionDivineRangee")}>
      {liste === null && (
        <button type="button" disabled={!contexte.enCours} title={indice} onClick={() => void charger()} className={BOUTON_JET}>
          {t("choisirUnSort")} ▸
        </button>
      )}
      {liste === "chargement" && <span className="text-xs text-ink-muted">{t("chargement")}</span>}
      {liste === "erreur" && <span className="text-xs text-danger">{t("erreurActions")}</span>}
      {typeof liste === "object" && liste !== null && !liste.disponible && <span className="text-xs text-ink-muted">{t("interventionDepensee")}</span>}
      {typeof liste === "object" && liste !== null && liste.disponible && (
        <Dropdown
          value={t("choisirUnSort")}
          forme="pastille"
          disabled={!contexte.enCours}
          aria-label={t("interventionDivine")}
          options={liste.sorts.map((s, i) => ({ value: String(i), label: `${s.label} · ${s.level === 0 ? t("sortMineur") : t("sortNiveau", { niveau: s.level })}` }))}
          onChange={(v) => {
            const s = liste.sorts[Number(v)];
            if (s) lancer(s);
          }}
        />
      )}
    </Rangee>
  );
}

/** Toutes les actions d'un participant, deux boutons « touche » puis « dégâts » (ou la sauvegarde). */
export default function ActionsParticipant({ details, contexte }: { details: DetailsParticipant | "chargement" | "erreur" | undefined; contexte: Contexte }) {
  const t = useTranslations("initiative");
  if (details === undefined || details === "chargement") return <p className="text-xs text-ink-muted">{t("chargement")}</p>;
  if (details === "erreur") return <p className="text-xs text-danger">{t("erreurActions")}</p>;
  const legendaires = legendairesDesDetails(details, contexte.acteur.resources_used, contexte.acteur.conditions);
  if (details.kind === "monstre") return <ActionsMonstre actions={details.actions} ecrites={details.ecrites} legendaires={legendaires} contexte={contexte} />;
  if (details.kind === "personnage") return <ActionsPersonnage blocs={details.blocs} legendaires={legendaires} contexte={contexte} />;
  return <p className="text-xs text-ink-muted">{t("aucuneAction")}</p>;
}

function Rangee({ nom, detail, children }: { nom: string; detail?: string; children: React.ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-2 rounded-xl border border-edge bg-panel-sunken px-2.5 py-1.5">
      <span className="flex min-w-0 flex-1 flex-col">
        <b className="truncate text-sm font-semibold text-ink">{nom}</b>
        {detail && <small className="truncate text-xs text-ink-muted">{detail}</small>}
      </span>
      {children}
    </li>
  );
}

/** V4-115 : l'attaque d'une action légendaire, dans l'outil de dés comme les autres attaques du monstre. */
function useOuvrirAttaqueLegendaire(contexte: Contexte): (a: AttaqueLegendaire) => void {
  const t = useTranslations("initiative");
  const ouvrir = useOuvrirJet(contexte);
  return (a) => ouvrir({ nom: a.nom, titre: `${a.nom} · ${t("touche")}`, kind: "attack", action: { kind: "monster_action", name: a.nom }, formule: a.degats, modifier: a.touche, touche: true });
}

function ActionsMonstre({ actions, ecrites, legendaires, contexte }: { actions: ActionAffichee[]; ecrites: { name: string; text: string }[]; legendaires: LegendairesDeLaLigne | null; contexte: Contexte }) {
  const t = useTranslations("initiative");
  const ouvrir = useOuvrirJet(contexte);
  const ouvrirAttaque = useOuvrirAttaqueLegendaire(contexte);
  const indice = contexte.enCours ? undefined : t("jetsApresDebut");
  // V4-115 (esquisse A) : les actions légendaires ont leurs rangées à part ; elles quittent la liste des actions.
  const noms = useMemo(() => new Set(legendaires?.actions.map((a) => a.nom) ?? []), [legendaires]);
  const ordinaires = useMemo(() => ecrites.filter((a) => !noms.has(a.name)), [ecrites, noms]);
  // V4-127 (esquisse A) : l'incantation et les actions à sauvegarde deviennent des rangées « Lancer ▸ ».
  const lancables = useMemo(() => lancablesDeMonstre(ordinaires, contexte.acteur.resources_used), [ordinaires, contexte.acteur.resources_used]);
  const remplacees = new Set(lancables.filter((l) => l.kind === "sauvegarde").map((l) => l.cle));
  const autres = actions.filter((a) => !noms.has(a.nom) && !remplacees.has(a.nom) && !(estIncantation(a.nom) && lancables.some((l) => l.kind === "sort")));
  // V4-156 (esquisse A) : un monstre empoigné a toujours sa rangée « Se dégager ▸ ».
  const empoigne = Array.isArray(contexte.acteur.conditions) && contexte.acteur.conditions.some((c) => typeof c === "string" && c.toLowerCase() === "grappled");
  if (autres.length === 0 && lancables.length === 0 && !empoigne && !legendaires?.actions.length) return <p className="text-xs text-ink-muted">{t("aucuneAction")}</p>;
  return (
    <ul className="flex flex-col gap-1.5">
      <RangeesLancer lancables={lancables} contexte={contexte} />
      <RangeeDegager contexte={contexte} />
      {autres.map((a) => (
        <Rangee key={a.nom} nom={a.nom} detail={a.dd !== null ? t("sauvegardeDd", { dd: a.dd }) : undefined}>
          {a.touche !== null && (
            <button
              type="button"
              disabled={!contexte.enCours}
              title={indice}
              onClick={() => ouvrir({ nom: a.nom, titre: `${a.nom} · ${t("touche")}`, kind: "attack", action: { kind: "monster_action", name: a.nom }, formule: a.degats, modifier: a.touche ?? 0, touche: true })}
              className={BOUTON_JET}
            >
              {t("toucheBonus", { bonus: a.touche >= 0 ? `+${a.touche}` : String(a.touche) })} ▸
            </button>
          )}
          {a.degats !== null && (
            <button
              type="button"
              disabled={!contexte.enCours}
              title={indice}
              onClick={() => ouvrir({ nom: a.nom, titre: `${a.nom} · ${t("degats")}`, kind: "damage", action: { kind: "monster_action", name: a.nom }, formule: a.degats, touche: false })}
              className={BOUTON_JET}
            >
              {t("degats")} {a.degats} ▸
            </button>
          )}
        </Rangee>
      ))}
      {legendaires && <RangeesLegendaires legendaires={legendaires} contexte={contexte} ouvrirAttaque={ouvrirAttaque} />}
    </ul>
  );
}

function TitreGroupe({ children }: { children: React.ReactNode }) {
  return <li className="mt-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">{children}</li>;
}

function ActionsPersonnage({ blocs, legendaires, contexte }: { blocs: BlocEntiteLu[]; legendaires: LegendairesDeLaLigne | null; contexte: Contexte }) {
  const t = useTranslations("initiative");
  const ouvrirAttaque = useOuvrirAttaqueLegendaire(contexte);
  const to = useTranslations("regles.objet");
  const ouvrir = useOuvrirJet(contexte);
  const indice = contexte.enCours ? undefined : t("jetsApresDebut");

  const inventaire = useMemo(() => zInventoryBlockData.safeParse(blocs.find((b) => b.blockType === "inventory")?.data), [blocs]);
  const sorts = useMemo(() => zSpellcastingBlockData.safeParse(blocs.find((b) => b.blockType === "spellcasting")?.data), [blocs]);
  // V4-129 : la sous-classe et le niveau de magicien, pour proposer la Surcharge et l'épargne au lancer.
  const personnage = useMemo(() => zCharacterBlockData.safeParse(blocs.find((b) => b.blockType === "character")?.data), [blocs]);
  const classes = useMemo(() => (personnage.success ? personnage.data.classes : []), [personnage]);
  // V4-173 (esquisses 2A et 3A) : Briseur de hordes et Proie supérieure du rôdeur Chasseur.
  const { rodeur } = usePastillesDuRodeur(classes, personnage.success ? personnage.data.choices : undefined);
  // V4-172 (esquisses 1A et 2A) : la rangée « Mains nues » du moine et ses pastilles ; ses techniques aux dégâts de toute arme.
  const moine = usePastillesDuMoine(classes);
  // Toute créature à fiche de personnage frappe à mains nues (1 + Force hors moine, ADR 0170).
  const mainsNues = moine.mainsNues || personnage.success;
  // Le Déluge déjà ouvert ce tour : ce qui reste, montré sur la rangée (la frappe suivante y est déjà prise).
  const delugeRestant = contexte.sonTour && contexte.tour ? frappesRestantes(turnUsageOf(contexte.acteur.turn_usage).once, contexte.tour) : 0;
  const delugeTotal = frappesDuDeluge(classes.some((c) => c.class.kind === "rule" && c.class.key === "monk" && c.level >= 10) ? [CREDO_ACCRU] : []);
  // V4-134 (esquisses 1A et 2A) : la Métamagie choisie, en pastilles du lancer ; Sort ciblé dans le résultat d'un raté.
  const ensorceleur = usePastillesDeLEnsorceleur(personnage.success ? personnage.data.choices : undefined);
  // V4-129 (esquisse A) : les sorts lancés sans emplacement (Maîtrise des sorts, Sorts de prédilection), toujours préparés.
  const gratuits = useMemo(() => sortsSansEmplacement(personnage.success ? personnage.data.choices : undefined), [personnage]);
  // V4-197 (esquisse A) : les armes de ses aptitudes de sous-classe (Lames psychiques), une rangée chacune comme les mains nues.
  // Deux lectures groupées des fiches de règle (sous-classes, puis leurs aptitudes atteintes), seulement s'il a une sous-classe.
  const sousClasses = useMemo(() => sousClassesDuPersonnage(classes), [classes]);
  const blocsSousClasses = useRuleEntryBlocks(contexte.worldSlug, sousClasses.map((s) => s.cle));
  const aptitudes = useMemo(() => aptitudesAtteintes(sousClasses, blocsSousClasses), [sousClasses, blocsSousClasses]);
  const blocsAptitudes = useRuleEntryBlocks(contexte.worldSlug, aptitudes);
  const armesDesRegles = useMemo(() => armesDesAptitudes(aptitudes, blocsAptitudes), [aptitudes, blocsAptitudes]);
  // V4-130 (esquisses A et B) : la Témérité et le Coup brutal au jet d'arme, ses effets aux dégâts.
  // V4-195 : Coup au but, si le sort est connu. V4-197 (Rossée de racines) : les bottes en plus de ses aptitudes.
  const bottesEnPlus = useMemo(() => bottesEnPlusDesAptitudes(aptitudes, blocsAptitudes), [aptitudes, blocsAptitudes]);
  const barbare = usePastillesDuBarbare(classes, connaitLeCoupAuBut(sorts.success ? sorts.data : null), bottesEnPlus, connaitLaCrosse(sorts.success ? sorts.data : null));
  // V4-127 : un PNJ du wiki porte un bloc de stats ; ses sorts et actions à sauvegarde se lancent par le moteur.
  const lancables = useMemo(() => {
    const fiche = zStatblockBlockData.safeParse(blocs.find((b) => b.blockType === "statblock")?.data);
    // V4-115 : ses actions légendaires ont leurs rangées à part (`RangeesLegendaires`).
    return fiche.success ? lancablesDeMonstre(fiche.data.actions, contexte.acteur.resources_used) : [];
  }, [blocs, contexte.acteur.resources_used]);

  // V4-167 (esquisse 2A) : un druide sous Forme sauvage — lu une fois au dépliage, seulement pour une fiche qui a des niveaux de Druide.
  const druide = classes.some((c) => c.class.kind === "rule" && c.class.key === "druid");
  const entityId = contexte.acteur.entity_id;
  const [forme, setForme] = useState<VueFormeSauvage["enForme"]>(null);
  const [relecture, setRelecture] = useState(0);
  // Relu quand le compte du tour change (une transformation se paie dessus), jamais à chaque rafraîchissement de la liste.
  const compteDuTour = JSON.stringify(contexte.acteur.turn_usage ?? null);
  useEffect(() => {
    if (!druide || !entityId) return;
    let annule = false;
    posterActionFiche<VueFormeSauvage>(entityId, "wild-shape", { geste: "lire", campaignId: contexte.campaignId }, t("erreurActions"))
      .then((v) => {
        if (!annule) setForme(v.enForme);
      })
      // Sans droit sur la fiche (la fiche d'une autre personne), pas de bandeau : les armes restent.
      .catch((e: unknown) => {
        console.warn("Forme sauvage non lue (pas de droit sur la fiche ?)", e);
        if (!annule) setForme(null);
      });
    return () => {
      annule = true;
    };
  }, [druide, entityId, contexte.campaignId, compteDuTour, relecture, t]);
  async function redevenir() {
    if (!entityId) return;
    try {
      await posterActionFiche(entityId, "wild-shape", { geste: "redevenir", campaignId: contexte.campaignId }, t("erreurActions"));
    } catch (e) {
      console.error("Retour à sa forme impossible", e);
    }
    setRelecture((n) => n + 1);
    contexte.apresJet();
  }

  const objets = useMemo(
    () =>
      inventaire.success
        ? inventaire.data.items.flatMap((item) => {
            const ref = (item as { ref?: BlockReference }).ref;
            return item.equipped && ref?.kind === "rule" ? [{ itemId: item.id, ref }] : [];
          })
        : [],
    [inventaire]
  );
  const sortsPrepares = useMemo(
    () =>
      sorts.success
        ? sorts.data.known.flatMap((k) => (k.ref.kind === "rule" && (sorts.data.prepared.includes(k.ref.key) || gratuits.has(k.ref.key)) ? [{ ref: k.ref, cle: k.ref.key }] : []))
        : [],
    [sorts, gratuits]
  );

  // V4-59 (ADR 0157) : les fiches magiques du sac (même rangées dans le sac : un parchemin se lance sans être équipé),
  // puis les sorts qu'elles lancent — deux vagues de lecture, la seconde seulement s'il y a des objets qui lancent.
  const items = useMemo(() => (inventaire.success ? inventaire.data.items : []), [inventaire]);
  const clesMagiques = useMemo(() => [...new Set(items.map(cleMagiqueDe).filter((k): k is string => k !== null))], [items]);
  const refs = useMemo(() => [...objets.map((o) => o.ref), ...sortsPrepares.map((s) => s.ref)], [objets, sortsPrepares]);
  const blocsMagiques = useRuleEntryBlocks(contexte.worldSlug, clesMagiques);
  const sortsDObjets = useMemo(() => sortsDesObjetsDuSac(items, blocsMagiques), [items, blocsMagiques]);
  const blocsDesSorts = useRuleEntryBlocks(contexte.worldSlug, [...refs.map((r) => (r.kind === "rule" ? r.key : "")).filter((k) => k !== ""), ...sortsDObjets]);
  const blocsDeRegle = useMemo(() => ({ ...blocsMagiques, ...blocsDesSorts }), [blocsMagiques, blocsDesSorts]);
  const lanceurs = useMemo(() => objetsALaTable(items, blocsDeRegle), [items, blocsDeRegle]);
  // V4-132 (esquisse A) : les objets jetés ou posés (fiole d'acide, chausse-trappes), dans le même groupe « Objets ».
  const jetes = useMemo(() => [...objetsJetesALaTable(items, blocsMagiques), ...poisonsALaTable(items)], [items, blocsMagiques]);
  const refsNommees = useMemo(
    () => [
      ...refs,
      ...lanceurs.flatMap((o): BlockReference[] => [o.ref, ...(o.inscrit ? [{ kind: "rule" as const, key: o.inscrit }] : [])]),
      ...sortsDObjets.map((k): BlockReference => ({ kind: "rule", key: k })),
      ...jetes.map((o) => o.ref),
    ],
    [refs, lanceurs, sortsDObjets, jetes]
  );
  const puces = useReferenceChips(contexte.worldSlug, refsNommees);
  const nomDe = (ref: BlockReference) => {
    const puce = puces.get(refIdentity(ref));
    return puce?.found ? puce.name : ref.kind === "rule" ? ref.key : ref.id;
  };

  const armesDuSac = objets.filter((o) => o.ref.kind === "rule" && estUneArme(blocsDeRegle[o.ref.key]));
  // V4-132 : les armes tenues qu'un poison du sac peut enduire (seulement s'il y en a un).
  const aEnduire = jetes.some((o) => o.geste === "coat") ? armesAEnduireALaTable(armesDuSac, blocsDeRegle) : [];
  // V4-167 (esquisse 2A) : sous Forme sauvage, les attaques de la bête remplacent les armes.
  const armes = forme ? [] : armesDuSac;
  // V4-156 (esquisse A) : un PNJ du wiki (avec sa fiche de créature) empoigné a sa rangée « Se dégager ▸ ».
  const pnjEmpoigne =
    blocs.some((b) => b.blockType === "statblock") && Array.isArray(contexte.acteur.conditions) && contexte.acteur.conditions.some((c) => typeof c === "string" && c.toLowerCase() === "grappled");
  if (!forme && !mainsNues && armesDesRegles.length === 0 && armes.length === 0 && sortsPrepares.length === 0 && lanceurs.length === 0 && jetes.length === 0 && lancables.length === 0 && !pnjEmpoigne && !legendaires?.actions.length) return <p className="text-xs text-ink-muted">{t("aucuneAction")}</p>;
  // Esquisse B : des titres de groupe dès qu'un objet lance un sort, pour ranger les objets à part.
  const groupes = lanceurs.length > 0 || jetes.length > 0;

  function lancerDepuisObjet(c: ChoixDeLancer) {
    const nom = nomDe({ kind: "rule", key: c.spellKey });
    const action = { kind: "spell" as const, spellKey: c.spellKey, slotLevel: c.niveau, itemSpell: c.itemSpell };
    const libelle = c.genre === "spell_attack" ? t("touche") : c.genre === "spell_save" ? t("sauvegarde") : c.genre === "spell_effect" ? t("prononcer") : t("soin");
    ouvrir({ nom, titre: `${nom} · ${libelle}`, kind: c.genre, action, formule: null, touche: c.genre === "spell_attack", zone: zoneDuSort(blocsDeRegle[c.spellKey]) });
  }

  return (
    <ul className="flex flex-col gap-1.5">
      <RangeesLancer lancables={lancables} contexte={contexte} />
      {pnjEmpoigne && <RangeeDegager contexte={contexte} />}
      {forme && (
        <li className="flex flex-wrap items-center gap-2 rounded-xl border border-success/60 bg-success/10 px-2.5 py-1.5 text-sm text-ink">
          <span className="flex-1">{t("sousForme", { nom: forme.name.toLowerCase() })}</span>
          <button type="button" onClick={() => void redevenir()} className={BOUTON_JET}>
            {t("redevenir")}
          </button>
        </li>
      )}
      {forme && forme.armes.length > 0 && <TitreGroupe>{t("attaquesDeLaBete")}</TitreGroupe>}
      {forme?.armes.map((a) => {
        const action = { kind: "weapon" as const, itemId: a.id };
        return (
          <Rangee key={a.id} nom={a.label}>
            <button type="button" disabled={!contexte.enCours} title={indice} onClick={() => ouvrir({ nom: a.label, titre: `${a.label} · ${t("touche")}`, kind: "attack", action, formule: null, touche: true })} className={BOUTON_JET}>
              {t("touche")} ▸
            </button>
            <button type="button" disabled={!contexte.enCours} title={indice} onClick={() => ouvrir({ nom: a.label, titre: `${a.label} · ${t("degats")}`, kind: "damage", action, formule: null, touche: false })} className={BOUTON_JET}>
              {t("degats")} ▸
            </button>
          </Rangee>
        );
      })}
      {groupes && armes.length > 0 && <TitreGroupe>{t("groupeArmes")}</TitreGroupe>}
      {!forme && mainsNues && (() => {
        // V4-172 (esquisse 1A) : une seule rangée ; le Déluge ouvert, la frappe suivante est déjà une frappe du Déluge.
        const nom = t("mainsNues");
        const action = { kind: "weapon" as const, itemId: "unarmed", ...(delugeRestant > 0 ? { monkStrike: "flurry" as const } : {}) };
        const detail = delugeRestant > 0 ? t("delugeRestant", { n: delugeTotal - delugeRestant + 1, total: delugeTotal }) : moine.mainsNues ? t("mainsNuesDetail") : t("mainsNuesCommun");
        return (
          <Rangee nom={nom} detail={detail}>
            <button
              type="button"
              disabled={!contexte.enCours}
              title={indice}
              onClick={() => ouvrir({ nom, titre: `${nom} · ${t("touche")}`, kind: "attack", action, formule: null, touche: true, pastilles: delugeRestant > 0 ? [] : moine.frappe, pastillesDuMoine: moine.techniques })}
              className={BOUTON_JET}
            >
              {t("touche")} ▸
            </button>
            <button type="button" disabled={!contexte.enCours} title={indice} onClick={() => ouvrir({ nom, titre: `${nom} · ${t("degats")}`, kind: "damage", action, formule: null, touche: false })} className={BOUTON_JET}>
              {t("degats")} ▸
            </button>
          </Rangee>
        );
      })()}
      {!forme &&
        armesDesRegles.map((a) => {
          const action = { kind: "weapon" as const, itemId: a.id };
          const de = a.bonus ? armesDesRegles.find((x) => x.id === a.bonus!.de) : undefined;
          const detail = de ? t("armeDAptitudeBonus", { arme: de.label }) : `${a.weapon.damageDice}`;
          // La seconde lame reste grisée tant que la lame n'a pas attaqué ce tour (le serveur le revérifie).
          const fermee = de !== undefined && !secondeLameOuverte({ budget: turnUsageOf(contexte.acteur.turn_usage).budget, sonTour: contexte.sonTour, tour: contexte.tour });
          const titre = fermee && de ? t("armeDAptitudeFermee", { arme: de.label }) : indice;
          return (
            <Rangee key={a.id} nom={a.label} detail={detail}>
              <button type="button" disabled={!contexte.enCours || fermee} title={titre} onClick={() => ouvrir({ nom: a.label, titre: `${a.label} · ${t("touche")}`, kind: "attack", action, formule: null, touche: true, pastilles: barbare.attaque, pastillesCoupBrutal: barbare.coupBrutal, rodeur })} className={BOUTON_JET}>
                {t("touche")} ▸
              </button>
              <button type="button" disabled={!contexte.enCours || fermee} title={titre} onClick={() => ouvrir({ nom: a.label, titre: `${a.label} · ${t("degats")}`, kind: "damage", action, formule: null, touche: false })} className={BOUTON_JET}>
                {t("degats")} ▸
              </button>
            </Rangee>
          );
        })}
      {moine.vibratoire && entityId && <RangeesPaumeVibratoire entityId={entityId} campaignId={contexte.campaignId} enCours={contexte.enCours} compte={JSON.stringify(contexte.acteur.turn_usage ?? null)} apresJet={contexte.apresJet} />}
      {armes.map((o) => {
        const nom = nomDe(o.ref);
        const action = { kind: "weapon" as const, itemId: o.itemId };
        // V4-189 (esquisse A) : la portée de l'arme et les munitions du sac, montrées avant le dé.
        const arme = o.ref.kind === "rule" ? armeDuJet(o.ref.key, blocsDeRegle[o.ref.key], items) : undefined;
        return (
          <Rangee key={o.itemId} nom={nom}>
            <button type="button" disabled={!contexte.enCours} title={indice} onClick={() => ouvrir({ nom: nom, titre: `${nom} · ${t("touche")}`, kind: "attack", action, formule: null, touche: true, pastilles: barbare.attaque, pastillesCoupBrutal: barbare.coupBrutal, pastillesDuMoine: moine.techniques, rodeur, ...(arme ? { arme } : {}) })} className={BOUTON_JET}>
              {t("touche")} ▸
            </button>
            <button type="button" disabled={!contexte.enCours} title={indice} onClick={() => ouvrir({ nom: nom, titre: `${nom} · ${t("degats")}`, kind: "damage", action, formule: null, touche: false })} className={BOUTON_JET}>
              {t("degats")} ▸
            </button>
          </Rangee>
        );
      })}
      {groupes && sortsPrepares.length > 0 && <TitreGroupe>{t("groupeSorts")}</TitreGroupe>}
      {sortsPrepares.map((s) => {
        const nom = nomDe(s.ref);
        const { genre, niveau, geste, delaiMinutes } = classerSort(blocsDeRegle[s.cle]);
        const gratuit = gratuits.get(s.cle);
        // Le bouton ordinaire dépense l'emplacement ; « Sans emplacement » ne part que s'il reste un lancer gratuit.
        const action = { kind: "spell" as const, spellKey: s.cle, slotLevel: niveau, ...(gratuit ? { freeCast: "never" as const } : {}) };
        const actionGratuite = { kind: "spell" as const, spellKey: s.cle, slotLevel: niveau, freeCast: "only" as const };
        const choix = choixDuMagicien({ classes, genre, niveau, ecole: ecoleDuSort(blocsDeRegle[s.cle]) });
        const pastilles: PastilleDeJet[] = [
          ...(choix.surcharge ? [{ id: PASTILLE_SURCHARGE, libelle: t("surcharge"), detail: t("surchargeDetail") }] : []),
          ...(choix.epargne ? [{ id: PASTILLE_EPARGNE, libelle: t("epargner"), detail: t("epargnerDetail", { n: niveau + 1 }) }] : []),
          // V4-171 (esquisse 2A) : l'Intervention divine du clerc, sans emplacement.
          ...(interventionDivineProposee({ classes, spellKey: s.cle, niveau }) ? [{ id: PASTILLE_INTERVENTION, libelle: t("interventionDivine"), detail: t("interventionDivineDetail") }] : []),
          ...(genre !== null ? ensorceleur.pour(genre) : []),
        ];
        const relanceCiblee = genre === "spell_attack" ? ensorceleur.relanceCiblee : undefined;
        // V4-151 (esquisse A) : le Verbe de la création coche une seconde cible pour les deux mots de pouvoir qu'il nomme.
        const ciblesMax = ciblesDuMot({ features: aLeVerbeParSesClasses(classes) ? [VERBE_DE_LA_CREATION] : [], spellKey: s.cle });
        const detail = niveau === 0 ? t("sortMineur") : t("sortNiveau", { niveau });
        const zone = zoneDuSort(blocsDeRegle[s.cle]);
        return (
          <Rangee key={s.cle} nom={nom} detail={detail}>
            {genre === "spell_attack" && (
              <button type="button" disabled={!contexte.enCours} title={indice} onClick={() => ouvrir({ nom: nom, titre: `${nom} · ${t("touche")}`, kind: "spell_attack", action, formule: null, touche: true, pastilles, relanceCiblee })} className={BOUTON_JET}>
                {t("touche")} ▸
              </button>
            )}
            {genre === "spell_save" && (
              <button type="button" disabled={!contexte.enCours} title={indice} onClick={() => ouvrir({ nom: nom, titre: `${nom} · ${t("sauvegarde")}`, kind: "spell_save", action, formule: null, touche: false, pastilles, zone })} className={BOUTON_JET}>
                {t("sauvegarde")} ▸
              </button>
            )}
            {gratuit && genre !== null && (
              <>
                <button
                  type="button"
                  disabled={!contexte.enCours}
                  title={indice}
                  onClick={() => ouvrir({ nom: nom, titre: `${nom} · ${t("sansEmplacement")}`, kind: genre, action: actionGratuite, formule: null, touche: genre === "spell_attack", pastilles, relanceCiblee, zone })}
                  className={BOUTON_JET_OR}
                >
                  {t("sansEmplacement")} ▸
                </button>
                <span className="whitespace-nowrap text-xs text-ink-muted">{gratuit === "a_volonte" ? t("aVolonte") : t("parRepos")}</span>
              </>
            )}
            {genre === "heal" && (
              <button type="button" disabled={!contexte.enCours} title={indice} onClick={() => ouvrir({ nom: nom, titre: `${nom} · ${t("soin")}`, kind: "heal", action, formule: null, touche: false, ciblesMax })} className={BOUTON_JET}>
                {t("soin")} ▸
              </button>
            )}
            {/* V4-175 (esquisse A) : Relever, Dissiper, Déceler, comme Prononcer ; la fenêtre de dés propose les cibles (Déceler : soi, d'office). */}
            {genre === "spell_effect" && (
              <button
                type="button"
                disabled={!contexte.enCours}
                title={indice}
                onClick={() => ouvrir({ nom: nom, titre: `${nom} · ${t(geste ?? "prononcer")}`, kind: "spell_effect", action, formule: null, touche: false, ciblesMax, ...(geste === "dissiper" ? { testDIncantation: true } : {}), ...(geste === "deceler" ? { soiSeul: true } : {}), ...(delaiMinutes !== undefined ? { delaiMinutes } : {}) })}
                className={BOUTON_JET}
              >
                {t(geste ?? "prononcer")} ▸
              </button>
            )}
          </Rangee>
        );
      })}
      {/* V4-171 (esquisse 3A) : l'Intervention divine du clerc, sur un sort de clerc préparé ou non. */}
      {contexte.acteur.entity_id && interventionDivineProposee({ classes, spellKey: "", niveau: 1 }) && <RangeeIntervention entityId={contexte.acteur.entity_id} contexte={contexte} ouvrir={ouvrir} />}
      {groupes && <TitreGroupe>{to("objets")}</TitreGroupe>}
      {lanceurs.map((o) => {
        const nom = o.inscrit ? `${nomDe(o.ref)} (${nomDe({ kind: "rule", key: o.inscrit })})` : nomDe(o.ref);
        const detail = o.chargesMax !== undefined ? to("charges", { n: o.chargesMax }) : undefined;
        const [seul] = o.choix;
        return (
          <Rangee key={o.inventoryId} nom={nom} detail={detail}>
            {o.choix.length === 1 && seul ? (
              <button type="button" disabled={!contexte.enCours} title={indice ?? seul.cout} onClick={() => lancerDepuisObjet(seul)} className={BOUTON_JET}>
                {seul.genre === "spell_attack" ? t("touche") : seul.genre === "spell_save" ? t("sauvegarde") : seul.genre === "spell_effect" ? t("prononcer") : t("soin")} ▸
              </button>
            ) : (
              <Dropdown
                value={to("lancer")}
                forme="pastille"
                disabled={!contexte.enCours}
                aria-label={`${to("lancer")} ${nom}`}
                options={o.choix.map((c, i) => ({ value: String(i), label: `${nomDe({ kind: "rule", key: c.spellKey })} · ${c.niveau === 0 ? t("sortMineur") : t("sortNiveau", { niveau: c.niveau })} · ${c.cout}` }))}
                onChange={(v) => {
                  const c = o.choix[Number(v)];
                  if (c) lancerDepuisObjet(c);
                }}
              />
            )}
          </Rangee>
        );
      })}
      <RangeesObjetsJetes objets={jetes} nomDe={(o) => nomDe(o.ref)} armes={aEnduire.map((a) => ({ itemId: a.itemId, nom: nomDe(a.ref) }))} contexte={contexte} />
      {legendaires && <RangeesLegendaires legendaires={legendaires} contexte={contexte} ouvrirAttaque={ouvrirAttaque} />}
    </ul>
  );
}
