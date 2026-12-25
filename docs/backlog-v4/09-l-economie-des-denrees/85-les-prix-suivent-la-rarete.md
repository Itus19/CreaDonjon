# ☑ V4-85 — Les prix suivent la rareté : le même objet ne coûte pas pareil partout · `M` · sans modèle IA · Modèle conseillé : Opus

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
- [x] La même épée coûte plus cher dans une ville sans fer que dans une ville minière (test).
- [x] Le facteur total reste dans ses bornes, famine et guerre comprises (test).
- [x] Les tests existants de `present.ts` passent, ou sont adaptés sans être affaiblis.
- [x] À l'écran : la carte d'une auberge montre des prix différents dans deux villes d'abondance différente.

**Dépend de.** V4-84.

**Ce qui a été fait.** 25 décembre 2026 :
- **La famille de chaque chose.** `src/core/economie/objets.ts` : les 206 objets du SRD, d'après `docs/economie/denrees.md` §3 (un test vérifie qu'aucun ne manque) ; les lots, le service d'écurie et les parchemins n'en ont pas, leur prix ne bouge pas. `plats.ts` : un plat du Menu prend la famille du premier ingrédient que son nom cite (lexique français, `src/i18n/denreesFr.ts`), le grain à défaut ; une boisson est une boisson. La famille se pose au tirage, dans un champ facultatif `family` de l'offre (bloc `price_list`, sans migration).
- **Le facteur** (`prix.ts`, pur) : surabondant × 0,5, abondant × 0,75, ordinaire × 1, rare × 1,5, pénurie × 3. La famine et la guerre sont déjà dans l'abondance et ne sont pas multipliées une seconde fois. La famine garde seulement un **plancher** (son ancien facteur, 1,15 à 2, sur ce qui se mange et se boit) : sans lui, une famine dans un pays de blé laissait le pain au rabais. `multiplicateursDePrix` et `appliquerLePresentAuxPrix` disparaissent de `present.ts`, avec l'approximation « les boissons viennent d'ailleurs » ; leurs cas de test vivent dans `prix.test.ts`.
- **L'arrondi** : vers le haut, à la pièce qu'on dirait au comptoir (à l'or dès 10 po, à l'argent dès 1 po) : 23 po, pas 2 250 pc.
- **La pénurie** retire l'offre de la carte ; la raison reste dite au récit.
- **La raison** d'un écart net (dès × 1,25, ou à × 0,5) : famine, guerre (la denrée serait moins rare au même calcul sans guerre), vient de loin (100 km et plus), manque, abonde. Une phrase, sans nommer de ville que le personnage ne connaît pas. Elle entre dans les faits du tour à l'achat, et sous la carte des prix donnée au récit. Un bon marché qui se compte en cuivre ne se raconte pas à l'achat.
- **À la lecture, jamais stocké** (`src/server/services/marche.ts`) : la carte du lieu garde les prix de base ; le prix d'ici se calcule pour la barre du solo, l'achat, le récit et la page du wiki en lecture. Avant ce ticket, le facteur de famine et de guerre s'écrivait dans le bloc au tirage. La carte du monde (≈ 660 ko pour Anteau) ne se relit que si sa version a changé (`docs/QUOTAS.md`).
- **Le wiki l'emporte** : une offre écrite à la main garde son prix. Dans l'éditeur, réécrire le prix d'un plat tiré le fige aussi ; le renommer lui donne la denrée de son nouveau nom.
- **Mesure sur Anteau** (681 villes, 300 ans d'histoire) : ≈ 40 ms de calcul. Le grain manque dans 1 ville, le poisson dans 8, le sel dans 190, les épices dans 248 ; le fer est rare dans 276 villes, ordinaire dans 396.

**À savoir**
- Une carte tirée avant ce ticket n'a pas de famille : ses prix restent ceux écrits. La vider et la retirer la fait suivre le marché.
- Une joueuse à la table et un lien de partage voient aussi les prix d'ici : le portail les calcule avec sa clé serveur et n'envoie que les prix, la carte du monde reste réservée au MJ (ADR 0185).
- Les dix denrées nommées (un vin réputé, la soie…) ne sont pas encore vendues à part, et la revente reste à la moitié du prix de base : c'est V4-86.
