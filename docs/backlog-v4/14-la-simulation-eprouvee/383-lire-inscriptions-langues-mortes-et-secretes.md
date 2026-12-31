# ☑ V4-383 — Lire : les inscriptions, les langues mortes et les langues secrètes (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'écrit n'a de langue que dans les livres (V4-345). Les langues rares et secrètes des règles (druidique, argot des voleurs, langue des signes) ne font rien en jeu.

**Lignes directrices** (Fable, 31 décembre, d'après l'audit `docs/audit/2026-12-31-langues.md`).
1. Une inscription a une langue : les indices des énigmes (V4-358), les placards (V4-348), les stèles des ruines. `saitLire` (V4-345) décide, un scribe traduit là où il y en a.
2. Dans une ruine, la langue de l'inscription est celle que la ville parlait à sa chute (V4-381 au cran `peoples` ; au cran `rules`, celle de l'espèce qui l'a bâtie).
3. L'argot des voleurs : il vaut un cran de confiance auprès du milieu (§6, `envers`), et fait lire les marques d'une maison sûre.
4. Le druidique : il fait lire les marques laissées dans la nature, un danger ou une source sur la route (`voyages`).
5. La langue des signes commune : parler sans bruit à qui la connaît (pas de test de Discrétion perdu en parlant).
6. Une énigme garde toujours un autre chemin que la lecture (règle de V4-291).

À ne pas faire : faire d'une langue une clé unique ; écrire le contenu d'une inscription non lue dans la charge envoyée au client (règle 5).

**Critères d'acceptation**
- [x] Un indice d'énigme dans une langue non lue n'est pas envoyé au client.
- [x] Les trois langues secrètes ont chacune leur effet, testé.
- [x] Au cran `simple`, rien ne change.

**Dépend de.** V4-376 ; V4-381 pour les langues mortes.

**Ce qui a été fait** (31 décembre 2026). Aucune migration.
- **Les inscriptions d'un lieu d'aventure** : jusqu'ici, en entrant, le moteur disait ce qu'elles racontent à tout le monde. Désormais, qui n'en lit pas la langue n'apprend qu'elle ; la vérité du lieu n'est ni lue de l'histoire, ni dite, ni écrite au wiki (`lireLInscription`, `src/core/rules/inscriptions.ts`). « Je lis les inscriptions » sur place, une fois la langue apprise ou sous un sort ; « Je recopie les inscriptions », puis « Je fais traduire les inscriptions par un scribe » en ville, pour une journée de gages. La carte « Ton savoir » montre ses copies.
- **Au cran des règles**, l'inscription est dans la langue de l'espèce qui a bâti le lieu (« en nain »).
- **Les placards** suivaient déjà la langue de leur voix (`parvientIci`, V4-375) : rien à changer.
- **L'argot des voleurs** : chercher un trafic ou un vice se fait avec un DD plus bas de 4 (les marques à la craie mènent à la porte), et l'on y entre un cran de confiance plus haut.
- **Le druidique** : sur la route, une marque sur deux prévient d'une bête, d'un éboulement, d'un gué en crue ou d'un sentier perdu, et le personnage l'évite ; une source se signale de temps en temps.
- **La langue des signes** : une nouvelle dite « en signes » n'est entendue que de qui les connaît ; personne ne peut la dénoncer.
- `src/core/rules/languesSecretes.ts` ; les phrases sont dans `src/i18n/languesFr.ts`, `etudesFr.ts` et `milieuxFr.ts`.

**Coût** : rien de plus en entrant dans un lieu ; la carte du monde quand on parle d'inscriptions ; une lecture de fiches pour une nouvelle dite en signes.

**Choix maison** : *Compréhension des langues* ne donne aucune langue secrète (le SRD exclut les messages secrets) ; une personne sur douze connaît les signes, une sur trois chez qui vit de se taire ; la source n'est qu'une indication, sans effet sur la soif.

**Reste, porté par d'autres tickets** : les énigmes n'existent pas encore (V4-358) : leur indice passera par `lireLInscription`, testée ici avec un texte quelconque. Une ruine garde la langue qu'on y parlait à sa chute (V4-381, `langueDuLieu`) ; une copie dans une langue morte ne se rend que là où l'on prie dans cette langue, ou dans une école.
