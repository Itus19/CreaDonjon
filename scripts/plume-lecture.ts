// V4-304 (docs/audit/2026-12-30-recit-sans-ia.md §5.1) — la page de lecture de
// la plume : cent tours d'une partie d'essai, à lire d'un coup pour juger du
// ton. Aucune base, aucun modèle ; le texte vient du vrai code du moteur.
//
// Lancement : npm run plume:lecture -- [fichier.html] [graine] [tours]
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { jouerLEssai } from "../src/core/plume/partieDEssai";

const [fichier = join(tmpdir(), "plume-lecture.html"), graine = "7", tours = "100"] = process.argv.slice(2);
const net = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const partie = jouerLEssai(Number(graine), Number(tours));
const muets = partie.filter((t) => !t.texte && !t.replique).length;
const lignes = partie.map((t, i) => {
  const titre = i === 0 || partie[i - 1]!.lieu !== t.lieu ? `<h2>${net(t.lieu)}</h2>` : "";
  const texte = t.texte ? `<p>${net(t.texte)}</p>` : "";
  const dit = t.replique ? `<p class="dit"><b>${net(t.replique.qui)}</b> « ${net(t.replique.texte)} »</p>` : "";
  return `${titre}<section><small>${i + 1} · jour ${t.jour}, ${t.heure} h · ${net(t.action)}</small>${texte}${dit}${texte || dit ? "" : '<p class="muet">Rien ne bouge : pas de texte.</p>'}</section>`;
});

writeFileSync(
  fichier,
  `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>La plume : page de lecture</title>
<style>:root{color-scheme:light dark}body{font:18px/1.6 Georgia,serif;max-width:42rem;margin:0 auto;padding:1.5rem 1rem 4rem}h1{font-size:1.5rem;line-height:1.25}h2{font-size:1.15rem;margin:2.5rem 0 .5rem;border-bottom:1px solid #8886;padding-bottom:.25rem}section{margin:0 0 1.1rem}small{font:13px/1.4 system-ui,sans-serif;opacity:.7}p{margin:.15rem 0}.dit{margin-left:1.2rem}.muet{opacity:.6;font-style:italic}</style>
<h1>La plume du moteur : ${partie.length} tours à lire</h1>
<p>Partie d'essai tirée à la graine ${net(graine)}, sans modèle d'IA. En petit : ce que fait le personnage. Dessous : ce que le moteur écrit. ${muets} tours sur ${partie.length} n'ont pas de texte.</p>
${lignes.join("\n")}</html>\n`
);
console.log(`${partie.length} tours, ${muets} sans texte : ${fichier}`);
