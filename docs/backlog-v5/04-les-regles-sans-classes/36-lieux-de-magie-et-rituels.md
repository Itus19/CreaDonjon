# ☑ V5-36 — Les lieux de magie et le rituel à plusieurs · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [04-les-regles-sans-classes](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Une fois le ticket fait, une source naturelle, une terre sacrée ou maudite changent la magie sur place, et un grand sort se lance à plusieurs.

**À faire.**
- Les trois lieux (§7.7), lus de ce que l'histoire garde déjà (sources de magie et terres marquées, `specs/histoire-du-monde.md` §26).
- Le rituel : points mis en commun, plafond relevé par doublement des participants ou des heures (§7.4) ; les PNJ y prennent part.
- Lire d'abord `specs/regles-sans-classes.md` (les sections citées) et l'ADR 0221.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Sur une source, le plafond monte de 2 et retombe en la quittant (test).
- [x] Quatre personnes relèvent le plafond de 2 (test).

**Dépend de.** V5-31.

**Ce qui a été fait.**
- `src/core/rules/lieuxDeMagie.ts` lit ce que la contrée porte : une source naturelle (`sourcesNaturelles`) ou la marque de sa terre (`terreMarqueeDuResume`). Seule la contrée où l'on se trouve compte, jamais une voisine, et rien n'est stocké.
- **Une source** relève le plafond de 2 et refait la réserve entière au repos court.
- **Une terre maudite** donne deux niveaux à l'élément qui s'en nourrit (`thrives: "cursed"` sur sa fiche : l'Ombre, dans le ruleset de l'auteur) : son plafond, son DD et son attaque montent. Elle ajoute 2 au dépassement que lit le contrecoup *(chiffre maison)*.
- **Le rituel** en solo : « je lance Boule de feu en rituel pendant quatre heures ». Le plafond monte de 1 à chaque doublement des personnes, et de 1 à chaque doublement des heures (une à vingt-quatre). L'horloge avance d'autant, et un combat l'interdit.
- **Qui y prend part** : les présents qui suivent ou aiment le personnage et savent canaliser, ou seulement ceux que la phrase nomme. Leur réserve se lit de leurs heures de pratique, avec ou sans fiche de personnage. Les points se paient à parts égales, et qui a moins laisse le reste aux autres.
- La barre d'intention ne bloque plus un sort demandé en rituel : le serveur seul sait si l'on est assez nombreux.

**Limites.**
- Une terre sacrée est reconnue, mais ne refait encore rien : la Faveur arrive avec V5-34, qui attend l'avis de l'auteur sur l'équilibre de la foi.
- Un personnage non joueur ne prête la main que s'il a des heures de Canalisation : elles lui viennent de V5-47.
- À la table, le lieu vient de la scène de la campagne ; sans scène, il est ordinaire. Le rituel à la table est venu avec V5-42.
