# ☑ V5-56 — Le moteur écrit la consigne d'image : d'une page à une phrase, sans IA · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable, V5-55)

Thème : [05-les-images-du-monde](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Étude.** `docs/audit/2026-12-30-generateur-d-images.md`. §3, §4, §7, §9, §10, §11.

**Spec.** `specs/images-du-monde.md` §5 ; à reprendre d'après elle : le repli d'une personne très couverte, et les traits laissés de côté.

**Objectif.** Un modèle d'images veut une phrase anglaise courte. Une fois le ticket fait, le noyau la compose d'après ce que le moteur sait d'une personne ou d'un lieu, toujours la même pour la même page.

**À faire.**
- Dans `src/core/`, tests d'abord : une fonction pure qui reçoit des faits déjà filtrés (traits physiques de V4-31, espèce, âge, métier ; ou biome, sorte de lieu, saison, météo, heure), la charte d'image du monde et une graine, et rend la consigne, les mots écartés, la taille et la graine de l'image.
- Une table du vocabulaire fermé du moteur vers l'anglais. Un trait sans entrée fait échouer un test, pas la partie.
- Une fiche de mots par espèce et par lignage (nom anglais, mots qui la font venir, mots à ne pas écrire), d'après l'essai de l'étude §7 : nommer l'espèce et le genre d'abord, puis les traits ; pas de genre pour un drakéide ; « hornless » pour un orc ; jamais « size of a child » pour un halfelin.
- L'âge s'écrit en chiffres avec un mot de visage (étude §9).
- Trois cadrages de personne, d'après le réglage de la partie (étude §10) : portrait 512×512, buste 512×640 (sans le mot « portrait »), de la tête aux pieds 512×768 ; « standing alone, single figure » ; la tenue écrite en entier ; jamais le mot « tail ».
- Fiches du tieffelin, du goliath et de l'aasimar d'après l'étude §10 : la couleur de peau dite trois fois en tête ; « wingless » et « ring halo above the head » sans « radiant », « metallic », « feathers » ni « saint ».
- La tenue vient d'une table par classe et par métier (étude §11), jamais du seul mot du métier ; la richesse la nuance.
- La couleur de peau hors des teintes humaines s'écrit en couleur repère, et la fonction rend aussi la reteinte à appliquer (teinte de départ, couleur d'arrivée) ; aucun vêtement de la couleur repère.
- Une personne qui n'est pas adulte est toujours écrite habillée, quel que soit le réglage de la partie (test).
- La consigne tient dans la limite du modèle (77 jetons) : les traits les plus distinctifs d'abord.
- Le filtrage par audience se fait **avant**, côté serveur (règle 11) : la fonction ne reçoit jamais un trait caché.

**Sous-tâches Haiku** : compléter la table des mots d'après les listes du moteur.

**Critères d'acceptation**
- [x] Mêmes faits, même charte, même graine : même consigne.
- [x] Chaque valeur des listes de traits et de lieux a ses mots anglais (test).
- [x] Un trait absent de l'entrée n'apparaît jamais dans la consigne.
- [x] Aucune entrée ne rend une consigne dévêtue pour une personne qui n'est pas adulte (test).
- [x] `npm run test:core` passe.

**Dépend de.** V5-55.

**Ce qui a été fait** (2 janvier 2027, sans migration ; fait avant V5-55, d'après l'étude seule).
- `src/core/images/consigne/` : `consigneDImage(faits, charte, graine)`, avec les tables `motsDesTraits.ts`, `especesDImage.ts`, `tenues.ts` et `motsDesLieux.ts`. Un trait ou un lieu sans ses mots ne compile pas.
- La charte d'un monde : quatre styles (huile, encre, enluminure, aquarelle), trois formats, et le réglage des coutumes peu vêtues. Le format par défaut et l'écran où l'on règle la charte restent à V5-55.
- La limite de 77 jetons : chaque morceau a un rang ; la tenue, le cadrage et le style entrent toujours, puis les traits du plus rare au plus courant. Le compte suit le vrai découpage du modèle : aucun écart sur 650 consignes.
- Une personne très couverte (robe, armure entière) n'est pas reteintée : son teint s'écrit tel quel.
- L'âge est celui qu'on donnerait à l'œil : une elfe de 740 ans se peint comme une humaine de 84 ans.
- Une personne qui n'est pas adulte, par l'âge de son espèce ou par le nôtre, porte toujours la même tenue entière. Une coutume peu vêtue couvre quand même la poitrine et les hanches, et demande un âge adulte connu. La nudité entière d'un peuple naturiste n'est pas écrite : elle dépend des réglages de contenu, à décider dans V5-55.
- Cinquante consignes ont été peintes (SDXL Turbo, 2 janvier 2027). Les quatre styles se distinguent, l'enfant est habillé, mais la moitié des métiers ne se reconnaissait pas et cinq lieux sortaient avec le même arbre d'automne. Corrigé : le métier suit le genre, la tenue avec ses couleurs et le geste passent avant le visage, trois traits au plus hors du portrait, un fond brun pour une peau repère, le lieu en tête et la saison en dernier.
- Deuxième série peinte le même jour : 26 métiers sur 31 et tous les lieux se reconnaissent ; le goliath et l'orc gris sont réussis. Les cinq métiers flous, les objets d'une autre époque (toque, tasses, cartes) et le tieffelin (ni violet ni couvre-chef, plage de reteinte élargie) sont repris en mots, pas encore repeints. Il reste une fausse signature au bas des paysages, défaut connu du modèle : V5-59 la rogne ou la laisse au voile.
