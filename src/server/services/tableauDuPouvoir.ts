import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { ecranDe, type Ecran } from "@/src/core/fonctions/charges";
import { gestesDuTroupeau, reglerLeTroupeau } from "@/src/core/fonctions/elever";
import { LOT } from "@/src/core/economie/troupeau";
import { reglerLEquipe } from "@/src/core/fonctions/employer";
import { cranDe, type FonctionTenue } from "@/src/core/fonctions/fonction";
import { gouvernementVide, type Charge, type Gouvernement } from "@/src/core/fonctions/gouvernement";
import { cleDuGroupe, decideSeul, FONT_LA_LOI, loisEnVigueur, villeAGouverner, voixQuIlFaut, voterLaLoi, type VilleGouvernee } from "@/src/core/fonctions/gouverner";
import { nomDeLaLoi, REGLAGES } from "@/src/core/fonctions/paroleDePouvoir";
import { reglerLeBien } from "@/src/core/fonctions/posseder";
import { decider } from "@/src/core/fonctions/registre";
import { colonnesDesGroupes, effetDuReglage, lignesDesLois, optionsAPrendre, type Cellules, type LigneDeLoi } from "@/src/core/fonctions/tableau";
import { corpsQuiTient, reglerLeCommerce } from "@/src/core/fonctions/tenir";
import { villeDesFonctions } from "@/src/core/fonctions/ville";
import { villeDeLaScene } from "@/src/core/rules/sceneLife";
import type { SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { cleDeLoi, type Loi } from "@/src/core/worldgen/lois";
import { phraseDuGeste, texteDuBien } from "@/src/i18n/biensFr";
import { PHRASE_DE_COMMERCE } from "@/src/i18n/commerceFr";
import { PHRASE_DEMPLOI } from "@/src/i18n/emploiFr";
import { formatCpFr } from "@/src/i18n/fr";
import { CHARGE_FR, coleresVues, GOUVERNEMENT_FR, lignesDeLaColere, lignesDesReglages, parLoi, PHRASES_DE_POUVOIR, texteDuReglage } from "@/src/i18n/gouvernementFr";
import { colereDite, colonneDuGroupe, crisesDIci, nomDeLigne } from "@/src/i18n/tableauDuPouvoirFr";
import { phraseDeTroupeau, texteDuTroupeau } from "@/src/i18n/troupeauFr";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { preparerLesComptes, type Ici } from "@/src/server/services/charges";
import { lireTonCommerce } from "@/src/server/services/commerceDuPersonnage";
import { lireTesGens } from "@/src/server/services/emploi";
import { chargeDe, estLaCapitale, sonRenom } from "@/src/server/services/gouverner";
import { tenuesAccordees } from "@/src/server/services/registreDesBiens";
import { personnageDuJoueur } from "@/src/server/services/soloFin";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-300 (`specs/societes.md` §12.10, §12.15) — le tableau d'un pouvoir, servi
 * à l'écran déjà écrit : ce qui est en vigueur, ce qu'on peut prendre, l'effet
 * de chaque décision sur chaque groupe ou personne. Le même objet pour un
 * atelier et pour un État ; le MJ le lit pour qui règne dans la ville, sans
 * aucun geste. Un groupe qui se cache ne part jamais chez qui joue (règle 5).
 *
 * Coût (docs/QUOTAS.md) : lu quand on ouvre le tableau, jamais en sondage. La
 * scène, le calendrier, une à quatre lectures selon la fonction ; pour le MJ,
 * la scène et un nom de ville.
 */

export interface LigneDuTableau {
  cle: string;
  /** Le nom, déjà écrit ; `null` : le libellé du geste le dit. */
  texte: string | null;
  note: string | null;
  cellules: Cellules;
  /** Ce que la saison y gagne ou y perd, écrit ; `null` : rien. */
  solde: { montant: string; perte: boolean } | null;
  vote: { pour: number; ilFaut: number; passe: boolean; bloquent: string[] } | null;
  colere: string | null;
  demandee: boolean;
  geste: { espace: "biens" | "commerce" | "gens" | "gouverne"; cle: string; phrase: string } | null;
}
export interface TableauMontre {
  nom: string;
  ville: string;
  ecran: Ecran;
  /** Qui décide : la personne seule, un vote, ou rien à voter. */
  decide: "alone" | "vote" | null;
  ilFaut: number | null;
  /** Une loi par saison : elle est prise. */
  dejaPrise: boolean;
  tresor: { ou: "purse" | "coffer" | "treasury"; montant: string; perte: boolean } | null;
  colonnes: { cle: string; nom: string | null }[];
  enVigueur: LigneDuTableau[];
  aPrendre: LigneDuTableau[];
  crises: { texte: string; gestes: { cle: string; phrase: string }[] }[];
}

const surCent = (x: number): number => Math.round(x * 100);
const vide = { note: null, cellules: {}, solde: null, vote: null, colere: null, demandee: false, geste: null } as const;

/** Un réglage possible : ce qu'il devient, et la phrase qui le demande. */
interface Option {
  cle: string;
  texte: string | null;
  apres: FonctionTenue;
  geste: NonNullable<LigneDuTableau["geste"]>;
}
function reglagesPossibles(t: FonctionTenue, corps: boolean): Option[] {
  const f = t.fonction;
  const option = (espace: Option["geste"]["espace"], cle: string, phrase: string, apres: FonctionTenue | null, texte: string | null = null): Option[] => (apres ? [{ cle, texte, apres, geste: { espace, cle, phrase } }] : []);
  if (t.commerce) return (["baisser", "monter", "stocker", "alleger"] as const).filter((g) => !corps || (g !== "baisser" && g !== "monter")).flatMap((g) => option("commerce", g, PHRASE_DE_COMMERCE[g], reglerLeCommerce(t, g)));
  if (t.employes) return (["augmenter", "baisser", "menager", "presser"] as const).flatMap((g) => option("gens", g, PHRASE_DEMPLOI[g], reglerLEquipe(t, g)));
  const betes = t.troupeau;
  if (betes) return gestesDuTroupeau(t).flatMap((g) => (g === "agrandir" || g === "vendre" ? [] : option("biens", g, phraseDeTroupeau(g, betes, LOT[betes.espece]), reglerLeTroupeau(t, g))));
  if (f.genre === "owner") return (["monter", "baisser", "soigner", "negliger"] as const).filter((g) => cranDe(f, "use") === "let" || (g !== "monter" && g !== "baisser")).flatMap((g) => option("biens", g, phraseDuGeste(g, f, t.occupee), reglerLeBien(t, g)));
  return Object.entries(REGLAGES[f.genre] ?? {}).flatMap(([levier, { crans }]) =>
    Object.keys(crans).filter((c) => c !== cranDe(f, levier)).flatMap((c) => option("gouverne", `${levier}_${c}`, PHRASES_DE_POUVOIR.regler(f.genre, levier, c), decider([t], f.id, levier, c)?.[0] ?? null, texteDuReglage(f, levier, c))),
  );
}

function ligneDeLoi(v: VilleGouvernee, l: LigneDeLoi, seul: boolean, mj: boolean): LigneDuTableau {
  const secrets = new Set(v.groupes.filter((g) => g.secret).map(cleDuGroupe));
  const geste = mj || nomDeLaLoi(l.loi) === null ? null : l.posee ? { espace: "gouverne" as const, cle: "prendre", phrase: PHRASES_DE_POUVOIR.prendre(l.loi, seul) } : { espace: "gouverne" as const, cle: "lever", phrase: PHRASES_DE_POUVOIR.lever(l.loi) };
  return {
    ...vide,
    cle: `${l.posee ? "pose" : "leve"}:${cleDeLoi(l.loi)}`,
    texte: nomDeLigne(l.loi, l.posee),
    cellules: l.cellules,
    vote: l.vote && { pour: surCent(l.vote.pour), ilFaut: surCent(l.vote.il_faut), passe: l.vote.passe, bloquent: l.vote.contre.filter((c) => mj || !secrets.has(c)).slice(0, 3).map((c) => colonneDuGroupe(v.page, c)) },
    colere: colereDite(v.page, l.colere),
    demandee: l.demandee,
    geste,
  };
}

/** Les colonnes que l'écran montre, et rien d'autre dans les cases. */
function fermer(lignes: LigneDuTableau[], colonnes: ReadonlySet<string>): LigneDuTableau[] {
  return lignes.map((l) => ({ ...l, cellules: Object.fromEntries(Object.entries(l.cellules).filter(([c]) => colonnes.has(c))) }));
}

/** Ce que la loi fait à la ville, pour qui la fait : en vigueur, à prendre, contesté. */
function lesLois(v: VilleGouvernee, g: Gouvernement, charge: Charge, p: { renom: number; mj: boolean }) {
  const seul = decideSeul(charge, v.regime);
  const voter = (loi: Loi, posee: boolean) => (seul ? null : voterLaLoi(v, loi, posee, { renom: p.renom, appuis: g.appuis }));
  const enVigueur = lignesDesLois(v, loisEnVigueur(v.page).map((loi) => ({ loi, posee: true })), () => null);
  const aPrendre = optionsAPrendre(v, charge, voter);
  const colonnes = colonnesDesGroupes(v, [...enVigueur, ...aPrendre], p.mj);
  const posees = enVigueur.map((l): LigneDuTableau => {
    const levable = !p.mj && nomDeLaLoi(l.loi) !== null && (l.loi.sorte !== "trace" || charge === "state");
    const decret = g.decrets.find((d) => d.posee && d.loi === cleDeLoi(l.loi));
    return { ...ligneDeLoi(v, l, seul, true), note: decret ? `De ta main, an ${decret.annee}` : null, geste: levable ? { espace: "gouverne", cle: "lever", phrase: PHRASES_DE_POUVOIR.lever(l.loi) } : null };
  });
  return { seul, colonnes, enVigueur: posees, aPrendre: aPrendre.map((l) => ligneDeLoi(v, l, seul, p.mj)) };
}

/** Le tableau d'une fonction que le personnage tient, là où il est. `null` : rien à y décider d'ici. */
export async function lireLeTableau(supabase: TypedClient, p: { campaignId: string; userId: string; id: string }): Promise<{ tableau: TableauMontre | null } | { refus: "introuvable" | "interdit" }> {
  const qui = await personnageDuJoueur(supabase, p);
  if ("refus" in qui) return qui;
  const scene = await getSceneState(supabase, p.campaignId);
  const cityId = scene && villeDeLaScene(scene);
  const ici: Ici | null = cityId && scene.life ? { cityId, ville: scene.life.settlement } : null;
  const tenues = scene ? tenuesAccordees(scene, qui.entityId, 0) : [];
  const t = tenues.find((x) => x.fonction.id === p.id && x.fonction.cityId === ici?.cityId && !x.usurpee);
  if (!scene || !ici || !t) return { tableau: null };
  const f = t.fonction;
  const [comptes, villes, lignes] = await Promise.all([
    preparerLesComptes(supabase, qui.worldId, scene, ici, tenues),
    listEntitiesByIds(supabase, [ici.cityId]),
    t.commerce ? lireTonCommerce(supabase, { ...p, entityId: qui.entityId, outils: [] }) : t.employes ? lireTesGens(supabase, p) : [],
  ]);
  const total = (de: readonly FonctionTenue[]): number => [...(comptes?.compter(de).values() ?? [])].reduce((n, c) => n + c.soldeCp, 0);
  const aujourdhui = total(tenues);
  const possibles = reglagesPossibles(t, t.commerce ? corpsQuiTient(t.commerce.metier, villeDesFonctions(ici.ville)) : false).map((o): LigneDuTableau => {
    const { cellules, colere } = effetDuReglage(t, o.apres, ici.ville);
    const d = total(tenues.map((x) => (x === t ? o.apres : x))) - aujourdhui;
    return { ...vide, cle: o.cle, texte: o.texte, cellules, colere: colereDite(ici.ville, colere), solde: d === 0 ? null : { montant: formatCpFr(Math.abs(d)), perte: d < 0 }, geste: o.geste };
  });
  const regles: LigneDuTableau[] = REGLAGES[f.genre]
    ? lignesDesReglages(f).map((l, k) => ({ ...vide, cle: `regle:${k}`, texte: l.texte.replace(/\.$/, "") }))
    : (f.genre === "owner" ? [t.troupeau ? texteDuTroupeau(t, t.troupeau) : texteDuBien(t, cranDe(f, "use"))] : lignes.filter((l) => l.id === f.id).slice(0, 1).map((l) => l.texte)).map((texte, k) => ({ ...vide, cle: `regle:${k}`, texte }));

  const charge = chargeDe(t);
  const g = scene.gouvernements?.[ici.cityId] ?? gouvernementVide();
  const v = charge && villeAGouverner(ici.ville, g);
  const fait = v && FONT_LA_LOI.has(charge) ? { v, charge } : null;
  const renom = fait && !decideSeul(fait.charge, fait.v.regime) ? await sonRenom(supabase, { campaignId: p.campaignId, worldId: qui.worldId, pcEntityId: qui.entityId }, scene) : 0;
  const lois = fait && lesLois(fait.v, g, fait.charge, { renom, mj: false });
  // Un fief et un trône : l'impôt alourdi se voit dans les mêmes colonnes.
  const groupes = v ? colonnesDesGroupes(v, [...possibles, ...(lois ? [...lois.enVigueur, ...lois.aPrendre] : [])]) : [];
  const compte = comptes?.compter(tenues).get(f.id);
  const touches = new Set(possibles.flatMap((l) => Object.keys(l.cellules)));
  const colonnes = [
    ...(t.employes ?? []).map((e, k) => ({ cle: `person:${k}`, nom: e.nom })),
    ...groupes.map((x) => ({ cle: cleDuGroupe(x), nom: colonneDuGroupe(ici.ville, cleDuGroupe(x)) })),
    ...(touches.has("risk") ? [{ cle: "risk", nom: null }] : []),
  ];
  const vues = new Set(colonnes.map((c) => c.cle));
  return {
    tableau: {
      nom: f.nom,
      ville: villes[0]?.name ?? "Quelque part",
      ecran: ecranDe(t),
      decide: lois ? (lois.seul ? "alone" : "vote") : null,
      ilFaut: fait && lois && !lois.seul ? surCent(voixQuIlFaut(fait.v.regime)) : null,
      dejaPrise: lois !== null && comptes !== null && g.derniereLoi === comptes.saison,
      tresor: compte ? { ou: compte.caisse, montant: formatCpFr(Math.abs(compte.soldeCp)), perte: compte.soldeCp < 0 } : null,
      colonnes,
      enVigueur: fermer([...regles, ...(lois?.enVigueur ?? [])], vues),
      aPrendre: fermer([...possibles, ...(lois?.aPrendre ?? [])], vues),
      crises: [...(v ? lignesDeLaColere(v, g).map(({ texte, gestes }) => ({ texte, gestes })) : []), ...(charge ? crisesDIci(ici.ville).map((texte) => ({ texte, gestes: [] })) : [])],
    },
  };
}

/**
 * Le même tableau, pour le MJ : ce que peut qui règne dans la ville de la scène,
 * ce qu'on lui demande, ce qu'on lui conteste. En lecture. L'autorisation se
 * vérifie avant (route réservée au MJ). `null` : hors d'une ville, ou un monde
 * dont la politique est restée simple.
 */
export async function lireLePouvoirDIci(supabase: TypedClient, campaignId: string): Promise<TableauMontre | null> {
  const scene = await getSceneState(supabase, campaignId);
  const cityId = scene && villeDeLaScene(scene);
  if (!scene || !cityId || !scene.life) return null;
  const page: SettlementBlockData = scene.life.settlement;
  const g = scene.gouvernements?.[cityId] ?? gouvernementVide();
  const v = villeAGouverner(page, g);
  if (!v) return null;
  const charge: Charge = estLaCapitale(scene, cityId) ? "state" : "council";
  const [villes] = await Promise.all([listEntitiesByIds(supabase, [cityId])]);
  const lois = lesLois(v, g, charge, { renom: 0, mj: true });
  const vues = new Set(lois.colonnes.map(cleDuGroupe));
  const contestees = [...(v.page.history_present?.politics?.contests ?? []).filter((c) => c.degree >= 0), ...coleresVues(v, g)];
  return {
    nom: CHARGE_FR[charge], ville: villes[0]?.name ?? "Quelque part", ecran: "office", decide: lois.seul ? "alone" : "vote", ilFaut: lois.seul ? null : surCent(voixQuIlFaut(v.regime)), dejaPrise: false, tresor: null,
    colonnes: lois.colonnes.map((x) => ({ cle: cleDuGroupe(x), nom: colonneDuGroupe(page, cleDuGroupe(x)) })),
    enVigueur: fermer(lois.enVigueur.map((l) => ({ ...l, note: null })), vues),
    aPrendre: fermer(lois.aPrendre, vues),
    crises: [...parLoi(contestees).map((cs) => ({ texte: GOUVERNEMENT_FR.monte(page, cs), gestes: [] })), ...crisesDIci(page).map((texte) => ({ texte, gestes: [] }))],
  };
}
