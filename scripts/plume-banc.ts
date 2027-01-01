// V4-312 (specs/plume-du-moteur.md §12) — le banc de lecture de la plume.
//
// Aucune base, aucun réseau, aucun modèle : une partie d'essai de trois cents
// heures passe par le vrai code du moteur, et le banc dit ce qu'on y relit, où
// la plume est pauvre, et quelles cibles sont tenues. Coût (QUOTAS) : nul.
//
// Lancement :
//   npm run plume:banc                                   trois cents heures, les vingt situations les plus pauvres
//   npm run plume:banc -- toutes                         toutes les situations sous leur cible (la commande de V4-314)
//   npm run plume:banc -- page [fichier.html] [graine] [sobre|apre|soutenu]   cent tours, deux combats et le même combat aux trois crans de violence et une liaison aux trois tons, à lire d'un coup, pour juger du ton
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CIBLES, compterLesMoules, jugerLesCibles, lesPlusPauvres, lireLaPartie, pourCent, TOURS_PAR_HEURE } from "../src/core/plume/banc";
import { REGISTRES_DU_RECIT } from "../src/core/campaigns/recit";
import { jouerLEssai } from "../src/core/plume/partieDEssai";
import { nuitDEssai } from "../src/core/plume/intimeDEssai";
import { jouerLesCombats } from "../src/core/plume/combatDEssai";
import { TOURNURES, TOURNURES_DE_L_INTIME, TOURNURES_DU_COMBAT } from "../src/i18n/plume";

/** V4-390 : le même combat aux trois crans, à lire côte à côte. */
const CRANS_DE_VIOLENCE = [["modest", "sobre"], ["romantic", "romancé"], ["raw", "cru"]] as const;

/** V4-388 : la même liaison aux trois tons. */
const TONS_DE_L_INTIME = [["modest", "pudique"], ["romantic", "romancé"], ["raw", "cru"]] as const;

const HEURES = 300;
const COMBATS = 30;
const [quoi, fichier = join(tmpdir(), "plume-lecture.html"), graine = "7", ton = "apre"] = process.argv.slice(2);
const registre = REGISTRES_DU_RECIT.find((r) => r === ton) ?? "apre";
if (quoi === "page") page(fichier, Number(graine));
else banc(quoi === "toutes" ? Infinity : 20);

function banc(combien: number) {
  const depart = performance.now();
  const partie = jouerLEssai(7, HEURES * TOURS_PAR_HEURE, "apre");
  const msParTour = (performance.now() - depart) / partie.length;
  const l = lireLaPartie(partie, TOURNURES);
  const situations = compterLesMoules(TOURNURES);
  const pauvres = lesPlusPauvres(situations, l.lectures);

  console.log(`${l.tours} tours (${HEURES} heures à ${TOURS_PAR_HEURE} tours), ${l.phrases} phrases, ${l.moules} moules, ${l.muets} tours sans texte.\n`);
  console.log("Relu dans les dix heures d'avant");
  console.table(l.tranches.map((t) => ({ heures: t.a === Infinity ? `${t.de} et plus` : `${t.de} à ${t.a}`, phrases: t.phrases, "même moule": pourCent(t.moulesRelus), "au mot près": pourCent(t.textesRelus) })));
  console.log(`${pauvres.length} situations sur ${situations.length} sous leur cible, la plus relue d'abord`);
  console.table(pauvres.slice(0, combien).map((s) => ({ situation: s.cle, moules: s.moules, cible: s.cible, lectures: s.lectures })));
  console.log("Les cibles (specs/plume-du-moteur.md §12)");
  console.table(jugerLesCibles(situations, l, msParTour).map((v) => ({ mesure: v.mesure, cible: v.cible, mesurée: v.mesuree, tenue: v.tenue ? "oui" : "non" })));

  // V4-314 : un seul ton ou une seule partie ne dit pas si la cible tient.
  console.log("Relu au mot près, aux trois tons et sur deux parties");
  console.table(REGISTRES_DU_RECIT.flatMap((ton) => [7, 42].map((g) => {
    const lue = ton === "apre" && g === 7 ? l : lireLaPartie(jouerLEssai(g, HEURES * TOURS_PAR_HEURE, ton), TOURNURES);
    return { ton, graine: g, "au mot près": pourCent(lue.textesRelus), "à moins de 20 tours": lue.reditesProches };
  })));

  const combats = lireLaPartie(jouerLesCombats(7, COMBATS, "apre"), TOURNURES_DU_COMBAT);
  const auCombat = compterLesMoules(TOURNURES_DU_COMBAT);
  const maigres = lesPlusPauvres(auCombat, combats.lectures);
  console.log(`Le combat : ${COMBATS} combats de dix rounds à la suite, ${combats.phrases} phrases, ${combats.reditesProches} relues au mot près à moins de ${CIBLES.toursSansRedite} rounds`);
  console.log(`${maigres.length} situations sur ${auCombat.length} sous leur cible, la plus relue d'abord`);
  console.table(maigres.slice(0, combien).map((s) => ({ situation: s.cle, moules: s.moules, cible: s.cible, lectures: s.lectures })));

  // V4-389 : l'intime a son compteur ; la partie d'essai ne le joue pas.
  const intime = compterLesMoules(TOURNURES_DE_L_INTIME);
  const aEcrire = lesPlusPauvres(intime, new Map());
  console.log(`L'intime : ${aEcrire.length} situations sur ${intime.length} sous leur cible`);
  if (aEcrire.length > 0) console.table(aEcrire.slice(0, combien).map((s) => ({ situation: s.cle, moules: s.moules, cible: s.cible })));
}

