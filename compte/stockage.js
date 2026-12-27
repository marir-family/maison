/* Range les données de ce site à part dans le navigateur (préfixe « fam: »).
   Indispensable : deux sites hébergés sur la même adresse xxx.github.io partagent le même stockage,
   et les applications utilisent les mêmes clés que sur le site de classe. À charger en tout premier. */
(function () {
  "use strict";
  const P = Storage.prototype, PREF = "fam:", LS = window.localStorage;
  const lire = P.getItem, ecrire = P.setItem, oter = P.removeItem;
  let gele = false;
  P.getItem = function (k) { return lire.call(this, this === LS ? PREF + k : k); };
  P.setItem = function (k, v) { if (this === LS) { if (!gele) ecrire.call(this, PREF + k, v); } else ecrire.call(this, k, v); };
  P.removeItem = function (k) { oter.call(this, this === LS ? PREF + k : k); };
  // Après geler(), plus aucune écriture jusqu'au rechargement : une application qui enregistre
  // en quittant la page n'écrase pas la sauvegarde qu'on vient de récupérer ou d'effacer.
  window.Stockage = { geler() { gele = true; } };
})();
