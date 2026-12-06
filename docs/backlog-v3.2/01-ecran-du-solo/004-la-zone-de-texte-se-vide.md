# ☑ V3.2-4 — La zone de texte se vide à l'envoi · `S` · sans modèle IA — **fait le 18 novembre**

Thème : [01-ecran-du-solo](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Constaté** : « quand on envoie un message dans l'interface, la zone de texte doit se vider ». Aujourd'hui la phrase reste, et au tour suivant on écrit par-dessus — ou on renvoie deux fois la même sans s'en apercevoir.

**À faire** : vider la zone dès que le serveur a accepté le tour (jamais avant : un refus doit rendre sa phrase au joueur), et lui rendre le focus. Le chemin « demande posée » (un jet attendu) garde sa logique propre : là, la zone sert à annoncer un dé.

**Critères d'acceptation**
- [x] Un tour accepté laisse la zone vide et prête.
- [x] Un tour refusé garde le texte, et le dit.

*Fait le 18 novembre.* La question au MJ vidait déjà la zone (`changeText("")`) ; le tour joué et le dé annoncé l'avaient oublié. Même appel, au même endroit : **après** la réponse du serveur, jamais avant — un refus sort plus haut et rend sa phrase au joueur. Vérifié au navigateur : la zone est vide après le tour.
