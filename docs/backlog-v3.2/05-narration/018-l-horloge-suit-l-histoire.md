# ☑ V3.2-18 — L'horloge suit l'histoire · `M` · sans modèle IA pour le cœur — **codé (Opus, [ADR 0112](../../adr/0112-l-horloge-suit-l-histoire.md))**, reste la vérification en jeu

Thème : [05-narration](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Constat.** Une action libre vaut une minute, codée en dur (`minutesForTurn`, `turnLoop.ts`) ; l'IA n'a aucun moyen d'annoncer une ellipse ; et l'en-tête de l'écran solo, rendu par la page serveur, ne se recharge pas après un tour.

**Ce qui est prévu**
1. Durée explicite dans le texte du joueur (« trois heures », « 2 h », « une demi-heure », « jusqu'au matin ») lue par un lexique fermé du noyau ; l'horloge avance **avant** la narration, et le fait « Trois heures passent. Il est maintenant 22h54. » part dans le contexte.
2. Sinon l'IA propose `elapsed` dans une liste fermée (instant, quelques minutes, un quart d'heure, une demi-heure, une heure, plusieurs heures de 2 à 8, jusqu'au lendemain matin). Le moteur refuse toute ellipse en combat, plafonne à 8 heures, et l'applique après la narration.
3. Le temps de parole : au moins 2 minutes, plus 1 par tranche de 100 mots échangés.
4. L'en-tête se rafraîchit après chaque tour.
5. ADR : le moteur accepte une durée proposée par l'IA dans une liste fermée.

**Ce que ça consomme** : une lecture de la scène après chaque narration, et une écriture seulement si l'horloge bouge. Aucun chargement de plus à l'écran : l'heure revient dans la réponse du tour.

**Critères d'acceptation**
- [x] Tests du noyau : durées écrites (lettres, chiffres, fractions, matin), heure du jour ignorée, bornes de la proposition, temps de parole, phrase de durée, `elapsed` fermé dans le schéma.
- [ ] Rejoué : « je fais ces trois heures de travail » à 19:54 affiche 22:54 sans recharger la page.
