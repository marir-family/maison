/* Comptes de la famille (Firebase) : connexion, progression en ligne, temps passé.
   Ordre dans chaque page : config.js, compte/stockage.js, compte/firebase.js, puis
   <script src="compte/compte.js" data-app="maths-6e"></script> */
(function () {
  "use strict";
  const F = window.FAMILLE, LS = window.localStorage, SS = window.sessionStorage;
  const PRESENCE_S = 120, SYNC_S = 30, TAILLE_MAX = 900000;   // un document Firestore est limité à 1 Mo
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const lireJSON = t => { try { return JSON.parse(t); } catch (e) { return null; } };
  const estParent = m => m.role === "parent" || m.role === "admin";
  const pl = (n, mot) => `${n} ${mot.split(" ").map(m => n > 1 ? m + "s" : m).join(" ")}`;

  /* ---------- Les applications : clés enregistrées, résumé, détail pour les parents ---------- */
  function maths(nom, k) {
    return { nom, prof: k + "-prof-ok", cles: [k + "-eleve", k + "-record", k + "-brouillon", k + "-brouillon-pos"], facultatif: [k + "-brouillon"],
      resume: d => { const s = lireJSON(d[k + "-eleve"]), p = Object.values((s && s.prog) || {});
        const ok = p.reduce((n, c) => n + Object.values((c && c.items) || {}).filter(x => x && x.ok).length, 0);
        const ch = p.filter(c => c && Object.keys(c.items || {}).length).length;
        return ch ? `${pl(ok, "exercice réussi")} · ${pl(ch, "chapitre commencé")}` : ""; },
      // Titres et totaux viennent de l'application elle-même : disponible seulement sur sa page
      detail: d => { const s = lireJSON(d[k + "-eleve"]);
        if (!s || !window.U || !U.statsChapitre || !window.CHAPITRES) return null;
        return Object.entries(s.prog || {}).filter(([id, c]) => CHAPITRES[id] && c && (Object.keys(c.items || {}).length || c.eval)).map(([id, c]) => {
          const st = U.statsChapitre(CHAPITRES[id], c), i = (window.PROGRAMME || []).find(x => x.id === id) || CHAPITRES[id];
          const note = c.eval && c.eval.note != null ? c.eval.note : null;
          return { t: String(i.titre || id), ok: st.faits || 0, n: st.total || 0, premier: st.premier || 0, temps: Math.round(c.temps || 0), note };
        }); } };
  }
  const APPS = {
    "maths-6e": maths("Maths 6e", "maths6e"),
    "maths-5e": maths("Maths 5e", "maths5e"),
    "maths-4e": maths("Maths 4e", "maths4e"),
    "maths-3e": maths("Maths 3e", "maths3pm"),
    "maths-2de": maths("Maths Seconde", "maths2de"),
    "ludimaths": { nom: "Ludi'Maths", cles: ["pixelart-v1", "pixelart-ui"],
      resume: d => { const v = Object.entries(lireJSON(d["pixelart-v1"]) || {});
        const ok = v.filter(([k, x]) => x && (k === "deform" ? Object.keys(x.done || {}).length : x.done)).length;
        return v.length ? `${pl(ok, "activité réussie")} · ${pl(v.length - ok, "commencée")}` : ""; } },
    "darija": { nom: "DARija QUEST", cles: ["darijaquest.v1"],
      resume: d => { const s = lireJSON(d["darijaquest.v1"]); if (!s || !s.init) return "";
        return `${s.xp || 0} XP · ${pl(Object.keys(s.done || {}).length, "leçon terminée")} · ${pl(Object.values(s.days || {}).filter(j => j && j.a).length, "jour actif")}`; } },
    "invocations": { nom: "Invocations", cles: ["invocations.v2"],
      resume: d => { const s = lireJSON(d["invocations.v2"]); if (!s) return "";
        const n = Object.keys(s.su || {}).length, f = Object.keys(s.fav || {}).length;
        return n || f ? `${pl(n, "invocation apprise")} sur 269 · ${pl(f, "favori")}` : ""; },
      detail: () => window.INVOCATIONS_DETAIL ? INVOCATIONS_DETAIL() : null },
    "coran": { nom: "Coran", cles: ["coran.v1"],
      resume: d => { const s = lireJSON(d["coran.v1"]); if (!s) return "";
        const v = Object.values(s.etat || {}), c = v.filter(x => x === 2).length, e = v.filter(x => x === 1).length, l = s.dernier;
        return [c ? `${pl(c, "sourate connue")} sur 114` : "", e ? `${e} en cours` : "", l ? `dernière lue : ${l.nom}, page ${l.p}` : ""].filter(Boolean).join(" · "); } },
    "accueil": { nom: "Accueil" }, "suivi": { nom: "Suivi" }, "comptes": { nom: "Comptes" },
  };
  const APP = (document.currentScript && document.currentScript.dataset.app) || "accueil";
  const DEF = APPS[APP] || {};
  const JEUX = Object.keys(APPS).filter(a => APPS[a].cles);

  const instantane = def => { const d = {}; (def.cles || []).forEach(k => { const v = LS.getItem(k); if (v != null) d[k] = v; });
    (def.facultatif || []).forEach(k => { if (JSON.stringify(d).length > TAILLE_MAX) delete d[k]; }); return d; };
  const effacer = def => (def.cles || []).forEach(k => LS.removeItem(k));
  // Mémoire de l'appareil : { proprio, membre, maj: { app: version }, envoye: { app: empreinte du dernier envoi } }
  const META = "compte:local";
  const meta = () => Object.assign({ proprio: null, membre: null, maj: {}, envoye: {} }, lireJSON(LS.getItem(META)));
  const ecrireMeta = m => LS.setItem(META, JSON.stringify(m));
  const empreinte = d => { const t = JSON.stringify(d); let h = 5381; for (let i = 0; i < t.length; i++) h = (h * 33 ^ t.charCodeAt(i)) >>> 0; return t.length + "-" + h; };
  const aEnvoyer = a => { const d = instantane(APPS[a]); return Object.keys(d).length > 0 && empreinte(d) !== meta().envoye[a]; };

  /* ---------- Corrigés ouverts pour les parents (équivalent du « mode prof ») ----------
     Une seule fois par onglet et par application : le parent peut ensuite quitter ce mode depuis l'application. */
  function ouvrirCorriges() {
    if (!DEF.prof || SS.getItem("fam-vu-" + APP)) return false;
    SS.setItem("fam-vu-" + APP, "1"); SS.setItem(DEF.prof, "1"); return true;
  }
  function fermerCorriges() { JEUX.forEach(a => { SS.removeItem("fam-vu-" + a); if (APPS[a].prof) SS.removeItem(APPS[a].prof); }); }
  { const m = meta(); if (m.proprio && m.membre && estParent(m.membre)) ouvrirCorriges(); }

  /* ---------- Interface ---------- */
  const css = `
  .cpt-voile{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;border:0;box-sizing:border-box;z-index:2147483000;background:#fdf8f0;display:flex;align-items:center;justify-content:center;padding:20px;overflow:auto;font-family:'Poppins',system-ui,-apple-system,sans-serif;color:#1d1b33}
  .cpt-carte{background:#fff;border:2px solid #7048e8;border-radius:20px;box-shadow:0 8px 0 #ece6ff;padding:28px;width:100%;max-width:400px;box-sizing:border-box;margin:auto}
  .cpt-carte h2{margin:0 0 4px;font-size:1.45rem;color:#1d1b33}.cpt-carte p{margin:0 0 18px;color:#5c607b;font-size:.95rem;line-height:1.45}
  .cpt-carte label{display:block;font-weight:600;font-size:.9rem;margin:12px 0 6px}
  .cpt-carte input{width:100%;box-sizing:border-box;font:inherit;font-size:1.1rem;padding:12px 14px;border:2px solid #cfc8e0;border-radius:12px;background:#fff;color:#1d1b33}
  .cpt-carte input:focus{outline:none;border-color:#7048e8}
  .cpt-err{color:#c2255c;font-size:.9rem;min-height:1.3em;margin:10px 0 4px}
  .cpt-btn{width:100%;font:600 1.05rem 'Poppins',system-ui,sans-serif;border:0;border-radius:12px;padding:13px;background:#7048e8;color:#fff;cursor:pointer}
  .cpt-btn[disabled]{opacity:.6}
  .cpt-retour{display:block;text-align:center;margin-top:16px;font-size:.88rem;color:#5c607b}
  #site-barre{display:inline-flex;gap:6px;align-items:center;flex-wrap:wrap;margin-left:auto;font:600 .8rem/1.2 'Poppins',system-ui,-apple-system,sans-serif}
  #site-barre.site-seul{display:flex;justify-content:flex-end;margin:6px 10px}
  #site-barre a.site-lien,.cpt-puce{display:inline-flex;align-items:center;gap:6px;border-radius:99px;padding:6px 12px;white-space:nowrap;text-decoration:none;box-sizing:border-box}
  #site-barre a.site-lien{color:#fff;background:linear-gradient(120deg,#7048e8,#3b6fe0)}
  .cpt-puce{background:#fff;color:#1d1b33;border:2px solid #7048e8;padding:3px 3px 3px 10px}
  .cpt-puce button{font:inherit;border:0;border-radius:99px;background:#ece6ff;color:#5b3fd6;padding:4px 10px;cursor:pointer}
  @media (max-width:640px){#site-barre .txt,.cpt-app .cpt-nom{display:none}}
  @media print{#site-barre,.cpt-voile{display:none!important}}
  .carte-envoi,.btn-envoi-mini,[data-action="envoyer"]{display:none!important}   /* envoi manuel au prof : inutile, tout est enregistré */
  .accueil-haut{grid-template-columns:minmax(0,1fr)!important}`;
  const quandPret = f => document.readyState !== "loading" ? f() : document.addEventListener("DOMContentLoaded", f);
  const poserStyle = () => { const s = document.createElement("style"); s.textContent = css; document.head.appendChild(s); };
  quandPret(poserStyle);

  function carte(html) {
    fermer();
    // <dialog> modal : passe devant toute fenêtre déjà ouverte par l'application, et Échap ne le ferme pas
    const v = document.createElement("dialog"); v.className = "cpt-voile"; v.innerHTML = html;
    v.addEventListener("cancel", e => e.preventDefault());
    v.addEventListener("close", () => { if (v.isConnected) v.showModal(); });
    document.body.appendChild(v); v.showModal(); return v;
  }
  const fermer = () => document.querySelectorAll(".cpt-voile").forEach(x => x.remove());

  if (/A_REMPLACER/.test(JSON.stringify(F.firebase))) {
    quandPret(() => carte(`<div class="cpt-carte"><h2>🛠️ Site à relier</h2><p>Il reste à copier la configuration Firebase dans le fichier <b>config.js</b>. La marche à suivre est dans <b>LISEZ-MOI.md</b>.</p></div>`));
    return;
  }

  const fb = FB.initializeApp(F.firebase), auth = FB.getAuth(fb), db = FB.getFirestore(fb);
  if (F.emulateur) { FB.connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true }); FB.connectFirestoreEmulator(db, "127.0.0.1", 8080); }
  let uid = null, membre = null, pret = false, enCours = false, minuteurs = [];
  const refMembre = () => FB.doc(db, "membres", uid);
  const refApp = a => FB.doc(db, "membres", uid, "apps", a);

  function ecranConnexion(message) {
    quandPret(() => {
      if (document.querySelector(".cpt-voile form")) { if (message) document.getElementById("cpt-err").textContent = message; return; }
      const v = carte(`<form class="cpt-carte" autocomplete="on"><h2>👋 Bienvenue</h2>
        <p>Entre ton identifiant et ton mot de passe pour retrouver ta progression.</p>
        <label for="cpt-id">Identifiant</label><input id="cpt-id" autocomplete="username" autocapitalize="none" spellcheck="false">
        <label for="cpt-mdp">Mot de passe</label><input id="cpt-mdp" type="password" autocomplete="current-password">
        <div class="cpt-err" id="cpt-err" role="alert">${esc(message || "")}</div>
        <button class="cpt-btn" type="submit">Se connecter</button></form>`);
      const f = v.querySelector("form"), err = v.querySelector("#cpt-err"), b = v.querySelector(".cpt-btn");
      f.onsubmit = async e => {
        e.preventDefault();
        const id = v.querySelector("#cpt-id").value.trim().toLowerCase(), mdp = v.querySelector("#cpt-mdp").value;
        if (!id || !mdp) { err.textContent = "Remplis les deux cases."; return; }
        b.disabled = true; err.textContent = "";
        try { await FB.signInWithEmailAndPassword(auth, id + "@" + F.domaine, mdp); }
        catch (x) {
          const c = x.code || "";
          err.textContent = /network/i.test(c) ? "Pas de connexion internet." : /too-many/i.test(c) ? "Trop d'essais : attends quelques minutes."
            : /invalid-credential|wrong-password|user-not-found|invalid-email/i.test(c) ? "Identifiant ou mot de passe incorrect."
            : "Connexion impossible (" + c + "). Demande à un parent de vérifier le réglage du site.";
        }
        b.disabled = false;
      };
    });
  }

  /* Boutons du site dans le bandeau de chaque page : [bandeau, élément avant lequel les insérer] */
  const PLACES = [["#barre .barre-in", ".btn-profil"], [".topbar .in", null], ["#app .top", ".stats"], [".entete", null]];
  function barre() {
    const parent = estParent(membre), b = document.createElement("div");
    b.id = "site-barre"; if (JEUX.includes(APP)) b.className = "cpt-app";
    b.innerHTML = (APP === "accueil" ? "" : `<a class="site-lien" href="index.html" title="Accueil du site" aria-label="Accueil du site">🏠 <span class="txt">Accueil</span></a>`)
      + (parent && APP !== "suivi" ? `<a class="site-lien" href="suivi.html" title="Suivi des enfants" aria-label="Suivi des enfants">📊 <span class="txt">Suivi</span></a>` : "")
      + (membre.role === "admin" && ["accueil", "suivi"].includes(APP) ? `<a class="site-lien" href="comptes.html" title="Gérer les comptes" aria-label="Gérer les comptes">⚙️ <span class="txt">Comptes</span></a>` : "")
      + `<span class="cpt-puce"><span>${esc(membre.icone)} <span class="cpt-nom">${esc(membre.prenom)}</span></span><button type="button">Quitter</button></span>`;
    b.querySelector("button").onclick = deconnecter;
    const placer = () => {
      for (const [cont, ref] of PLACES) {
        const c = document.querySelector(cont); if (!c) continue;
        const r = ref ? c.querySelector(":scope > " + ref) : null;
        if (b.parentNode === c && (!r || b.nextElementSibling === r)) return;
        b.classList.remove("site-seul"); c.insertBefore(b, r); return;
      }
      if (APP === "darija") return;                    // pendant une leçon de darija : écran sans distraction
      if (!b.isConnected) { b.classList.add("site-seul"); document.body.insertBefore(b, document.body.firstChild); }
    };
    placer(); suivreDom(placer);
  }
  // Les applications redessinent leur page : on refait notre travail après chaque changement
  function suivreDom(f) {
    let attente = 0;
    new MutationObserver(() => { if (!attente) attente = requestAnimationFrame(() => { attente = 0; f(); }); }).observe(document.body, { childList: true, subtree: true });
  }

  /* Le profil demandé au premier lancement est rempli avec le compte */
  function identite() {
    const f = () => {
      const w = document.getElementById("wn"); if (APP === "darija" && w && !w.dataset.fam) { w.dataset.fam = "1"; if (!w.value) w.value = membre.prenom; }
      const form = DEF.prof && document.querySelector(".bienvenue #form-profil");
      if (form && !form.dataset.fam) {
        form.dataset.fam = "1";
        form.querySelector("#f-prenom").value = membre.prenom; form.querySelector("#f-nom").value = "Famille";
        form.requestSubmit();
      }
    };
    f(); suivreDom(f);
  }

  /* Prénom changé par un parent dans « Suivi » : on le corrige aussi dans l'application (sauf surnom choisi en darija) */
  function renommer(ancien) {
    const k = DEF.cles[0], s = lireJSON(LS.getItem(k)); if (!s) return false;
    const o = DEF.prof ? s.profil : APP === "darija" ? s : null, c = DEF.prof ? "prenom" : "name";
    if (!o || o[c] === membre.prenom || (!DEF.prof && o[c] !== ancien)) return false;
    o[c] = membre.prenom; LS.setItem(k, JSON.stringify(s)); return true;
  }

  /* ---------- Progression ---------- */
  /** Récupère la version en ligne si elle est plus récente. Renvoie true si la page doit être rechargée. */
  async function recuperer() {
    let m = meta(); const ancienNom = m.membre && m.membre.prenom;
    const autre = m.proprio !== uid;                   // quelqu'un d'autre (ou personne) utilisait cet appareil
    if (autre) { JEUX.forEach(a => effacer(APPS[a])); LS.removeItem(CLE); fermerCorriges(); m = { proprio: uid, membre, maj: {}, envoye: {} }; }
    m.membre = membre;
    let recharger = false;
    if (DEF.cles) {
      const s = await FB.getDoc(refApp(APP)), c = s.exists() ? s.data() : null;
      if (c && (c.version || 0) > (m.maj[APP] || 0)) {
        effacer(DEF);
        Object.entries(c.data || {}).forEach(([k, v]) => LS.setItem(k, v));
        m.maj[APP] = c.version; m.envoye[APP] = empreinte(instantane(DEF)); recharger = true;
      }
      if (autre) recharger = true;
      if (estParent(membre) && ouvrirCorriges()) recharger = true;
    }
    if (DEF.cles && renommer(ancienNom)) recharger = true;
    ecrireMeta(m);
    if (recharger) Stockage.geler();
    return recharger;
  }

  /** Envoie une application si elle a changé. */
  async function envoyer(a = APP) {
    const def = APPS[a];
    if (!uid || !pret || !def.cles || enCours || !navigator.onLine || !aEnvoyer(a)) return;
    enCours = true;
    try {
      const m0 = meta(), s = await FB.getDoc(refApp(a)), enLigne = s.exists() ? s.data().version || 0 : 0;
      if (enLigne > (m0.maj[a] || 0)) {                // un autre appareil a avancé entre-temps : on reprend sa version
        if (a === APP && await recuperer()) location.reload();
        return;
      }
      const d = instantane(def), version = Math.max(Date.now(), enLigne + 1);
      let resume = "", detail = null;
      try { resume = def.resume(d); detail = a === APP && def.detail ? def.detail(d) : null; } catch (e) { console.warn("Compte : résumé impossible", e); }
      await FB.setDoc(refApp(a), { data: d, version, maj: FB.serverTimestamp() });
      const m = meta(); m.maj[a] = version; m.envoye[a] = empreinte(d); ecrireMeta(m);
      await FB.updateDoc(refMembre(), Object.assign({ [`apps.${a}.maj`]: FB.serverTimestamp(), [`apps.${a}.resume`]: resume }, detail ? { [`apps.${a}.detail`]: detail } : {}));
    } catch (e) { console.warn("Compte : envoi impossible", e); }
    finally { enCours = false; }
  }
  async function envoyerTout() { for (const a of JEUX) await envoyer(a); }

  async function presence(temps) {
    if (!uid || !navigator.onLine) return;
    const maj = { vu: FB.serverTimestamp(), app: APP };
    if (temps && DEF.cles) maj[`apps.${APP}.temps`] = FB.increment(PRESENCE_S);
    try { await FB.updateDoc(refMembre(), maj); } catch (e) { console.warn("Compte : présence impossible", e); }
  }

  async function deconnecter() {
    await envoyerTout();
    if (JEUX.some(aEnvoyer) && !confirm("Ton dernier travail n'a pas pu être envoyé (pas de réseau ?). Si tu quittes maintenant, il sera perdu. Quitter quand même ?")) return;
    pret = false; minuteurs.forEach(clearInterval);
    try { if (navigator.onLine) await FB.updateDoc(refMembre(), { vu: FB.serverTimestamp(), app: "" }); } catch (e) {}
    await FB.signOut(auth);
    JEUX.forEach(a => effacer(APPS[a])); LS.removeItem(META); LS.removeItem(CLE); fermerCorriges();
    Stockage.geler(); location.href = "index.html";
    if (APP === "accueil") location.reload();
  }

  /* ---------- Applications chiffrées ----------
     Les fichiers en ligne (.bin) sont illisibles sans la clé, que Firestore ne donne qu'aux comptes de la famille.
     Une copie de la clé reste sur l'appareil tant que l'on est connecté, pour l'utilisation sans réseau. */
  const CLE = "compte:cle";
  async function lireCle() {
    const locale = LS.getItem(CLE); if (locale) return locale;
    const s = await FB.getDoc(FB.doc(db, "prive", "cle"));
    if (s.exists()) { LS.setItem(CLE, s.data().k); return s.data().k; }
    return "";
  }
  async function dechiffrerOctets(k, octets, nom) {
    const brut = Uint8Array.from(atob(k.trim()), c => c.charCodeAt(0));
    const cle = await crypto.subtle.importKey("raw", brut, "AES-GCM", false, ["decrypt"]);
    const clair = await crypto.subtle.decrypt({ name: "AES-GCM", iv: octets.slice(0, 12), additionalData: new TextEncoder().encode(nom) }, cle, octets.slice(12));
    return clair;
  }
  const dechiffrer = async (k, octets) => new TextDecoder().decode(await dechiffrerOctets(k, octets, APP));
  /** Affiche l'application à la place de la page de chargement. */
  async function ouvrirApplication() {
    const rep = await fetch(APP + ".bin"); if (!rep.ok) throw new Error("fichier " + rep.status);
    const octets = await rep.arrayBuffer();
    let k = await lireCle(), page = null;
    if (k) try { page = await dechiffrer(k, octets); } catch (e) { LS.removeItem(CLE); k = await lireCle(); page = await dechiffrer(k, octets).catch(() => null); }
    if (!page) {
      if (membre.role !== "admin") { carte(`<div class="cpt-carte"><h2>🔑 Presque prêt</h2><p>L'administrateur du site doit d'abord ouvrir une application pour y déposer la clé.</p><a class="cpt-retour" href="index.html">Retour à l'accueil</a></div>`); return false; }
      page = await demanderCle(octets);
    }
    fermer();
    document.open(); const fini = new Promise(f => window.addEventListener("load", f, { once: true }));
    document.write(page); document.close(); await fini;
    poserStyle(); return true;
  }
  function demanderCle(octets) {
    return new Promise(ok => {
      const v = carte(`<form class="cpt-carte"><h2>🔑 Clé de la famille</h2><p>À faire une seule fois : colle ici le contenu du fichier <b>cle.txt</b>. Elle servira ensuite à tous les comptes.</p>
        <label for="cpt-cle">Clé</label><input id="cpt-cle" autocomplete="off" spellcheck="false"><div class="cpt-err" role="alert"></div><button class="cpt-btn">Enregistrer</button></form>`);
      v.querySelector("form").onsubmit = async e => {
        e.preventDefault(); const k = v.querySelector("input").value.trim(), err = v.querySelector(".cpt-err"); let page;
        try { page = await dechiffrer(k, octets); } catch (x) { err.textContent = "Cette clé ne correspond pas."; return; }
        try { await FB.setDoc(FB.doc(db, "prive", "cle"), { k }); } catch (x) { err.textContent = "Enregistrement impossible (" + (x.code || x.message) + ")."; return; }
        LS.setItem(CLE, k); ok(page);
      };
    });
  }

  /* ---------- Démarrage ---------- */
  if (!meta().proprio) ecranConnexion();               // appareil jamais connecté : rien ne s'affiche avant
  FB.onAuthStateChanged(auth, async u => {
    if (!u) { if (!uid) ecranConnexion(); return; }
    uid = u.uid;
    const id = String(u.email || "").split("@")[0];
    const refuser = async message => { uid = null; await FB.signOut(auth); JEUX.forEach(a => effacer(APPS[a])); LS.removeItem(META); LS.removeItem(CLE); fermerCorriges(); ecranConnexion(message); };
    let horsLigne = false;
    try {
      const s = await FB.getDoc(refMembre());
      let d = s.exists() ? s.data() : null;
      if (!d && id === F.admin) {                      // première connexion de l'administrateur
        d = { id, role: "admin", actif: true, prenom: "Admin", icone: "🔑", apps: {}, app: APP };
        await FB.setDoc(refMembre(), Object.assign({ vu: FB.serverTimestamp() }, d));
      }
      if (!d) { await refuser("Ce compte ne fait pas partie de la famille."); return; }
      if (!d.actif) { await refuser("Ce compte est désactivé."); return; }
      membre = { id, role: d.role, prenom: d.prenom, icone: d.icone };
      if (await recuperer()) { location.reload(); return; }
      membre.apps = d.apps || {};
    } catch (e) {
      console.warn("Compte : lecture impossible", e);
      const m = meta();
      if (m.proprio !== uid || !m.membre || /permission/.test(e.code || "")) {   // rien d'utilisable sans réseau, ou accès refusé
        uid = null; ecranConnexion(/permission/.test(e.code || "") ? "Accès refusé : vérifier les règles Firestore." : "Pas de connexion internet."); return;
      }
      membre = m.membre; horsLigne = true;             // déjà connecté ici : on continue avec la copie de l'appareil
    }
    if (DEF.cles) {
      try { if (!await ouvrirApplication()) return; }
      catch (e) { console.warn("Compte : ouverture impossible", e);
        carte(`<div class="cpt-carte"><h2>📡 Application indisponible</h2><p>Elle n'a pas pu être chargée. Vérifie la connexion internet, puis réessaie.</p><a class="cpt-btn" style="display:block;text-align:center;text-decoration:none;box-sizing:border-box" href="">Réessayer</a><a class="cpt-retour" href="index.html">Retour à l'accueil</a></div>`); return; }
    }
    pret = true;
    quandPret(() => { fermer(); barre(); identite(); document.dispatchEvent(new CustomEvent("compte:pret", { detail: { membre, horsLigne } })); });
    const sync = () => DEF.cles ? envoyer() : envoyerTout();
    presence(false); sync();
    minuteurs.push(setInterval(() => { if (document.visibilityState === "visible") presence(true); }, PRESENCE_S * 1000));
    minuteurs.push(setInterval(sync, SYNC_S * 1000));
    window.addEventListener("online", sync); window.addEventListener("pagehide", sync);
    document.addEventListener("visibilitychange", async () => {
      if (document.visibilityState === "hidden") { sync(); return; }
      // Retour sur un onglet resté ouvert : si l'on a travaillé ailleurs depuis, on reprend cette version-là
      if (DEF.cles && navigator.onLine && !enCours && !aEnvoyer(APP)) try { if (await recuperer()) location.reload(); } catch (e) {}
    });
  });

  window.Compte = { db, APPS, JEUX, esc, estParent, membre: () => membre, envoyer,
    dechiffrer: async (octets, nom) => dechiffrerOctets(await lireCle(), octets, nom) };   // fichiers annexes d'une application (pages du Coran)
})();
