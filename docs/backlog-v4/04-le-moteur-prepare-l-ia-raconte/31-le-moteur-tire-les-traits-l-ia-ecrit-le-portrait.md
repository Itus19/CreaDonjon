# ☑ V4-31 — Le moteur tire les traits physiques, l'IA écrit le portrait · `M` · **avec modèle IA** · Modèle conseillé : Opus

Thème : [04-le-moteur-prepare-l-ia-raconte](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Aujourd'hui l'apparence d'un PNJ (taille, cheveux, yeux, visage) est inventée par l'IA au moment du portrait (`src/core/ai/npcPortrait.ts`, V3.2-54) ; le moteur ne tire que son âge, son rôle et son équipement. Avec une IA conteuse, un fait ne peut plus naître d'un texte. L'auteur veut pourtant des pages écrites, pas une fiche froide (8 décembre). Une fois le ticket fait, le moteur tire les traits, et l'IA en fait un portrait romancé, une fois, à la naissance de la page.

**À faire.**
- Dans `src/core`, tests d'abord : un tirage des traits physiques à graine fixe (stature, corpulence, cheveux, yeux, teint, un ou deux signes particuliers, allure), d'après l'espèce, l'âge, le métier et la région. Ce sont des **faits**, rangés en données sur la fiche, avec leur visibilité (un tatouage caché reste au MJ, à découvrir).
- **Prévoir l'hérédité sans la faire** (souhait de l'auteur, 8 décembre) : chaque trait est une valeur dans une liste fermée, tirée d'une **répartition par peuple et par lieu** (tant de cheveux noirs, tant de roux), et non d'une table unique. Plus tard, cette répartition pourra suivre les migrations de l'histoire du monde, et un enfant tirer ses traits de ses parents ; ce ticket ne fait ni l'un ni l'autre.
- L'IA reçoit ces traits et l'équipement visible, et écrit **un paragraphe romancé** en texte simple. Il est rangé sur la page comme **récit** : la personne qui joue le lit, le moteur ne le relit jamais comme un fait.
- Le récit d'un tour reçoit les traits (quelques mots), pas le paragraphe : c'est plus court, et une tournure inventée ne se propage pas.
- Un contrôle simple : si le paragraphe contredit un trait tiré (une autre couleur de cheveux ou d'yeux nommée), il est refusé et refait une fois ; sinon le repli s'applique.
- **Sans modèle, ou si l'appel échoue** : un paragraphe assemblé par gabarit depuis les traits (V4-26). La page n'est jamais vide.
- Même principe à étendre ensuite aux lieux et aux objets nés en cours de partie : le dire dans le compte rendu, sans le faire ici.
- Où ranger les traits : un bloc existant si l'un convient ; sinon c'est un changement de schéma, donc arrêt et demande.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Le même PNJ retiré donne les mêmes traits (test).
- [x] Le portrait enregistré ne contredit aucun trait tiré (test du contrôle).
- [x] Sans fournisseur, la page a un paragraphe d'apparence (test).
- [x] Le contexte d'un tour porte les traits, pas le paragraphe (test).

**Dépend de.** V4-17, V4-26.

**Ce qui a été fait** (28 décembre 2026).
- **Les traits** (`src/core/worldgen/traits.ts`) : huit listes fermées. Stature, carrure, teint, cheveux et yeux se transmettent ; coiffure, signe et allure sont propres à la personne. Tirage à la graine de son identifiant. L'espèce, le grand âge et le métier pèsent sur le tirage. Un trait que la page dit déjà n'est pas tiré.
- **Les répartitions** : une par peuple et par monde (`repartitionDuPeuple`). Une ville tire d'abord le peuple de la personne, d'après les siens ; une ville sans peuple déclaré est son propre peuple. `tirerLesTraits` ne reçoit que des répartitions : V4-32 pourra les faire évoluer sans y toucher.
- **Où ils vivent** : dans un encadré « Traits physiques » (bloc `infobox`), public, corrigeable à la main. Ce qui est corrigé l'emporte partout. Aucun changement de schéma.
- **Ce qui ne se voit pas** : une personne sur quatre porte un signe sous ses vêtements, dans le bloc réservé au MJ, avec sa difficulté de découverte (V3.2-81). Il ne part jamais au modèle qui écrit le portrait.
- **Quand** : les traits se posent avant le récit, trois personnes par tour. Le récit les montre donc dès la première fois. Le portrait s'écrit après la réponse, une personne par tour, au dernier rang de la file (V4-26).
- **Le portrait** : un paragraphe en texte simple, à tous les crans qui ont un modèle. S'il nomme une autre couleur de cheveux ou d'yeux, il est refait une fois avec la raison, puis le gabarit prend la place. Un modèle local occupé remet le portrait au tour suivant. Au cran « sans récit » ou sans fournisseur, le gabarit sert d'office.
- **Le contexte d'un tour** : les traits en quelques mots, et le premier paragraphe de la page hors « Apparence ». Une page d'avant ce ticket garde son portrait, et ne reçoit pas de traits qui pourraient le contredire.
- **Au passage** : quand une fiche avait deux encadrés, le calcul des rumeurs ne lisait que le dernier (`reputation.ts`) ; il lit les deux.
- **Ensuite** : le même principe (le moteur tire les faits, l'IA en écrit le paragraphe une fois) vaut pour les lieux et les objets nés en cours de partie. Rien n'est fait ici.
- **Ce que le contrôle ne lit pas** : seules les couleurs de cheveux et d'yeux sont vérifiées. Une taille ou un teint trahi passe ; le récit suivant ne s'en ressent pas, il ne reçoit que les traits.
- **Vérifié** : par des tests, avec un faux modèle. Pas avec un vrai modèle local : c'est à la fin du backlog V4, avec les autres essais sur la Surface.
