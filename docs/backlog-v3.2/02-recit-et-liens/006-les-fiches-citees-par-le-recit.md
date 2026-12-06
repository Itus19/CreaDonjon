# ☑ V3.2-6 — Les fiches citées par le récit deviennent des liens · `L` · **avec modèle IA** — **conçu le 29 novembre (ADR 0129)**

Thème : [02-recit-et-liens](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Demandé le 18 novembre** : « dans le texte de l'IA, les liens se font automatiquement vers les fiches wiki, à l'image du wiki ». Avec cette réserve, que l'auteur pose lui-même : « si c'est automatique il faudrait vraiment renforcer la méthode de lien pour la rendre la plus efficace possible ».

**C'est le ticket le plus risqué des huit, et la réserve est la bonne question.** Trois manières de lier, trois pièges :

1. **Le modèle pose les liens.** Refusé en l'état : il invente des identifiants, et une référence inventée est exactement ce que la chaîne `ai_proposals` existe pour arrêter (règle absolue 9). S'il devait le faire, ce serait en ne citant **que** des identifiants fournis dans son contexte — ce que le prompt lui impose déjà pour les PNJ — et toute référence hors liste serait retirée du texte avant affichage.
2. **Le serveur lie après coup, par correspondance de noms.** Le plus sûr, et le plus bête : un index des noms et alias connus du monde, appliqué au texte rendu. Pièges réels : les homonymes, les noms courants (« la Halte », « le Fanal »), les déclinaisons et élisions (« du Fanal », « l'Ourse »), et **l'audience** — lier vers une fiche que le joueur n'a pas découverte la lui révèle (règle absolue 5, et c'est précisément ce que `listPlayerVisibleEntityIds` protège ailleurs).
3. **Rien d'automatique** : le fil ne lie que ce que le moteur a réellement posé (les présents de la scène, la cible d'une attaque, l'esquisse ancrée). Moins riche, zéro faux lien.

**Ce que l'ADR doit trancher** : laquelle des trois, ou laquelle en premier ; comment un lien respecte la découverte (jamais de lien vers l'inconnu, jamais d'infobulle qui en dit trop) ; ce qu'on fait d'un nom ambigu (ne pas lier plutôt que mal lier) ; et si le texte stocké garde ses liens ou si la liaison se refait à l'affichage — ce dernier point décide de tout le reste, puisqu'un texte figé avec ses liens vieillit mal quand les fiches changent.

**Avis** : commencer par le 3, qui est gratuit et sans faux positif, et ne passer au 2 qu'avec un index de noms construit depuis les **entités visibles du joueur**, pas depuis le monde entier.

**Critères d'acceptation (de la conception)**
- [x] ADR écrit : méthode retenue, audience, ambiguïté, texte stocké ou lié à l'affichage (`docs/adr/0129-le-recit-lie-les-fiches-connues.md`).
- [x] Tickets prêts découpés et ajoutés à l'index : V3.2-120, ci-dessous.

*Conçu le 29 novembre.* L'option 2, bornée comme l'avis le demandait, plus la part sûre du 3 : correspondance de noms **sur l'onglet Wiki seulement** (les fiches découvertes dans la partie), refaite **à l'affichage** chez le client et jamais stockée ; le nom d'un PNJ qui parle se lie par son identifiant. Garde-fous : nom propre seulement (une majuscule dans le passage), article retiré pour « du Fanal », un passage ambigu reste du texte, une seule mention liée par paragraphe. Aucun changement de prompt : le modèle ne sait rien des liens, d'où « sans modèle IA » pour la mise en œuvre.
