"use client";

import { useRef } from "react";
import { useTranslations } from "next-intl";
import { useDiceRoll } from "@/components/shell/DiceRollPanel";
import { useTextesJetCible } from "@/components/shell/useTextesJetCible";
import type { AdvantageState, AttackRollResult, DamageRollResult } from "@/src/core/rules/action";
import { degatsProposes, genreCiblableDuLancer, sortieAttaque, sortieDegats, sortieSort, type ArmeFiche, type SortFiche } from "@/lib/ui/ficheDes";
import { lireSavoirDuChasseur } from "@/lib/ui/combatJoueur";
import { lienDePerception } from "@/lib/ui/activationApi";
import type { LienDePerception } from "@/lib/ui/pacteDeLaChaine";
import { lireCombatEnCours, lireCombatEnCoursJoueur, posterActionFiche, type CombatEnCours, type CombatEnCoursJoueur } from "@/lib/ui/ficheDesApi";
import { desDeLaFormule, type GenreJetCible } from "@/lib/ui/initiative";
import { jetonsDepuisLignes, jetonsDepuisVue } from "@/lib/ui/planCombat";
import { conversionDesPastilles, PREFIXE_CONVERSION, preReglageCible, type ParametresJetCible } from "@/lib/ui/jetCibleOutil";
import { porteursDuBouclierDuCombat, type PorteurDuBouclierUi } from "@/lib/ui/boucliersMaudits";
import type { PastilleDeJet, PreReglage, SortieJet, SuiteDeJet } from "@/lib/ui/outilDes";
import type { AnnonceDeDeplacement } from "@/src/core/rules/annonceDeDeplacement";

/**
 * V3.1-106 : les boutons Attaquer, Dégâts, attaque de sort et lancer de sort de
 * la fiche OUVRENT l'outil de dés pré-rempli (`openDiceTool`) au lieu de lancer
 * directement. « Lancer » appelle les mêmes routes qu'avant
 * (`/api/entities/[id]/actions/*`) : le serveur lance (règle 8), l'outil montre
 * ce qu'il rend. Pour le MJ, pendant une initiative (`running`) de la
 * campagne, le jet passe par `targeted-roll` et « Cibler » liste les
 * participants ; hors initiative, ou pour une joueuse, c'est un simple jet.
 * Le combat se lit AU TOUCHER du bouton, jamais au montage.
 */
