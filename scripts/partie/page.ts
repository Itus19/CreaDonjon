import { readFileSync } from "node:fs";
import type { Passage, Resultat, Verification } from "../../src/core/worldgen/history/sim/coherence";
import { COUCHES } from "../../src/core/worldgen/history/sim/couches";
import { coutsParGenre, couchesMuettes, faitsParOrigine, type RelevePartie } from "./releve";
import { RANGEMENT } from "./rangement";

/**
 * V4-262 — La page lisible des bancs (`apercu:partie`, `apercu:coherence`,
 * `apercu:budget`) : un fichier HTML seul, sans serveur ni dépendance. Avec
 * deux relevés, chaque figure et chaque tableau montre les deux.
 */
export interface Courbe {
  cle: string;
  titre: string;
  unite: string;
  /** Un point tous les `pas` ans, depuis `debut`. */
  debut: number;
  pas: number;
  points: number[];
}
export interface MesureDeCoherence extends Pick<Resultat, "cle" | "libelle" | "valeur" | "fourchette" | "ecart" | "pourcent" | "detail"> {
  theme: string;
}
export interface Releve {
  __v: 1;
  titre: string;
  quand: string;
  courbes?: Courbe[];
  coherence?: MesureDeCoherence[];
  temps?: { couche: string; ms: number }[];
  partie?: RelevePartie;
}

const POINTS = 200;

/** Les courbes d'une histoire simulée : ce que le relevé du banc et le journal disent, année par année, puis moyenné. */
export function courbesDe(p: Passage): Courbe[] {
  const { releve, sim, annees } = p;
  const debut = sim.startYear;
  const actifs = (genre: string): Float64Array => {
    const parAn = new Float64Array(annees);
    for (const e of sim.journal as readonly { kind: string; year: number; endYear?: number | null; siteIds?: readonly string[] }[]) {
      if (e.kind !== genre) continue;
      for (let a = Math.max(0, e.year - debut); a <= Math.min(annees - 1, (e.endYear ?? sim.state.presentYear) - debut); a++) parAn[a]! += genre === "famine" ? (e.siteIds?.length ?? 1) : 1;
    }
    return parAn;
  };
  const richesse = new Float64Array(annees);
  for (let a = 0; a < annees; a++) {
    let total = 0;
    let villes = 0;
    for (let i = 0; i < releve.n; i++) {
      const r = releve.richesse[a * releve.n + i]!;
      if (r > 0) villes += 1;
      total += r;
    }
    richesse[a] = villes === 0 ? 0 : total / villes;
  }
  const pas = Math.max(1, Math.ceil(annees / POINTS));
  const courbe = (cle: string, titre: string, unite: string, parAn: Float64Array): Courbe => ({
    cle,
    titre,
    unite,
    debut,
    pas,
    points: Array.from({ length: Math.ceil(annees / pas) }, (_, k) => {
      const tranche = parAn.slice(k * pas, (k + 1) * pas);
      return Number((tranche.reduce((s, v) => s + v, 0) / tranche.length).toPrecision(5));
    }),
  });
  return [
    courbe("population", "Population du monde", "personnes", releve.pop),
    courbe("richesse", "Richesse moyenne d'une ville", "indice (1 : ordinaire)", richesse),
    courbe("guerres", "États en guerre", "% des États vivants", releve.enGuerre.map((v) => 100 * v)),
    courbe("famines", "Famines en cours", "villes touchées", actifs("famine")),
    courbe("bandes", "Bandes en vie", "bandes", actifs("band")),
  ];
}

export function mesuresDe(theme: string, v: Verification, r: Resultat): MesureDeCoherence {
  return { theme, cle: v.cle, libelle: v.libelle, valeur: r.valeur, fourchette: r.fourchette, ecart: r.ecart, pourcent: r.pourcent, ...(r.detail ? { detail: r.detail } : {}) };
}

