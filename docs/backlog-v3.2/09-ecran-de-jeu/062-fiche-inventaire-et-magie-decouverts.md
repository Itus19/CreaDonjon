# ☑ V3.2-62 — Fiche, inventaire et magie découverts · `M` · sans modèle IA · Modèle conseillé : Opus — **après V3.2-49**

Thème : [09-ecran-de-jeu](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- La fiche (allégée ou complète) ne montre que les facettes découvertes, « ? » pointillé sinon ; elle passe en tête pendant un combat.
- Classe d'armure estimée d'après l'armure vue, resserrée par les attaques du personnage. Jamais PV max, FP, ressources restantes.
- Inventaire vu, bourse en mots ; sorts vus (« sait lancer des sorts »), nommés sur un jet d'Arcanes dont le moteur fixe le DD.

**Critères d'acceptation**
- [x] Garde en cotte de mailles et bouclier : « CA 18 », sans jet (`facetDiscoveries.test.ts`, `ficheDecouverte.test.ts`).
- [x] Aucune facette non découverte dans la réponse, même vide (`facets.test.ts` : sans la facette `purse`, ni montant ni mot).

**Réalisé.** `src/core/rules/ficheDecouverte.ts` : `caEstimee` (règles 2024 : armure lourde exacte, intermédiaire Dextérité plafonnée à +2, légère ou sans armure Dextérité entière, bouclier en plus ; « 11 + ? » tant que la Dextérité est inconnue), `texteCa`, `bourseEnMots` (vide, maigre, bien garnie, rebondie). `readNpcDisplayView` envoie `acText` (la CA découverte d'abord, sinon l'estimation d'après les objets portés et vus qui renvoient à une fiche d'armure, une lecture groupée `resolveEquipmentData`) et `purseWords` ; plus jamais les PV. Une attaque ciblée sur un PNJ révèle sa facette `ac` (`revealAcFromAttack`, liée au tour : « Annuler ce tour » la retire) : le fait du tour la disait déjà. La Médecine ne révèle plus que la Constitution, jamais les PV. En combat, la page du PNJ passe avant « Envers toi » dans le volet, et sa fiche découverte en tête de la page.

**Écarts.** Les sorts : un PNJ ne lance encore aucun sort en solo, rien ne peut donc être « vu » ; la partie magie part dans V3.2-147. Un PNJ sans armure vue n'a pas de CA estimée (« CA ? ») : une armure naturelle ou un sort ne se devinent pas à l'œil. Les autres ressources (FP, emplacements, PV max) ne sont toujours pas envoyées.
