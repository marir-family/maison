/* Réglages du site famille : c'est le SEUL fichier à modifier.
   Ne mettez pas les vrais prénoms ici (ce fichier est public) : ils se règlent dans « Comptes », une fois connecté. */
window.FAMILLE = {
  // 1) À copier depuis la console Firebase : Paramètres du projet > Vos applications > Configuration
  firebase: {
    apiKey: "AIzaSyD0fnOPDQLHXEPVU7W0UQBVj8OeGtexg3w",
    authDomain: "marir-family.firebaseapp.com",
    projectId: "marir-family",
    storageBucket: "marir-family.firebasestorage.app",
    messagingSenderId: "813452430108",
    appId: "1:813452430108:web:6cc9fea8ba8871981cc8d9",
  },
  // 2) Les identifiants deviennent des adresses fictives : identifiant@famille.example.com
  domaine: "famille.example.com",
  // 3) Votre compte, à créer une fois dans Firebase (le même identifiant figure dans firestore.rules).
  //    Tous les autres comptes se créent sur le site, dans « Comptes ».
  admin: "admin",
  maxComptes: 5,   // nombre de comptes actifs, le vôtre compris
};
