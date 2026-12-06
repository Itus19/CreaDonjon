# Charte UI : les correctifs de septembre et la raison d'être

Déplacé de `docs/CHARTE-UI.md` (§7 et §8) le 5 décembre 2026 (V3.2-148, audit des jetons). Les points encore ouverts (§7d, §7g) restent aussi dans la charte.

### 7. L'état des correctifs structurels

#### a. Déclarer `color-scheme` — **fait le 6 septembre**

La cause racine. `src/styles/tokens.css` déclare désormais `color-scheme` dans chaque bloc de mode, au plus près de la palette qu'il accompagne :

| Mode | Valeur |
|---|---|
| `dark`, `dim` (et `:root` sans attribut) | `dark` |
| `soft`, `light` | `light` |
| `[data-contrast="high"]` et `prefers-contrast: more` | `dark` — la palette de contraste élevé est sombre quel que soit le mode choisi |

Déclaré aussi sur `.wiki-bg-scope[data-mode=…]`, qui peut porter un mode différent de la racine (fond de page wiki, V2-G13) : ses contrôles suivent alors sa propre palette, pas celle de l'application autour.

Les deux dernières règles gagnent sur les modes par l'ordre du document, à spécificité égale — vérifié dans le CSS compilé, pas seulement raisonné.

Effet de bord assumé et voulu : les barres de défilement, les sélecteurs de date et le remplissage automatique changent d'aspect partout.

#### b. Rendre le style de `Dropdown` non écrasable — **fait le 6 septembre**

Le composant portait `className ?? "…style…"` : passer une simple largeur effaçait tout le style et donnait un bouton nu.

Deux props distinctes désormais, plutôt qu'une seule dont le rôle se devine :

| Prop | Effet |
|---|---|
| `className` | **s'ajoute** au style de base — mise en page uniquement |
| `triggerClassName` | **remplace** tout le style — hérité, à ne plus écrire |

Le choix de deux noms explicites plutôt qu'une heuristique (« si `className` contient une couleur, alors… ») est délibéré : une règle qui se devine surprend, et le projet préfère les frontières visibles. `triggerClassName` rend la dette lisible, et il ne s'écrit pas par accident.

**Conversion faite, à l'apparence strictement inchangée** : les 32 appels qui composaient déjà leur propre style ont été renommés en `triggerClassName` tels quels — un renommage mécanique, pas un remappage vers de nouvelles valeurs. Les 35 autres appels prennent le style de base comme avant.

Un défaut du style de base a été corrigé au passage : il n'avait pas `inline-flex`, alors que le libellé porte `flex-1 truncate` et le chevron `shrink-0` — trois classes sans le moindre effet dans un `<button>` resté en `inline-block`. Le troncage d'un libellé long ne fonctionnait donc pas pour les appels sans style propre.

Reste à faire, au fil des écrans qu'on rouvre : convertir les `triggerClassName` en props fermées (taille, forme) et les supprimer.

#### c. Les boutons hors charte — **corrigés le 6 septembre**

Recensement des **370 `<button>`** du dépôt, par analyse des balises. Le résultat justifie de ne rien avoir refondu :

| Contrôle | Hors charte |
|---|---|
| Couleur de la palette Tailwind au lieu d'un jeton | **2** |
| Fond coloré sans couleur de texte adaptée | **3** |
| `disabled` sans état visible | **2** |
| Tout le reste | **conforme** |

Soit **7 boutons sur 370**. Les corrections :

- `text-white` → `text-accent-ink` sur `bg-danger` — `DeleteAccountSection.tsx`, `WorldCardActions.tsx`.
- `text-panel` → `text-accent-ink` sur `bg-accent`/`bg-danger` — `InitiativeTracker.tsx` (×2), `EncounterBuilder.tsx`. Voir la règle du §2 : `--panel` porte un alpha, ce n'est pas une couleur de texte.
- `disabled:opacity-50` ajouté aux deux flèches « tour précédent / suivant » — `InitiativeTracker.tsx`. Elles étaient désactivées pendant un chargement sans que rien ne le montre : on cliquait, rien ne se passait.

Une douzaine d'autres boutons à `bg-accent`/`bg-danger` ont été examinés et laissés tels quels — pastilles de fenêtre de 11 px, cases à cocher de 4 px, barres de chronologie de 6 px (aucun texte), et fonds à 10 % d'opacité (`bg-accent/10`) sur lesquels la couleur héritée est lisible.

