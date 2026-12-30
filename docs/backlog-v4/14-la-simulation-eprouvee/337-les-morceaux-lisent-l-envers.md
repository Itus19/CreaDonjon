# ☑ V4-337 — Le marché noir, les lieux du vice et les façades lisent la règle de l'envers (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Ranger les morceaux existants sous la règle unique, sans rien doubler (`specs/societes.md` §6.10).

**Lignes directrices** (Fable, 30 décembre).
1. **D'abord un test de non-régression** : en réglage `simple`, `forceAuNoir`, `ddDuMarcheNoir`, `chanceDEtrePris` et `lieuxDuVice` rendent ce qu'ils rendent aujourd'hui.
2. En `vivante` : le marché noir est le genre `goods` (son DD lit le degré) ; les lieux du vice gagnent les degrés 4 et 5 (des personnes, pas de lieu) ; `chanceDEtrePris` se généralise à toute visite.
3. Les façades d'une personne sont le degré 5 ; la trace `hidden_resistance` est le genre `dissent`.
4. La compagnie de l'ombre et les contrebandiers répondent à « qui le tient ».

À ne pas faire : réécrire `marcheNoir.ts` ; changer un nombre en réglage `simple`.

**Critères d'acceptation**
- [x] Le réglage `simple` est inchangé (test).
- [x] Aucune règle d'interdit ne vit plus ailleurs que dans `envers.ts` en réglage `vivante`.

**Dépend de.** V4-336.

**Ce qui a été fait** (30 décembre 2026). Aucune migration, aucun chargement de plus : tout se lit sur la page de la ville déjà chargée.
- **D'abord le réglage `simple`** : les nombres et les noms de lieux relevés sur `master` sont figés dans `enversDesMorceaux.test.ts`.
- **La marque** : une ville dont le monde est « vivant » porte `history_present.shadow` (un objet vide). Sans elle, chaque morceau garde sa règle. Jamais un envers n'y est écrit.
- **Le marché noir** (`ombreDuMarche`) : le DD est celui du degré de la denrée interdite la moins serrée ; il remplace la répression et la rareté, pas l'aide du milieu ni l'humeur. Le risque d'être pris lit la pression, à l'achat comme à la vente. Sans denrée interdite, rien ne change.
- **Les lieux du vice** : ce qui reste ouvert est `reste ÷ demande`, au lieu de sept maisons sur dix. Au premier degré, la maison a son enseigne et la rue l'indique. Au quatrième, il n'y a plus de lieu : le milieu dit que cela se fait chez des gens, et qu'il faut y être mené. Au cinquième, on n'en dit rien.
- **Les cultes cachés** suivent la même règle ; trop serrés, ils n'ont plus de lieu, et leurs fidèles restent.
- **Les façades** : seule celle d'une foi pourchassée change. Là où la garde ferme les yeux, la personne n'a plus à la cacher. Les façades nées des normes de la ville ne sont pas des interdits, elles ne bougent pas.
- **`hidden_resistance`** et « qui le tient » étaient déjà dans `envers.ts` ; un essai le montre depuis une page.
- **L'écran** : « L'ombre des lois », simple ou vivante, avec les réglages du monde.
- **Réglé en chemin** : le premier seuil de l'ombre passe de 0,2 à 0,25. À 0,2, aucune des 1 500 villes tirées ne l'atteignait, et « la garde ferme les yeux » n'aurait jamais existé en jeu. À 0,25, une part des villes libres y vit, aucune ville autoritaire ou pieuse des essais. Les trois cas du §6.11 gardent leur degré.
- **Laissé à V4-339** : le risque à chaque visite d'un lieu interdit, parce que « fréquenter » est l'un de ses gestes ; `repressionDuMarche` et `enversDUn` l'attendent.
- Vérifié : types et style propres ; 1 547 tests des fichiers touchés et de ceux qui en dépendent. L'intégration contre la vraie base n'a pas été relancée, et rien n'a encore été joué en vraie partie.