export const tempsDe = (p: Passage): { couche: string; ms: number }[] => COUCHES.flatMap((c) => (p.chrono?.[c] === undefined ? [] : [{ couche: c, ms: p.chrono[c]! }]));

const html = (t: string): string => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const nombre = (x: number, decimales = 0): string => x.toLocaleString("fr-FR", { maximumFractionDigits: decimales });
const court = (x: number): string => (Math.abs(x) >= 1e6 ? `${nombre(x / 1e6, 1)} M` : Math.abs(x) >= 1e4 ? `${nombre(x / 1e3)} k` : nombre(x, Math.abs(x) < 10 ? 2 : 0));
const ko = (octets: number): string => `${nombre(octets / 1024)} ko`;
const LETTRES = ["A", "B"] as const;

const L = 560;
const H = 190;
const MARGE = { g: 52, d: 12, h: 10, b: 24 };

function rondAuDessus(x: number): number {
  if (x <= 0) return 1;
  const dix = 10 ** Math.floor(Math.log10(x));
  return [1, 2, 2.5, 5, 10].map((m) => m * dix).find((m) => m >= x) ?? x;
}

/** Une figure par grandeur, une ligne par relevé : jamais deux échelles sur une même figure. */
function figure(titre: string, unite: string, series: readonly { nom: string; xs: number[]; ys: number[] }[], libelleX: (x: number) => string): string {
  const xs = series.flatMap((s) => s.xs);
  if (xs.length === 0) return "";
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const haut = rondAuDessus(Math.max(...series.flatMap((s) => s.ys)));
  const px = (x: number) => MARGE.g + ((x - x0) / Math.max(1, x1 - x0)) * (L - MARGE.g - MARGE.d);
  const py = (y: number) => MARGE.h + (1 - y / haut) * (H - MARGE.h - MARGE.b);
  const grille = [0, 0.5, 1].map((f) => `<line class="grille" x1="${MARGE.g}" x2="${L - MARGE.d}" y1="${py(f * haut)}" y2="${py(f * haut)}"/><text class="axe" x="${MARGE.g - 6}" y="${py(f * haut) + 4}" text-anchor="end">${court(f * haut)}</text>`).join("");
  const reperes = [x0, Math.round((x0 + x1) / 2), x1].map((x, i) => `<text class="axe" x="${px(x)}" y="${H - 6}" text-anchor="${["start", "middle", "end"][i]}">${html(libelleX(x))}</text>`).join("");
  const lignes = series.map((s, i) => `<polyline class="serie s${i}" points="${s.xs.map((x, k) => `${px(x).toFixed(1)},${py(s.ys[k]!).toFixed(1)}`).join(" ")}"/>`).join("");
  const donnees = JSON.stringify({ x0, x1, g: MARGE.g, d: MARGE.d, l: L, series: series.map((s) => ({ nom: s.nom, x: s.xs, t: s.xs.map(libelleX), v: s.ys.map(court) })) });
  return `<figure><figcaption>${html(titre)} <span>${html(unite)}</span></figcaption><svg viewBox="0 0 ${L} ${H}" role="img" aria-label="${html(`${titre}, ${unite}`)}" data-figure="${html(donnees)}">${grille}${reperes}${lignes}<line class="curseur" y1="${MARGE.h}" y2="${H - MARGE.b}" visibility="hidden"/></svg></figure>`;
}

