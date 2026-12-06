# ☑ V3.2-3 — On ne sait pas si c'est parti, ni si l'IA répond · `S` · sans modèle IA — **fait le 18 novembre**

Thème : [01-ecran-du-solo](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Constaté** : « on ne sait pas trop si le message est bien parti ou non et si l'IA est en train de réfléchir ». Avec un modèle local, la narration prend **10 à 20 secondes** (mesuré : 11,4 s et 18,1 s) : l'écran reste muet tout ce temps.

**Proposition.**
- **Le tour part tout de suite** : la bulle du joueur s'inscrit au fil dès l'envoi (le serveur a déjà journalisé les faits), suivie d'une **bulle fantôme** côté narration avec **trois points qui respirent** (opacité en boucle, 1,2 s, `prefers-reduced-motion` respecté : les points restent fixes). Jamais un écran gelé.
- **Un voyant du fournisseur**, discret, près de l'en-tête d'état : vert quand le dernier appel a abouti, rouge quand il a échoué, gris quand aucun n'a encore eu lieu. **Lu du dernier appel, jamais d'un sondage** : un ping périodique coûterait une requête par tic pour rien (docs/QUOTAS.md, Q5). Son infobulle dit quoi : « fournisseur local · dernier appel réussi à 10h01 ».
- Un échec se dit (c'est V3.1-223) ; ce ticket-ci ne traite que l'attente.

**Critères d'acceptation**
- [x] Entre l'envoi et la narration, l'écran montre que quelque chose se passe.
- [x] Le voyant ne déclenche aucune requête de plus.
- [x] Mouvement coupé si le système demande moins d'animation.

*Fait le 18 novembre.* La barre d'intention remonte deux choses à l'écran, sans rien demander au serveur : « ça travaille » (son `busy`, pour les trois chemins — jouer, encaisser, MJ) et « le modèle a répondu ou non » (la narration du tour revenu). Le fil montre une bulle fantôme à trois points pendant l'attente ; le voyant au-dessus de la barre est vert quand le dernier tour a été raconté, rouge quand il est resté muet, éteint tant qu'aucun tour n'a été joué. `prefers-reduced-motion` est déjà traité globalement dans `tokens.css` : rien n'a été réimplémenté (charte §4).

Vérifié au navigateur : trois points animés pendant les 11 s du modèle local, puis « Fournisseur d'IA : le dernier tour a été raconté ».
