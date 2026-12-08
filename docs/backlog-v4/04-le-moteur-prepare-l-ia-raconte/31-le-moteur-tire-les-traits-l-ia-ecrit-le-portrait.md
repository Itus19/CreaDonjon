# ☐ V4-31 — Le moteur tire les traits physiques, l'IA écrit le portrait · `M` · **avec modèle IA** · Modèle conseillé : Opus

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
- [ ] Le même PNJ retiré donne les mêmes traits (test).
- [ ] Le portrait enregistré ne contredit aucun trait tiré (test du contrôle).
- [ ] Sans fournisseur, la page a un paragraphe d'apparence (test).
- [ ] Le contexte d'un tour porte les traits, pas le paragraphe (test).

**Dépend de.** V4-17, V4-26.

**Ce qui a été fait** (à remplir à la clôture).
