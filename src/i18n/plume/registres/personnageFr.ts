import type { SymboleDuPersonnage } from "@/src/core/plume/symboles";
import type { Condition } from "@/src/core/plume/conditions";
import { deuxRegistres, type LotADeuxTons } from "./deuxRegistres";

/**
 * V4-308 — Le geste du personnage et l'issue de son jet aux registres `apre` et `soutenu`, sous les règles de
 * `../gestesDuPersonnageFr.ts` : le geste entrepris, jamais son résultat, ni intention, ni humeur inventée.
 * Seuls les verbes les plus joués ont leurs tournures ; les autres se disent sobrement.
 */
const GESTES: readonly LotADeuxTons<SymboleDuPersonnage>[] = [
  { lot: "pc-entrer", symbole: "pc.entrer", si: ["vise:aucune"], apre: ["{sujet} [entres|entrez|entre]. Point."], soutenu: ["{sujet} [passes|passez|passe] le seuil comme on tourne une page."] },
  { lot: "pc-entrer-lieu", symbole: "pc.entrer", si: ["vise:lieu"], apre: ["{sujet} [entres|entrez|entre] {a_cible}, sans façons."], soutenu: ["Le seuil {de_cible} s'offre, et {sujet} le [franchis|franchissez|franchit]."] },
  { lot: "pc-sortir", symbole: "pc.sortir", si: ["vise:aucune"], apre: ["Assez vu. {sujet} [sors|sortez|sort]."], soutenu: ["{sujet} [rends|rendez|rend] les lieux à eux-mêmes et [sors|sortez|sort]."] },
  { lot: "pc-aller", symbole: "pc.aller", si: ["vise:aucune"], apre: ["{sujet} [bouges|bougez|bouge]. Rester là n'avance à rien."], soutenu: ["{sujet} [te mets|vous mettez|se met] en chemin, un pas appelant l'autre."] },
  { lot: "pc-aller-lieu", symbole: "pc.aller", si: ["vise:lieu"], apre: ["{sujet} [vas|allez|va] {a_cible}. Pas de détour."], soutenu: ["{sujet} [diriges|dirigez|dirige] [tes|vos|ses] pas, et ces pas mènent {a_cible}."] },
  { lot: "pc-s-asseoir", symbole: "pc.s_asseoir", si: ["vise:aucune"], apre: ["{sujet} [t'assieds|vous asseyez|s'assied]. Les jambes ne disent pas non."], soutenu: ["{sujet} [prends|prenez|prend] place, et la hâte attendra."] },
  { lot: "pc-attendre", symbole: "pc.attendre", si: ["vise:aucune"], apre: ["{sujet} [attends|attendez|attend]. Il n'y a que ça à faire."], soutenu: ["{sujet} [laisses|laissez|laisse] venir le temps, qui vient toujours."] },
  { lot: "pc-ecouter", symbole: "pc.ecouter", si: ["vise:aucune"], apre: ["{sujet} [te tais|vous taisez|se tait] et [écoutes|écoutez|écoute]."], soutenu: ["{sujet} [prêtes|prêtez|prête] l'oreille à tout ce que le silence laisse passer."] },
  { lot: "pc-ecouter-personne", symbole: "pc.ecouter", si: ["vise:personne"], apre: ["{sujet} [laisses|laissez|laisse] parler {cible}."], soutenu: ["{sujet} [accordes|accordez|accorde] {a_cible} toute [ton|votre|son] attention."] },
  { lot: "pc-parler", symbole: "pc.parler", si: ["vise:aucune"], apre: ["{sujet} [parles|parlez|parle]. Sans gants."], soutenu: ["{sujet} [prends|prenez|prend] la parole, et le silence s'écarte."] },
  { lot: "pc-parler-personne", symbole: "pc.parler", si: ["vise:personne"], apre: ["{sujet} [parles|parlez|parle] {a_cible}. Sans gants."], soutenu: ["{sujet} [te tournes|vous tournez|se tourne], et la parole va {a_cible}."] },
  { lot: "pc-parler-cite", symbole: "pc.parler", si: ["vise:aucune", "cite"], apre: ["{sujet} [lâches|lâchez|lâche] : « {paroles} »"], soutenu: ["{sujet} [laisses|laissez|laisse] tomber ces mots : « {paroles} »"] },
  { lot: "pc-parler-personne-cite", symbole: "pc.parler", si: ["vise:personne", "cite"], apre: ["{sujet} [lâches|lâchez|lâche] {a_cible} : « {paroles} »"], soutenu: ["À l'intention {de_cible}, {sujet} [as|avez|a] ces mots : « {paroles} »"] },
  { lot: "pc-demander", symbole: "pc.demander", si: ["vise:aucune"], apre: ["{sujet} [demandes|demandez|demande], sans tourner autour."], soutenu: ["{sujet} [poses|posez|pose] la question, et la question reste en l'air."] },
  { lot: "pc-demander-personne", symbole: "pc.demander", si: ["vise:personne"], apre: ["{sujet} [demandes|demandez|demande] {a_cible}, sans tourner autour."], soutenu: ["{sujet} [t'en remets|vous en remettez|s'en remet] {a_cible} pour la réponse."] },
  { lot: "pc-demander-cite", symbole: "pc.demander", si: ["vise:aucune", "cite"], apre: ["{sujet} [demandes|demandez|demande], net : « {paroles} »"], soutenu: ["{sujet} [formules|formulez|formule] ainsi la question : « {paroles} »"] },
  { lot: "pc-demander-personne-cite", symbole: "pc.demander", si: ["vise:personne", "cite"], apre: ["{sujet} [demandes|demandez|demande] {a_cible}, net : « {paroles} »"], soutenu: ["{sujet} [soumets|soumettez|soumet] {a_cible} cette question : « {paroles} »"] },
  { lot: "pc-saluer-personne", symbole: "pc.saluer", si: ["vise:personne"], apre: ["Un signe de tête {a_cible}. Ça suffira."], soutenu: ["{sujet} [offres|offrez|offre] {a_cible} le salut que l'usage demande."] },
  { lot: "pc-prendre-conge", symbole: "pc.prendre_conge", si: ["vise:aucune"], apre: ["{sujet} [coupes|coupez|coupe] court et [t'en vas|vous en allez|s'en va]."], soutenu: ["{sujet} [prends|prenez|prend] congé, avec les formes."] },
  { lot: "pc-prendre-chose", symbole: "pc.prendre", si: ["vise:chose"], apre: ["{sujet} [mets|mettez|met] la main sur {cible}."], soutenu: ["{sujet} [avances|avancez|avance] la main, et la main cherche {cible}."] },
  { lot: "pc-ouvrir-chose", symbole: "pc.ouvrir", si: ["vise:chose"], apre: ["{sujet} [t'attaques|vous attaquez|s'attaque] {a_cible}. Ça doit s'ouvrir."], soutenu: ["{sujet} [demandes|demandez|demande] {a_cible} de livrer passage."] },
  { lot: "pc-attaquer-personne", symbole: "pc.attaquer", si: ["vise:personne"], apre: ["Fini de causer. {sujet} [attaques|attaquez|attaque] {cible}."], soutenu: ["{sujet} [portes|portez|porte] la main sur {cible}, et la paix prend fin."] },
];