function page(chemin: string, g: number) {
  const net = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const partie = [...jouerLEssai(g, 100, registre), ...jouerLesCombats(g, 2, registre), ...CRANS_DE_VIOLENCE.flatMap(([cran, nom]) => jouerLesCombats(g, 1, registre, cran, true).map((t) => ({ ...t, lieu: `Le même combat, violence au cran ${nom}` }))), ...TONS_DE_L_INTIME.flatMap(([cran, nom]) => nuitDEssai(g, cran, registre).map((t) => ({ ...t, lieu: `La même liaison, au ton ${nom}` })))];
  const muets = partie.filter((t) => !t.texte && !t.replique).length;
  const lignes = partie.map((t, i) => {
    const titre = i === 0 || partie[i - 1]!.lieu !== t.lieu ? `<h2>${net(t.lieu)}</h2>` : "";
    const causes = t.causes.length > 0 ? `<small>${net(t.causes.map((c) => `${c.champ} : ${c.cause}`).join(" · "))}</small>` : "";
    const texte = t.texte ? `<p>${net(t.texte)}</p>${causes}` : "";
    const dit = t.replique ? `<p class="dit"><b>${net(t.replique.qui)}</b> « ${net(t.replique.texte)} »</p>` : "";
    return `${titre}<section><small>${i + 1} · jour ${t.jour}, ${t.heure} h · ${net(t.action)}</small>${texte}${dit}${texte || dit ? "" : '<p class="muet">Rien ne bouge : pas de texte.</p>'}</section>`;
  });
  writeFileSync(
    chemin,
    `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>La plume : page de lecture</title>
<style>:root{color-scheme:light dark}body{font:18px/1.6 Georgia,serif;max-width:42rem;margin:0 auto;padding:1.5rem 1rem 4rem}h1{font-size:1.5rem;line-height:1.25}h2{font-size:1.15rem;margin:2.5rem 0 .5rem;border-bottom:1px solid #8886;padding-bottom:.25rem}section{margin:0 0 1.1rem}small{font:13px/1.4 system-ui,sans-serif;opacity:.7}p{margin:.15rem 0}.dit{margin-left:1.2rem}.muet{opacity:.6;font-style:italic}</style>
<h1>La plume du moteur : ${partie.length} tours à lire</h1>
<p>Partie d'essai tirée à la graine ${g}, au registre « ${registre} », sans modèle d'IA. En petit : ce que fait le personnage. Dessous : ce que le moteur écrit. ${muets} tours sur ${partie.length} n'ont pas de texte.</p>
${lignes.join("\n")}</html>\n`
  );
  console.log(`${partie.length} tours, ${muets} sans texte : ${chemin}`);
}
