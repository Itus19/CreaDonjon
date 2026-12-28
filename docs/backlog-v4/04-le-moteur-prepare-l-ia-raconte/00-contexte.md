# Backlog V4 — 4. Le moteur prépare, l'IA raconte

Cible de l'auteur (8 décembre 2026) : le plus petit modèle local non censuré possible sur le poste, un moteur qui porte les données et la simulation, une IA qui ne fait que raconter. Ce thème rend le solo jouable avec un modèle de 3 à 4 milliards de paramètres sur une machine de 16 Go sans carte graphique.

Relecture d'origine : `docs/audit/2026-12-08-petit-modele-local.md` (inventaire, budget, choix à trancher). Décision : ADR 0148, acceptée le 8 décembre avec le cap (`docs/CAP.md`) : **une seule façon de jouer, l'IA conteuse, à trois crans selon la machine**.

**Lecture des tickets.** Ils ont été écrits quand deux rôles étaient proposés. Là où un ticket dit « en rôle conteuse », lis « sur le chemin en texte simple » ; « le rôle complet » désigne l'ancien appel structuré, gardé comme transition jusqu'à V4-24, pas une seconde façon de jouer.

## Les règles qui tiennent

- **Le moteur décide avant, l'IA raconte après** (règle 8). En rôle « conteuse », aucun outil, aucun schéma : du texte simple.
- **Le texte du récit n'est jamais relu pour en tirer une donnée** (ADR 0148, point 4).
- **Tout tirage est à graine fixe** et vit dans `src/core`, tests d'abord (règle 19) : rejouer un tour donne le même tirage.
- **Le budget** : consigne stable de 600 jetons au plus, contexte du tour de 900 au plus, du plus stable au plus changeant.
- **L'ancien chemin structuré ne régresse pas** tant qu'il existe ; il disparaît famille par famille.
- **Interface** : tout changement d'écran passe par des esquisses, choisies par l'auteur avant de coder.

## Ordre

```
V4-16 (mesure) ─▶ V4-20 ─▶ V4-17 ─▶ V4-18 ─▶ V4-19 ─▶ V4-16 rejoué
                                           └─▶ V4-21, 22, 23, 24 (une par une) · V4-25 · V4-26
V4-225 (sans récit) ─▶ V4-226 (après V4-21) · V4-227 (conception) ─▶ V4-228 (après V4-22) ─▶ V4-229 ─▶ V4-230
V4-27 (essai du RAG) après V4-16 · V4-28 (essai d'un moteur d'IA du poste) après V4-5
```

**Jouer sans IA** (demande de l'auteur du 21 décembre 2026) : un quatrième cran, `aucun`, où le moteur affiche ses faits, dit la scène par gabarits et fait parler les présents par sujets (V4-225 à V4-230). Ce n'est pas une seconde façon de jouer : la même décision du moteur est affichée telle quelle, ou donnée à raconter.

V4-20 passe avant V4-17 : sans lui, on ne peut plus se déplacer en rôle « conteuse ».

## Tickets de ce thème

| Ticket | État | Claude | IA du jeu | Titre |
|---|---|---|---|---|
| [V4-15](15-relire-le-projet-pour-un-petit-modele.md) | ☑ | Fable | sans | Relire le projet pour un petit modèle local : note, ADR et tickets |
| [V4-16](16-mesurer-le-tour-avec-un-petit-modele.md) | ☐ | Sonnet | **avec** | Mesurer ce que pèse un tour pour un petit modèle, sur la Surface |
| [V4-17](17-le-recit-se-regle-par-cran.md) | ☐ | Opus | **avec** | Le récit en texte simple, réglé par un cran selon la machine |
| [V4-18](18-le-recit-s-ecrit-sous-les-yeux.md) | ☐ | Opus | **avec** | Le récit en texte simple s'écrit sous les yeux |
| [V4-19](19-un-contexte-de-tour-court.md) | ☐ | Opus | **avec** | Un contexte de tour court, sous budget (lignes directrices : Fable) |
| [V4-20](20-le-moteur-lit-les-deplacements-et-la-duree.md) | ☑ | Opus | sans | Le moteur lit seul les déplacements et fixe la durée |
| [V4-21](21-ce-que-les-presents-font-et-montrent.md) | ☐ | Opus | sans | Le moteur décide ce que les présents font et montrent |
| [V4-22](22-ce-que-les-presents-savent-et-disent.md) | ☐ | Opus | sans | Le moteur décide ce que les présents savent et disent |
| [V4-23](23-le-moteur-reconnait-les-gestes-du-personnage.md) | ☑ | Opus | sans | Le moteur reconnaît les gestes du personnage |
| [V4-24](24-les-quetes-sans-l-ia.md) | ☑ | Opus | sans | Les quêtes s'offrent et avancent sans l'IA |
<<<<<<< HEAD
| [V4-25](25-une-phrase-que-le-lexique-ne-lit-pas.md) | ☐ | Opus | sans | Une phrase que le lexique ne lit pas : le moteur demande |
| [V4-26](26-une-seule-demande-a-la-fois.md) | ☑ | Opus | **avec** | Une seule demande à la fois vers le modèle local, le récit d'abord |
=======
| [V4-25](25-une-phrase-que-le-lexique-ne-lit-pas.md) | ☑ | Opus | sans | Une phrase que le lexique ne lit pas : le moteur demande |
| [V4-26](26-une-seule-demande-a-la-fois.md) | ☐ | Opus | **avec** | Une seule demande à la fois vers le modèle local, le récit d'abord |
>>>>>>> origin/master
| [V4-27](27-le-rappel-du-wiki-sans-second-modele.md) | ☐ | Opus | **avec** | Le rappel du wiki tient-il à côté du modèle de récit ? Essai, puis décision |
| [V4-28](28-essayer-un-moteur-d-ia-lance-par-le-poste.md) | ☐ | Opus | **avec** | Essayer un moteur d'IA lancé par le poste, à la place de LM Studio |
| [V4-29](29-comprendre-une-intention-originale.md) | ☐ | Opus | **avec** | Comprendre une intention originale avec un petit modèle : essai, puis ADR |
| [V4-31](31-le-moteur-tire-les-traits-l-ia-ecrit-le-portrait.md) | ☐ | Opus | **avec** | Le moteur tire les traits physiques, l'IA écrit le portrait |
| [V4-225](225-jouer-sans-recit.md) | ☐ | Sonnet | sans | Jouer sans récit : un quatrième cran, les faits du moteur seuls |
| [V4-226](226-le-moteur-dit-la-scene.md) | ☐ | Opus | sans | Le moteur dit la scène : des gabarits variés à la place du journal brut (lignes directrices : Fable) |
| [V4-227](227-concevoir-la-conversation-par-sujets.md) | ☑ | Fable | sans | Concevoir la conversation par sujets : ADR et spécification |
| [V4-228](228-le-moteur-dresse-les-sujets-et-decide.md) | ☐ | Opus | sans | Parler à un présent : le moteur dresse les sujets et décide de la réponse (lignes directrices : Fable) |
| [V4-229](229-les-repliques-des-presents.md) | ☐ | Opus | sans | Les répliques des présents : des gabarits qui parlent comme la personne (lignes directrices : Fable) |
| [V4-230](230-l-ecran-de-conversation.md) | ☐ | Sonnet | sans | L'écran de conversation : choisir un sujet, lire la réponse |
| [V4-242](242-les-suites-d-un-jet-encaisse.md) | ☑ | Opus | sans | Les suites du tour se jouent aussi après un jet |
