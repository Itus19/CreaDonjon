# ☐ V5-55 — Concevoir les images du monde : le moteur d'exécution, la charte d'image, où vivent les fichiers · `S` · sans modèle IA · Modèle conseillé : Fable

Thème : [05-les-images-du-monde](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Étude.** `docs/audit/2026-12-30-generateur-d-images.md`. §3 à §6.

**Objectif.** Trois moteurs d'exécution, trois propositions d'usage et plusieurs endroits où ranger les fichiers sont possibles. Une fois le ticket fait, un ADR tranche et une spec donne leurs contrats aux tickets de code.

**À faire.**
- ADR : le moteur d'exécution (OpenVINO Model Server, OpenVINO GenAI lancé par l'app, ou stable-diffusion.cpp), d'après V5-54 ; la dépendance dite comme le veut `docs/SECURITE.md` §6 (licence, taille, pourquoi pas à la main).
- Spec `specs/images-du-monde.md` : la charte d'image d'un monde (modèle, phrase de style, cadrages, graine, mots écartés) et où elle se règle ; le contrat de la consigne (V5-56) et du fournisseur (V5-57) ; les crans (aucune image, bibliothèque, images générées).
- La taille des images de lieu (demande de l'auteur du 31 décembre : au moins HD, si possible 4K, car l'image sert aussi sur la page du wiki) : générer en 768×512 puis agrandir quatre fois (étude §8) ; garder la grande pour le wiki, une version réduite pour le fond de scène.
- **Le format des personnes** (demande de l'auteur du 1er janvier) : un réglage de début de partie à trois valeurs, portrait, buste ou de la tête aux pieds, montré avec une image d'exemple de chacun (étude §10). Un seul réglage pour toute la partie ; il s'inscrit au registre des réglages (`specs/debut-de-partie.md`, V4-417) et dit s'il se change en jeu (proposé : oui, pour les images à venir seulement). Dire aussi la valeur par défaut.
- **La couleur de peau par reteinte** (étude §11) : le moteur écrit une couleur repère, le code reteinte vers la couleur de la fiche, un léger repeint finit l'image. Dire les couleurs repères, ce que la consigne s'interdit alors (vêtement de cette couleur), et quoi faire d'une personne très couverte. Restent hors d'atteinte d'une consigne : les yeux lumineux, les défenses d'une orque ; trancher entre un complément entraîné et plusieurs tirages (étude §10).
- **La table des tenues** (étude §11) : pour chaque classe et chaque métier du moteur, les mots de vêtement et l'objet en main ; la richesse s'y ajoute. Le mot du métier seul ne suffit pas.
- **Peu ou pas de vêtements** (sociétés naturistes, étude §11) : la tenue vient de la culture et du réglage de contenu mature de la partie ; une personne qui n'est pas adulte est toujours habillée, par une règle du code .
- **Le contenu sexuel entre adultes** (demande de l'auteur du 2 janvier, étude §12) : interdit par la politique d'usage de SDXL Turbo, permis par la licence OpenRAIL++ d'autres modèles. La charte d'image garde la licence du modèle et ce qu'elle autorise ; adultes seulement, règle du code ; réglage explicite éteint par défaut ; une image explicite ne quitte jamais le poste. Dire si l'image d'un moment (une scène) entre dans le thème.
- **Le modèle est remplaçable** (étude §12) : un champ de la charte, avec ses pas, son guidage et ses mots écartés ; aucun modèle essayé ne gagne partout.
- Ce que l'interface attend de l'image (accord avec le fil de la refonte, ticket V6-21) : format paysage 3:2, une image par lieu ; la clarté moyenne mesurée à l'enregistrement et rangée avec l'image, pour calculer le voile ; l'heure et la météo en teinte par le code ; en attendant l'image, celle du lieu parent ou un dégradé. La composition ne se garantit pas : la lisibilité vient du voile et du flou.
- Où vivent les fichiers : `assets` et le stockage en ligne pour le wiki de la table, le disque du poste pour une partie solo ; ce que chaque choix consomme (`docs/QUOTAS.md`).
- Les contenus matures : ce que la consigne écarte selon les réglages de la partie.
- Vérifier si un changement de schéma est nécessaire ; s'il l'est, s'arrêter et le dire.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Un ADR accepté par l'auteur.
- [ ] Une spec que V5-56 à V5-61 citent par section.

**Dépend de.** V5-54, et le choix de l'auteur entre les propositions A, B et C.

**Ce qui a été fait.** `docs/adr/0242-les-images-du-monde.md` (proposé) et `specs/images-du-monde.md`, le 2 janvier 2027. Le moteur retenu (OpenVINO GenAI piloté depuis Node) a été essayé sans Python : chargement 14 s, un buste en 5,6 s. Un changement de schéma est nécessaire (une colonne `assets.generated`) : il est dit dans l'ADR et attend l'auteur. Écrit sans V5-54 : ce qui dépend de la Surface est listé dans l'ADR. Le ticket se ferme à l'acceptation de l'ADR.
