import { changerDeJour, suivreLesPhrases, sourceDe } from "./partie/provenance";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { zAzgaarExport } from "../src/core/worldgen/azgaar/import";
import { mondeDeLaCarte } from "../src/core/worldgen/azgaar/mondeDeLaCarte";
import { passer } from "../src/core/worldgen/history/sim/coherence";
import { petiteCarte } from "../src/core/worldgen/azgaar/petiteCarte";
import { sceneCalendarDate } from "../src/core/rules/scene";
import { sceneDateLabel } from "../src/core/calendar/sceneDateLabel";
import { METIERS_DE_COMMERCE, type MetierDeCommerce } from "../src/core/fonctions/fonction";
import { bouger } from "../src/server/services/maisonDuPersonnage";
import { getCalendar } from "../src/server/services/worlds";
import { SeededRng } from "../src/core/dice/rng";
import { clientDuBanc, connecter, croissanceDuMonde, releverLesRequetes, type Requete } from "./partie/base";
import { creerLaPartie, prendreLaReleve } from "./partie/creer";
import { oublierLeFil, relire, type TourJoue } from "./partie/ecran";
import { semer } from "./partie/faux/crypto";
import { ecrireLeReleve, lireLesOptions } from "./partie/fichiers";
import { jouerUneJournee, type Joueur } from "./partie/joueur";
import { coutsParGenre, phrasesDuFait, type CoutDeTour, type GenreDeTour, type JourDuReleve, type RelevePartie } from "./partie/releve";
import { courbesDe, tempsDe } from "./partie/page";
import { lireLaVilleDuBanc } from "./partie/villes";

// V4-262 — Le banc de partie : `npm run apercu:partie -- --aide`.
const AIDE = `Joue une partie solo entière, sans IA, contre la base LOCALE, et rend son relevé.

  npm run apercu:partie -- [options]
    --carte fichier.json   un export « Complet » d'Azgaar (sinon la petite carte des tests)
    --jours 100            jours de jeu (1 à 400)
    --graine 262           la graine : même graine, mêmes faits
    --annees 2000          années d'histoire simulées avant la partie
    --classe fighter       la classe du personnage (avec des règles sans classes, son origine)
    --regles regles.json   un jeu de règles exporté, importé dans la base locale et donné à la partie
    --reglages vies=vivantes   les réglages du monde à changer, séparés par des virgules
    --debut 12-28          mois et jour où la partie commence (sinon 11-8)
    --ville Hornver        la ville où commencer (sinon la première par ordre alphabétique)
    --commerce grocery     remplit la bourse, achète une échoppe, y ouvre ce commerce le premier jour et reste en ville (avec --reglages services=alive)
    --passages 2           2 : rejoue tout et compare les faits montrés ; 1 : un seul passage
    --sortie page.html     où écrire la page lisible et son relevé .json (sinon node_modules/.cache/)
    --avec ancien.json     un relevé d'avant, montré à côté de celui-ci

Avant : \`supabase start\`, les règles du SRD dans la base locale (npm run ingest:srd), et les trois variables Supabase de la base locale dans l'environnement.`;

const args = process.argv.slice(2);
const option = (nom: string): string | undefined => (args.includes(`--${nom}`) ? args[args.indexOf(`--${nom}`) + 1] : undefined);
const entier = (nom: string, defaut: number, min: number, max: number): number => {
  const n = Number(option(nom) ?? defaut);
  if (!Number.isInteger(n) || n < min || n > max) throw new Error(`--${nom} attend un entier de ${min} à ${max}.`);
  return n;
};

const somme = (rs: readonly Requete[], f: (r: Requete) => number): number => rs.reduce((n, r) => n + f(r), 0);
const ecrit = (r: Requete): boolean => r.methode === "PATCH" || r.methode === "DELETE" || r.methode === "PUT" || (r.methode === "POST" && !r.cible.startsWith("rpc/") && !r.cible.startsWith("auth/"));