const tableau = (entetes: readonly string[], lignes: readonly (readonly string[])[], nombres: readonly number[] = []): string =>
  `<div class="defile"><table><thead><tr>${entetes.map((e, i) => `<th${nombres.includes(i) ? ' class="n"' : ""}>${html(e)}</th>`).join("")}</tr></thead><tbody>${lignes.map((l) => `<tr>${l.map((c, i) => `<td${nombres.includes(i) ? ' class="n"' : ""}>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;

const section = (titre: string, intro: string, corps: string): string => (corps === "" ? "" : `<section><h2>${html(titre)}</h2>${intro ? `<p class="intro">${html(intro)}</p>` : ""}${corps}</section>`);
/** Une colonne par relevé : le même tableau, côte à côte. */
const cote = (releves: readonly Releve[], rendre: (r: Releve) => string): string => {
  const rendus = releves.map(rendre);
  if (rendus.every((r) => r === "")) return "";
  if (releves.length === 1) return rendus[0]!;
  return `<div class="cote">${rendus.map((r, i) => `<div><h3><i class="puce s${i}"></i>${LETTRES[i]}</h3>${r || "<p>Ce relevé n'a pas cette partie.</p>"}</div>`).join("")}</div>`;
};

function histoire(releves: readonly Releve[]): string {
  const cles = [...new Map(releves.flatMap((r) => r.courbes ?? []).map((c) => [c.cle, c])).values()];
  return cles
    .map((c) => {
      const series = releves.flatMap((r, i) => (r.courbes ?? []).filter((x) => x.cle === c.cle).map((x) => ({ nom: releves.length > 1 ? LETTRES[i]! : c.titre, xs: x.points.map((_, k) => x.debut + k * x.pas), ys: x.points })));
      return figure(c.titre, c.unite, series, (x) => `an ${x}`);
    })
    .join("");
}

const valeur = (m: MesureDeCoherence, v: number | null | undefined): string => (v === null || v === undefined ? "sans objet" : m.pourcent ? `${nombre(100 * v, 2)} %` : nombre(v, 2));
function fourchette(m: MesureDeCoherence): string {
  const { min, max } = m.fourchette;
  if (min === undefined && max === undefined) return "lue sans juger";
  if (min === undefined) return `au plus ${valeur(m, max)}`;
  return max === undefined ? `au moins ${valeur(m, min)}` : `${valeur(m, min)} à ${valeur(m, max)}`;
}
/** Où tombe la valeur par rapport à sa fourchette : la bande est la fourchette, le trait la valeur. */
function jauge(m: MesureDeCoherence): string {
  const { min, max } = m.fourchette;
  if (m.valeur === null || (min === undefined && max === undefined)) return "";
  const bas = min ?? 0;
  const borneHaute = max ?? Math.max(bas * 2, m.valeur);
  const etendue = Math.max(borneHaute * 1.4, m.valeur * 1.05, 1e-9);
  const x = (v: number) => Math.max(0, Math.min(120, (120 * v) / etendue)).toFixed(1);
  return `<svg class="jauge" viewBox="0 0 120 14" aria-hidden="true"><rect class="piste" y="4" width="120" height="6" rx="3"/><rect class="bande" x="${x(bas)}" y="4" width="${Math.max(2, Number(x(max ?? etendue)) - Number(x(bas))).toFixed(1)}" height="6" rx="3"/><rect class="trait${m.ecart ? " ecart" : ""}" x="${Math.min(117, Number(x(m.valeur)))}" y="0" width="3" height="14" rx="1.5"/></svg>`;
}
function coherence(releves: readonly Releve[]): string {
  const toutes = [...new Map(releves.flatMap((r) => r.coherence ?? []).map((m) => [m.cle, m])).values()];
  const dans = releves.map((r) => new Map((r.coherence ?? []).map((m) => [m.cle, m])));
  const enEcart = (cle: string) => dans.some((d) => d.get(cle)?.ecart);
  const ligne = (m: MesureDeCoherence): string[] => [
    `<b>${html(m.libelle)}</b><small>${html(m.cle)}${m.detail && enEcart(m.cle) ? ` · ${html(m.detail)}` : ""}</small>`,
    `<span class="n">${html(fourchette(m))}</span>`,
    ...dans.flatMap((d) => {
      const ici = d.get(m.cle);
      return [ici ? `${html(valeur(ici, ici.valeur))}${ici.ecart ? ' <strong class="faute">▲ écart</strong>' : ""}` : "", ici ? jauge(ici) : ""];
    }),
  ];
  if (toutes.length === 0) return "";
  const entetes = ["Mesure", "Fourchette", ...releves.flatMap((_, i) => [releves.length > 1 ? `Valeur ${LETTRES[i]}` : "Valeur", ""])];
  const n = releves.map((_, i) => 2 + 2 * i);
  const fautes = toutes.filter((m) => enEcart(m.cle));
  return `<h3>${fautes.length === 0 ? "Aucun écart" : `${fautes.length} mesure${fautes.length > 1 ? "s" : ""} en écart`}</h3>${fautes.length > 0 ? tableau(entetes, fautes.map(ligne), n) : ""}<details><summary>Les ${toutes.length - fautes.length} autres mesures</summary>${tableau(entetes, toutes.filter((m) => !enEcart(m.cle)).map(ligne), n)}</details>`;
}

const barres = (lignes: readonly { nom: string; v: number; texte: string }[], i: number): string => {
  const max = Math.max(1e-9, ...lignes.map((l) => l.v));
  return `<div class="barres">${lignes.map((l) => `<span>${html(l.nom)}</span><span class="piste-barre"><i class="s${i}" style="width:${((100 * l.v) / max).toFixed(1)}%"></i></span><span class="n">${html(l.texte)}</span>`).join("")}</div>`;
};
/** Les noms des couches, tels qu'on les lit : leurs clés n'ont pas d'accents. */
const NOM_DE_COUCHE: Readonly<Record<string, string>> = {
  recoltes: "récoltes", economie: "économie", edits: "édits", regnes: "règnes", moeurs: "mœurs", reponses: "réponses", societe: "société",
};
const nomDeCouche = (c: string): string => NOM_DE_COUCHE[c] ?? c;

const temps = (releves: readonly Releve[]): string => cote(releves, (r) => (r.temps && r.temps.length > 0 ? `<p>${nombre(r.temps.reduce((s, t) => s + t.ms, 0) / 1000, 2)} s pour toute l'histoire.</p>${barres([...r.temps].sort((a, b) => b.ms - a.ms).map((t) => ({ nom: nomDeCouche(t.couche), v: t.ms, texte: `${nombre(t.ms)} ms` })), releves.indexOf(r))}` : ""));

const couts = (releves: readonly Releve[]): string =>
  cote(releves, (r) =>
    r.partie
      ? tableau(
          ["Tour", "Nombre", "Requêtes", "Le pire", "Allers-retours", "Écritures", "Lu", "Écrit", "Moteur", "Relire l'écran"],
          coutsParGenre(r.partie.tours).map((l) => [html(l.genre), nombre(l.tours), nombre(l.requetes), nombre(l.requetesMax), nombre(l.vagues), nombre(l.ecritures), ko(l.octetsLus), ko(l.octetsEcrits), `${nombre(l.msMoteur)} ms`, `${nombre(l.ecranRequetes)} req., ${ko(l.ecranOctets)}`]),
          [1, 2, 3, 4, 5, 6, 7, 8, 9],
        )
      : "",
  );

function croissance(releves: readonly Releve[]): string {
  const courbe = (titre: string, unite: string, f: (j: RelevePartie["jours"][number]) => number) =>
    figure(titre, unite, releves.flatMap((r, i) => (r.partie ? [{ nom: releves.length > 1 ? LETTRES[i]! : titre, xs: r.partie.jours.map((j) => j.jour), ys: r.partie.jours.map(f) }] : [])), (x) => `jour ${x}`);
  return courbe("Révisions gardées", "lignes de entity_revisions", (j) => j.croissance.revisions) + courbe("Journal de séance", "lignes de session_events", (j) => j.croissance.evenements) + courbe("Monde simulé", "ko du bloc generated_world", (j) => j.croissance.mondeOctets / 1024);
}

const couches = (releves: readonly Releve[]): string =>
  cote(releves, (r) => {
    if (!r.partie) return "";
    const lignes = faitsParOrigine(r.partie.jours, RANGEMENT);
    const muettes = couchesMuettes(lignes);
    return `${tableau(["Ce qui le produit", "Montrés", "Différents", "Dès le jour", "Un exemple"], lignes.map((l) => [`<b>${html(nomDeCouche(l.origine))}</b>${(COUCHES as readonly string[]).includes(l.origine) ? "<small>couche du pas annuel</small>" : ""}`, nombre(l.montres), nombre(l.distincts), String(l.premierJour), html(l.exemple)]), [1, 2, 3])}<p><strong>${muettes.length} couches sur ${COUCHES.length} n'ont rien montré en ${r.partie.jours.length} jours :</strong> ${html(muettes.map(nomDeCouche).join(", ") || "aucune")}.</p>`;
  });

const journal = (releves: readonly Releve[]): string =>
  cote(releves, (r) =>
    (r.partie?.jours ?? [])
      .map((j) => `<details><summary>Jour ${j.jour} · ${html(j.date)} · ${html(j.lieu)} <span>${j.tours.length} tours, ${j.tours.reduce((n, t) => n + t.faits.length, 0)} phrases</span></summary>${j.tours.map((t) => `<p class="dit">${html(t.phrase)}</p>${t.refus ? `<p class="refus">${html(t.refus)}</p>` : ""}<ul>${t.faits.map((f) => `<li title="${html(`${f.fonction}${f.genre ? ` · ${f.genre}` : ""}`)}">${html(f.texte)}</li>`).join("")}</ul>`).join("")}</details>`)
      .join(""),
  );

/** Les jetons de l'app (`src/styles/tokens.css`) : la page en prend les couleurs, claire ou sombre selon le poste. */
const STYLE = `
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 system-ui,sans-serif}
main{max-width:1240px;margin:0 auto;padding:32px 20px 80px}
h1{font-size:26px;margin:0 0 4px}h2{font-size:19px;margin:0 0 4px}h3{font-size:15px;margin:12px 0 8px}
section{margin-top:28px;padding:18px;background:var(--panel);border:1px solid var(--edge);border-radius:12px}
.intro,.sous,small,figcaption span,summary span{color:var(--ink-soft)}.intro{margin:0 0 12px;max-width:75ch}
small{display:block;font-size:12px}
.figures{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,360px),1fr));gap:16px}figure{margin:0}figcaption{font-weight:600}figcaption span{font-weight:400}
svg{display:block;width:100%;height:auto}.grille{stroke:var(--edge)}.axe{fill:var(--ink-soft);font-size:12px}
.serie{fill:none;stroke-width:2;stroke-linejoin:round}.serie.s0{stroke:var(--serie-a)}.serie.s1{stroke:var(--serie-b)}.curseur{stroke:var(--ink-soft)}
i.s0{background:var(--serie-a)}i.s1{background:var(--serie-b)}.puce{display:inline-block;width:14px;height:4px;border-radius:2px;margin-right:6px;vertical-align:middle}
.defile{overflow-x:auto}table{border-collapse:collapse;width:100%}th,td{padding:6px 10px;text-align:left;vertical-align:top;border-bottom:1px solid var(--edge)}th{font-size:13px;color:var(--ink-soft);font-weight:600}
.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}.faute{color:var(--danger);white-space:nowrap}
.jauge{width:120px;min-width:120px;margin-top:5px}.piste{fill:var(--panel-sunken)}.bande{fill:var(--ink-muted);opacity:.55}.trait{fill:var(--ink)}.trait.ecart{fill:var(--danger)}
.barres{display:grid;grid-template-columns:max-content 1fr max-content;gap:4px 10px;align-items:center}.piste-barre i{display:block;height:12px;border-radius:0 4px 4px 0;min-width:2px}
.cote{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,480px),1fr));gap:24px}.cote>div{min-width:0}
details{border-top:1px solid var(--edge)}summary{cursor:pointer;padding:8px 0}.dit{margin:10px 0 2px;font-weight:600}.refus{margin:0;color:var(--ink-soft)}ul{margin:2px 0 8px;padding-left:20px}
#bulle{position:fixed;pointer-events:none;background:var(--panel-raised);border:1px solid var(--edge-strong);border-radius:8px;padding:6px 10px;font-size:13px;white-space:pre-line}`;

const SCRIPT = `
const bulle=document.getElementById("bulle");
if(matchMedia("(prefers-color-scheme: light)").matches)document.documentElement.dataset.mode="light";
for(const svg of document.querySelectorAll("svg[data-figure]")){
  const f=JSON.parse(svg.dataset.figure),trait=svg.querySelector(".curseur");
  svg.addEventListener("pointermove",e=>{
    const r=svg.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*f.l,vise=f.x0+(x-f.g)/(f.l-f.g-f.d)*(f.x1-f.x0);
    const lus=f.series.map(s=>{let k=0;s.x.forEach((v,i)=>{if(Math.abs(v-vise)<Math.abs(s.x[k]-vise))k=i});return{s,k}});
    const p=f.g+(lus[0].s.x[lus[0].k]-f.x0)/Math.max(1,f.x1-f.x0)*(f.l-f.g-f.d);
    trait.setAttribute("x1",p);trait.setAttribute("x2",p);trait.setAttribute("visibility","visible");
    bulle.textContent=lus[0].s.t[lus[0].k]+"\\n"+lus.map(({s,k})=>(lus.length>1?s.nom+" : ":"")+s.v[k]).join("\\n");
    bulle.hidden=false;bulle.style.left=Math.min(e.clientX+14,innerWidth-170)+"px";bulle.style.top=e.clientY+14+"px";
  });
  svg.addEventListener("pointerleave",()=>{bulle.hidden=true;trait.setAttribute("visibility","hidden")});
}`;

export function pageDuReleve(releves: readonly [Releve] | readonly [Releve, Releve]): string {
  const jetons = readFileSync("src/styles/tokens.css", "utf8");
  const corps = [
    section("Le monde au fil de l'histoire", "Une seule histoire simulée, celle de la première graine ; chaque point est une moyenne sur quelques années.", ((f) => (f ? `<div class="figures">${f}</div>` : ""))(histoire(releves))),
    section("Le monde est-il plausible ?", "Chaque mesure du banc de cohérence, avec la fourchette attendue (la bande) et la valeur trouvée (le trait).", coherence(releves)),
    section("Le temps par couche", "Ce que chaque couche du pas annuel prend sur toute l'histoire.", temps(releves)),
    section("Ce que coûte un tour", "Les médianes d'une partie jouée au cran « sans récit ». Les allers-retours sont les requêtes qui en attendent une autre : c'est ce que la distance à la base fait attendre.", couts(releves)),
    section("Ce que la partie laisse en base", "Relevé en fin de chaque journée de jeu.", releves.some((r) => r.partie) ? `<div class="figures">${croissance(releves)}</div>` : ""),
    section("Ce qui s'est montré, et d'où cela vient", "Chaque phrase montrée, rangée par la couche du monde simulé qui l'a produite, ou par ce qui la produit d'autre.", couches(releves)),
    section("Le journal des jours", "Ce que la personne qui joue aurait tapé et lu. Passer sur une phrase dit quelle fonction l'a écrite.", journal(releves)),
  ].join("");
  const tetes = releves.map((r, i) => `<p class="sous">${releves.length > 1 ? `<i class="puce s${i}"></i><b>${LETTRES[i]}</b> · ` : ""}${html(r.titre)} · relevé du ${html(r.quand)}</p>`).join("");
  return `<!DOCTYPE html><html lang="fr" data-mode="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Relevé des bancs</title><style>${jetons}
:root{--serie-a:oklch(0.70 0.14 295);--serie-b:oklch(0.62 0.13 60)}:root[data-mode="light"]{--serie-a:oklch(0.52 0.19 295);--serie-b:oklch(0.62 0.14 60)}${STYLE}</style></head><body><main><h1>Relevé des bancs</h1>${tetes}${corps}</main><div id="bulle" hidden></div><script>${SCRIPT}</script></body></html>`;
}
