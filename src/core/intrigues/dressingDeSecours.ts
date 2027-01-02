import { SeededRng } from "../dice/rng";
import { deriveSeed } from "../worldgen/seed";
import type { IntrigueDressing } from "./dressing";
import type { IntrigueTemplate } from "./template";

/**
 * V4-26 (ADR 0148) — L'habillage d'une intrigue sans modèle : un nom tiré à
 * graine fixe dans la table de son gabarit ; la phrase et le libellé des
 * indices sont ceux du gabarit, qui les écrit déjà.
 *
 * Le nom ne cite personne : il titre une fiche et une entrée de frise, et ne
 * doit pas désigner qui tire les ficelles. Un gabarit absent de la table
 * garde son libellé.
 *
 * Module PUR.
 */
const NOMS: Readonly<Record<string, readonly string[]>> = {
  complot_contre_le_pouvoir: ["Les conjurés de l'arrière-salle", "Le siège qui vacille", "Une couronne de trop"],
  dette_impayee: ["Le prix du retard", "La marque sur la porte", "Ce qui est dû"],
  heritage_conteste: ["L'encre trop fraîche", "Deux noms sur un testament", "La part de l'autre"],
  rivalite_de_guildes: ["La guerre des échoppes", "Deux enseignes de trop", "L'outil brisé"],
  vengeance_ancienne: ["La silhouette sous la fenêtre", "Un tort jamais pardonné", "La rancune patiente"],
  chantage: ["La lettre à moitié brûlée", "Le prix du silence", "La bourse du mardi"],
  culte_clandestin: ["Le cercle sous le banc", "Les fidèles de la même nuit", "Une prière à voix basse"],
  disparition: ["Celui qu'on n'attend plus", "Le voisin qui détourne les yeux", "Une chaise vide"],
  contrebande: ["La filière de la porte basse", "Les caisses sans marque", "Ce que le garde n'a pas vu"],
  amour_interdit: ["La promesse de trop", "Les rendez-vous du soir", "Deux cœurs mal placés"],
  trahison_d_associe: ["Les comptes qui mentent", "La caisse à moitié vide", "Un départ bien préparé"],
  empoisonnement_lent: ["Le goût du vin", "Une goutte chaque soir", "La santé qui décline"],
  faux_temoignage: ["La parole achetée", "Le crime d'un autre", "Un coupable commode"],
  vol_d_une_relique: ["La niche vide", "Le reliquaire forcé", "L'objet qui manque au temple"],
  espionnage: ["Les oreilles de l'étranger", "Le courrier qui part trop tôt", "Un ami trop curieux"],
  mariage_arrange: ["L'alliance forcée", "Une noce sans joie", "Le oui qu'on exige"],
  protection_d_un_proche: ["La porte qu'on verrouille", "Une peur sans nom", "Veiller sur les siens"],
  disciple_ambitieux: ["La place du maître", "L'élève impatient", "Une leçon de trop"],
  extorsion_du_quartier: ["La dîme des boutiques", "Payer pour dormir", "Les protecteurs du quartier"],
  rumeur_calomnieuse: ["Ce qui se dit au marché", "La langue la mieux payée", "Un nom traîné dans la boue"],
  meurtre_premedite: ["Une mort bien préparée", "La nuit choisie", "Un gêneur de trop"],
  meurtre_de_colere: ["Le coup de trop", "Une querelle sans retour", "La main plus vite que la tête"],
  adultere_decouvert: ["Le foyer qui se fissure", "Une absence de trop", "Le secret de l'alcôve"],
  usurpation_d_identite: ["Le nom d'un autre", "Un visage qui ne revient pas", "La signature hésitante"],
  faux_heritier: ["Un parchemin providentiel", "La parenté soudaine", "Le sceau mal copié"],
  incendie_criminel: ["Une nuit de vent", "L'huile et la paille", "Les cendres parlent"],
  enlevement_contre_rancon: ["Le prix d'une vie", "La mèche de cheveux", "Le rendez-vous de la rançon"],
  corruption_d_un_juge: ["Le verdict déjà payé", "La balance faussée", "Un procès sans surprise"],
  duel: ["Le pré à l'aube", "L'honneur ou les excuses", "Deux lames pour une offense"],
  desertion: ["Le poste abandonné", "Un serment laissé derrière", "Les chiens sur la piste"],
  pacte_avec_une_puissance: ["La vie promise", "Une dette qui ne s'oublie pas", "Le terme approche"],
  detournement_d_un_bien_commun: ["Le grain qui manque", "Par petites poignées", "Le compte ne tombe pas juste"],
  lynchage: ["La rue a déjà jugé", "Les torches du soir", "Un coupable pour la foule"],
  evasion_d_un_prisonnier: ["La lime dans le pain", "Le barreau descellé", "Une ronde trop régulière"],
  dette_de_sang: ["Une vie pour une vie", "Le service demandé", "La vieille promesse"],
  temoin_genant: ["Quelqu'un en sait trop", "La faute ancienne", "Dormir tranquille"],
  succession_disputee: ["Le siège vide", "Deux mains sur l'anneau", "La maison coupée en deux"],
  part_refusee: ["Ce qui me revient", "Un champ coupé en deux", "Le compte de la maison"],
  tutelle_d_un_heritier: ["Les clefs du tuteur", "Un héritier trop jeune", "Le goût des biens d'autrui"],
  alliance_rompue: ["La parole reprise", "Une amitié de façade", "Le traité qu'on déchire"],
  mariage_qui_deplait: ["L'union de trop", "La troisième maison", "Des bans qui fâchent"],
  enfant_cache_qui_se_revele: ["Le sang qu'on ne connaissait pas", "Une chaise de plus à table", "Le portrait ressemblant"],
  enfant_garde: ["Encore quelques jours", "Un berceau disputé", "La parole et le cœur"],
  donneur_revient: ["Vingt ans après", "Un visage en commun", "La lettre aux plis usés"],
  rang_conteste: ["La chaise vide", "Un accord d'autrefois", "De la maison, ou presque"],
  desherite_qui_revient: ["La branche coupée", "Le retour par la grande porte", "Ce qu'on avait écarté"],
  besogne_du_manque: ["Le ventre vide", "Une besogne de nuit", "Ce qu'on fait par besoin"],
  l_appel_de_la_bande: ["Une place autour du feu", "Ceux de la route", "Le sac déjà prêt"],
  secret_d_amour: ["Ce que la ville ne doit pas savoir", "Le prix du silence gardé", "Deux ombres au même balcon"],
  la_mainmise: ["Rien sans leur accord", "Les portes qui se ferment", "Une ville dans une main"],
  otage_ou_pupille: ["L'enfant de la paix", "Une chambre bien gardée", "La promesse de le rendre"],
  vengeance_de_sang: ["Le sang appelle", "Un deuil armé", "La dette du mort"],
  represailles: ["Coup pour coup", "La réponse", "Le bien brisé en retour"],
  plainte_devant_la_justice: ["L'affaire portée au juge", "La parole de l'un, la parole de l'autre", "Un tort sur parchemin"],
  prix_du_sang: ["La réparation", "Ce que vaut un tort", "L'aveu ou l'argent"],
  la_dette_du_pacte: ["Le service promis", "Ce qui fut signé", "Une voix qui réclame"],
  chantage_du_temoin: ["Des yeux qui se paient", "Le silence, chaque semaine", "Celui qui a vu"],
};

export function habillageDeSecours(template: IntrigueTemplate, seed: number): IntrigueDressing {
  const noms = NOMS[template.key] ?? [template.label];
  return {
    name: noms[new SeededRng(deriveSeed(seed, "intrigue-nom")).nextInt(noms.length)]!,
    summary: template.summary,
    clues: Object.fromEntries(template.stages.flatMap((s) => s.clues.map((c) => [c.key, c.label] as const))),
  };
}
