# ☑ V3.2-205 — Hors du jeu, une partie solo sans barre latérale : un parcours en étapes · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [11-debut-de-partie](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** En créant une partie solo, la barre latérale affichée hors du jeu (choix du personnage, wiki, règles, notes) est celle de la table du MJ humain : Édition, Chat, Prochaine session (retour de l'auteur, 7 décembre 2026, capture de l'écran « Choisis ton personnage »). Ces entrées n'ont pas de sens sans MJ. Une fois le ticket fait, un monde sans MJ humain a sa propre barre ; le rail de jeu (ADR 0120, V3.2-55), affiché dans la page solo, ne change pas.

**À faire.**
- Esquisses d'abord (règle de l'auteur) : https://claude.ai/artifact/APKKH8P9L3CHAR4hZbRCSd, variantes A (même rail, épuré), B (la partie en tête), C (pas de rail avant de jouer). Coder la variante choisie.
- `components/shell/PlayerShell.tsx` : quand `hasHumanGm` est faux, la liste des destinations, la barre flottante du téléphone et le bas du rail suivent la variante choisie ; plus de badge « Prochaine session » ni de Chat.
- Rien côté serveur : `hasHumanGm` est déjà lu par le layout joueur.
- Planche du catalogue de la coquille joueur.

**Sous-tâches Haiku** : planche du catalogue.

**Critères d'acceptation**
- [x] Dans une partie solo, hors du jeu, ni rail ni barre flottante : plus de Chat, de Prochaine session ni d'Édition (à l'écran).
- [x] Une table avec MJ humain, ou un monde sans MJ qui n'est pas une partie solo, garde sa barre actuelle (la branche ne s'ouvre que pour `campaign.mode === "solo"`).
- [x] Le téléphone suit : pas de barre flottante hors du jeu.

**Dépend de.** Rien.

**Ce qui a été fait.** 7 décembre 2026, branche `claude/project-thread-1qv7q2`. L'auteur a choisi l'esquisse C (pas de rail avant de jouer).
- `components/shell/PlayerShell.tsx` : `CoquilleSoloHorsJeu`, un bandeau « ‹ Mes parties » et les étapes Réglages de la partie ✓ › Personnage › Ouverture sur les écrans du départ, ou « Retour à la partie » sur une page de consultation. Le rail de jeu (page solo) ne change pas.
- `app/m/[worldSlug]/joueur/layout.tsx` : passe `solo` (lecture `listCampaigns`, en cache par requête, dans la même vague).
- `app/m/[worldSlug]/joueur/page.tsx` : en solo, un personnage déjà joué mène à la partie ; l'onglet Personnage n'est que le choix du départ.
- Les entrées du solo (nouvelle partie, import, partie sans personnage, ouverture sans personnage) mènent au choix du personnage plutôt qu'à l'assistant, pour qu'on y voie les personnages tirés (V3.2-206). La relève (ADR 0130) garde l'assistant.
- Catalogue : section `depart-solo` de `Ecrans.dc.html`.
- Reste : pas de test de composant (l'écran se vérifie à la main).