interface Passage {
  carteJson: unknown;
  carte: string;
  graine: number;
  annees: number;
  classe: string;
  jours: number;
  suivre: boolean;
  reglages: Record<string, string>;
  debut: { mois: number; jour: number };
  commerce: MetierDeCommerce | null;
  ville: string | undefined;
  regles: unknown;
}

async function jouerLaPartie(p: Passage): Promise<RelevePartie> {
  semer(p.graine);
  oublierLeFil();
  const { admin, userId } = await connecter(p.graine);
  let partie = await creerLaPartie({ carte: p.carteJson, graine: p.graine, annees: p.annees, classe: p.classe, ...p.debut, ...(p.ville ? { ville: p.ville } : {}), especes: [], reglages: p.reglages, ...(p.regles !== undefined ? { regles: p.regles } : {}) }, userId);
  const calendrier = await getCalendar(clientDuBanc(), partie.world.id);
  suivreLesPhrases(p.suivre);
  if (p.commerce) {
    // De quoi acheter les murs et installer l'atelier : le reste passe par les phrases du jeu.
    if (!(await bouger(clientDuBanc(), { pcEntityId: partie.entityId, campaignId: partie.campaignId, callerId: userId }, 20_000_000))) throw new Error("La bourse du banc n'a pas pu être remplie.");
  }
  const ecran = await relire(partie);
  const ville = await lireLaVilleDuBanc(partie, { id: ecran.scene.locationId, nom: ecran.scene.locationName });

  const tours: CoutDeTour[] = [];
  const jours: JourDuReleve[] = [];
  const parTable: RelevePartie["parTable"] = {};
  const empreinte = createHash("sha256");
  let morts = 0;
  let duJour: JourDuReleve["tours"] = [];
  const annee = (jour: number) => sceneCalendarDate(jour, calendrier)?.year ?? 0;
  let avant = ecran.scene;

  const genreDuTour = (t: TourJoue): GenreDeTour => {
    const { scene } = t.apres;
    if (annee(scene.time.day) !== annee(avant.time.day)) return "passage d'année";
    if (scene.weather?.season !== avant.weather?.season) return "changement de saison";
    if ((avant.voyage && !scene.voyage) || t.faits.some((f) => f.startsWith("Arrivée à "))) return "arrivée en ville";
    if (t.refus !== null) return "sans tour";
    if (scene.inCombat || avant.inCombat) return "combat";
    return scene.locationId !== avant.locationId || scene.roomName !== avant.roomName ? "déplacement" : "ordinaire";
  };
  const noter = (t: TourJoue): void => {
    const msBase = somme(t.requetes, (r) => r.ms);
    const scenes = t.requetes.filter((r) => r.cible === "scene_states");
    tours.push({
      jour: avant.time.day,
      genre: genreDuTour(t),
      phrase: t.phrase,
      requetes: t.requetes.length,
      vagues: t.requetes.filter((r) => r.ouvreUneVague).length,
      ecritures: t.requetes.filter(ecrit).length,
      octetsLus: somme(t.requetes, (r) => r.octetsLus),
      octetsEcrits: somme(t.requetes, (r) => r.octetsEcrits),
      msMoteur: t.ms - msBase,
      msBase,
      ecranRequetes: t.ecran.length,
      ecranOctets: somme(t.ecran, (r) => r.octetsLus),
      sceneOctets: Math.max(0, ...scenes.map((r) => Math.max(r.octetsLus, r.octetsEcrits))),
    });
    for (const r of [...t.requetes, ...t.ecran]) {
      const l = (parTable[r.cible] ??= { requetes: 0, octets: 0 });
      l.requetes += 1;
      l.octets += r.octetsLus;
    }
    // La phrase tapée n'est pas un fait du monde : le journal la répète après le nom du personnage.
    const phrases = [...new Set(t.faits.filter((f) => !f.endsWith(` : ${t.phrase}`)).flatMap(phrasesDuFait))];
    empreinte.update(JSON.stringify([t.phrase, t.refus, phrases]));
    duJour.push({ phrase: t.phrase, refus: t.refus, faits: phrases.map((texte) => ({ texte, ...(p.suivre ? sourceDe(texte) : { fonction: "", genre: null }) })) });
    avant = t.apres.scene;
  };

  const joueur: Joueur = { partie, ecran, ville, rng: new SeededRng(p.graine), noter, destination: null, ...(p.commerce ? { commerce: p.commerce } : {}), ...(p.regles !== undefined ? { chercheUnSort: true } : {}) };
  const debut = performance.now();
  for (let n = 1; n <= p.jours; n++) {
    const { scene } = joueur.ecran;
    duJour = [];
    changerDeJour();
    const vivant = await jouerUneJournee(joueur, n);
    releverLesRequetes();
    jours.push({ jour: n, date: sceneDateLabel(scene.time.day, calendrier) ?? `jour ${scene.time.day}`, saison: scene.weather?.season ?? null, lieu: scene.locationName, tours: duJour, croissance: await croissanceDuMonde(admin, partie.world.id, partie.campaignId) });
    if (!vivant) {
      morts += 1;
      partie = { ...(await prendreLaReleve(partie, p.classe, morts, joueur.ville.id)), nom: partie.nom };
      oublierLeFil();
      joueur.partie = partie;
      joueur.destination = null;
      joueur.ecran = await relire(partie);
      avant = joueur.ecran.scene;
    }
    if (n % 10 === 0 || n === p.jours) console.log(`  jour ${n} : ${tours.length} tours, ${Math.round((performance.now() - debut) / 1000)} s, ${Math.round(process.memoryUsage().heapUsed / 1e6)} Mo`);
  }
  suivreLesPhrases(false);
  return { __v: 1, carte: p.carte, graine: p.graine, classe: p.classe, annees: p.annees, empreinte: empreinte.digest("hex").slice(0, 16), morts, tours, jours, parTable };
}

