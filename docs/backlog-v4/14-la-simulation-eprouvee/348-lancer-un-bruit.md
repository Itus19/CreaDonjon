# ☑ V4-348 — Lancer un bruit, payer une voix, placarder, démentir, faire taire (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Les gestes du personnage et des PNJ sur la parole, par des faits qui pèsent (`specs/societes.md` §9.7).

**Lignes directrices** (Fable, 30 décembre).
1. Le **bruit** : un fait qui pèse (V4-220) avec son auteur, son sujet et sa vérité, que le moteur garde ; il voyage comme une nouvelle.
2. Les sept gestes de la table du §9.7, chacun avec son jet posé par le moteur et son prix par table.
3. Qui tient une voix refuse ce qui le blesse.
4. Démentir passe par le mécanisme de correction existant.
5. Remonter à l'auteur d'un bruit : une enquête de PNJ, avec ses jets ; la rancune, et la `fraud` là où la loi la punit.
6. Un bruit étouffé qui se sait pèse double.

Aucun texte de modèle ne crée ni ne change un bruit : le récit le raconte, le moteur le tient.

**Critères d'acceptation**
- [x] Le bruit du §9.8 se joue de bout en bout, démenti compris.
- [x] Un PNJ lance un bruit par la même fonction que le personnage.
- [x] Le moteur sait toujours si un bruit est vrai.

**Dépend de.** V4-347 ; V4-220.

**Ce qui a été fait** (31 décembre, sans migration). Vérifié par des tests, pas encore dans une vraie partie. Rien ne change au réglage `parole` simple.

- **Le noyau** : `rules/bruitsEtat.ts` (ce que la scène garde, vingt-quatre bruits au plus, une saison de vie) et `rules/bruits.ts` : lire les sept gestes dans la phrase, trouver de qui l'on parle, savoir si c'est vrai, qui refuse, les DD, la semaine qui passe, ce que le bruit pèse. `lancerUnBruit` sert au personnage comme à un PNJ.
- **Le serveur** : `services/bruits.ts` (les gestes, le prix, le risque, la découverte) et `services/bruitsDeLaSemaine.ts` (à part : les intrigues l'appellent, et la loi du lieu dépend des intrigues). Un geste au dé suit le chemin du jet d'une recherche (V4-339) ; les autres se jouent dans le tour. Tout vit dans la scène : « Annuler ce tour » le défait.
- **L'écran** : une carte « Tes bruits » dans « Ta réputation » : les voix d'ici avec leur prix, ce que le personnage fait dire, ce qu'on dit de lui. Jamais si un bruit est vrai, ni où en est l'enquête (règle 5).

**Choix maison**
- **Vrai** veut dire : la phrase redit, sans la nier, un fait que le moteur tient (une nouvelle sue, un événement d'ici). Tout le reste est tenu pour inventé.
- Les prix, en journées de train de vie modeste : un crieur 3, un barde 6, une troupe 20, le port d'une lettre 2, un silence 10. Un placard ne coûte rien : le personnage écrit la langue qu'on parle ici (V4-345).
- Le DD d'un bruit part de 12 : plus haut contre qui l'on estime (un pouvoir légitime, une guilde, une foi), plus bas s'il est vrai ou si l'on en parle déjà. Faux, c'est la Tromperie ; vrai, la Persuasion. Un essai par jour et par ville.
- La cible fait démentir au bout d'une semaine. L'enquête avance d'un indice au plus par semaine ; au second, on sait. Une lettre cache mieux son auteur qu'un prêche.
- Découvert, le personnage paie quand il est dans la ville du bruit : rancune, fraude si le bruit est faux et que la loi la punit, et un bruit lancé sur lui en retour.
- Au bout d'une semaine sans démenti qui tienne, un bruit sur le pouvoir ou la foi pousse la contestation en cours, ou ébranle la stabilité ; sur les gens de métier, il entame la prospérité. Hors contestation, il en faut trois dans l'année pour que l'histoire le sente.

**Ce qui reste**
- Un bruit ne change pas encore le prix de l'étal de la personne visée ; sur une personne, il ne marque que les présents du wiki qui l'entendent.
- Enlever ou tuer une voix sont des gestes du jeu, avec leurs suites ; ils n'étouffent pas d'eux-mêmes un bruit.
- Un PNJ ne lance un bruit qu'en riposte ; les placards et les prêches des groupes restent ceux de V4-347.
- La langue d'une ville ne gêne pas encore qui placarde : V4-375.
