# ☑ V3.2-266 — Le solo fait apparaître un figurant, ou se tait · `M` · **avec modèle IA** · Modèle conseillé : Opus

Thème : `[24-restes-des-backlogs-v3](00-contexte.md)` · Index : `[BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)`

**Objectif.** Le modèle décrit des silhouettes que le moteur n'a jamais tirées. Le générateur de PNJ n'est créé que par les pages et routes MJ, jamais par le solo. Reprend V3.1-225.

**À faire.**
- Reprise de : V3.1-225 (backlog-v3.1/01-rugosites.md).
- Les règles absolues et les ADR concernés sont cités dans le ticket au moment de le coder.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Le générateur est garanti pour le solo (entité et tables non vides) : quand l'entité manque ou que ses tables sont vides, un tirage de secours sans table prend le relais (option prévue par V3.1-225).

**Dépend de.** rien.

**Ce qui a été fait** (7 décembre 2026, branche `claude/project-thread-y3n6h1`).
- `src/core/generators/figurantDeSecours.ts` : un figurant tiré d'une graine, sans table. Prénom par les fragments des lignées (`givenName`), trait = âge + un détail visible d'une liste fermée. Testé dans `figurantDeSecours.test.ts`.
- `src/server/services/sceneSketches.ts` : `tirerNomEtTrait` essaie le générateur `pnj` du monde, puis le secours sur une graine tirée par le serveur (règle 8). Le journal de l'esquisse garde `fallback` (ce qui manquait) et `fallback_seed`. Le vrai nom d'une personne calculée qu'on ancre (V3.2-45) passe par le même chemin : il n'est plus perdu dans un monde sans générateur.
- `src/server/ai/soloNarration.ts` : si aucun figurant ne peut entrer (plus de scène, droit refusé), un second essai raconte le tour avec un fait établi qui interdit toute personne nouvelle ; l'échec est écrit dans les journaux du serveur.
- Critère vérifié par `sceneSketches.test.ts` (sans générateur, tables vides, sans scène, vrai nom de secours).
- Reste : la vérification avec LM Studio, rangée en fin de V4. Le contenu des tables du générateur reste à remplir par l'auteur s'il veut d'autres noms ; le générateur du monde l'emporte toujours sur le secours.
