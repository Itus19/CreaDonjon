/*
 * Le pont entre le générateur d'Azgaar et CreaDonjon (V4-244, ADR 0191).
 * Écrit pour CreaDonjon, il s'exécute avant le générateur, dans le cadre isolé.
 * Il attend la carte, demande l'export « Complet » et l'envoie à la page qui a
 * ouvert le cadre. `scripts/azgaar/copier.ts` le pose dans la copie.
 */
(() => {
  // Un cadre isolé n'a pas de stockage : le générateur en reçoit un en mémoire.
  for (const nom of ["localStorage", "sessionStorage"]) {
    const valeurs = new Map();
    const stockage = {
      getItem: (cle) => (valeurs.has(cle) ? valeurs.get(cle) : null),
      setItem: (cle, valeur) => void valeurs.set(cle, String(valeur)),
      removeItem: (cle) => void valeurs.delete(cle),
      clear: () => valeurs.clear(),
      key: (i) => [...valeurs.keys()][i] ?? null,
      get length() {
        return valeurs.size;
      },
    };
    Object.defineProperty(window, nom, { value: stockage, configurable: true });
  }

  // Ailleurs que sur `localhost` ou `127.0.0.1`, le générateur s'enregistre pour marcher hors ligne. Un cadre
  // isolé n'y a pas droit : y toucher arrête tout avant la carte. Sans la propriété, il s'en passe (V5-72).
  delete Navigator.prototype.serviceWorker;

  // Les réglages choisis dans l'app (V4-246) : le générateur les lit comme s'ils étaient verrouillés chez lui.
  const verrous = new URLSearchParams(location.search).get("verrous");
  if (verrous) localStorage.setItem("fmg-locks", verrous);

  // Même graine, même monde, quel que soit le navigateur : ses unités et ses textes suivent la langue.
  Object.defineProperty(navigator, "language", { value: "en" });
  Object.defineProperty(navigator, "languages", { value: ["en"] });

  // La page vérifie que le message vient de son cadre ; il ne porte aucun secret.
  const envoyer = (message) => window.parent.postMessage(message, "*");
  const direLErreur = (raison) => envoyer({ type: "azgaar:erreur", message: String(raison?.message ?? raison).slice(0, 500) });
  window.addEventListener("error", (e) => {
    if (e.message) direLErreur(e.message);
  });
  window.addEventListener("unhandledrejection", (e) => direLErreur(e.reason));

  // Les fins de la chaîne de génération : voyages et zones sont calculés en dernier.
  const carteFinie = () => window.pack?.journeys && window.pack.zones && window.pack.burgs?.length > 1;

  const attendre = () => {
    const bouton = document.querySelector("[data-action=jsonFull]");
    if (!carteFinie() || !bouton) return void setTimeout(attendre, 50);
    // Le dessin suit le calcul : on lui laisse finir son tour.
    setTimeout(() => {
      const creer = URL.createObjectURL.bind(URL);
      // Le bouton fabrique un fichier : on lit ce fichier (le téléchargement, lui, est refusé par le cadre).
      URL.createObjectURL = (fichier) => {
        fichier.text().then((json) => envoyer({ type: "azgaar:carte", json }), direLErreur);
        return creer(fichier);
      };
      bouton.click();
    }, 500);
  };
  attendre();
})();
