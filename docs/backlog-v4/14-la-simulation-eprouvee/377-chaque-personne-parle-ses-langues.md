# ☑ V4-377 — Chaque personne parle ses langues à elle (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Boucher le « reste » de V4-375 : aujourd'hui une personne parle comme la ville où elle est. Sur Anteau on n'est compris tout à fait que dans 18 % des villes, parce que personne, en face, ne parle deux langues (`specs/societes.md` §1.10 quater).

**Lignes directrices** (Fable, 31 décembre, d'après l'audit `docs/audit/2026-12-31-langues.md`).
1. Noyau pur, tests d'abord. `languesDeLaPersonne(personne, ville)` : déduites à graine fixe de ce qu'on sait déjà d'elle (son peuple et son archétype, `sceneLife.ts` ; son espèce ; sa charge), **jamais gardées**.
2. La table, fermée : la langue du foyer ; celle de commerce pour les métiers de la route et du comptoir (toujours) et une personne sur quatre dans une ville de mille âmes ; celle de cour pour qui tient une charge ; celle de rite pour le clergé ; celle des gens d'ici, à demi au moins, pour qui vient d'ailleurs.
3. Une ligne « Langues » écrite sur la fiche (bloc de stats) l'emporte : ce qui est écrit l'emporte sur ce qui est calculé.
4. `comprisDe(scene, pc, personne)` : la meilleure compréhension entre ses langues et celles du personnage. Les appels qui visent une personne nommée la lisent à la place de `comprisIci` : le jet social (`turnIntent.ts`), le comptoir (`comptoir.ts`). La foule garde `comprisIci` : coutumes, nouvelles, bruits.
5. Deux langues sœurs (même mère) se comprennent à demi ; `parentes` et le commentaire de `JOURS_D_UNE_LANGUE_PARENTE` disent la même chose.
6. À mi-chemin d'une leçon de langue, le personnage la comprend à demi (`etudesEtat.ts` : la leçon en cours suffit, rien de plus à garder).
7. Vaut aux crans `rules` et `peoples` ; rien au cran `simple`.

À ne pas faire : garder les langues d'une personne en base ; tirer avec un dé qui change d'un tour à l'autre ; toucher `comprisIci`.

**Critères d'acceptation**
- [x] La même personne a les mêmes langues à chaque tour et après « Annuler ce tour ».
- [x] Dans une ville dont le personnage ignore la langue, une personne du comptoir qui parle la langue de commerce marchande avec lui.
- [x] Remesuré sur Anteau : la part des villes où l'on trouve au moins une personne qui vous comprend tout à fait, écrite dans le ticket.
- [x] Aucune requête de plus par tour (`docs/QUOTAS.md`).

**Dépend de.** V4-375 ; V4-376 pour le cran `rules`.

**Ce qui a été fait** (31 décembre 2026). Aucune migration, aucune lecture de plus : la ligne « Langues » vient du bloc de stats que le tour lisait déjà.
- **Règles** : `src/core/rules/languesDUnePersonne.ts` (`languesDeLaPersonne`, `comprisDe`, `comprisAuComptoir`) ; les métiers qui parlent une langue de plus sont dans `src/core/worldgen/metiersQuiParlent.ts`.
- **Le test social** contre une personne nommée regarde ses langues à elle ; sans cible, la ville. **Le comptoir** : la personne qui le tient et que l'on a devant soi, la mieux comprise d'abord ; personne en vue, la ville.
- **Deux langues sœurs** se comprennent à demi, et la langue sœur s'apprend en 25 journées comme les autres parentes.
- **À mi-chemin d'une leçon**, on comprend à demi : la foule aussi, les voix comprises.
- Au cran des règles, une confidence vient plus vite à qui parle la langue **de cette personne** (V4-376 ne regardait que la ville).

**Mesuré sur Anteau** (681 villes, au cran *nées du monde*, trente villes de départ) : le personnage parle la langue des gens dans 20 % des villes ; il trouve en taverne au moins une personne qui le comprend tout à fait dans **34 %**. La limite est la langue de commerce : hors de sa région, elle change.

**Choix maison** : les métiers de la route et du comptoir comptent le personnel des lieux, qui sert tout le monde ; la garde parle la langue de cour ; « Commun » écrit seul sur une fiche, la ligne passe-partout des profils du SRD, s'ajoute aux langues déduites au lieu de les remplacer ; une personne du wiki sans place dans la ville a un foyer tiré parmi les peuples d'ici.

**Reste** : au comptoir, une ligne « Langues » écrite sur la fiche de qui vend n'est pas lue (il faudrait une lecture de plus).
