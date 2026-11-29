# Charte d'interface

**À lire avant d'écrire du code d'interface. Aucune exception.**

Ce fichier est **normatif** et **extrait du code réel** — chaque recette ci-dessous est le motif déjà majoritaire dans le dépôt, compté, pas inventé. Il se distingue de `specs/coquille-et-design.md`, qui est une référence d'*intention* : ici, c'est ce que le code fait, et ce qu'il doit continuer de faire.

Court volontairement. Une charte de 800 lignes est une charte qu'on cesse de lire.

**Le visuel vit dans le catalogue d'interface** ([canevas](https://claude.ai/artifact/LcTPxvcvSbg1TdMqyrJD3G), sources dans `docs/catalogue/`, ADR 0033) : chaque élément y est montré tel qu'il est codé, avec ses états (repos, survol, focus, désactivé…) et ses animations. Ce fichier dit la règle ; le catalogue montre l'apparence. L'index du §9 relie les deux. **Avant de créer un élément, cherche-le au catalogue ; un élément nouveau ou modifié met sa planche à jour** (`docs/catalogue/README.md`).

---

## 1. Pourquoi les contrôles sortent blancs

Trois causes, toutes mécaniques. Les connaître évite de chercher au mauvais endroit.

**a. `color-scheme` n'était pas déclaré — corrigé le 6 septembre.** Sans lui, le navigateur rend en clair tout ce qu'il dessine lui-même, quelles que soient les classes appliquées : le menu déroulant d'un `<select>`, les `<option>`, le sélecteur de date, les barres de défilement, le remplissage automatique de mot de passe. Aucune classe Tailwind ne peut corriger ça — c'est le navigateur qui peint, pas la feuille de style. `tokens.css` le déclare désormais par mode (`dark` pour dark/dim, `light` pour soft/light, `dark` pour le contraste élevé quel que soit le mode).

**b. Un composant partagé dont le `className` *remplaçait* le style au lieu de s'y ajouter — corrigé le 6 septembre.** `Dropdown.tsx` s'écrivait `className ?? "…style par défaut…"` : un appelant qui passait `className="w-full"` pour régler une largeur perdait **tout** le style — bordure, fond, rembourrage, couleur — et se retrouvait avec un déclencheur sans cadre, impossible à distinguer du texte autour. Sur ses 67 appels, huit variantes du même style coexistaient, chacune recopiée à la main.

**c. Un jeton de surface employé comme couleur de texte — corrigé le 6 septembre.** Cinq boutons à fond coloré portaient `text-panel` ou `text-white` au lieu de `text-accent-ink`. Voir la règle du §2.

**Ce qui n'est PAS une cause, contrairement à ce que ce fichier affirmait d'abord :** un `<button>` sans classe de couleur n'est pas gris-blanc natif. Le reset de Tailwind v4 pose `background-color: transparent` et `color: inherit` sur `button`, `input`, `select` et `textarea` — vérifié dans la feuille compilée. Un bouton sans style est donc transparent et hérite la couleur de son parent, jamais le rendu natif du navigateur. **La seule cause réelle du blanc était (a).**

---

## 2. Les jetons, et rien d'autre

Toutes les couleurs viennent de `src/styles/tokens.css`, via les classes Tailwind engendrées dans `app/globals.css`. Elles sont définies en OKLCH pour les quatre modes (`dark`/`dim`/`soft`/`light`) plus le mode contraste élevé, avec un ratio vérifié par calcul.

