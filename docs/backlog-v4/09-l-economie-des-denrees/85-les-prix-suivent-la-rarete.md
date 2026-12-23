# ☐ V4-85 — Les prix suivent la rareté : le même objet ne coûte pas pareil partout · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [09-l-economie-des-denrees](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Aujourd'hui le prix d'un objet ne change que par rubrique, avec la famine et la guerre (`multiplicateursDePrix` dans `history/present.ts`). Une fois le ticket fait, chaque offre prend le facteur de sa famille de denrées dans la ville où l'on est.

**À faire.**
- Chaque offre de la carte des prix et chaque objet du commerce connaît sa famille (table de V4-83).
- Le facteur de prix d'une famille d'après son abondance (0,5 à 3), multiplié par les facteurs de crise existants ; l'ensemble reste borné. L'abondance de V4-84 (`src/core/economie/abondance.ts`) compte déjà la famine et les routes coupées par la guerre : ne pas les compter deux fois avec `multiplicateursDePrix`. Les prix de base ne changent pas (règles 8 et 18).
- Une denrée en pénurie disparaît de la carte et des étals.
- Les faits du tour disent la raison d'un écart net, en une phrase que le récit peut reprendre.
- L'approximation « les boissons viennent d'ailleurs » de `present.ts` laisse la place au vrai calcul.
- Le prix n'est pas stocké : il s'applique à la lecture, comme `appliquerLePresentAuxPrix`.

**Sous-tâches Haiku** : libellés ; lancer les vérifications.

**Critères d'acceptation**
- [ ] La même épée coûte plus cher dans une ville sans fer que dans une ville minière (test).
- [ ] Le facteur total reste dans ses bornes, famine et guerre comprises (test).
- [ ] Les tests existants de `present.ts` passent, ou sont adaptés sans être affaiblis.
- [ ] À l'écran : la carte d'une auberge montre des prix différents dans deux villes d'abondance différente.

**Dépend de.** V4-84.

**Ce qui a été fait** (à remplir à la clôture).