/** Une issue se dit pareil pour toutes les épreuves : le tour a déjà nommé le geste. */
const ISSUES: readonly { nom: string; si: readonly Condition[]; apre: readonly string[]; soutenu: readonly string[] }[] = [
  { nom: "reussite", si: ["issue:reussite"], apre: ["Ça marche.", "C'est fait, et c'est bien fait."], soutenu: ["Et la chose s'accomplit.", "La réussite vient, sans éclat et sans détour."] },
  { nom: "echec", si: ["issue:echec"], apre: ["Raté.", "Ça ne donne rien."], soutenu: ["Et la chose se refuse.", "L'effort demeure sans réponse."] },
  { nom: "reussite-de-justesse", si: ["issue:reussite", "marge:de_justesse"], apre: ["Ça passe. Ne pas demander comment.", "De justesse. Ça compte quand même."], soutenu: ["Il s'en faut d'un souffle, et ce souffle est favorable."] },
  { nom: "reussite-haut-la-main", si: ["issue:reussite", "marge:haut_la_main"], apre: ["Trop facile.", "Réglé, et vite."], soutenu: ["Tout s'accomplit avec une aisance presque insolente."] },
  { nom: "echec-de-peu", si: ["issue:echec", "marge:de_peu"], apre: ["Presque. Presque, ça ne vaut rien."], soutenu: ["La réussite passe tout près, et ne s'arrête pas."] },
  { nom: "echec-de-loin", si: ["issue:echec", "marge:de_loin"], apre: ["Un beau gâchis.", "Raté, et pas qu'un peu."], soutenu: ["L'échec est entier, et n'a pas même l'élégance du doute."] },
];

export const REGISTRES_DU_PERSONNAGE = deuxRegistres<SymboleDuPersonnage>([...GESTES, ...ISSUES.map(({ nom, ...x }) => ({ lot: `pc-issue-${nom}`, symbole: "pc_issue" as const, ...x }))]);