| Jeton | Rôle | Ne pas confondre |
|---|---|---|
| `bg` | le fond de page | jamais sur un panneau |
| `panel` | la surface courante d'un panneau, d'une carte | — |
| `panel-raised` | une surface **au-dessus** : menu, modale, survol | c'est le fond de survol par défaut |
| `panel-sunken` | une surface **en creux** : champ, zone de saisie, piste de jauge | — |
| `edge` | bordure ordinaire | — |
| `edge-strong` | bordure d'un élément détaché (menu en portail, modale) | — |
| `ink` | texte principal | — |
| `ink-soft` | texte secondaire | — |
| `ink-muted` | texte tertiaire, métadonnées | pas pour du texte qu'il faut lire |
| `accent` | l'action principale, l'état sélectionné | jamais deux accents dans une même zone |
| `accent-hover` | survol de `accent` | — |
| `accent-ink` | **le texte posé sur `accent` ou sur `danger`** | jamais `text-white` |
| `danger` | destruction, erreur | — |
| `success` | réussite d'un jet, confirmation | — |
| `link-entity` · `link-rule` · `gm` · `players` | liens de fiche, de règle, contenu MJ, contenu des joueurs (V3.1-63) | sémantiques, pas décoratifs |
| `scrim` | voile derrière une modale | — |

**Interdits, sans exception :**

```
bg-white  bg-black  text-white  text-black
text-gray-*  bg-gray-*  text-slate-*  text-zinc-*  border-gray-*
text-red-*  bg-blue-*  text-green-*   (toute couleur de la palette Tailwind)
#3b82f6   rgb(...)   hsl(...)          (toute couleur littérale)
```

Une couleur qui manque s'ajoute à `tokens.css`, dans **les quatre modes plus le mode contraste élevé**, jamais en dur dans un composant.

### La règle qui se rate le plus souvent : le texte sur un fond coloré

Sur `bg-accent` ou `bg-danger`, la couleur du texte est **`text-accent-ink`**. Toujours.

C'est le seul jeton conçu pour être posé sur un fond coloré : il vaut `oklch(0.15 …)` en mode sombre et `oklch(0.98 …)` en mode clair, donc il s'inverse avec le fond. Deux erreurs se ressemblent et donnent toutes deux un résultat acceptable *dans un seul mode* :

- **`text-white`** — ne s'inverse jamais. Passable sur `danger` en mode sombre, délavé en mode clair.
- **`text-panel`** — c'est une couleur de **surface**, et elle porte un canal alpha (0,82 à 0,88 selon le mode). Employée comme couleur de texte, elle donne un texte semi-transparent sur un fond plein.

Les deux ont été trouvées et corrigées le 6 septembre (5 boutons). L'inverse — `bg-ink` avec `text-panel` — reste légitime : c'est une pastille volontairement inversée, pas un bouton (`DiceRollPanel.tsx:590`).

---

## 3. Les recettes

Copiables telles quelles. Ce sont les motifs déjà dominants dans le dépôt.

### Bouton principal — une action par écran

```
rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-ink
transition-colors hover:bg-accent-hover disabled:opacity-50
```

Version compacte (barre d'outils, en-tête de panneau) : `px-3 py-1 text-xs`.

### Bouton secondaire — le cas courant

```
rounded-full border border-edge px-3 py-1 text-xs text-ink
transition-colors hover:bg-panel-raised disabled:opacity-50
```

Version confortable (formulaire, page pleine) : `px-4 py-2 text-sm`.

### Bouton fantôme accent — action secondaire mais visible

```
rounded-full border border-accent px-3 py-1 text-xs text-accent
transition-colors hover:bg-accent/10 disabled:opacity-50
```

### Bouton destructeur

```
rounded-full bg-danger px-3 py-1 text-xs font-medium text-accent-ink
transition-colors hover:opacity-90 disabled:opacity-50
```

`text-accent-ink`, **jamais `text-white`** : le jeton s'inverse avec le mode, le blanc non.

C'est la seule recette de cette section qui soit une **forme normalisée** plutôt qu'un motif compté : le couple `bg-danger` + `text-accent-ink` vient de `ConfirmDialog.tsx`, les quatre boutons destructeurs du dépôt s'en écartent encore par leur rembourrage (`px-3 py-1.5`, `px-4 py-1.5`) et deux d'entre eux sont en `rounded-md`. Aligner les nouveaux sur la forme ci-dessus ; ne pas rouvrir les anciens pour ça seul.

Pour une suppression discrète dans une liste, un lien suffit : `text-xs text-danger hover:underline`. Dans les deux cas, la confirmation passe par `ConfirmDialog`, jamais par `window.confirm`.

### Champ de saisie

```
rounded-md border border-edge bg-transparent px-2 py-1.5 text-sm text-ink outline-none
```

`bg-transparent` et non `bg-panel` : le champ prend le fond de son conteneur, ce qui le garde lisible dans un panneau comme dans une modale. Toujours dans un `<label>` qui enveloppe le champ — c'est la convention du dépôt, elle vaut association accessible sans `htmlFor`.

### Liste déroulante

**Toujours `components/shared/Dropdown.tsx`. Jamais un `<select>` natif** — son menu est peint par le navigateur et ne suivra jamais les jetons.

```tsx
<Dropdown value={v} options={opts} onChange={setV} aria-label="Type de fiche" />
```

Deux props règlent l'apparence, et elles suffisent : `size` (`sm` par défaut pour une barre d'outils dense, `md` pour un champ de formulaire).

