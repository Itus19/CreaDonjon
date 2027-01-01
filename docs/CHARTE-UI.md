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

**Animations communes** (V3.2-175 à 180, choisies sur esquisses le 7 décembre) — toutes posées une fois dans `app/globals.css`, à ne pas réécrire composant par composant :
- **Survol** (V3.2-207, à la place du relief de V3.2-175) : un contour ambre (bord et anneau de 1 px) autour d'un bouton ou d'un lien en pilule et d'une carte cliquable (`rounded-lg`, `rounded-xl`) ; une barre ambre à gauche d'une ligne du rail (`ligne-rail`). Les éléments de menu, de liste et les onglets gardent leur changement de fond. Curseur en main sur tout bouton actif, interdit sur un bouton désactivé.
- **Clic** : un anneau d'accent part du bord et s'efface (220 ms), posé par `PulseAuClic` (un seul écouteur dans le layout racine). Jamais de `transform` : un bouton centré par `translate` ne doit pas bouger.
- **Carte qui s'agrandit** : `useAgrandissement` (`components/shared/`), par l'API View Transitions ; le style `styleBloc` sur le bloc, `styleVue` sur la vue agrandie.
- **Icônes qui apparaissent** : les `svg aria-hidden` d'un `[role="menu"]` ou d'un conteneur `.apparition-icones` passent du flou au net en cascade, à l'ouverture seulement. Jamais de flou au survol.
- **Portrait, illustration** : `revelerImage` (ref) ou `ImageRevelee` (composant serveur) les fait sortir d'une brume une fois chargés. Pas pour une icône ni une vignette.
- **Champ de fichier** (V3.2-208) : son bouton prend la forme du bouton secondaire, sans classe à poser. Un champ caché derrière un vrai bouton reste possible.
- **Curseur** (V3.2-209) : dessiné par `app/globals.css` (piste remplie d'ambre jusqu'à la pastille ronde), plus par le navigateur ; `RemplissageCurseurs` tient la part remplie à jour. Ne plus compter sur `accent-accent`.
- **Voile d'une fenêtre** : ajouter `voile-floute` à côté de `bg-scrim` (flou de 4 px, fondu d'entrée). Pas plus fort : il coûte cher par-dessus la carte.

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
- [ ] Essayé dans une fenêtre de 1400 × 860, 1024 × 600 et 800 × 560 : les colonnes suivent la place (`@container`), pas l'écran (ADR 0192).
- [ ] Toute zone qui défile porte `.zone-defilante` : contour du survol entier, ascenseur écarté.
- [ ] Aucun émoji (§10) — icônes au trait ou glyphes de texte autorisés.
- [ ] Chaque élément nouveau ou modifié a sa planche au catalogue (§9).

---

## 7. L'état des correctifs structurels

Les correctifs de septembre (a. `color-scheme`, b. `Dropdown`, c. boutons hors charte, e. contrôles natifs, f. couleurs hexadécimales), tous faits, et la raison d'être de la charte (ancien §8) sont dans [`historique/charte-ui-correctifs.md`](historique/charte-ui-correctifs.md). Restent ouverts :

### d. Écrire un composant `Button` — à faire, sans urgence

`components/shared/Button.tsx`, variantes fermées — `primary` · `secondary` · `ghost` · `danger`, deux tailles. C'est ce qui rendrait la charte mécanique plutôt que déclarative : on n'oublie pas une classe qu'on n'écrit plus.

**Mais le recensement du §7c montre que ce n'est pas urgent** : 363 boutons sur 370 sont déjà conformes. Le gain n'est pas de réparer l'existant, il est d'empêcher la dérive future. À faire comme `Checkbox` et `Tabs` l'ont été — le composant d'abord, la conversion au fil des écrans qu'on rouvre, jamais une refonte en une passe.

### g. Les tailles sous `text-xs` — dette de fond, pas un chantier

**209 occurrences** : `text-[10px]` (170), `text-[9px]` (22), `text-[11px]` (17). C'est F‑11 du rapport d'audit, et la réponse y est développée : figer une échelle et l'appliquer aux nouveaux écrans, convertir les anciens quand on les rouvre. Surtout pas une passe globale.

---

## 8. Pourquoi cette charte existe

