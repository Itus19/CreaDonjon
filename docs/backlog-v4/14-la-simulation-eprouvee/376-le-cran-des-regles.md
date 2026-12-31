# ☐ V4-376 — Les langues comme dans les règles : le commun partout, la langue de chaque espèce, les langues rares (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le réglage que l'auteur attend pour jouer à la manière de D&D 2024, et qui n'existe pas : `langues` gagne un cran `rules`, entre `simple` et `peoples` (`specs/societes.md` §1.10 ter, ADR 0216).

**Lignes directrices** (Fable, 31 décembre, d'après l'audit `docs/audit/2026-12-31-langues.md`).
1. Noyau pur, tests d'abord. `CRANS_DE_LANGUES` devient `simple`, `rules`, `peoples` ; le défaut ne bouge pas.
2. La liste des langues des règles passe en données (`data/srd/`), relue contre `data/srd/en-source/srd-5.2.1-en.txt` : dix courantes, neuf rares, chacune avec son espèce d'origine. `SRD_LANGUAGES` et `ESPECE_DE_LA_LANGUE` en sortent ; il manque aujourd'hui la langue des signes commune, le druidique, l'argot des voleurs, et le gobelin côté espèce.
3. `parlersDeLaVilleSelonLesRegles(ville)` rend un `ParlersDeVille` sans rien lire de l'histoire : commerce et cour = le commun ; gens = la langue de l'espèce la plus nombreuse (`ancestry.peoples[].species`) si elle en a une, sinon le commun ; les autres espèces visibles ajoutent la leur. Rien n'est écrit au résumé d'histoire.
4. Le personnage parle les langues de sa fiche (`ctx.languages`), le commun compris ; `languesDeDepart` ne tire rien à ce cran.
5. `comprisIci` : avec le commun, « tout à fait » pour les coûts (pas de désavantage, on marchande, coutumes entières), sauf dans un hameau sans route dont l'espèce n'est pas la sienne : à demi.
6. Parler la langue des gens d'ici : la voix `market` se tient dans cette langue (`paroleEnVille.ts`) et n'atteint que qui la parle ; une confidence demande un cran de confiance de moins (`conversation.ts`).
7. Apprendre une langue : la règle de V4-345, inchangée ; l'enseigne quelqu'un d'ici qui la parle.
8. Écran : le réglage « Les langues » a trois choix et leurs aides (`messages/`) ; la carte « Tes langues » (`CarteAGestes`) montre les langues de la fiche. Aucun élément nouveau.

À ne pas faire : inventer une langue ou un nom à ce cran ; toucher au cran `peoples` ; donner un bonus chiffré à une langue (le SRD n'en donne pas).

**Critères d'acceptation**
- [ ] Aux crans `simple` et `peoples`, rien ne change (tests existants verts sans retouche).
- [ ] Au cran `rules`, un personnage qui parle le commun n'a aucun désavantage dans une ville sur une route.
- [ ] Dans une ville à majorité naine, la voix du marché n'arrive qu'à qui parle nain.
- [ ] Les dix-neuf langues du SRD 5.2.1 se choisissent à la création.

**Choix maison à valider** : points 5 et 6.

**Dépend de.** V4-375.
