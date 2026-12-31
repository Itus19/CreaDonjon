import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ageFromCharacter } from "@/src/core/genealogy/lifeDates";
import { npcNomme } from "@/src/core/ai/npcAddressed";
import type { CalendarConfig } from "@/src/core/calendar/types";
import type { DeedKind } from "@/src/core/reputation/natures";
import { comprisIci } from "@/src/core/rules/langues";
import { LANGUES_FR } from "@/src/i18n/languesFr";
import { HOTES_MAX, sansCoutumes, type CoutumesDuPersonnage } from "@/src/core/rules/coutumesEtat";
import { sceneCalendarDate, type SceneState } from "@/src/core/rules/scene";
import { amitieDansLaScene, regimeDeLaVie, villeDeLaScene } from "@/src/core/rules/sceneLife";
import { esquissesIci, presentsIci } from "@/src/core/rules/scenePresence";
import { changerDeTenue, GESTES_DE_TENUE, gesteDeTenue, tenueDuPersonnage, type GesteDeTenue, type TenueDuPersonnage } from "@/src/core/rules/tenue";
import { abandonDansLaPhrase } from "@/src/core/rules/soloQuests";
import type { SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { rangDeCran } from "@/src/core/worldgen/coutumes";
import { coutumesMarquantes, coutumesVivantes, delitDuManquement, excuseLesGensDAilleurs, FACETTE_DE_LA_VILLE, FACETTE_DES_FETES, facetteDeLaPratique, fetesDuJour, manquementsDeLaTenue, manquementsDesActes, prochainesFetes, releverLesManquements, retenirLaVille, vueDeLaVille, type Manquement } from "@/src/core/worldgen/coutumesEnVille";
import { cultureDuPeuple } from "@/src/core/worldgen/culture/peuple";
import { tenueDeLaVille } from "@/src/core/worldgen/culture/tenue";
import { demandeLesUsages } from "@/src/core/worldgen/demandeEnMariage";
import { estAdulteDIntimite, maturiteParDefaut } from "@/src/core/worldgen/intimeEnVille";
import { jugementDeLaPratique } from "@/src/core/worldgen/jugementDesCoutumes";
import { loiDeLaVille } from "@/src/core/worldgen/loi";
import { valeurDe } from "@/src/core/worldgen/valeurs";
import { nomDeLaFete } from "@/src/i18n/cultureFr";
import { AGE_INCONNU_FR, CHANGE_FR, DEJA_FR, PHRASE_DU_GESTE, PHRASES_DE_COUTUME, phraseDeLaCoutume, phraseDeLaFeteDuJour, phraseDeLaTenueDIci, phraseDesFetesAVenir, phraseDeSaTenue, phraseDuManquement, RITE_FR, scandaleDeCoutume, type LigneDeCoutume } from "@/src/i18n/coutumesFr";
import { parseTableSettings } from "@/src/core/campaigns/tableSettings";
import { getCampaignTableSettingsRaw } from "@/src/server/repos/campaigns";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { listAttitudesTowardTarget } from "@/src/server/repos/psyche";
import { getSceneState } from "@/src/server/repos/sceneStates";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { revealFacets } from "@/src/server/services/facetDiscoveries";
import { ecrireHautsFaits } from "@/src/server/services/hautsFaits";
import { modifierLeSac, rangerUneLigne, readInventorySnapshot } from "@/src/server/services/inventoryActions";
import { prisDansLOmbre } from "@/src/server/services/justice";
import type { QuiJoue } from "@/src/server/services/maisonDuPersonnage";
import { addAttitudeEvent } from "@/src/server/services/psyche";
import { dire } from "@/src/server/services/recueilDesFaits";
import { personnageDuJoueur } from "@/src/server/services/soloFin";
import { getCalendar } from "@/src/server/services/worlds";
import type { Database } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;
type Suite = { scene: SceneState; faits: string[] };

/**
 * V4-271 (`specs/societes.md` §1.12) — les coutumes en partie, côté serveur. Les
 * règles vivent dans `worldgen/coutumesEnVille.ts`, l'état dans la scène
 * (`coutumes`) : « Annuler ce tour » le remet. Rien ne se passe hors du réglage
 * `coutumes` vivant.
 */
const note = (texte: string): string => dire({ sorte: "note", texte });
const poser = (scene: SceneState, pc: string, c: CoutumesDuPersonnage): SceneState => ({ ...scene, coutumes: { ...(scene.coutumes ?? {}), [pc]: c } });

function villeDesCoutumes(scene: SceneState): { cityId: string; ville: SettlementBlockData } | null {
  const cityId = villeDeLaScene(scene);
  return cityId && scene.life && coutumesVivantes(scene.life.settlement) ? { cityId, ville: scene.life.settlement } : null;
}

/** Des marques sur la peau, si la fiche en parle ; sous les habits, seules se voient celles du visage, du cou et des mains. */
function marquesVisibles(fiche: CharacterActionContext["characterData"], tenue: TenueDuPersonnage): boolean {
  const texte = JSON.stringify(fiche ?? {});
  const marques = [...texte.matchAll(/.{0,60}(?:tatou|scarific|peintures? corporelle).{0,60}/gi)].map((m) => m[0]);
  return marques.length > 0 && (tenue.corps !== "covered" || marques.some((m) => /visage|front|joue|cou\b|nuque|mains?\b|cr[aâ]ne/i.test(m)));
}

const NUISENT: ReadonlySet<DeedKind> = new Set(["meurtre", "agression", "vol", "escroquerie", "menace", "trahison", "humiliation"]);
/** Ce qu'un cran coûte à l'amitié de qui reçoit, ou lui rapporte (sur 100). */
const AMITIE_DE_L_HOTE = 15;
const RANCUNE_DE_L_HOTE = -40;

export interface TourDeCoutume extends QuiJoue {
  scene: SceneState;
  texte: string;
  fiche: Pick<CharacterActionContext, "inventoryData" | "ruleNameByKey" | "characterData">;
  /** La clé du sort lancé ce tour, s'il y en a un et qu'il a pris. */
  sort: string | null;
  /** Un achat ou une vente conclus ce tour. */
  echange: { groupe: string | null; article: string } | null;
  /** Les personnes à qui il a nui ce tour. */
  victimes: readonly { id: string | null; kind: DeedKind }[];
  /** Une ville vient d'apprendre qu'il ne rend pas ce qu'il doit. */
  defaut: boolean;
}

/**
 * Ce que les coutumes font de ce tour : il change de tenue, on relève au plus un
 * manquement, il demande les usages, il accepte ou décline l'hospitalité.
 *
 * Coût (docs/QUOTAS.md) : rien hors d'une ville aux coutumes vivantes. Sinon le
 * calendrier une fois par jour de jeu ; la fiche quand il se dévêt,
 * une révision du sac quand il change de tenue ; le réglage des contenus matures
 * quand il y a quelque chose à dire ; un haut fait pour un scandale.
 */
export async function vivreLesCoutumes(supabase: TypedClient, p: TourDeCoutume): Promise<Suite> {
  const pc = p.pcEntityId;
  let { scene } = p;
  const faits: string[] = [];
  const ici = villeDesCoutumes(scene);
  if (scene.activeCombatId || (!ici && !scene.coutumes?.[pc])) return { scene, faits };

  let mature: boolean | null = null;
  const matures = async () => (mature ??= parseTableSettings(await getCampaignTableSettingsRaw(supabase, p.campaignId)).recit.scenes_intimes);
  let calendrier: CalendarConfig | null = null;
  const lireLeCalendrier = async () => (calendrier ??= await getCalendar(supabase, p.worldId));

  // Ce qu'il porte, après le geste de ce tour.
  const noms = p.fiche.ruleNameByKey;
  let items = p.fiche.inventoryData?.items ?? [];
  const geste = gesteDeTenue(p.texte);
  if (geste) {
    const change = await changer(supabase, p, geste, items, ici?.ville ?? null, lireLeCalendrier);
    items = change.items;
    faits.push(note(change.fait));
  }
  if (!ici) return { scene, faits };

  const { cityId, ville } = ici;
  const jour = scene.time.day;
  const heure = jour * 24 + scene.time.hour;
  const loi = loiDeLaVille(ville, scene.life ? regimeDeLaVie(scene.life) : null);
  let c = scene.coutumes?.[pc] ?? sansCoutumes();
  if (c.rite && (c.rite.cityId !== cityId || c.rite.jour !== jour)) c = sansRite(c);
  let vue = vueDeLaVille(c, cityId);

  // La fête du jour se dit une fois ; à l'arrivée, on voit d'abord comment les gens s'habillent.
  const duJour: string[] = [];
  if (vue.fetes?.jour !== jour) {
    const fetes = fetesDuJour(ville, await lireLeCalendrier(), sceneCalendarDate(jour, await lireLeCalendrier())).slice(0, 6);
    duJour.push(...fetes.map((f) => note(phraseDeLaFeteDuJour(f))));
    vue = { ...vue, fetes: { jour, noms: fetes.map(nomDeLaFete), gestes: [...new Set(fetes.flatMap((f) => f.gestes))] } };
  }
  const fetes = [{ gestes: vue.fetes?.gestes ?? [] }];
  if (!vue.vue) faits.push(note(phraseDeLaTenueDIci(tenueDeLaVille(ville, { fete: (vue.fetes?.noms.length ?? 0) > 0 }), await matures())));
  faits.push(...duJour);
  vue = { ...vue, vue: true };

  // Le rite d'hospitalité : sa réponse, sa demande, ou l'offre de qui reçoit.
  const rite = await leRite(supabase, p, { scene, cityId, ville, c, resident: habiteIci(scene, pc, cityId), dejaOffert: vue.riteDit === true });
  c = rite.c;
  if (rite.offert) vue = { ...vue, riteDit: true };
  faits.push(...rite.faits.map(note));

  // À qui l'a reçu, il vient de nuire.
  const trahis = c.hotes.filter((h) => p.victimes.some((v) => v.id === h.entityId && NUISENT.has(v.kind)));
  if (trahis.length > 0) {
    c = { ...c, hotes: c.hotes.filter((h) => !trahis.includes(h)) };
    for (const h of trahis) {
      faits.push(note(RITE_FR.rompu(h.nom)));
      await ressentir(supabase, p, h.entityId, RANCUNE_DE_L_HOTE, "A nui à qui l'avait reçu.");
    }
  }

  // Ce que les gens relèvent : au plus une chose par tour, la plus grave.
  const presents = presentsIci(scene).filter((x) => x.entityId !== pc).map((x) => x.entityId);
  const esquisses = esquissesIci(scene).length;
  const tenue = tenueDuPersonnage(items, noms);
  const actes = manquementsDesActes({ texte: rite.refuse ? `${p.texte} Je refuse le repas.` : p.texte, sort: p.sort, echange: p.echange, fetes, serment: p.defaut || abandonDansLaPhrase(p.texte), hote: trahis.length > 0 }, ville, loi);
  const releve = releverLesManquements(vue, {
    tenue: manquementsDeLaTenue({ ...tenue, marques: marquesVisibles(p.fiche.characterData, tenue) }, ville, loi, scene.life?.placeType === "bathhouse"),
    actes, jour, heure, temoins: presents.length + esquisses,
    excusable: excuseLesGensDAilleurs(valeurDe(ville.history_present, "openness") ?? 0, habiteIci(scene, pc, cityId)),
  });
  vue = releve.vue;
  c = retenirLaVille(c, cityId, vue);
  scene = poser(scene, pc, c);
  if (releve.suite) {
    const { manquement, suite } = releve.suite;
    const delit = suite === "peine" ? delitDuManquement(manquement) : null;
    let garde = false;
    if (delit) {
      const pris = await prisDansLOmbre(supabase, { ...p, scene, delit, grave: manquement.cran === "unthinkable" });
      scene = pris.scene;
      garde = pris.poursuivi;
    }
    faits.push(note(phraseDuManquement(manquement, suite, p.pcName, { mature: await matures(), garde })));
    if ((suite === "scandale" || suite === "peine") && p.sessionEventId) await faireScandale(supabase, { ...p, scene, sessionEventId: p.sessionEventId }, manquement, presents, esquisses);
    await apprendre(supabase, p, cityId, [facetteDeLaPratique(manquement.pratique)]);
  }

  if (demandeLesUsages(p.texte)) faits.push(...(await direLesCoutumes(supabase, p, { cityId, ville, loi, tenue, calendrier: await lireLeCalendrier(), jour, mature: await matures() })));
  return { scene, faits };
}

const habiteIci = (scene: SceneState, pc: string, cityId: string): boolean => scene.devoirs?.[pc]?.habite?.cityId === cityId;
const sansRite = (c: CoutumesDuPersonnage): CoutumesDuPersonnage => ({ villes: c.villes, hotes: c.hotes });

type Objets = NonNullable<TourDeCoutume["fiche"]["inventoryData"]>["items"];
async function changer(supabase: TypedClient, p: TourDeCoutume, geste: GesteDeTenue, items: Objets, ville: SettlementBlockData | null, lireLeCalendrier: () => Promise<CalendarConfig>): Promise<{ items: Objets; fait: string }> {
  // Rien ne se montre d'une personne dont la fiche ne dit pas qu'elle est adulte (§1.13).
  if (geste === "undress" || geste === "lighten") {
    const age = ageFromCharacter(p.fiche.characterData, sceneCalendarDate(p.scene.time.day, await lireLeCalendrier()));
    if (!estAdulteDIntimite(age, ville ? maturiteParDefaut(ville) : 0)) return { items, fait: AGE_INCONNU_FR };
  }
  const change = changerDeTenue(items, geste, p.fiche.ruleNameByKey);
  if (!change) return { items, fait: DEJA_FR };
  const { ajout } = change;
  const ecrit = ajout
    ? await rangerUneLigne(supabase, { entityId: p.pcEntityId, ligne: { id: crypto.randomUUID(), qty: 1, ...ajout }, actorUserId: p.callerId, provenance: { locationId: p.scene.locationId, jour: p.scene.time.day } })
    : await modifierLeSac(supabase, { entityId: p.pcEntityId, actorUserId: p.callerId, changer: (inv) => ({ ...inv, items: changerDeTenue(inv.items, geste, p.fiche.ruleNameByKey)?.items ?? inv.items }) });
  if (!ecrit || "error" in ecrit) {
    console.error("Tenue non changée", p.pcEntityId, ecrit);
    return { items, fait: DEJA_FR };
  }
  return { items: ajout ? [...change.items, { id: "tenue", qty: 1, ...ajout }] : change.items, fait: `${p.pcName} ${CHANGE_FR[geste]}.` };
}

async function apprendre(supabase: TypedClient, p: QuiJoue, cityId: string, facettes: string[]): Promise<string[]> {
  if (facettes.length === 0) return [];
  try {
    return (await revealFacets(supabase, { campaignId: p.campaignId, entityId: cityId, facets: facettes, sourceEventId: p.sessionEventId })).revealed;
  } catch (e) {
    // Le fait est dit quand même ; il manquera seulement à la page de la ville, jusqu'à la prochaine fois.
    console.error("Coutumes de la ville non retenues", cityId, e);
    return [];
  }
}

const MARQUANTES = 4;
/** Première demande : les quatre plus marquantes, et celles à quoi il manque ; la suivante, le reste et les fêtes. */
async function direLesCoutumes(supabase: TypedClient, p: TourDeCoutume, v: { cityId: string; ville: SettlementBlockData; loi: ReturnType<typeof loiDeLaVille>; tenue: TenueDuPersonnage; calendrier: CalendarConfig; jour: number; mature: boolean }): Promise<string[]> {
  // V4-375 : dans une langue qu'il ne parle pas, il n'en saisit que la moitié ; le reste s'apprend une fois la langue sue.
  const aMoitie = (comprisIci(p.scene, p.pcEntityId) ?? "fluent") !== "fluent";
  const moitie = (phrase: string) => (aMoitie ? `${phrase} ${LANGUES_FR.coutumesAMoitie}` : phrase);
  const toutes = coutumesMarquantes(v.ville, v.loi).filter((_, i) => !aMoitie || i % 2 === 0);
  const manque = manquementsDeLaTenue(v.tenue, v.ville, v.loi).filter((m) => rangDeCran(m.cran) >= rangDeCran("frowned"));
  const dabord = [...toutes.slice(0, MARQUANTES), ...manque.filter((m) => !toutes.slice(0, MARQUANTES).some((t) => t.pratique === m.pratique)).map((m) => ({ pratique: m.pratique, cran: jugementDeLaPratique(m.pratique, v.ville, v.loi) }))];
  const phrases = (liste: typeof toutes) => liste.map((x) => phraseDeLaCoutume(x, v.mature)).join(" ");
  const nouvelles = await apprendre(supabase, p, v.cityId, [...dabord.map((x) => facetteDeLaPratique(x.pratique)), FACETTE_DE_LA_VILLE]);
  if (nouvelles.length > 0) return [note(moitie(`On explique au personnage les coutumes d'ici. ${phrases(dabord)}`))];
  const reste = toutes.filter((x) => !dabord.some((d) => d.pratique === x.pratique));
  await apprendre(supabase, p, v.cityId, [...reste.map((x) => facetteDeLaPratique(x.pratique)), ...(aMoitie ? [] : [FACETTE_DES_FETES])]);
  const fetes = aMoitie ? "" : phraseDesFetesAVenir(prochainesFetes(v.ville, v.calendrier, sceneCalendarDate(v.jour, v.calendrier), 4));
  return [note(moitie(`On en dit davantage au personnage. ${[phrases(reste.length > 0 ? reste : dabord), fetes].filter(Boolean).join(" ")}`))];
}

async function faireScandale(supabase: TypedClient, p: TourDeCoutume & { sessionEventId: string }, m: Manquement, presents: string[], esquisses: number): Promise<void> {
  // Le genre « profanation » porte déjà le mépris de ceux qui tiennent à l'usage ; la phrase du moteur dit lequel, et la garde n'en est pas saisie.
  await ecrireHautsFaits(
    supabase,
    { worldId: p.worldId, campaignId: p.campaignId, sessionEventId: p.sessionEventId, callerId: p.callerId, pcEntityId: p.pcEntityId, pcName: p.pcName, placeId: p.scene.locationId, hour: p.scene.time.day * 24 + p.scene.time.hour, presentIds: presents, anonymousWitnesses: esquisses },
    [{ kind: "profanation", gravity: m.pratique === "harm_guest" || m.cran === "unthinkable" ? "notable" : "mineur", victimId: null, victimeTemoin: false, phrase: scandaleDeCoutume(m) }],
  );
}

async function ressentir(supabase: TypedClient, p: TourDeCoutume, id: string, delta: number, summary: string): Promise<void> {
  const r = await addAttitudeEvent(supabase, { sourceEntityId: id, targetEntityId: p.pcEntityId, summary, deltas: { friendship_hostility: delta, trust_distrust: delta }, occurredAtIngame: null, origin: "system", sessionEventId: p.sessionEventId });
  if (!r.ok) console.error("Lien d'hôte non ressenti", id, r.reason);
}

const DEMANDE_LE_TOIT = /\b(?:je (?:demande|cherche|sollicite)|puis-je avoir|accordez-moi|offrez-moi) .{0,20}\b(?:l'hospitalit[eé]|le g[iî]te|un toit|abri pour la nuit)/i;
const ACCEPTE = /\b(?:j'accepte (?:l'hospitalit[eé]|avec|volontiers|le rite|ton|votre|son)|je partage (?:le pain|la coupe|le feu))/i;
const DECLINE = /\bje (?:d[eé]cline|refuse|repousse) (?:l'hospitalit[eé]|le rite|ton|votre|son|le pain|la coupe)/i;

/** Demandé, ou offert d'office à qui vient d'ailleurs là où l'on ne refuse pas le toit ; il se répond le jour même. */
async function leRite(supabase: TypedClient, p: TourDeCoutume, v: { scene: SceneState; cityId: string; ville: SettlementBlockData; c: CoutumesDuPersonnage; resident: boolean; dejaOffert: boolean }): Promise<{ c: CoutumesDuPersonnage; faits: string[]; offert: boolean; refuse: boolean }> {
  const { scene, c, ville } = v;
  const jour = scene.time.day;
  const rien = { c, faits: [], offert: false, refuse: false };
  if (c.rite && DECLINE.test(p.texte)) return { c: sansRite(c), faits: [RITE_FR.refuse(c.rite.nom)], offert: false, refuse: true };
  if (c.rite && ACCEPTE.test(p.texte)) {
    const { entityId, nom, cityId } = c.rite;
    await ressentir(supabase, p, entityId, AMITIE_DE_L_HOTE, "A partagé le rite d'hospitalité.");
    return { ...rien, c: { ...sansRite(c), hotes: [...c.hotes.filter((h) => h.entityId !== entityId), { entityId, nom, cityId, jour }].slice(-HOTES_MAX) }, faits: [RITE_FR.accepte(nom)] };
  }
  const demande = DEMANDE_LE_TOIT.test(p.texte);
  const refuser = rangDeCran(jugementDeLaPratique("refuse_shelter", ville));
  if (!demande && (v.dejaOffert || v.resident || c.rite || refuser < rangDeCran("shunned"))) return rien;
  const ids = presentsIci(scene).map((x) => x.entityId).filter((id) => id !== p.pcEntityId && !c.hotes.some((h) => h.entityId === id));
  if (ids.length === 0) return demande ? { ...rien, faits: [RITE_FR.personne] } : rien;
  const [gens, attitudes] = await Promise.all([listEntitiesByIds(supabase, ids), listAttitudesTowardTarget(supabase, { campaignId: p.campaignId, sourceEntityIds: ids, targetEntityId: p.pcEntityId })]);
  const amitie = (id: string): number => {
    const axe = (attitudes.find((a) => a.source_entity_id === id)?.axes as { friendship_hostility?: unknown } | undefined)?.friendship_hostility;
    return amitieDansLaScene(scene, id, typeof axe === "number" ? axe : null) ?? 0;
  };
  const nomme = gens.find((g) => g.id === npcNomme(p.texte, gens));
  const qui = nomme ?? [...gens].sort((a, b) => amitie(b.id) - amitie(a.id) || a.id.localeCompare(b.id))[0];
  if (!qui) return rien;
  // Là où refuser le toit se blâme, il suffit de ne pas être hostile ; ailleurs, on ne reçoit que ses amis.
  if (amitie(qui.id) < (refuser >= rangDeCran("frowned") ? HOSTILE : AMI)) return demande ? { ...rien, faits: [RITE_FR.non(qui.name)] } : rien;
  return { ...rien, c: { ...c, rite: { entityId: qui.id, nom: qui.name, cityId: v.cityId, jour } }, faits: [RITE_FR.offre(qui.name, cultureDuPeuple(ville).hospitalite)], offert: true };
}
const HOSTILE = -33;
const AMI = 34;

/**
 * La carte « Ta tenue et l'usage » : comment il se montre ici, le rite qui
 * attend, ses hôtes. Jamais ce que la ville en pense tant qu'il ne l'a pas
 * appris (règle 5). Lu à l'ouverture du volet : la scène, le sac.
 */
export async function lireTaTenue(supabase: TypedClient, p: { campaignId: string; userId: string }): Promise<LigneDeCoutume[]> {
  const qui = await personnageDuJoueur(supabase, p);
  if ("refus" in qui) return [];
  const scene = await getSceneState(supabase, p.campaignId);
  const ici = scene && villeDesCoutumes(scene);
  if (!scene || !ici) return [];
  const sac = await readInventorySnapshot(supabase, qui.entityId);
  const t = tenueDuPersonnage(sac?.items ?? []);
  const c = scene.coutumes?.[qui.entityId] ?? sansCoutumes();
  const offerts = GESTES_DE_TENUE.filter((g) => ({ undress: t.corps !== "nude" && tenueDeLaVille(ici.ville).corps === "nude", lighten: t.corps === "covered", dress: t.corps !== "covered", cover_head: t.tete === "bare", veil: t.tete !== "veiled", bare_head: t.tete !== "bare", sheathe: t.armee, arm: !t.armee && changerDeTenue(sac?.items ?? [], "arm") !== null })[g]);
  return [
    ...(c.rite && c.rite.cityId === ici.cityId && c.rite.jour === scene.time.day ? [{ texte: RITE_FR.attend(c.rite.nom), gestes: (["accept_rite", "decline_rite"] as const).map((cle) => ({ cle, phrase: PHRASES_DE_COUTUME[cle] })) }] : []),
    { texte: phraseDeSaTenue(t), gestes: [...offerts.map((cle) => ({ cle, phrase: PHRASE_DU_GESTE[cle] })), { cle: "ask" as const, phrase: PHRASES_DE_COUTUME.ask }] },
    ...(c.hotes.some((h) => h.cityId === ici.cityId) ? [{ texte: RITE_FR.hote(c.hotes.filter((h) => h.cityId === ici.cityId).map((h) => h.nom)), gestes: [] }] : []),
  ];
}