Déplacé dans [`historique/charte-ui-correctifs.md`](historique/charte-ui-correctifs.md). En une phrase : **mesurer avant de refondre**, et rendre la règle mécanique (un composant, une règle ESLint) plutôt que déclarative.

---

## 9. Le catalogue — où voir chaque élément

**Pour trouver une section**, lis [`catalogue/SOMMAIRE.md`](catalogue/SOMMAIRE.md) (toutes les sections, avec leur composant), puis affiche-la seule : `npm run catalogue:section -- <Planche> <identifiant>`. Une planche ne se lit jamais en entier (V3.2-153).

Onze planches, en deux rangées sur le canevas : les briques (1 à 7), puis les éléments d'écran riches (8 à 11). Chaque section d'une planche porte une ancre (`#boutons`, `#jauges`…) et nomme le composant à utiliser.

| Planche | Éléments |
|---|---|
| 1 · Fondations | jetons de couleur, typographie (Outfit, Geist, Geist Mono), rayons |
| 2 · Boutons et champs | boutons (principal, secondaire, fantôme, destructeur, lien de suppression, rond à icône), champ, date et heure natives, `Dropdown`, `Checkbox`, interrupteur |
| 3 · Onglets, puces, menus | `Tabs` (pilule glissante), puces, puces d'entité et de relation, `ActionsMenu`, en-tête de bloc (`BlockCard`), pastille de visibilité, palette en familles, œil, arborescence, `rail repliable` (`Rail`), rail du joueur, palette de commandes, radio, sommaire des règles (V3.1-93) |
| 4 · Surfaces et retours | `ConfirmDialog`, panneaux et `EmptyState`, ascenseur, info-bulle, aperçu de renvoi, bulles de chat, cartes de jet du salon, pastilles des fils privés, bandeaux et badges, volets à onglets, pastille chrome |
| 5 · Éléments d'écran | grille de disponibilités, curseur horaire, curseur natif, `Stepper`, bouton de dés et volet, barres, chargement, texte de fiche, règle au centre et son menu ⋮ (V3.1-94), panneau de renvoi et badge « Règle de la table » (V3.1-95), frise du calcul de l'histoire (V3.2-197), tableau soigné des fiches de règle (`ProgressionTable` : lignes alternées, ligne de base en or, V4-55), carte de créature convoquée avec sélecteurs de variante et d'emplacement (`CarteCreatureConvoquee`, V4-117, V4-121), rangée de formes au choix et liste « Autre bête de FP 0 » (`CarteFormesAuChoix`, V4-122), puces en tête d'une fiche de don (`PucesIdentite` : catégorie, prérequis verts ou rouges vus d'un personnage, « Répétable », V4-56), table des usages par niveau d'une ressource (`ProgressionTable`, V4-56), fiche de classe et de sous-classe (puces d'identité de `ClassBasics`, ◆ sur une colonne qui remplit une ressource, cartes d'aptitude sous la table `CartesDAptitudes`, sorts toujours préparés en tableau soigné, V4-57), fiche d'espèce et d'historique (puces d'identité, vision dans le noir déduite des traits, lignages en tableau soigné `TableauDesLignages` avec une colonne par niveau de sort et « En plus », cartes de traits, carte du don d'origine avec sa liste imposée, V4-58), fiche d'objet (puces `PucesObjet` : catégorie, rareté, harmonisation et par qui, ce qu'il reçoit ; « Ce qu'il lance » en tableau soigné `CeQuIlLance` avec son tableau par niveau ; puce « Choisir le sort » sur une ligne du sac `PuceChoixRecu` ; groupe « Objets » et menu « Lancer… » au suivi d'initiative, V4-59 ; dans ce groupe, la rangée d'un objet jeté ou posé avec « Lancer ▸ » (pastilles des cibles dessous), « Enduire ▸ » pour une dose de poison du sac (pastilles des armes tenues) ou « Poser ▸ » (`RangeesObjetsJetes`, V4-132) ; parmi les actions du tour, à côté de « Se libérer de… », « Éteindre les flammes (action) » pour une créature en feu et « Retendre … (action) » pour un piège refermé à portée de main et « Ramasser … (action) » pour un objet posé à portée de main (`SeLibererDeZone`, V4-132) ; « Libérer Brann de la Frappe piégeuse (DD 14) », un bouton par allié pris à 1,50 m (V4-193, esquisse A) ; dans les rangées « Lancer » d'un monstre, le coût « en action bonus » ou « en réaction » après l'usage, V4-139), fiche de créature en parchemin (`FicheCreature`, classes `.parchemin` : puces d'identité, nombres, caractéristiques en tableau soigné, une carte par action rangée par moment avec sa puce d'usage, légendaires en tableau, puce « décrite » sur une action que le moteur ne joue pas, V4-60) |
| 6 · Fiche de personnage | bouclier de CA, `StatBadge`, caractéristiques et sauvegardes, compétences et pastilles de maîtrise, `ActionButton`, `DieIcon`, égaliseur (emplacements, pacte et ressources), carte d'objet, états, bouton de jet de monstre, jauge à commandes (`CommandeE`), jets contre la mort (`BlocMourant`), nom de règle (`NomDeRegle`), choix rouverts par le repos (`ChoixRouverts`, V3.1-119), pastilles « Autre plan » et « Cercle de téléportation » de l'en-tête d'un lieu (`PastillesDuLieu`, V4-196), Sac sans fond déplié avec jauge, « Ranger » et « Sortir » (`FicheJouableSac`, V4-196), onglet Atelier : rangée d'ouvrage avec « Travailler ▸ », tableau soigné « Fabriquer » par outil et ligne refusée grisée avec sa raison (`AtelierTab`, V4-212), atelier de sorts et grimoire de la magie du monde (`MagieDuMonde`, `ComposerUnSort`, V5-33), compétences pratiquées de la fiche sans classe (`CompetencesPratiquees`, V5-27) |
| 7 · Mode solo | `JaugeCirculaire`, fiche compacte, fil, barre d'intention « Que fais-tu ? » (pastilles cliquables, `BulleFlottante`, `Dropdown forme="pastille"`), échange compris par le moteur (V3.2-10), jet demandé dans le fil et réglage « DD et réussites » (`PastilleJet`, V3.2-20), réglage « Récit » de Gestion de campagne (`RecitPanel`, V3.2-5), ligne du tour et onglet « Changements » (`TurnSummaryRow`, `AnnulerTour`, `OngletChangements`, V3.2-27), carte d'une quête proposée (`CarteQuete`, V3.2-94), offres du tour des PNJ sur la carte commune des demandes (`OffreDuFil`, V4-204), onglet « Sauvegarde » d'une partie solo (`PanneauSauvegarde`, V3.2-240), pastille « non identifié » ou « maudit » sous le nom d'une ligne du sac (aussi à la table) avec « Étudier » (repos court) et « Goûter » (potion), case du MJ « inconnu de … » sur la même ligne (`PastilleObjetInconnu`, V4-95), comptoir des denrées (pastille « Denrées », `Comptoir`, V4-86) |
| 8 · Wiki visuel | épingles et calques de carte, carte et liste par couches (V3.1-78), Généalogie (grands portraits, traits arrondis, barre) et Réseau (vignettes, filtres, survol), blocs Personnalité et Convictions (radar à bandes, barres, comparer avec), bloc Relation (face-à-face, fils à perle), frise, blocs Encadré, Tableau, Image et Chronologie (V3.1-66, 67, 68, 70, 71, 72, 73), bloc Carte et tarifs (V3.2-9), bloc Pièces (V3.2-19), bloc « Magie du lieu » du MJ et fenêtre de Téléportation (`WorldMagicBlockEditor`, V4-196), bloc Cours connus (`KnownPricesView`, V4-86) |
| 9 · Outils du MJ | suivi d'initiative, table aléatoire et dé animé (V3.1-75), quête repliable (V3.1-76), musique : platine, bornes, fondus (V3.1-77), progression YouTube (V3.1-146), fiche de créature hors combat et en combat (V3.1-79), repaire et défenses (V3.1-147), budget de rencontre, assistant de création (chemin qui se ramifie, V3.1-49 ; caractéristiques, V3.1-52 ; équipement, V3.1-53 ; don de niveau, V3.1-118), création sans classe avec sa barre de budget (`CreationSansClasse`, V5-26), partage des heures de pratique et rituel à plusieurs (`HeuresDeLaTable`, `RituelALaTable`, V5-42), accueil et personnalisation, statistiques du joueur (V3.1-91), éditeur des titres des joueurs (V3.1-92), onglet « Malédiction » du formulaire « Exposer à… » et puce rouge « Lever » au panneau des afflictions (`OngletMalediction`, V4-95), éditeur de fiche unique en deux colonnes, pastilles de portée, de zone (dessin à l'échelle) et de durée, palette « Ajouter ▸ » en familles (V4-63) |
| 10 · Téléphone | feuille du bas (`FeuilleDuBas`), barre flottante, accueil du lecteur (`AccueilLecteur`) et consultées récemment, éditeur plein écran (`EditeurPleinEcran`) |
| 11 · Mécaniques | les sept formes d'une mécanique (`specs/grammaire-des-mecaniques.md`, ADR 0179), deux exemples chacune, avec le composant à réutiliser |