async function main(): Promise<void> {
  if (args.includes("--aide")) {
    console.log(AIDE);
    return;
  }
  const fichier = option("carte");
  const debut = /^(\d{1,2})-(\d{1,2})$/.exec(option("debut") ?? "11-8");
  if (!debut) throw new Error("--debut attend un mois et un jour, comme 12-28.");
  const voulu = option("commerce");
  const commerce = METIERS_DE_COMMERCE.find((m) => m === voulu) ?? null;
  if (voulu && !commerce) throw new Error(`--commerce attend l'un de : ${METIERS_DE_COMMERCE.join(", ")}.`);
  const passage: Passage = {
    carteJson: fichier ? JSON.parse(readFileSync(fichier, "utf8")) : petiteCarte(),
    carte: fichier ? basename(fichier, ".json") : "petite carte",
    graine: entier("graine", 262, 1, 4_294_967_295),
    annees: entier("annees", 2_000, 10, 2_000),
    classe: option("classe") ?? "fighter",
    jours: entier("jours", 100, 1, 400),
    suivre: true,
    debut: { mois: Number(debut[1]), jour: Number(debut[2]) },
    commerce,
    ville: option("ville"),
    regles: option("regles") ? JSON.parse(readFileSync(option("regles")!, "utf8")) : undefined,
    reglages: Object.fromEntries((option("reglages") ?? "").split(",").filter(Boolean).map((r) => r.split("=") as [string, string])),
  };
  const passages = entier("passages", 2, 1, 2);
  // Le premier passage est mesuré sans suivi des phrases (il coûte du temps au moteur) ; le second les suit, et doit montrer les mêmes.
  console.log(`Banc de partie : ${passage.jours} jours sur « ${passage.carte} », graine ${passage.graine}, sans récit.`);
  const mesure = passages === 2 ? await jouerLaPartie({ ...passage, suivre: false }) : null;
  if (!mesure) console.log("Un seul passage suit les phrases : ses temps de moteur sont bien plus longs que ceux d'une vraie partie. Deux passages les mesurent sans suivi.");
  const suivi = await jouerLaPartie(passage);
  if (mesure && mesure.empreinte !== suivi.empreinte) {
    const ecart = suivi.jours.findIndex((j, i) => JSON.stringify(j.tours.map((t) => [t.phrase, t.faits.map((f) => f.texte)])) !== JSON.stringify(mesure.jours[i]?.tours.map((t) => [t.phrase, t.faits.map((f) => f.texte)])));
    const [a, b] = [mesure.jours[ecart], suivi.jours[ecart]].map((j) => (j?.tours ?? []).flatMap((t) => [`> ${t.phrase}`, ...t.faits.map((f) => f.texte)]));
    const ligne = (a ?? []).findIndex((l, i) => l !== b?.[i]);
    console.error(`ÉCART : les deux passages ne montrent pas les mêmes faits, à partir du jour ${ecart + 1}.\n  1 : ${a?.[ligne]}\n  2 : ${b?.[ligne]}`);
    process.exitCode = 1;
  } else if (mesure) console.log(`Deux passages, mêmes faits montrés (empreinte ${suivi.empreinte}).`);
  const releve: RelevePartie = mesure ? { ...suivi, tours: mesure.tours, parTable: mesure.parTable } : suivi;
  // Les courbes et le temps par couche viennent du même monde, simulé une fois de plus, hors de la base.
  const histoire = passer(mondeDeLaCarte(passage.carteJson, zAzgaarExport.parse(passage.carteJson)).world, passage.annees, { chrono: true });
  const n = (x: number) => Math.round(x).toLocaleString("fr-FR");
  console.log(`\n${"Tour".padEnd(22)} ${"nombre".padStart(7)} ${"requêtes".padStart(9)} ${"vagues".padStart(7)} ${"Ko lus".padStart(8)} ${"Ko écrits".padStart(9)} ${"moteur ms".padStart(10)}  (médianes)`);
  for (const l of coutsParGenre(releve.tours)) console.log(`${l.genre.padEnd(22)} ${n(l.tours).padStart(7)} ${n(l.requetes).padStart(9)} ${n(l.vagues).padStart(7)} ${n(l.octetsLus / 1024).padStart(8)} ${n(l.octetsEcrits / 1024).padStart(9)} ${n(l.msMoteur).padStart(10)}`);
  const total = (f: (t: CoutDeTour) => number) => releve.tours.reduce((s, t) => s + f(t), 0);
  console.log(`\nConsommé (base locale, rien en ligne) : ${n(total((t) => t.requetes + t.ecranRequetes))} requêtes, ${n(total((t) => t.octetsLus + t.ecranOctets) / 1_048_576)} Mo lus par passage.`);
  // V5-50 : avec des règles sans classes, aucun fait ne doit parler de classe, de niveau, de caractéristique ni d'emplacement.
  if (passage.regles !== undefined) {
    const fautifs = [...new Set(releve.jours.flatMap((j) => j.tours.flatMap((t) => t.faits.map((f) => f.texte).filter((x) => MOTS_DE_CLASSE.test(x)))))];
    console.log(`\nFaits qui parlent de classe, de niveau, de caractéristique ou d'emplacement : ${fautifs.length === 0 ? "aucun" : fautifs.length}.`);
    for (const x of fautifs.slice(0, 20)) console.log(`  ${x}`);
  }
  const { sortie, avec } = lireLesOptions(args.filter((a, i) => ["--sortie", "--avec"].includes(a) || ["--sortie", "--avec"].includes(args[i - 1] ?? "")));
  ecrireLeReleve("apercu-partie", { __v: 1, titre: `${passage.jours} jours joués sur « ${passage.carte} », graine ${passage.graine}, ${passage.annees} ans d'histoire`, quand: new Date().toLocaleDateString("fr-FR", { dateStyle: "long" }), courbes: courbesDe(histoire), temps: tempsDe(histoire), partie: releve }, { sortie, avec });
}

/** Le Charisme et la Sagesse ne se cherchent qu'avec leur majuscule ; « niveau » seulement suivi d'un nombre (le niveau d'une rivière se dit). */
const MOTS_DE_CLASSE = /(^|[^\p{L}])(Force|Dextérité|Constitution|Intelligence|Sagesse|Charisme)([^\p{L}]|$)|niveau \d|emplacements? de sort|dés? de vie|bonus de maîtrise|points? d.expérience/u;

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
