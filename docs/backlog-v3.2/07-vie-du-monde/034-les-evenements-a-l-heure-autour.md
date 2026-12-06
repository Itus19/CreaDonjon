# ☑ V3.2-34 — Les événements à l'heure autour du personnage · `L`, à découper · sans modèle IA — **première tranche faite le 29 novembre**

Thème : [07-vie-du-monde](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Modèle conseillé : Opus.**

- Catalogue d'une trentaine de types en données (§7.1, décision 10), relu par l'auteur.
- Fréquence = taille × sensibilités aux agrégats (§7.2) ; visibilité visible / étouffé / caché selon l'emprise (§7.3) ; intrigues cachées à plusieurs étapes (§6.1).
- Effets logiques et bornés (§7.4, décision 11) : états avec une cause, pas de résurrection hors magie prévue par les règles ; changement durable d'un PNJ du wiki par l'onglet « Changements ».
- Tirage à chaque tour qui fait passer du temps ; un événement ne se montre que si le personnage s'en aperçoit (décision 13).

**Critères d'acceptation**
- [x] Sur un an simulé, un hameau paisible a peu d'incidents, un port agité plusieurs par jour (`events.test.ts`).
- [x] Une ville répressive a moins d'événements visibles et plus de cachés qu'une ville laxiste de même taille.
- [x] Une arrestation suppose un crime connu ; la peine finit.

**Réalisé** : `src/core/worldgen/events.ts`, trente et un types (vingt-deux à l'heure, dix à la semaine, plus l'arrestation qui ne se tire jamais seule). Taux = base × (population en milliers)^1,15 × exp(Σ sensibilité × agrégat / 100), borné ; tirage de Poisson à graine fixe (ville, type, jour, heure). L'emprise cache et étouffe, le laisser-faire montre ; les événements de la répression restent visibles et montent avec l'emprise. Un crime visible ou étouffé mène à une arrestation selon l'emprise et la corruption, avec une peine finie selon la gravité. Dans la scène (`vivreLesHeures`, appelée par `advanceSceneTime`), les heures passées se tirent et seul ce qui arrive dans le lieu du personnage, non caché, devient une nouvelle dite comme fait établi ; au-delà de deux heures d'un coup, seule la dernière se voit. Le coupable d'un crime vu est une personne calculée présente ; arrêtée, elle part en prison (agenda de la scène) jusqu'à la fin de sa peine. Le régime de la ville (bloc MJ) est lu avec l'infobox, sans requête de plus ; sans bloc, l'équilibre de départ de la ville (`initialRegime`). Aucune requête de plus par tour.

**Écarts (tranches suivantes)** : les effets des événements de la semaine sur le régime et les PNJ du wiki (« Changements ») arrivent avec le rattrapage (V3.2-35) ; un événement caché ne laisse pas encore d'indice (V3.2-81 à 87) ; le vol qui vise le personnage est V3.2-39 ; la prison d'une personne calculée vit dans la scène, pas en base. Le catalogue est à relire par l'auteur. La scène (avec l'agenda et le régime de la semaine) est lisible des membres du monde (`scene_states`) : dans une partie solo, qui a son propre monde (ADR 0126), c'est la seule personne qui joue, MJ de ce monde.