**Écarts relevés en le construisant**, à corriger par tickets (jamais en passe globale) :
- ~~émojis dans `InitiativeTracker.tsx` et `SpellSelectionStep.tsx`~~ — retirés par V3.1-18 ;
- `MissingBlocksBanner.tsx` en ambre Tailwind en dur, pas un jeton ;
- deux règles pour « une barre qui baisse » : accent/danger sur la fiche, accent/terracotta/danger sur l'initiative et les rencontres ;
- ~~aucun état « appuyé » (`:active`) propre sur les boutons~~ — le pulse au clic en tient lieu (V3.2-176).

## 10. Icônes et glyphes

- **Icône = SVG au trait en ligne**, `stroke="currentColor"`, trait de 1,4 à 1,8, sans remplissage : elle prend la couleur du texte et suit tous les modes. Modèles : `EyeIcon.tsx`, `DieIcon.tsx`, la coche de `Checkbox.tsx`.
- **Glyphes de texte autorisés** (ils prennent aussi la couleur du texte) : `▾ ▸ ▴ ▲ ▼ ◁ ▷ ✕ × ✓ ☰ ⋮ ⠿ ✦ ☐ ☑ − +`.
- **Signes des genres de frise** (V3.2-193, `signeGenre` dans `lib/ui/axeBande.ts`) : un glyphe de texte par genre, dessiné dans le point coloré quand il est assez grand (`* † ‡ » + ? & § ¬ % ! · × ∅ → ¤ ↑ / ↓ ◆ □ = ~`). Le signe distingue le genre sans dépendre de la couleur.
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
- **Wiki public** (`BookSkin.tsx`) — coquille de lecture, aucune commande, aucune donnée MJ dans le HTML servi. Sommaire nu de 256 px + colonne de 70ch, centrés ensemble. Fond par fiche (`.wiki-bg-backdrop`). Dans le livre des joueuses, le sommaire porte en plus une section « Règles » repliable (V4-391).
- **Deux comportements seulement** : sous 768 px et à partir de 768 px. Une tablette en portrait reçoit la mise en page desktop — zone d'ombre connue (~490 px pour la fenêtre de fiche à 820 px), à trancher avec la refonte.
- **Piège CSS** : une liste qui défile dans un conteneur dont la largeur change pose `overflow-y: auto` **et** `overflow-x: hidden`, sinon une barre horizontale apparaît pendant la transition.


## 12. L'écriture inclusive (AG-22)

L'interface s'adresse à toute la table, quel que soit le genre de chaque personne. Trois niveaux, dans cet ordre de préférence :

1. **Une tournure épicène** quand elle existe : « la table », « chaque membre », « les personnes invitées », « ton personnage », « la ou le MJ » évité au profit de « le MJ » (sigle épicène). Un verbe à l'infinitif ou un nom d'action évite souvent l'accord : « Inviter », « Invitation envoyée ».
2. **Le point médian** quand aucune tournure ne tient : « joueur·euse », « joueur·euses », « invité·e ». Un seul point médian par mot ; jamais de parenthèses ni de barre oblique.
3. **Pour un personnage précis**, l'accord suit son genre (`gender` de la fiche) ; le neutre prend « iel » et l'accord épicène ou au point médian. « Non précisé » se traite comme le neutre.

En pratique : on écrit d'abord la phrase sans genre ; on ne recourt au point médian que si la phrase devient lourde. Les identifiants techniques ne sont pas concernés. Le récit de l'IA en solo suit la même règle (V3.2-5).
