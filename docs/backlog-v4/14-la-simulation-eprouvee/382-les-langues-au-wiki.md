# ☑ V4-382 — Les langues au wiki : une page par langue, sa force, sa parenté, son histoire (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Rien ne montre les langues hors de la carte « Tes langues ». Une langue entendue devient une page du wiki, comme toute chose découverte.

**Lignes directrices** (Fable, 31 décembre, d'après l'audit `docs/audit/2026-12-31-langues.md`).
1. La page naît quand le personnage entend la langue pour la première fois (comme une ruine ou une figure, V3.2-200) ; elle ne dit que ce qu'il peut savoir.
2. Elle dit : qui la parle et où (les villes qu'il connaît), sa force en un mot (V4-380), sa mère et ses filles, si elle est morte, et sa ligne de vie tirée du journal (`language_shift`, `language_born`, `language_died`).
3. Au cran `rules`, une page par langue des règles entendue, avec son espèce d'origine ; pas d'histoire.
4. La page de la ville dit déjà ses langues : ajouter la part de chacune.
5. Cherche d'abord au catalogue (`docs/CHARTE-UI.md` §9) : le « tableau soigné » et la frise existent. Esquisses avec un exemple simple et un exemple riche ; le fil prend celle qu'il recommande.
6. Si la page demande un type de bloc nouveau qui exige une migration, arrête-toi et demande.

À ne pas faire : envoyer au client une langue que le personnage n'a pas entendue (règle 5) ; garder en base ce qui se déduit du résumé.

**Critères d'acceptation**
- [x] Une langue entendue a sa page ; une langue jamais entendue n'en a pas.
- [x] La planche du catalogue est à jour.

**Dépend de.** V4-380 pour la force et l'histoire ; V4-376 pour le cran `rules`.

**Fait** (31 décembre).
- Trois esquisses, avec un exemple simple et un exemple riche ; la A est codée : pastille, parenté, villes en tableau soigné, histoire en frise.
- Bloc `language`, sans migration, écrit à la première venue dans une ville (`pagesDesLangues.ts`). Il ne garde que des souvenirs ; tout le reste se relit dans le monde, borné par `pageDUneLangue.ts` avant l'envoi (règle 5).
- La page d'une ville dit les langues qu'on y a entendues et la part de chacune ; le bloc Ville du MJ les dit toutes.
- Une partie déjà commencée rattrape la ville où l'on est au tour suivant.
- La copie d'un monde pour une nouvelle partie laisse ces pages, et un lien de partage ne les montre pas.
- Une langue née ou morte dans l'histoire (V4-381) dit ses deux mères, l'année où elle est née et celle où plus aucune ville ne la parlait.

**Mesuré** à Anteau, mille ans, deux graines : la part de chaque langue, ville par ville, ajoute 0,6 ko au résumé des langues (9,1 ko pour une cible de 10).
