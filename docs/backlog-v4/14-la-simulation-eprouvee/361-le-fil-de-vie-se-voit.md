# ☑ V4-361 — Le fil de vie se voit : les phrases du retour et la page de la personne (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Montrer ce que V4-274 calcule (`specs/vie-du-monde.md` §20.9).

**Lignes directrices** (Fable, 30 décembre).
1. À la revisite, une phrase par personne connue dont le fil a bougé, la plus lourde d'abord, trois au plus, par la plume du moteur (thème 15), sans modèle.
2. La page de la personne gagne « Ce qui lui est arrivé » : les faits dits, datés. La dette et la dépendance restent des secrets (règle 5).
3. Le MJ écrit un fait de vie à la main ; il est épinglé.
4. Le réglage `vies` dans « Nouvelle partie » et en cours de partie.

Esquisses d'abord (trois propositions), puis l'esquisse recommandée est codée sans attendre. Catalogue de l'interface mis à jour.

**Critères d'acceptation**
- [x] Revenir après une saison dit ce qui a changé pour les personnes connues.
- [x] Rien de caché n'est envoyé au client.

**Dépend de.** V4-274.

**Ce qui a été fait** (31 décembre).
- Les phrases du retour et le réglage `vies` étaient déjà là (V4-274).
- La page d'une personne porte « Ce qui lui est arrivé » : les faits appris, datés à la saison, le plus récent d'abord (`mainSurLesVies.ts`, `PublicVieView.tsx`). Elle se lit au volet de jeu et au wiki. Le serveur n'envoie que des phrases : ni le genre, ni la cause, ni ce qui se cache.
- L'outil « Changer la scène » gagne « Fils de vie (MJ) » (`ViesMj.tsx`, `/api/solo/vies`) : dix événements, ses propres mots s'il veut, et si le personnage le sait. La vie avance d'abord jusqu'à aujourd'hui, puis repart du fait. Un fait retiré dans la même saison rend la vie d'avant ; plus tard, seule la ligne s'efface.
- Au-delà de huit faits par vie, on oublie d'abord ceux que personne n'a appris ; ceux du MJ en dernier.
- Esquisses : A, une liste dans la page (retenue) ; B, une frise, deux fois plus haute ; C, une carte sous « Envers toi », absente du wiki.
- **Limites** : l'outil ne montre pas au MJ ce que le moteur a tiré sans le dire (en solo, le MJ est la personne qui joue). « Annuler ce tour » rend la scène d'avant le tour, fait du MJ compris. Non essayé dans une vraie partie.
