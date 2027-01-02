# ☐ V5-56 — Le moteur écrit la consigne d'image : d'une page à une phrase, sans IA · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable, V5-55)

Thème : [05-les-images-du-monde](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Étude.** `docs/audit/2026-12-30-generateur-d-images.md`. §3, §4, §7, §9, §10, §11.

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
- [ ] Mêmes faits, même charte, même graine : même consigne.
- [ ] Chaque valeur des listes de traits et de lieux a ses mots anglais (test).
- [ ] Un trait absent de l'entrée n'apparaît jamais dans la consigne.
- [ ] Aucune entrée ne rend une consigne dévêtue pour une personne qui n'est pas adulte (test).
- [ ] `npm run test:core` passe.

**Dépend de.** V5-55.

**Ce qui a été fait** (à remplir à la clôture).
