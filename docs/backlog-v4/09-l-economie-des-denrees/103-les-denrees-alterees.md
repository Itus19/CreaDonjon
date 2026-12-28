# ☑ V4-103 — Les denrées altérées par la magie · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [09-l-economie-des-denrees](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'auteur veut des variantes magiques de denrées, comme pour les plantes et les bêtes (9 décembre 2026). Une fois le ticket fait, une ville dont la terre touche une forte empreinte magique produit une denrée à part, qui la rend riche et convoitée.

**À faire.**
- D'après `specs/economie-des-denrees.md` §3.2 : pour chaque ville en contrée à forte empreinte (V4-98), un tirage à graine fixe par monde décide si elle a une denrée altérée (une au plus : un vin, un grain, un fer, un bois…), d'après ce qu'elle produit déjà (V4-83).
- C'est une denrée nommée (V4-84) : son abondance, son prix et son commerce suivent les mêmes calculs. Sa propriété vient de la table des plantes altérées (V4-99), avec les chiffres des règles.
- **Dans l'histoire** : la denrée enrichit la ville ; elle est une cause possible de guerre, de monopole (V4-87) et de contrebande (V4-88). Jamais un dé nu.
- En jeu : la carte d'une auberge de la ville peut la servir ; ailleurs, elle est rare et chère ; une rumeur dit d'où elle vient.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Sur vingt graines, quelques villes par monde ont une denrée altérée, toutes en contrée à forte empreinte (test).
- [x] La denrée est abondante dans sa ville et rare à dix jours de route (test).
- [x] Une guerre ou un monopole né de cette denrée porte sa cause au journal (test).

**Dépend de.** V4-84, V4-98, V4-99.

**Ce qui a été fait.** 28 décembre 2026, sans migration. Les règles et les chiffres sont dans `specs/economie-des-denrees.md` §3.2.
- **Le tirage** (`src/core/economie/alterees.ts`) : zéro à cinq villes par monde sur vingt graines, toutes en empreinte forte ; rien de stocké.
- **Le commerce** : elles suivent l'abondance, les cours, la revente et les rumeurs des denrées nommées ; une partie des rumeurs dit d'où elles viennent.
- **Au sac** : « Ouvrir » un lot en fait dix portions, « Boire » ou « Manger » joue l'effet d'un pied altéré ; un lot de fer, de bois, d'herbes ou de laine entre dans un ouvrage. L'auberge du pays en sert à la portion.
- **Dans l'histoire** : la ville en est plus riche, et une guerre peut naître de la convoitise ; elle le dit au journal, avec la ville.
- **Réparé au passage** : un État né avec sa ville n'a pas d'entrée de naissance au journal ; la perte d'une capitale à son profit citait donc un événement absent. Elle cite maintenant la fondation de la ville.

**Laissé à d'autres tickets.** Le monopole (V4-87) et la contrebande (V4-88) sur ces denrées.