**`aria-label` est obligatoire, et le type l'impose désormais** (14 septembre) — la règle était écrite ici depuis la V2 et treize appels l'avaient oubliée en silence. Le piège se voit mal : le déclencheur affiche déjà la valeur courante, donc il *a* un nom accessible et rien ne semble manquer. Sauf que ce nom **est la valeur** — un lecteur d'écran annonce « Public, bouton » sans jamais dire de quoi « Public » est la réponse. Le libellé doit donc dire ce que la liste choisit (« Visibilité du bloc », « Espèce »), jamais ce qu'elle affiche.

Et un libellé visible posé à côté dans un `<label>` ne suffit pas : un `<label>` ne nomme que les contrôles natifs, et c'est un `<button>`.

**`Checkbox` suit la même règle** : elle exige un `label` visible **ou** un `aria-label`, au choix mais pas ni l'un ni l'autre. Son libellé visible, lui, la nomme bien — mais seulement depuis qu'il est associé par `aria-labelledby` (même 14 septembre) ; l'envelopper dans un `<label>` n'avait jamais suffi, pour la même raison.

**`className` ne sert qu'à la mise en page** — largeur, marge, `flex-1`, `shrink-0`. Il **s'ajoute** au style du composant, il ne le remplace jamais : un appel qui ne passe qu'une largeur garde donc bordure, fond et couleur de texte. N'y mettez ni couleur, ni bordure, ni rayon — ils entreraient en conflit avec le style de base, et c'est l'ordre des utilitaires dans la feuille générée qui trancherait, pas celui écrit dans l'attribut.

Si l'apparence par défaut ne convient pas, **c'est le composant qu'on corrige** — en lui ajoutant une prop fermée (une taille, une forme) — jamais l'appel.

`triggerClassName` existe encore et remplace tout le style : c'est le comportement hérité, porté par 32 appels antérieurs à cette charte. **Ne pas en écrire de nouveau.**

### Case à cocher

**Toujours `components/shared/Checkbox.tsx`.** Même raison qu'au-dessus : la case native ne suit ni les couleurs ni les rayons. Le composant existe déjà pour ça.

### Onglets

