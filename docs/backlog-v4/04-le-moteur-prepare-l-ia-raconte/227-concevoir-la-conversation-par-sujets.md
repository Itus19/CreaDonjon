# ☑ V4-227 — Concevoir la conversation par sujets : ADR et spécification · `M` · sans modèle IA · Modèle conseillé : Fable

Thème : [04-le-moteur-prepare-l-ia-raconte](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Aujourd'hui, ce qu'un PNJ dit est écrit par l'IA. Sans elle, on ne peut pas parler aux présents. Demande de l'auteur du 21 décembre 2026 : ajouter les dialogues au jeu sans IA. Une fois le ticket fait, un ADR et une section de spec disent comment une conversation se joue dans le moteur : on choisit un sujet, le moteur décide de la réponse, et la réplique sort d'un gabarit. Références : Ultima, Morrowind (sujets), Dwarf Fortress (répliques tirées de l'état du monde).

**À faire.**
- Un ADR (contexte, options, décision, conséquences) et une section dans `specs/module-joueur-et-solo.md`. Points à trancher, avec une recommandation pour chacun :
  - **D'où viennent les sujets.** Recommandé : jamais écrits à la main. Ils se déduisent de ce que le PNJ sait (sa vie, son métier, le lieu, ses relations, les rumeurs qu'il porte, son agenda, ce qu'il a vu de la vie du monde, les quêtes qu'il peut offrir) croisé avec ce que le personnage connaît (une personne ou un lieu jamais entendus ne sont pas un sujet).
  - **La décision de répondre.** Recommandé : quatre issues fermées (dit vrai, refuse, ment, ne sait pas), tirées de l'attitude (ADR 0111), de la confiance et de la psyché, du niveau de secret du sujet ; un sujet gardé demande l'action Influence (ADR 0173), avec ses jets.
  - **Ce que la conversation change.** Recommandé : la découverte entre au wiki du personnage, un nom entendu devient un sujet auprès des autres, l'attitude bouge, l'horloge avance, et le PNJ retient ce qu'on lui a demandé (ADR 0122) : il peut le répéter.
  - **Un seul chemin avec et sans IA.** Recommandé : la même décision sert aux quatre crans ; avec un modèle, la réplique du gabarit est donnée à redire avec ses mots (V4-22).
  - **Où vit la conversation** : dans le journal du tour, sans table nouvelle si possible. Un besoin de schéma s'arrête et demande.
  - **Le texte libre** : tranché par l'auteur le 21 décembre 2026. On peut aussi taper « je demande à Bran… », sans IA : le lexique fermé lit la personne visée et le sujet, et ramène la phrase à l'un des sujets de la liste. Reste à fixer ce que le moteur répond quand il ne reconnaît pas le sujet (recommandé : il montre les sujets possibles, sans jouer de tour).
- Relire V4-22 et V4-24 et dire ce qu'ils couvrent déjà, pour que V4-228 ne refasse rien.
- Mettre à jour V4-228 à V4-230 d'après la décision (« Lignes directrices » dans chaque ticket).

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] L'ADR est accepté par l'auteur, chaque point tranché.
- [x] La spec donne un exemple complet : une conversation de cinq échanges, avec pour chacun le sujet, la décision du moteur, la réplique et ce qui change dans le monde.
- [x] Aucune règle absolue contredite ; un changement de schéma éventuel est nommé.

**Dépend de.** Rien.

**Ce qui a été fait** (21 décembre 2026).
- ADR 0183 (`docs/adr/0183-la-conversation-par-sujets.md`) : dix points tranchés, acceptés par la fusion de la PR.
- `specs/module-joueur-et-solo.md` §B4 : le trajet d'un échange, les sujets et leurs clés, les cercles de savoir, les trois couches, la table des issues, les effets, la phrase tapée, le chemin avec un modèle, les sortes de répliques, et un exemple de cinq échanges (§B4.9).
- Ajouts par rapport aux recommandations du ticket : les **couches** (reposer un sujet demande la suivante), les **cercles de savoir** (calculés, jamais stockés), le **renvoi** vers quelqu'un quand le PNJ ne sait pas, la **patience** (trois, cinq ou huit échanges), le mensonge **décelé** par l'Intuition passive contre un jet de Tromperie du serveur.
- Schéma : aucune table, aucune migration. L'échange est un événement de `session_events`, la mémoire du PNJ une facette `asked:` de `npc_knowledge`, la conversation ouverte un champ de l'état de scène. Si une contrainte s'y oppose, V4-228 s'arrête et demande.
- Relecture de V4-22 et V4-24 : V4-22 garde ce qui part du PNJ (se confier de lui-même, répéter, donner rendez-vous, témoigner) et fournit la table des versions fausses ; V4-24 garde l'offre et le suivi des quêtes. V4-228 ne refait ni l'un ni l'autre : il les appelle.
- V4-228, V4-229 et V4-230 ont reçu leurs « Lignes directrices ».