export function useJetsDeLaFiche(params: {
  entityId: string;
  campaignId: string | null;
  /** MJ du monde (`isWorldAdmin`) : cible par la route du MJ ; sinon la joueuse cible avec son PJ (V3.1-107). */
  estMj: boolean;
  /** Après un sort lancé ou appliqué : la fiche se recharge (emplacements, PV). */
  apresSort: () => void;
  /** V3.1-205 : ce qu'un sort lancé propose aussitôt après (Magie envoûtante), en suite du résultat. */
  /** V4-197 : `cibles`, en combat, pour une suite qui vise une créature (Coupe de vie, esquisse A). */
  suiteDuSort?: (sort: SortFiche, cibles?: Parameters<NonNullable<ParametresJetCible["suiteDuSort"]>>[0]) => SuiteDeJet | undefined;
  /** V4-130 (esquisses A et B) : les pastilles du barbare au jet d'arme ciblé (Témérité, Coup brutal) et ses effets aux dégâts. */
  barbare?: { attaque: PastilleDeJet[]; coupBrutal: PastilleDeJet[] };
  /** V4-134 (esquisses 1A et 2A) : la Métamagie au lancer d'un sort ciblé, et la relance de Sort ciblé après un raté. */
  ensorceleur?: { pour: (genre: GenreJetCible) => PastilleDeJet[] };
  /** V4-173 (esquisses 2A, 3A, 4A) : le rôdeur Chasseur ; `savoir` : la fiche porte le Savoir du chasseur (lu au toucher, pour la joueuse). */
  rodeur?: { rodeur: ParametresJetCible["rodeur"]; savoir: boolean };
  /** V4-172 (esquisses 1A et 2A) : la frappe du moine au jet à mains nues, ses techniques aux dégâts qui suivent la touche. */
  moine?: { frappe: PastilleDeJet[]; techniques: PastilleDeJet[] };
  /** V4-138 (esquisse 3A) : la fiche porte la Perception transférée ; son lien se lit au toucher d'un jet de combat, jamais au montage. */
  perception?: boolean;
}) {
  const { entityId, campaignId, estMj, apresSort, suiteDuSort, barbare, ensorceleur, rodeur, moine, perception } = params;
  const t = useTranslations("outilDes");
  const textes = useTextesJetCible();
  const { openDiceTool } = useDiceRoll();
  const occupe = useRef(false);
  /** V4-173 (esquisse 4A) : le Savoir du chasseur lu au toucher du bouton, pour les cibles de ce jet. */
  const savoirLu = useRef<Record<string, string>>({});
  /** V4-138 (esquisse 3A) : le lien de la Perception transférée lu au toucher, pour le sort ciblé de ce jet. */
  const lienLu = useRef<LienDePerception | null>(null);
  /** V4-95 (esquisse A) : les porteurs du bouclier maudit, lus au toucher d'un jet du MJ pendant un combat (gardés 30 s). */
  const boucliersLus = useRef<readonly PorteurDuBouclierUi[]>([]);
  const ti = useTranslations("initiative");

  /** Le lien se lit au toucher ; un échec ne bloque pas le jet (il part alors du personnage). */
  async function lireLien(campagne: string): Promise<LienDePerception | null> {
    try {
      return await lienDePerception(entityId, campagne, t("ouvertureImpossible"));
    } catch (e) {
      console.error("Lecture du lien de la Perception transférée en échec", e);
      return null;
    }
  }

  /**
   * Ouvre l'outil : le préréglage ciblé si un combat est en cours, sinon le simple jet.
   * `ciblerJoueur` : ce que la joueuse sait cibler avec son PJ (V3.1-107) ; `null` = simple jet pour elle.
   */
  async function ouvrir(
    simple: () => PreReglage,
    cibler: ((combat: CombatEnCours, campagne: string) => PreReglage) | null,
    ciblerJoueur: ((combat: CombatEnCoursJoueur, campagne: string) => PreReglage) | null = null
  ) {
    if (occupe.current) return;
    occupe.current = true;
    try {
      let preReglage: PreReglage | null = null;
      lienLu.current = null;
      if (campaignId !== null) {
        if (estMj && cibler) {
          const combat = await lireCombatEnCours(campaignId, t("ouvertureImpossible"));
          lienLu.current = combat && perception ? await lireLien(campaignId) : null;
          boucliersLus.current = combat ? await porteursDuBouclierDuCombat(campaignId, combat.combatId) : [];
          preReglage = combat ? cibler(combat, campaignId) : null;
        } else if (!estMj && ciblerJoueur) {
          const combat = await lireCombatEnCoursJoueur(campaignId);
          // Les deux lectures sont au toucher d'un geste ; le Savoir ne se lit que si la fiche le porte, et qu'un combat tourne.
          savoirLu.current = combat && rodeur?.savoir ? await lireSavoirDuChasseur(campaignId) : {};
          lienLu.current = combat && perception ? await lireLien(campaignId) : null;
          preReglage = combat ? ciblerJoueur(combat, campaignId) : null;
        }
      }
      openDiceTool(preReglage ?? simple());
    } finally {
      occupe.current = false;
    }
  }

  /** V3.1-107 : les paramètres d'un jet ciblé d'une joueuse avec son PJ (la vue filtrée remplace les participants). */
  function cibleeJoueur(combat: CombatEnCoursJoueur, campagne: string, nom: string, reste: Pick<ParametresJetCible, "titre" | "titreDegats" | "kind" | "action" | "formule" | "touche" | "modifier" | "avantageInitial" | "pastilles" | "pastillesCoupBrutal" | "pastillesDuMoine" | "zone" | "ciblesMax" | "rodeur" | "depuisLie" | "testDIncantation" | "soiSeul" | "delaiMinutes" | "arme" | "suiteDuSort">): PreReglage {
    return preReglageCible({
      ...reste,
      acteur: { kind: "character", entityId },
      nomActeur: nom,
      participants: [],
      joueur: combat.participants,
      obstacles: combat.obstacles,
      savoir: savoirLu.current,
      ...(lienLu.current ? { depuisLie: { lien: lienLu.current, titre: t("depuis") } } : {}),
      campaignId: campagne,
      combatId: combat.combatId,
      textes,
      apresJet: apresSort,
    });
  }

  /** Les paramètres communs d'un jet ciblé de cette fiche. */
  function ciblee(combat: CombatEnCours, campagne: string, nom: string, reste: Pick<ParametresJetCible, "titre" | "titreDegats" | "kind" | "action" | "formule" | "touche" | "modifier" | "avantageInitial" | "pastilles" | "pastillesCoupBrutal" | "pastillesDuMoine" | "zone" | "ciblesMax" | "rodeur" | "depuisLie" | "testDIncantation" | "soiSeul" | "delaiMinutes" | "arme" | "suiteDuSort">): PreReglage {
    return preReglageCible({
      ...reste,
      acteur: { kind: "character", entityId },
      nomActeur: nom,
      participants: combat.participants,
      ...(lienLu.current ? { depuisLie: { lien: lienLu.current, titre: t("depuis") } } : {}),
      ...(boucliersLus.current.length > 0 ? { boucliers: { porteurs: boucliersLus.current, libelle: (nomPorteur: string) => ti("bouclierMaudit", { nom: nomPorteur }) } } : {}),
      obstacles: combat.obstacles,
      campaignId: campagne,
      combatId: combat.combatId,
      textes,
      apresJet: apresSort,
    });
  }

  // ---- armes ---------------------------------------------------------------------

  function degatsArmeSimple(arme: ArmeFiche, options: { critique: boolean; deuxMains: boolean; enPlus?: boolean }): PreReglage {
    const titre = t("titreDegats", { nom: arme.nom });
    const formule = options.deuxMains && arme.formuleDeuxMains ? arme.formuleDeuxMains : arme.formuleDegats;
    const grille = desDeLaFormule(formule);
    return {
      label: titre,
      dice: grille.dice,
      modifier: grille.modifier,
      lancer: async () => {
        const r = await posterActionFiche<{ weaponLabel: string; damage: DamageRollResult }>(
          entityId,
          "damage",
          { campaignId, itemId: arme.itemId, critical: options.critique, versatile: options.deuxMains, lightExtra: options.enPlus === true },
          t("erreurJet")
        );
        return sortieDegats(r.damage, { who: r.weaponLabel, what: titre });
      },
    };
  }

  function attaqueArmeSimple(arme: ArmeFiche, advantage: AdvantageState, enPlus: boolean): PreReglage {
    const titre = t("titreAttaque", { nom: arme.nom });
    return {
      label: titre,
      dice: { d20: 1 },
      modifier: arme.modificateurAttaque,
      advantage,
      avantageLibre: true,
      lancer: async (_cibleId, options) => {
        const r = await posterActionFiche<{ weaponLabel: string; attack: AttackRollResult }>(
          entityId,
          "attack",
          { campaignId, itemId: arme.itemId, advantage: options.avantage },
          t("erreurJet")
        );
        const sortie = sortieAttaque(r.attack, { who: r.weaponLabel, what: titre });
        if (!degatsProposes(r.attack)) return sortie;
        // Le critique double les dés : la suite le porte (l'état « critique en attente » n'existe plus).
        const degats = degatsArmeSimple(arme, { critique: r.attack.isCritical, deuxMains: false, enPlus });
        return {
          ...sortie,
          suite: { libelle: textes.lancerDegats(arme.formuleDegats), lancer: async () => (await degats.lancer?.(null, { avantage: "normal" })) ?? null, preReglage: degats },
        };
      },
    };
  }

  /** `enPlus` : l'attaque en plus d'une arme Légère (action Bonus) ; ses dégâts n'ajoutent le modificateur que s'il est négatif, ou avec Combat à deux armes. */
  function attaquerArme(arme: ArmeFiche, advantage: AdvantageState, options: { enPlus?: boolean } = {}) {
    const enPlus = options.enPlus === true;
    const titre = t("titreAttaque", { nom: arme.nom });
    const action = { kind: "weapon" as const, itemId: arme.itemId, ...(enPlus ? { extra: "light" as const } : {}) };
    // V4-130 : la Témérité et le Coup brutal au jet ciblé ; pas sur l'attaque en plus d'une arme Légère.
    const pastillesRodeur = rodeur?.rodeur && !enPlus ? { rodeur: rodeur.rodeur } : {};
    const pastillesDArme = barbare && !enPlus && barbare.attaque.length > 0 ? { pastilles: barbare.attaque, pastillesCoupBrutal: barbare.coupBrutal } : {};
    // V4-172 : à mains nues, la frappe d'action Bonus ou du Déluge se coche au jet ; les techniques suivent la touche.
    const pastillesMoine = moine && !enPlus
      ? {
          ...(arme.itemId === "unarmed" && moine.frappe.length > 0 ? { pastilles: [...(barbare?.attaque ?? []), ...moine.frappe] } : {}),
          ...(moine.techniques.length > 0 ? { pastillesDuMoine: moine.techniques } : {}),
        }
      : {};
    void ouvrir(
      () => attaqueArmeSimple(arme, advantage, enPlus),
      (combat, campagne) =>
        ciblee(combat, campagne, arme.nom, {
          titre,
          titreDegats: t("titreDegats", { nom: arme.nom }),
          kind: "attack",
          action,
          formule: arme.formuleDegats,
          touche: true,
          modifier: arme.modificateurAttaque,
          avantageInitial: advantage,
          ...(arme.tir ? { arme: arme.tir } : {}),
          ...pastillesDArme,
          ...pastillesRodeur,
          ...pastillesMoine,
        }),
      (combat, campagne) =>
        cibleeJoueur(combat, campagne, arme.nom, {
          titre,
          titreDegats: t("titreDegats", { nom: arme.nom }),
          kind: "attack",
          action,
          formule: arme.formuleDegats,
          touche: true,
          modifier: arme.modificateurAttaque,
          avantageInitial: advantage,
          ...(arme.tir ? { arme: arme.tir } : {}),
          ...pastillesDArme,
          ...pastillesRodeur,
          ...pastillesMoine,
        })
    );
  }

  function degatsArme(arme: ArmeFiche, deuxMains: boolean) {
    // `targeted-roll` ne connaît pas l'arme à deux mains : ce jet reste un simple jet.
    // Une joueuse ne lance jamais des dégâts seuls : ils suivent sa touche (jeton signé), donc simple jet ici.
    void ouvrir(
      () => degatsArmeSimple(arme, { critique: false, deuxMains }),
      deuxMains
        ? null
        : (combat, campagne) =>
            ciblee(combat, campagne, arme.nom, {
              titre: t("titreDegats", { nom: arme.nom }),
              titreDegats: t("titreDegats", { nom: arme.nom }),
              kind: "damage",
              action: { kind: "weapon", itemId: arme.itemId },
              formule: arme.formuleDegats,
              touche: false,
            }),
      null
    );
  }

  // ---- sorts ---------------------------------------------------------------------

  /** V4-197 (Sorts psychiques) : une pastille par type que les dégâts du sort peuvent prendre. */
  function pastillesDeConversion(sort: SortFiche): PastilleDeJet[] {
    return (sort.conversions ?? []).map((type) => ({ id: `${PREFIXE_CONVERSION}${type}`, libelle: ti(`conversionDegats.${type}`), detail: ti("conversionDetail") }));
  }

  /** Le lancer d'un sort (dégâts ou simple lancer) : la route dépense l'emplacement et lance ses dégâts. */
  function lancerSortSimple(sort: SortFiche, options: { critique: boolean }): PreReglage {
    const titre = sort.formuleDegats ? t("titreDegats", { nom: sort.nom }) : t("titreLancer", { nom: sort.nom });
    const grille = sort.formuleDegats ? desDeLaFormule(sort.formuleDegats) : { dice: {}, modifier: 0 };
    const conversions = sort.formuleDegats ? pastillesDeConversion(sort) : [];
    return {
      label: titre,
      dice: grille.dice,
      modifier: grille.modifier,
      ...(conversions.length > 0 ? { pastilles: conversions } : {}),
      lancer: async (_cible, choix) => {
        const convertTo = conversionDesPastilles(choix.pastilles ?? []);
        const r = await posterActionFiche<{ damage?: DamageRollResult; annonces?: AnnonceDeDeplacement[] }>(
          entityId,
          "cast-spell",
          { campaignId, spellKey: sort.spellKey, slotLevel: sort.niveauLance, critical: options.critique, ...(convertTo ? { convertTo } : {}) },
          t("erreurJet")
        );
        apresSort();
        // V4-147 : Foulée brumeuse (et tout sort qui déplace) : la fenêtre se dit à la table. Les jetons du plan ne se lisent
        // qu'au toucher de « Choisir sur le plan » (une lecture, seulement sur ce geste).
        const avecPose = r.annonces?.some((a) => a.pose) === true && campaignId !== null;
        const chargerJetons = async () => {
          if (campaignId === null) return null;
          if (estMj) {
            const combat = await lireCombatEnCours(campaignId, t("ouvertureImpossible"));
            return combat ? jetonsDepuisLignes(combat.participants, null) : null;
          }
          const combat = await lireCombatEnCoursJoueur(campaignId);
          return combat ? jetonsDepuisVue(combat.participants) : null;
        };
        const sortie: SortieJet = {
          ...sortieSort(r.damage, { who: sort.nom, what: titre }, t("sortLance")),
          ...(r.annonces && r.annonces.length > 0 ? { annonces: r.annonces } : {}),
          ...(avecPose ? { entiteId: entityId, chargerJetons } : {}),
        };
        const suite = suiteDuSort?.(sort);
        return suite ? { ...sortie, suite } : sortie;
      },
    };
  }

  function attaqueSortSimple(sort: SortFiche, advantage: AdvantageState): PreReglage {
    const titre = t("titreAttaque", { nom: sort.nom });
    return {
      label: titre,
      dice: { d20: 1 },
      modifier: sort.modificateurAttaque,
      advantage,
      avantageLibre: true,
      lancer: async (_cibleId, options) => {
        const r = await posterActionFiche<{ attack: AttackRollResult }>(entityId, "roll-spell-attack", { campaignId, spellKey: sort.spellKey, advantage: options.avantage }, t("erreurJet"));
        const sortie = sortieAttaque(r.attack, { who: sort.nom, what: titre });
        if (!degatsProposes(r.attack)) return sortie;
        const lancer = lancerSortSimple(sort, { critique: r.attack.isCritical });
        return {
          ...sortie,
          suite: { libelle: textes.lancerDegats(sort.formuleDegats), lancer: async () => (await lancer.lancer?.(null, { avantage: "normal" })) ?? null, preReglage: lancer },
        };
      },
    };
  }

  /**
   * V4-166 — l'attaque de sort ciblée, d'un seul tenant : `targeted-roll` en `spell_attack` dépense l'emplacement,
   * tire l'attaque et applique les dégâts d'un coup (comme la ligne de l'initiative, `ActionsParticipant`). L'écran
   * de bataille n'a plus de ligne d'initiative pour le PJ : sans ce chemin, la joueuse ne pouvait plus viser une
   * créature avec Trait de feu. Les deux boutons du sort (« Attaquer », « Dégâts ») ouvrent ce même jet en combat :
   * l'emplacement ne part qu'une fois. Hors combat, le simple jet d'avant.
   */
  function attaqueDeSortCiblee(sort: SortFiche, advantage: AdvantageState) {
    const reste = {
      titre: t("titreAttaque", { nom: sort.nom }),
      titreDegats: t("titreDegats", { nom: sort.nom }),
      kind: "spell_attack" as const,
      action: { kind: "spell" as const, spellKey: sort.spellKey, slotLevel: sort.niveauLance },
      formule: null,
      touche: true,
      modifier: sort.modificateurAttaque,
      avantageInitial: advantage,
      pastilles: [...(ensorceleur ? ensorceleur.pour("spell_attack") : []), ...pastillesDeConversion(sort)],
      ...(sort.ciblesMax ? { ciblesMax: sort.ciblesMax } : {}),
    };
    return {
      mj: (combat: CombatEnCours, campagne: string) => ciblee(combat, campagne, sort.nom, reste),
      joueuse: (combat: CombatEnCoursJoueur, campagne: string) => cibleeJoueur(combat, campagne, sort.nom, reste),
    };
  }

  function attaquerSort(sort: SortFiche, advantage: AdvantageState) {
    // Hors combat, le simple jet n'en dépense aucun ; sa suite « Lancer les dégâts » lance le sort une seule fois.
    const cible = attaqueDeSortCiblee(sort, advantage);
    void ouvrir(() => attaqueSortSimple(sort, advantage), cible.mj, cible.joueuse);
  }

  function lancerSort(sort: SortFiche) {
    // V4-166 : en combat, les dégâts d'un sort d'attaque se jouent avec son attaque, ciblée (voir `attaqueDeSortCiblee`).
    if (sort.genre === "spell_attack") {
      const cible = attaqueDeSortCiblee(sort, "normal");
      void ouvrir(() => lancerSortSimple(sort, { critique: false }), cible.mj, cible.joueuse);
      return;
    }
    const genre = genreCiblableDuLancer(sort.genre);
    // Le lancer ciblé de la fiche : un sort à sauvegarde ou un soin (l'attaque de sort ciblée se joue depuis l'initiative).
    const pastilles = [...(genre !== null && ensorceleur ? ensorceleur.pour(genre) : []), ...pastillesDeConversion(sort)];
    const metamagie = pastilles.length > 0 ? { pastilles } : {};
    void ouvrir(
      () => lancerSortSimple(sort, { critique: false }),
      genre === null
        ? null
        : (combat, campagne) =>
            ciblee(combat, campagne, sort.nom, {
              titre: sort.formuleDegats ? t("titreDegats", { nom: sort.nom }) : t("titreLancer", { nom: sort.nom }),
              titreDegats: t("titreDegats", { nom: sort.nom }),
              kind: genre,
              action: { kind: "spell", spellKey: sort.spellKey, slotLevel: sort.niveauLance },
              formule: sort.formuleDegats,
              touche: false,
              ...metamagie,
              ...(sort.zone ? { zone: sort.zone } : {}),
              ...(sort.ciblesMax ? { ciblesMax: sort.ciblesMax } : {}),
              ...(sort.geste === "dissiper" ? { testDIncantation: true } : {}),
              ...(sort.geste === "deceler" ? { soiSeul: true } : {}),
              ...(sort.delaiMinutes !== undefined ? { delaiMinutes: sort.delaiMinutes } : {}),
              ...(suiteDuSort ? { suiteDuSort: (c: Parameters<NonNullable<ParametresJetCible["suiteDuSort"]>>[0]) => suiteDuSort(sort, c) } : {}),
            }),
      // V3.1-200 (ADR 0099) : la joueuse cible aussi un sort à sauvegarde ; sa demande s'écrit par un changement signé.
      genre !== null
        ? (combat, campagne) =>
            cibleeJoueur(combat, campagne, sort.nom, {
              titre: sort.formuleDegats ? t("titreDegats", { nom: sort.nom }) : t("titreLancer", { nom: sort.nom }),
              titreDegats: t("titreDegats", { nom: sort.nom }),
              kind: genre,
              action: { kind: "spell", spellKey: sort.spellKey, slotLevel: sort.niveauLance },
              formule: sort.formuleDegats,
              touche: false,
              ...metamagie,
              ...(sort.zone ? { zone: sort.zone } : {}),
              ...(sort.ciblesMax ? { ciblesMax: sort.ciblesMax } : {}),
              ...(sort.geste === "dissiper" ? { testDIncantation: true } : {}),
              ...(sort.geste === "deceler" ? { soiSeul: true } : {}),
              ...(sort.delaiMinutes !== undefined ? { delaiMinutes: sort.delaiMinutes } : {}),
              ...(suiteDuSort ? { suiteDuSort: (c: Parameters<NonNullable<ParametresJetCible["suiteDuSort"]>>[0]) => suiteDuSort(sort, c) } : {}),
            })
        : null
    );
  }

  return { attaquerArme, degatsArme, attaquerSort, lancerSort };
}