**Une seule présentation : la pilule glissante** ([ADR 0034](./adr/0034-la-pilule-glissante-remplace-le-classeur.md), qui remplace en partie l'ADR 0026). Les onglets sont posés dans une gélule (`rounded-full border border-edge`, fond `panel-sunken`, 3 px de marge) ; un fond relevé (`panel-raised`, liseré `edge-strong`, ombre douce) glisse sous l'actif en 260 ms, et saute sous mouvement réduit.

| Présentation | Quand | Composant |
|---|---|---|
| **Pilule glissante** | tout jeu d'onglets : filtre dans un panneau comme page à onglets | `components/shared/Tabs.tsx` (+ `TabPanel` pour le contenu) |

Le contrat ARIA n'est pas optionnel : `role="tablist"`, `aria-selected`, **un seul** onglet dans l'ordre de tabulation, flèches/`Home`/`End` pour circuler (`lib/ui/tabsKeyboard.ts`). Avec `idPrefix`, chaque onglet pointe vers son `TabPanel` (`role="tabpanel"`). Le panneau sous les onglets est un panneau ordinaire (ci-dessous), séparé de la pilule par une marge.

**Ne pas dessiner une autre présentation.** `SectionToggle.tsx` n'en est pas une : ce sont des `<Link>` de navigation qui empruntent le dessin de la pilule.

### Panneau, carte

```
rounded-lg border border-edge bg-panel p-6
```

`p-6` est le rembourrage réel des panneaux du dépôt (11 occurrences ; aucune en `p-4`). Menu, modale ou tout ce qui flotte au-dessus : `border-edge-strong bg-panel-raised shadow-2xl`.

### Puce, étiquette

```
rounded-full border border-edge px-3 py-1 text-xs text-ink
```

C'est le motif le plus répandu du dépôt, toutes catégories confondues — **51 occurrences**. Il est identique au bouton secondaire ci-dessus, et c'est normal : une puce cliquable *est* un petit bouton. En version discrète, remplacer `text-ink` par `text-ink-muted`.

### État vide

**Toujours `components/shell/EmptyState.tsx`.** Un écran vide est une invitation à agir, avec un bouton — pas une ligne de texte gris en italique.

Le composant existe et **un seul écran l'utilise** (`(monde)/page.tsx`). Partout ailleurs le vide est traité par une phrase en `text-xs italic text-ink-muted`, c'est-à-dire dans le style le moins visible du système, au moment précis où l'on a le plus besoin d'être guidé.

---

## 4. Rayons, densité, mouvement

| Élément | Rayon | Usages |
|---|---|---|
| Bouton, puce, onglet | `rounded-full` | 285 |
| Champ, menu, petit panneau | `rounded-md` | 302 |
| Carte, modale | `rounded-lg` | 39 |
| Grande surface : canevas, portrait, encart d'état vide | `rounded-xl` / `rounded-2xl` | 16 |

Les trois premiers viennent des jetons `--r-sm`/`--r-md`/`--r-lg`. Le quatrième est délibéré et couvre les grandes surfaces — un canevas de généalogie, un portrait, un encart en pointillés : un rayon de 10 px sur un bloc de 400 px se lit comme un angle droit. **Ne pas « corriger » ces seize-là vers `rounded-lg`.**

Seul écart réel : **`rounded` nu, 36 usages**, tous sur des champs de saisie — c'est-à-dire exactement l'usage de `rounded-md`, avec un rayon un peu plus petit. Une variante involontaire, à faire converger au fil des écrans qu'on rouvre, jamais en une passe.

**Taille de texte** — `text-sm` (14 px) est le défaut de l'interface, `text-xs` (12 px) pour ce qui est dense et secondaire, `text-base` (16 px) pour ce qui se lit vraiment (contenu de bloc, narration).
**Rien en dessous de `text-xs`.** Les `text-[10px]` et `text-[9px]` présents dans le dépôt sont de la dette, pas un exemple à suivre — ne pas en ajouter.

**Cible de clic** — au moins 24 px de haut sur un élément interactif, ce que donne `py-1` avec `text-xs`. En dessous (`py-0.5`), étendre la zone cliquable sans grossir le visuel plutôt que de laisser une cible de 20 px.

**Transitions** — `transition-colors` sur tout ce qui a un survol, et rien d'autre par défaut. `prefers-reduced-motion` est déjà traité globalement dans `tokens.css` ; ne pas le réimplémenter.

**Focus** — ne jamais écrire `outline-none` sans reposer un anneau visible. `:focus-visible` est défini une fois pour toute l'application dans `app/globals.css` ; le `outline-none` des champs ci-dessus ne retire que le contour permanent, pas celui du focus clavier.

---

## 5. Ce qu'un écran doit avoir

> **Cette section est prescriptive, pas descriptive** — contrairement aux §2 à §4, qui sont extraits du code. Aujourd'hui l'application compte **zéro `error.tsx`**, **zéro `loading.tsx`**, un seul usage d'`EmptyState`, et environ cent `fetch` sur cent trente qui ne testent pas `res.ok`. C'est l'écart le plus large entre cette charte et le dépôt, et c'est F‑01 à F‑05 du [rapport d'audit](./audit/2026-09-06-frontend-ux.md). À appliquer aux nouveaux écrans ; le rattrapage de l'existant est un chantier à part.

Quatre états, pas un. Un écran qui n'a que le cas nominal n'est pas fini.

| État | Ce qu'on affiche |
|---|---|
| **Chargement** | un indicateur, jamais un écran figé |
| **Vide** | `EmptyState`, avec l'action qui en sort |
| **Erreur** | ce qui a échoué, en français, et un bouton « Réessayer » |
| **Nominal** | le contenu |

**Un `fetch` dont on ne teste pas `res.ok` est un bug.** Un échec silencieux qui laisse l'écran sur « Chargement… » est le pire des rendus possibles : l'utilisateur attend quelque chose qui n'arrivera jamais.

---

## 6. Vérification avant de livrer un écran

- [ ] Aucune couleur littérale, aucune classe de couleur Tailwind — que des jetons.
- [ ] Les quatre modes testés : `dark`, `dim`, `soft`, `light`. Un panneau clair qui devient illisible en mode clair est le cas le plus fréquent.
- [ ] Le mode contraste élevé testé.
- [ ] Aucun `<select>`, aucune `<input type="checkbox">` native — `Dropdown` et `Checkbox`.
- [ ] Aucun `window.confirm`/`alert` — `ConfirmDialog`.
- [ ] Le `className` passé à `Dropdown` ne contient que de la mise en page.
- [ ] Rien sous `text-xs`.
- [ ] Navigable au clavier : `Tab` atteint tout, `Échap` ferme ce qui est ouvert.
- [ ] Les quatre états du §5 existent.
- [ ] Lisible à 375 px de large.
- [ ] Aucun émoji (§10) — icônes au trait ou glyphes de texte autorisés.
- [ ] Chaque élément nouveau ou modifié a sa planche au catalogue (§9).

---

## 7. L'état des correctifs structurels

### a. Déclarer `color-scheme` — **fait le 6 septembre**

La cause racine. `src/styles/tokens.css` déclare désormais `color-scheme` dans chaque bloc de mode, au plus près de la palette qu'il accompagne :

| Mode | Valeur |
|---|---|
| `dark`, `dim` (et `:root` sans attribut) | `dark` |
| `soft`, `light` | `light` |
| `[data-contrast="high"]` et `prefers-contrast: more` | `dark` — la palette de contraste élevé est sombre quel que soit le mode choisi |

Déclaré aussi sur `.wiki-bg-scope[data-mode=…]`, qui peut porter un mode différent de la racine (fond de page wiki, V2-G13) : ses contrôles suivent alors sa propre palette, pas celle de l'application autour.

Les deux dernières règles gagnent sur les modes par l'ordre du document, à spécificité égale — vérifié dans le CSS compilé, pas seulement raisonné.

Effet de bord assumé et voulu : les barres de défilement, les sélecteurs de date et le remplissage automatique changent d'aspect partout.

### b. Rendre le style de `Dropdown` non écrasable — **fait le 6 septembre**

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

### c. Les boutons hors charte — **corrigés le 6 septembre**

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

### d. Écrire un composant `Button` — à faire, sans urgence

`components/shared/Button.tsx`, variantes fermées — `primary` · `secondary` · `ghost` · `danger`, deux tailles. C'est ce qui rendrait la charte mécanique plutôt que déclarative : on n'oublie pas une classe qu'on n'écrit plus.

**Mais le recensement du §7c montre que ce n'est pas urgent** : 363 boutons sur 370 sont déjà conformes. Le gain n'est pas de réparer l'existant, il est d'empêcher la dérive future. À faire comme `Checkbox` et `Tabs` l'ont été — le composant d'abord, la conversion au fil des écrans qu'on rouvre, jamais une refonte en une passe.

### e. Les contrôles natifs — **convertis le 6 septembre**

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

### f. Deux couleurs hexadécimales — **traité le 6 septembre**

Couleur par défaut d'une zone de carte. **La charte les qualifiait de violation, à tort** : `zMapRegionColor` impose `#RRGGBB` pour le stockage en base et le rendu SVG — c'est une *donnée*, pas un style, et le §2 vise le style. Un jeton CSS n'y aurait aucun sens : il changerait rétroactivement la couleur de zones déjà enregistrées, et le sélecteur de couleur ne saurait pas quoi afficher.

Le vrai défaut était une **duplication** — la même valeur écrite à deux endroits sans lien entre eux, le schéma de création et le composant de tracé. Nommée une seule fois dans `src/core/schemas/mapRegion.ts`, à côté du format qu'elle respecte.

### g. Les tailles sous `text-xs` — dette de fond, pas un chantier

**209 occurrences** : `text-[10px]` (170), `text-[9px]` (22), `text-[11px]` (17). C'est F‑11 du rapport d'audit, et la réponse y est développée : figer une échelle et l'appliquer aux nouveaux écrans, convertir les anciens quand on les rouvre. Surtout pas une passe globale.

---

## 8. Pourquoi cette charte existe

Le dépôt est déjà très propre, et le recensement l'a confirmé plutôt que l'inverse : **363 boutons conformes sur 370**, deux couleurs hexadécimales sur ~36 000 lignes d'interface, les jetons respectés presque partout.

Le problème n'était donc pas l'indiscipline, et il n'appelait pas une refonte. C'était deux choses, l'une invisible et l'autre silencieuse :

- une propriété manquante (`color-scheme`) qui échappait à toute relecture de code, parce qu'elle ne se voit dans aucun composant ;
- un style recopié à la main qui dérive lentement — un `py-1` devenu `py-1.5`, un jeton de surface employé comme couleur de texte.

D'où la méthode suivie ici, et qui vaut pour la suite : **mesurer avant de refondre.** Le recensement des 370 boutons a pris dix minutes et a ramené le chantier de « 700 boutons à convertir » à « 7 boutons à corriger ».

Ce fichier rend la règle lisible. Le §7d la rendrait mécanique — et c'est ce qui marche vraiment, comme l'ont montré la règle ESLint sur `src/core` et celle sur le client `service_role`.

---

## 9. Le catalogue — où voir chaque élément

Neuf planches, en deux rangées sur le canevas : les briques (1 à 7), puis les éléments d'écran riches (8, 9). Chaque section d'une planche porte une ancre (`#boutons`, `#jauges`…) et nomme le composant à utiliser.

| Planche | Éléments |
|---|---|
| 1 · Fondations | jetons de couleur, typographie (Outfit, Geist, Geist Mono), rayons |
| 2 · Boutons et champs | boutons (principal, secondaire, fantôme, destructeur, lien de suppression, rond à icône), champ, date et heure natives, `Dropdown`, `Checkbox`, interrupteur |
| 3 · Onglets, puces, menus | `Tabs` (pilule glissante), puces, puces d'entité et de relation, `ActionsMenu`, en-tête de bloc (`BlockCard`), pastille de visibilité, palette en familles, œil, arborescence, `rail repliable` (`Rail`), rail du joueur, palette de commandes, radio, sommaire des règles (V3.1-93) |
| 4 · Surfaces et retours | `ConfirmDialog`, panneaux et `EmptyState`, ascenseur, info-bulle, aperçu de renvoi, bulles de chat, cartes de jet du salon, pastilles des fils privés, bandeaux et badges, volets à onglets, pastille chrome |
| 5 · Éléments d'écran | grille de disponibilités, curseur horaire, curseur natif, `Stepper`, bouton de dés et volet, barres, chargement, texte de fiche, règle au centre et son menu ⋮ (V3.1-94), panneau de renvoi et badge « Règle de la table » (V3.1-95) |
| 6 · Fiche de personnage | bouclier de CA, `StatBadge`, caractéristiques et sauvegardes, compétences et pastilles de maîtrise, `ActionButton`, `DieIcon`, égaliseur (emplacements, pacte et ressources), carte d'objet, états, bouton de jet de monstre, jauge à commandes (`CommandeE`), jets contre la mort (`BlocMourant`), nom de règle (`NomDeRegle`), choix rouverts par le repos (`ChoixRouverts`, V3.1-119) |
| 7 · Mode solo | `JaugeCirculaire`, fiche compacte, fil, barre d'intention « Que fais-tu ? » (pastilles cliquables, `BulleFlottante`, `Dropdown forme="pastille"`), échange compris par le moteur (V3.2-10), pastille de jet dans le fil et réglage « DD et réussites » (`PastilleJet`, V3.2-20), réglage « Récit » de Gestion de campagne (`RecitPanel`, V3.2-5), ligne du tour et onglet « Changements » (`TurnSummaryRow`, `AnnulerTour`, `OngletChangements`, V3.2-27), carte d'une quête proposée (`CarteQuete`, V3.2-94) |
| 8 · Wiki visuel | épingles et calques de carte, carte et liste par couches (V3.1-78), Généalogie (grands portraits, traits arrondis, barre) et Réseau (vignettes, filtres, survol), blocs Personnalité et Convictions (radar à bandes, barres, comparer avec), bloc Relation (face-à-face, fils à perle), frise, blocs Encadré, Tableau, Image et Chronologie (V3.1-66, 67, 68, 70, 71, 72, 73), bloc Carte et tarifs (V3.2-9), bloc Pièces (V3.2-19) |
| 9 · Outils du MJ | suivi d'initiative, table aléatoire et dé animé (V3.1-75), quête repliable (V3.1-76), musique : platine, bornes, fondus (V3.1-77), progression YouTube (V3.1-146), fiche de créature hors combat et en combat (V3.1-79), repaire et défenses (V3.1-147), budget de rencontre, assistant de création (chemin qui se ramifie, V3.1-49 ; caractéristiques, V3.1-52 ; équipement, V3.1-53 ; don de niveau, V3.1-118), accueil et personnalisation, statistiques du joueur (V3.1-91), éditeur des titres des joueurs (V3.1-92) |
| 10 · Téléphone | feuille du bas (`FeuilleDuBas`), barre flottante, accueil du lecteur (`AccueilLecteur`) et consultées récemment, éditeur plein écran (`EditeurPleinEcran`) |

**Écarts relevés en le construisant**, à corriger par tickets (jamais en passe globale) :
- ~~émojis dans `InitiativeTracker.tsx` et `SpellSelectionStep.tsx`~~ — retirés par V3.1-18 ;
- `MissingBlocksBanner.tsx` en ambre Tailwind en dur, pas un jeton ;
- deux règles pour « une barre qui baisse » : accent/danger sur la fiche, accent/terracotta/danger sur l'initiative et les rencontres ;
- aucun état « appuyé » (`:active`) propre sur les boutons — constaté, pas un défaut tant que personne n'en demande.

## 10. Icônes et glyphes

- **Icône = SVG au trait en ligne**, `stroke="currentColor"`, trait de 1,4 à 1,8, sans remplissage : elle prend la couleur du texte et suit tous les modes. Modèles : `EyeIcon.tsx`, `DieIcon.tsx`, la coche de `Checkbox.tsx`.
- **Glyphes de texte autorisés** (ils prennent aussi la couleur du texte) : `▾ ▸ ▴ ▲ ▼ ◁ ▷ ✕ × ✓ ☰ ⋮ ⠿ ✦ ☐ ☑ − +`.
- **Jamais d'émoji** (🎲 💀 🧑 ❓ 👁 ⚙…) : il est peint en couleur par le système, ne suit ni les jetons ni les modes, et change d'aspect d'un appareil à l'autre. ⚙ compte comme émoji : selon la police, il en devient un.
- Un bouton qui n'a qu'une icône porte un `aria-label`.

## 11. La coquille (repris de l'esquisse « verre minéral », §0 à §16)

Ce que l'esquisse a vérifié contre le code et qui fait donc foi. Les propositions de refonte de la même esquisse (rail repliable, dé encoché, ailes du solo) ne sont **pas** des règles : elles vivent dans le ticket V3.1-19.

- **Typographie** — trois familles chargées par `next/font` (`app/layout.tsx`), jamais Spectral/Inter/IBM Plex Mono malgré `specs/coquille-et-design.md` : **Geist** pour tout le texte (`--font-chrome` et `--font-narrative` pointent vers elle), **Outfit** pour les titres seulement (`.entity-title` 800, 30 px, `-0.02em` ; `.block-title` 700, 24 px), **Geist Mono** pour les valeurs du moteur (`.mech`, `1d6+3`, `CA 14`). Corps d'une fiche : 14 px, interligne 1,6.
- **Fond** — l'image du monde floutée (`.app-backdrop`, flou `--bg-blur`, `scale(1.08)`) sous un voile `--scrim` fixe par mode. `--h`/`--c` sont calculés une fois par image, à l'import (`builtinBackgrounds.ts`).
- **Volets à onglets** (`VoletsLayer.tsx`, ADR 0066) — un cadre `rounded-2xl border border-edge bg-panel shadow-2xl`, à 8 px du rail et des bords ; un ou deux volets côte à côte (séparateur de 20 à 80 %) ; chaque volet a sa barre d'onglets de 40 px en `bg-panel-sunken`, onglet affiché souligné d'accent, × par onglet, pastilles rondes de 28 px (agrandir +/−, fermer ×). Le défilement appartient à la fiche, jamais au document (ADR 0025).
- **Barre latérale MJ** (`Sidebar.tsx`) — panneau plein de 280 px, angles droits, collé au bord, `bg-panel-sunken`, sans flou propre. Sous 768 px : feuille du bas (`FeuilleDuBas`) ouverte par ☰ ; barre flottante en bas (V3.1-29).
- **Pastille chrome** (`ChromePill.tsx`) — radio et horloge, verre `bg-panel/90`, en haut à droite, sous les fenêtres maximisées.
- **Coquille joueur** (`PlayerShell.tsx`) — rail de 80 px, sept destinations, jamais l'onglet MJ ; sous 768 px, barre d'onglets en bas.
- **Wiki public** (`BookSkin.tsx`) — coquille de lecture, aucune commande, aucune donnée MJ dans le HTML servi. Sommaire nu de 256 px + colonne de 70ch, centrés ensemble. Fond par fiche (`.wiki-bg-backdrop`).
- **Deux comportements seulement** : sous 768 px et à partir de 768 px. Une tablette en portrait reçoit la mise en page desktop — zone d'ombre connue (~490 px pour la fenêtre de fiche à 820 px), à trancher avec la refonte.
- **Piège CSS** : une liste qui défile dans un conteneur dont la largeur change pose `overflow-y: auto` **et** `overflow-x: hidden`, sinon une barre horizontale apparaît pendant la transition.


## 12. L'écriture inclusive (AG-22)

L'interface s'adresse à toute la table, quel que soit le genre de chaque personne. Trois niveaux, dans cet ordre de préférence :

1. **Une tournure épicène** quand elle existe : « la table », « chaque membre », « les personnes invitées », « ton personnage », « la ou le MJ » évité au profit de « le MJ » (sigle épicène). Un verbe à l'infinitif ou un nom d'action évite souvent l'accord : « Inviter », « Invitation envoyée ».
2. **Le point médian** quand aucune tournure ne tient : « joueur·euse », « joueur·euses », « invité·e ». Un seul point médian par mot ; jamais de parenthèses ni de barre oblique.
3. **Pour un personnage précis**, l'accord suit son genre (`gender` de la fiche) ; le neutre prend « iel » et l'accord épicène ou au point médian. « Non précisé » se traite comme le neutre.

En pratique : on écrit d'abord la phrase sans genre ; on ne recourt au point médian que si la phrase devient lourde. Les identifiants techniques ne sont pas concernés. Le récit de l'IA en solo suit la même règle (V3.2-5).