#### d. Écrire un composant `Button` — à faire, sans urgence

`components/shared/Button.tsx`, variantes fermées — `primary` · `secondary` · `ghost` · `danger`, deux tailles. C'est ce qui rendrait la charte mécanique plutôt que déclarative : on n'oublie pas une classe qu'on n'écrit plus.

**Mais le recensement du §7c montre que ce n'est pas urgent** : 363 boutons sur 370 sont déjà conformes. Le gain n'est pas de réparer l'existant, il est d'empêcher la dérive future. À faire comme `Checkbox` et `Tabs` l'ont été — le composant d'abord, la conversion au fil des écrans qu'on rouvre, jamais une refonte en une passe.

#### e. Les contrôles natifs — **convertis le 6 septembre**

Recensés, puis tous convertis sauf ceux de `/spike-solo` (écran jetable du spike V2‑S1, `docs/adr/0009`, hors périmètre assumé).

| Contrôle natif | Converti | Restant |
|---|---|---|
| `<select>` → `Dropdown` | **8** | 2, dans `/spike-solo` |
| `<input type="checkbox">` → `Checkbox` | **11** | 1, dans `/spike-solo` |
| `window.confirm` → `ConfirmDialog` | **3** | 0 |

Depuis le correctif `color-scheme`, aucun n'était plus blanc — mais une case cochée sortait dans l'accent du **système** au lieu de l'ambre de `--accent`, et le menu d'un `<select>` ne peut pas s'ouvrir en portail, donc un conteneur défilant le coupe.

Deux composants partagés ont gagné ce qui leur manquait pour absorber ces cas, plutôt que de laisser les appels redécrire un style :

- **`Dropdown` a une prop `size`** (`sm` par défaut, `md` pour un champ de formulaire). C'est exactement ce que le §3 prescrit : quand l'apparence par défaut ne convient pas, on corrige le composant, jamais l'appel.
- **`Checkbox` accepte `aria-label`.** Deux cases n'ont pas de libellé visible — un objectif de quête, la sélection d'une révision — et `role="checkbox"` sans nom accessible ne dit rien à un lecteur d'écran.

#### f. Deux couleurs hexadécimales — **traité le 6 septembre**

Couleur par défaut d'une zone de carte. **La charte les qualifiait de violation, à tort** : `zMapRegionColor` impose `#RRGGBB` pour le stockage en base et le rendu SVG — c'est une *donnée*, pas un style, et le §2 vise le style. Un jeton CSS n'y aurait aucun sens : il changerait rétroactivement la couleur de zones déjà enregistrées, et le sélecteur de couleur ne saurait pas quoi afficher.

Le vrai défaut était une **duplication** — la même valeur écrite à deux endroits sans lien entre eux, le schéma de création et le composant de tracé. Nommée une seule fois dans `src/core/schemas/mapRegion.ts`, à côté du format qu'elle respecte.

#### g. Les tailles sous `text-xs` — dette de fond, pas un chantier

**209 occurrences** : `text-[10px]` (170), `text-[9px]` (22), `text-[11px]` (17). C'est F‑11 du rapport d'audit, et la réponse y est développée : figer une échelle et l'appliquer aux nouveaux écrans, convertir les anciens quand on les rouvre. Surtout pas une passe globale.

---

### 8. Pourquoi cette charte existe

Le dépôt est déjà très propre, et le recensement l'a confirmé plutôt que l'inverse : **363 boutons conformes sur 370**, deux couleurs hexadécimales sur ~36 000 lignes d'interface, les jetons respectés presque partout.

Le problème n'était donc pas l'indiscipline, et il n'appelait pas une refonte. C'était deux choses, l'une invisible et l'autre silencieuse :

- une propriété manquante (`color-scheme`) qui échappait à toute relecture de code, parce qu'elle ne se voit dans aucun composant ;
- un style recopié à la main qui dérive lentement — un `py-1` devenu `py-1.5`, un jeton de surface employé comme couleur de texte.

D'où la méthode suivie ici, et qui vaut pour la suite : **mesurer avant de refondre.** Le recensement des 370 boutons a pris dix minutes et a ramené le chantier de « 700 boutons à convertir » à « 7 boutons à corriger ».

Ce fichier rend la règle lisible. Le §7d la rendrait mécanique — et c'est ce qui marche vraiment, comme l'ont montré la règle ESLint sur `src/core` et celle sur le client `service_role`.

---

