import "server-only";
import { combineAdvantage } from "@/src/core/rules/action";
import { modDeLutte } from "@/src/core/rules/moine";
import { definitionsDEtatsDeLaCampagne } from "@/src/server/services/definitionsDEtats";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { ABILITY_LABELS, SKILL_ABILITIES, type Ability, type Skill } from "@/src/core/rules/abilities";
import { issuesAvecEsquive } from "@/src/core/rules/actionsCommunes";
import { mainsOccupees } from "@/src/core/rules/composantes";
import { cleDEtat, interditParEtats, profilDEtats, sauvegardeSelonEtats, testSelonEtats } from "@/src/core/rules/etats";
import { CONTACT_METRES, distance, feetToPlanMetres, type Point } from "@/src/core/rules/geometry";
import {
  cibleDeLutte,
  coutPourSeRelever,
  ddDeLutte,
  empoignadePossible,
  lireGesteDeLutte,
  ddDeLaFiche,
  meilleurJet,
  tailleDe,
  type GesteDeLutte,
} from "@/src/core/rules/lutte";
import { modificateurJetPnj, resoudreJetPnj } from "@/src/core/rules/npcRolls";
import { MARQUE_ENTRAVE_PAR_PRISE, ddDEvasion, evasionAuDesavantage, issueEnForceAffaiblie } from "@/src/core/rules/declencheursDeMonstre";
import type { SceneState } from "@/src/core/rules/scene";
import { depenserGeste, suiteDuTour } from "@/src/core/rules/tourSolo";
import { spendMovement, type TurnBudget } from "@/src/core/rules/turnBudget";
import { zStatblockBlockData, type StatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { LUTTE_FR } from "@/src/i18n/fr";
import { deleteFeatureEffect, listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";
import { effectFromRow } from "@/src/core/rules/durableEffects";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { getCombatById, updateCombatParticipant, type CombatParticipantRow } from "@/src/server/repos/combats";
import { getSceneState } from "@/src/server/repos/sceneStates";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { patchCombatParticipant } from "@/src/server/services/combats";
import { empoignadesTenues, poserEtatAvecSource } from "@/src/server/services/etatsPosesAvecSource";
import { propagationAuContact } from "@/src/server/services/afflictionsEnBase";
import { MOTEUR_DES_AFFLICTIONS } from "@/src/server/services/afflictions";
import { deplacerDeForce, metresFr } from "@/src/server/services/deplacementForceSolo";
import { serverRng } from "@/src/server/services/rng";
import { objetsTenus } from "@/src/server/services/soloSpells";
import { etatsDeLaLigne, lireTourDuPj, nomDeLInterdit, type Interdit } from "@/src/server/services/turnBudgetWrite";

type TypedClient = SupabaseClient<Database>;
type TourLu = NonNullable<Awaited<ReturnType<typeof lireTourDuPj>>>;

/**
 * V4-68 — la lutte du personnage solo en combat : « je l'empoigne », « je le
 * pousse », « je le fais tomber », « je me dégage », « je me relève », « je le
 * lâche ». Lexique fermé, aucun modèle (ADR 0145) ; le moteur arbitre, les dés
 * viennent du serveur (règle 8), l'IA raconte ce que le journal dit.
 *
 * Coût (docs/QUOTAS.md) : seulement quand la phrase ressemble à un geste de
 * lutte, en combat. Le combat et ses lignes ; la fiche de la cible ; les
 * effets des lignes empoignées s'il y en a ; une écriture du compte du tour,
 * une de la ligne touchée (et de l'effet qui tient l'empoignade).
 */

const etatsDe = (row: CombatParticipantRow): string[] => (Array.isArray(row.conditions) ? row.conditions.filter((c): c is string => typeof c === "string") : []);
const porte = (row: CombatParticipantRow, cle: string) => etatsDe(row).some((c) => cleDEtat(c) === cle);
const pos = (l: CombatParticipantRow): Point | null => (l.pos_x !== null && l.pos_y !== null ? { x: Number(l.pos_x), y: Number(l.pos_y) } : null);

/** Au contact l'un de l'autre ? Sur le plan, la distance ; sinon la zone de l'autre vis-à-vis du personnage. */
function auContact(pj: CombatParticipantRow, autre: CombatParticipantRow, scene: SceneState | null): boolean {
  const a = pos(pj);
  const b = pos(autre);
  if (a && b) return distance(a, b) <= CONTACT_METRES + 1e-6;
  return scene?.present.some((p) => p.entityId === autre.entity_id && p.zone === "engaged") ?? false;
}

/** Ce que la phrase demande, une fois le combat lu : le geste, et pour empoigner ou pousser, la ligne visée. */
interface LutteLue {
  geste: GesteDeLutte;
  lu: TourLu;
  /** Empoigner, pousser : la ligne visée ; `null` : personne à son contact. */
  cible: CombatParticipantRow | null;
}

async function lireLaLutte(supabase: TypedClient, p: { campaignId: string; entityId: string; text: string; scene: SceneState | null }): Promise<LutteLue | null> {
  const lue = lireGesteDeLutte(p.text, LUTTE_FR);
  if (!lue) return null;
  const lu = await lireTourDuPj(supabase, p);
  if (!lu) return null;
  const pj = lu.ligne;
  if (lue.geste === "escape") return porte(pj, "grappled") ? { geste: lue.geste, lu, cible: null } : null;
  if (lue.geste === "stand") return porte(pj, "prone") ? { geste: lue.geste, lu, cible: null } : null;
  if (lue.geste === "release") {
    const prises = await empoignadesTenues(supabase, { campaignId: p.campaignId, lignes: lu.lignes });
    return prises.some((x) => x.sourceId === pj.id) ? { geste: lue.geste, lu, cible: null } : null;
  }
  const ennemis = lu.lignes.filter((l) => l.is_ally !== pj.is_ally && (l.hp_current ?? 0) > 0);
  const noms = ennemis.map((l) => l.label);
  // Un objet nommé (« je pousse la porte », « je saisis mon épée ») : pas une lutte, la phrase suit son chemin.
  if (cibleDeLutte(lue.reste, noms, 0) === null) return null;
  const auContactIdx = ennemis.findIndex((e) => auContact(pj, e, p.scene));
  const i = cibleDeLutte(lue.reste, noms, auContactIdx === -1 ? null : auContactIdx);
  return { geste: lue.geste, lu, cible: i === null ? null : ennemis[i]! };
}

/**
 * Pour la route du tour : la phrase est-elle un geste de lutte du personnage,
 * en combat ? Alors rien à classer, aucun jet du joueur ; la boucle du tour le joue.
 */
export async function lutteEnCombat(supabase: TypedClient, p: { campaignId: string; entityId: string; text: string }): Promise<boolean> {
  if (!lireGesteDeLutte(p.text, LUTTE_FR)) return false;
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene?.activeCombatId) return false;
  return (await lireLaLutte(supabase, { ...p, scene })) !== null;
}

export interface LutteJouee {
  /** Le compte du tour après le geste (la même forme que `depenserGesteSolo`). */
  geste: { budget: TurnBudget; over: boolean; neuf: boolean; lu: TourLu } & Interdit;
  /** Ce que le récit reçoit : le geste joué et son issue, ou pourquoi il ne se fait pas. */
  fait: string;
  /** Sans plan, la zone que la poussée donne à la cible (vis-à-vis du personnage). */
  zone?: { entityId: string; zone: "engaged" | "near" | "far" };
}

async function ficheDe(supabase: TypedClient, ligne: CombatParticipantRow): Promise<StatblockBlockData | null> {
  if (!ligne.entity_id) return null;
  const [bloc] = await listBlocksByTypeForEntities(supabase, [ligne.entity_id], "statblock");
  const lu = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
  return lu?.success ? lu.data : null;
}

/**
 * Jouer le geste de lutte de la phrase sur le tour de combat du personnage.
 * `null` : pas un geste de lutte (ou rien à quoi il s'applique) : la phrase
 * suit son chemin habituel.
 */
export async function jouerLutteSolo(
  supabase: TypedClient,
  params: { campaignId: string; entityId: string; callerId: string; text: string; scene: SceneState | null; ctx: CharacterActionContext }
): Promise<LutteJouee | null> {
  const lue = await lireLaLutte(supabase, params);
  if (!lue) return null;
  const { lu } = lue;
  const pj = lu.ligne;
  const qui = pj.label;
  const neuf = !suiteDuTour(lu.budget, lu.stamp);
  const sansCout = (fait: string): LutteJouee => ({ geste: { budget: lu.budget, over: false, neuf, lu }, fait });
  const { ctx } = params;
  // V4-124 : les états du ruleset de la partie (leur fiche).
  const definitions = await definitionsDEtatsDeLaCampagne(supabase, params.campaignId);
  const profilPj = etatsDeLaLigne(pj, undefined, definitions);
  /** Payer le geste ; un état qui l'interdit : rien ne se paie, le journal le dit (`turnLoop`). */
  const payer = async (kind: "attack" | "action"): Promise<{ budget: TurnBudget; over: boolean; interdit?: string }> => {
    const interdit = interditParEtats(profilPj, kind, lu.budget);
    if (interdit) return { budget: lu.budget, over: true, interdit: nomDeLInterdit(interdit, definitions) };
    const r = depenserGeste(lu.budget, { kind }, ctx.sheet.attacksPerAction);
    await updateCombatParticipant(supabase, pj.id, { turnUsage: { ...lu.usage, budget: r.budget } as unknown as Json });
    return r;
  };
  const retirerEtat = async (ligne: CombatParticipantRow, cle: string, note: string) => {
    await patchCombatParticipant(supabase, { participantId: ligne.id, patch: { conditions: etatsDe(ligne).filter((c) => cleDEtat(c) !== cle) }, actorUserId: params.callerId, note });
  };

  switch (lue.geste) {
    case "stand": {
      const vitesse = feetToPlanMetres(ctx.sheet.speed.value);
      const immobile = interditParEtats(profilPj, "movement", lu.budget);
      if (immobile) return sansCout(`${qui} ne peut pas se relever : sa Vitesse est de 0 (${nomDeLInterdit(immobile, definitions)}).`);
      // V4-195 (Fou rire) : un effet qui interdit de se relever par ses propres moyens. Une lecture, seulement pour ce geste.
      const retenu = (await listFeatureEffectsForBearers(supabase, { campaignId: params.campaignId, entityIds: [params.entityId], participantIds: [] }))
        .filter((r) => r.entity_id === params.entityId)
        .flatMap((r) => effectFromRow(r, params.entityId) ?? [])
        .find((e) => e.restrictions?.includes("no_stand_up"));
      if (retenu) return sansCout(`${qui} ne peut pas se relever par ses propres moyens (${retenu.label}).`);
      const cout = coutPourSeRelever(vitesse);
      const reste = vitesse + (lu.budget.extraMovement ?? 0) - (lu.budget.moved ?? 0);
      if (reste + 1e-6 < cout) return sansCout(`${qui} n'a plus assez de mouvement pour se relever ce tour-ci (il faut la moitié de sa Vitesse).`);
      const r = spendMovement(lu.budget, cout, vitesse);
      await updateCombatParticipant(supabase, pj.id, { turnUsage: { ...lu.usage, budget: r.budget } as unknown as Json });
      await retirerEtat(pj, "prone", "Se relève");
      return { geste: { budget: r.budget, over: false, neuf, lu: { ...lu, budget: r.budget } }, fait: `${qui} se relève (la moitié de son déplacement).` };
    }
    case "release": {
      const prises = (await empoignadesTenues(supabase, { campaignId: params.campaignId, lignes: lu.lignes })).filter((x) => x.sourceId === pj.id);
      const noms: string[] = [];
      for (const x of prises) {
        const cible = lu.lignes.find((l) => l.id === x.cibleId);
        if (cible) {
          await retirerEtat(cible, "grappled", `Relâché par ${qui}`);
          noms.push(cible.label);
        }
        await deleteFeatureEffect(supabase, x.effetId);
      }
      return sansCout(`${qui} lâche prise : ${noms.join(", ")} n'est plus empoigné.`);
    }
    case "escape": {
      const prises = await empoignadesTenues(supabase, { campaignId: params.campaignId, lignes: lu.lignes });
      const tenue = prises.find((x) => x.cibleId === pj.id);
      const agrippeur = tenue ? lu.lignes.find((l) => l.id === tenue.sourceId) : undefined;
      // Sans source connue (une attaque qui empoigne, un état posé sans « par qui ») : le plus fort des ennemis à son contact.
      let dd = 10;
      let desavantage = false;
      if (agrippeur) {
        const fiche = await ficheDe(supabase, agrippeur);
        // V4-142 : le DD d'évasion que sa fiche écrit (« escape DC 19 »), sinon celui de la lutte.
        if (fiche) dd = ddDEvasion(fiche.actions) ?? ddDeLaFiche(fiche);
        // V4-196 : une prise qui se défait au désavantage (l'Engluage de la mimique).
        if (fiche) desavantage = evasionAuDesavantage([...fiche.traits, ...fiche.actions]);
      } else {
        for (const e of lu.lignes.filter((l) => l.is_ally !== pj.is_ally && (l.hp_current ?? 0) > 0 && auContact(pj, l, params.scene))) {
          const fiche = await ficheDe(supabase, e);
          if (fiche) dd = Math.max(dd, ddDEvasion(fiche.actions) ?? ddDeLaFiche(fiche));
        }
      }
      // V4-197 (Révélation incarnée : Déplacement sinueux) : il glisse hors de la prise pour 1,50 m de déplacement, sans jet.
      if (ctx.sheet.evasionParLeDeplacement) {
        if (etatsDe(pj).includes(MARQUE_ENTRAVE_PAR_PRISE)) {
          await patchCombatParticipant(supabase, { participantId: pj.id, patch: { conditions: etatsDe(pj).filter((c) => !["grappled", "restrained", MARQUE_ENTRAVE_PAR_PRISE].includes(cleDEtat(c))) }, actorUserId: params.callerId, note: "S'est glissé hors de la prise" });
        } else await retirerEtat(pj, "grappled", "S'est glissé hors de la prise");
        if (tenue) await deleteFeatureEffect(supabase, tenue.effetId);
        return sansCout(`${qui} se glisse hors de la prise${agrippeur ? ` de ${agrippeur.label}` : ""} pour 1,50 m de déplacement, sans jet.`);
      }
      const paye = await payer("action");
      if (paye.interdit) return { geste: { budget: paye.budget, over: true, neuf, lu, interdit: paye.interdit }, fait: `${qui} ne peut pas tenter de se dégager.` };
      const skills: Skill[] = ["athletics", "acrobatics"];
      const choix = meilleurJet(skills.map((s) => ({ cle: s, bonus: ctx.sheet.skills[s].mod, issue: desavantage ? combineAdvantage("disadvantage", testSelonEtats(profilPj, { ability: SKILL_ABILITIES[s] }).avantage) : testSelonEtats(profilPj, { ability: SKILL_ABILITIES[s] }).avantage })));
      const jet = resoudreJetPnj(choix.bonus, dd, serverRng, choix.issue);
      const nomJet = choix.cle === "athletics" ? "Athlétisme" : "Acrobaties";
      const lu2 = { ...lu, budget: paye.budget };
      const de = jet.automatique ? "raté d'office" : `${jet.total} (dé : ${jet.naturel}) contre DD ${dd}`;
      if (!jet.reussi) return { geste: { budget: paye.budget, over: paye.over, neuf, lu: lu2 }, fait: `${qui} tente de se dégager (${nomJet} : ${de}) — raté : toujours empoigné.` };
      // V4-142 : l'entrave que tenait la prise (Morsure du ver pourpre) tombe avec elle.
      if (etatsDe(pj).includes(MARQUE_ENTRAVE_PAR_PRISE)) {
        const restent = etatsDe(pj).filter((c) => !["grappled", "restrained", MARQUE_ENTRAVE_PAR_PRISE].includes(cleDEtat(c)));
        await patchCombatParticipant(supabase, { participantId: pj.id, patch: { conditions: restent }, actorUserId: params.callerId, note: "S'est dégagé (l'entrave de la prise tombe)" });
      } else await retirerEtat(pj, "grappled", "S'est dégagé");
      if (tenue) await deleteFeatureEffect(supabase, tenue.effetId);
      return { geste: { budget: paye.budget, over: paye.over, neuf, lu: lu2 }, fait: `${qui} se dégage (${nomJet} : ${de}) — réussi${agrippeur ? ` : ${agrippeur.label} ne le tient plus` : ""}, sa Vitesse lui revient.` };
    }
    default:
      return jouerEmpoignadeOuPoussee(supabase, { ...params, geste: lue.geste, lu, cible: lue.cible, neuf, payer });
  }
}

async function jouerEmpoignadeOuPoussee(
  supabase: TypedClient,
  p: {
    campaignId: string;
    callerId: string;
    scene: SceneState | null;
    ctx: CharacterActionContext;
    geste: "grapple" | "shove_prone" | "shove_away";
    lu: TourLu;
    cible: CombatParticipantRow | null;
    neuf: boolean;
    payer: (kind: "attack" | "action") => Promise<{ budget: TurnBudget; over: boolean; interdit?: string }>;
  }
): Promise<LutteJouee> {
  const { lu, ctx } = p;
  const pj = lu.ligne;
  const qui = pj.label;
  const verbe = p.geste === "grapple" ? "empoigner" : p.geste === "shove_prone" ? "jeter à terre" : "repousser";
  const sansCout = (fait: string): LutteJouee => ({ geste: { budget: lu.budget, over: false, neuf: p.neuf, lu }, fait });
  if (!p.cible) return sansCout(`${qui} veut ${verbe} quelqu'un, mais aucun ennemi n'est à son contact.`);
  const cible = p.cible;
  if (!auContact(pj, cible, p.scene)) return sansCout(`${qui} veut ${verbe} ${cible.label}, mais ${cible.label} n'est pas à son contact.`);
  if (p.geste === "grapple" && porte(cible, "grappled")) {
    const prises = await empoignadesTenues(supabase, { campaignId: p.campaignId, lignes: [cible] });
    if (prises.some((x) => x.sourceId === pj.id)) return sansCout(`${qui} tient déjà ${cible.label}.`);
  }
  if (p.geste === "shove_prone" && porte(cible, "prone")) return sansCout(`${cible.label} est déjà à terre.`);
  const fiche = await ficheDe(supabase, cible);
  const possible = empoignadePossible({
    tailleSoi: ctx.sheet.size.value,
    tailleCible: tailleDe(fiche?.size),
    mainLibre: mainsOccupees(objetsTenus(ctx)) < 2,
    geste: p.geste === "grapple" ? "grapple" : "shove",
  });
  if (!possible.ok) {
    return sansCout(
      possible.raison === "main"
        ? `${qui} n'a aucune main libre pour empoigner ${cible.label}.`
        : `${cible.label} est bien trop grand pour que ${qui} puisse l'${p.geste === "grapple" ? "empoigner" : "ébranler"}.`
    );
  }
  // Le geste remplace une attaque de l'action Attaquer (Frappe à mains nues, règles 2024).
  const paye = await p.payer("attack");
  if (paye.interdit) return { geste: { budget: paye.budget, over: true, neuf: p.neuf, lu, interdit: paye.interdit }, fait: `${qui} ne peut pas ${verbe} ${cible.label}.` };
  const lu2 = { ...lu, budget: paye.budget };
  const fini = (fait: string, zone?: LutteJouee["zone"]): LutteJouee => ({ geste: { budget: paye.budget, over: paye.over, neuf: p.neuf, lu: lu2 }, fait, ...(zone ? { zone } : {}) });

  const dd = ddDeLutte({ forMod: modDeLutte(ctx.sheet), maitrise: ctx.sheet.proficiencyBonus });
  const etatsCible = etatsDe(cible);
  const profilCible = profilDEtats({ conditions: etatsCible.map((key) => ({ key: cleDEtat(key), sourceId: null })), definitions: await definitionsDEtatsDeLaCampagne(supabase, p.campaignId) });
  const issues = issuesAvecEsquive({ str: sauvegardeSelonEtats(profilCible, "str") ?? undefined, dex: sauvegardeSelonEtats(profilCible, "dex") ?? undefined }, etatsCible);
  const bonus = (a: Ability) => (fiche ? modificateurJetPnj(fiche, { kind: "save", key: a, label: a }) : 0);
  // V4-184 : affaiblie par un souffle, sa sauvegarde de Force avec le désavantage.
  const choix = meilleurJet((["str", "dex"] as const).map((a) => ({ cle: a, bonus: bonus(a), issue: issueEnForceAffaiblie(issues[a] ?? null, a, etatsCible) })));
  const jet = resoudreJetPnj(choix.bonus, dd, serverRng, choix.issue, etatsCible);
  const de = jet.automatique ? "ratée d'office" : `${jet.total} contre DD ${dd}`;
  const tente = `${qui} tente ${verbe === "empoigner" ? "d'" : "de "}${verbe} ${cible.label} : sauvegarde de ${ABILITY_LABELS[choix.cle]} (${de})`;
  if (jet.reussi) return fini(`${tente} — réussie, ${cible.label} ne se laisse pas faire.`);

  if (p.geste === "grapple") {
    await patchCombatParticipant(supabase, { participantId: cible.id, patch: { conditions: [...etatsCible, "grappled"] }, actorUserId: p.callerId, note: `Empoigné par ${qui}` });
    const combat = await getCombatById(supabase, lu.combatId);
    await poserEtatAvecSource(supabase, { campaignId: p.campaignId, ligneId: cible.id, etat: "grappled", source: { id: pj.id, label: qui }, round: combat?.round ?? null });
    // V4-94 : l'empoignade met les peaux en contact : la Pourriture oculaire passe, dans un sens ou dans l'autre (choix noté au ticket).
    const contagion = await propagationAuContact(supabase, { campaignId: p.campaignId, callerId: p.callerId, a: pj, b: cible, moteur: MOTEUR_DES_AFFLICTIONS }).catch((err: unknown) => {
      console.error("Contagion au contact impossible", cible.id, err);
      return [] as string[];
    });
    return fini([`${tente} — ratée : ${cible.label} est empoigné par ${qui} (Vitesse 0, désavantage pour attaquer quelqu'un d'autre que ${qui}).`, ...contagion].join(" "));
  }
  if (p.geste === "shove_prone") {
    await patchCombatParticipant(supabase, { participantId: cible.id, patch: { conditions: [...etatsCible, "prone"] }, actorUserId: p.callerId, note: `Jeté à terre par ${qui}` });
    return fini(`${tente} — ratée : ${cible.label} tombe à terre (avantage au contact contre lui, se relever lui coûte la moitié de sa Vitesse).`);
  }
  // Repoussé de 1,5 m : sur le plan par les places, sinon par les zones (brique C11, sans attaque d'opportunité).
  const force = await deplacerDeForce(supabase, { scene: p.scene, lignes: lu.lignes, sourceId: pj.id, cible, metres: 1.5, sens: "eloigner" });
  if (force.zone) return fini(`${tente} — ratée : ${cible.label} est repoussé de 1,5 m, hors de son contact.`, force.zone);
  return fini(`${tente} — ratée : ${force.metres > 0 ? `${cible.label} est repoussé de ${metresFr(force.metres)}` : `${cible.label} bute contre un obstacle et ne recule pas`}.`);
}
