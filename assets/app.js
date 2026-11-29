/* Dictionnaire amoureux du Franco-maximalisme — lecteur
   Lit les fichiers dictionnaire/A.md … Z.md du dépôt : toute entrée fusionnée
   apparaît sur le site sans étape de construction. */
(() => {
  "use strict";

  const DEPOT = "A-LA-FRENCH/dictionnaire-amoureux-du-franco-maximalisme";
  const BRUT = `https://raw.githubusercontent.com/${DEPOT}/main/`;
  const LETTRES = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

  const $ = (sel) => document.querySelector(sel);
  const glossaire = $("#glossaire");
  const etat = $("#etat");
  const champ = $("#recherche");
  const alphabet = $("#alphabet");

  let entrees = [];   // { lettre, terme, cle, html, texte, id }
  let parCle = new Map();

  /* ——— Outils ——— */

  const sansAccents = (s) =>
    s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/œ/gi, "oe").replace(/æ/gi, "ae");

  const cleDe = (terme) =>
    sansAccents(terme.replace(/^(le|la|les)\s+/i, "")).toLowerCase().replace(/[^0-9a-z]/g, "");

  const slug = (terme) =>
    sansAccents(terme).toLowerCase().replace(/[^0-9a-z]+/g, "-").replace(/^-|-$/g, "");

  const echappe = (s) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  const enLigne = (s) =>
    echappe(s)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.+?)\*/g, "<em>$1</em>");

  /* ——— Lecture des fichiers ——— */

  async function lire(lettre, base) {
    const rep = await fetch(`${base}dictionnaire/${lettre}.md`, { cache: "no-cache" });
    if (!rep.ok) return null;
    return rep.text();
  }

  async function chargerTout() {
    for (const base of ["", BRUT]) {
      const textes = await Promise.all(LETTRES.map((l) => lire(l, base).catch(() => null)));
      if (textes.some(Boolean)) return textes;
    }
    return LETTRES.map(() => null);
  }

  function analyser(lettre, texte) {
    const blocs = [];
    let courant = null;
    for (const para of texte.replace(/\r/g, "").split(/\n\s*\n/)) {
      const p = para.trim();
      if (!p || p.startsWith("#")) continue;
      if (p.startsWith("**")) { courant = [p]; blocs.push(courant); }
      else if (courant) courant.push(p);
    }
    return blocs.map((paras) => {
      const tete = paras[0].match(/^\*\*(.+?)\*\*\s*(?:\(([^)]*)\))?\s*(?:—\s*)?([\s\S]*)$/);
      const terme = tete ? tete[1].trim() : paras[0];
      return {
        lettre,
        terme,
        cat: tete && tete[2] ? tete[2] : "",
        def: tete ? tete[3].trim() : "",
        suite: paras.slice(1),
        cle: cleDe(terme),
        id: "mot-" + slug(terme),
      };
    });
  }

  /* ——— Rendu ——— */

  function rendreDef(e) {
    let html = enLigne(e.def);
    // *Voir aussi* Terme. → lien vers le terme s’il existe
    html = html.replace(/<em>Voir aussi<\/em>\s*([^.<]+)(\.?)/g, (m, cible, point) => {
      const visee = parCle.get(cleDe(cible.trim()));
      const lien = visee ? `<a href="#${visee.id}" data-renvoi="${visee.id}">${cible.trim()}</a>` : cible.trim();
      return `<span class="voir">Voir aussi ${lien}</span>${point}`;
    });
    return html;
  }

  function rendreEntree(e, { titre = "h3" } = {}) {
    const art = document.createElement("article");
    art.className = "entree";
    art.id = e.id;
    art.dataset.cle = e.cle;
    const suites = e.suite.map((p) => {
      if (/^exemple/i.test(p)) {
        const phrase = p.replace(/^exemple[^:]*:\s*/i, "");
        return `<p class="entree__exemple">${enLigne(phrase)}</p>`;
      }
      return `<p class="entree__note">${enLigne(p)}</p>`;
    }).join("");
    art.innerHTML =
      `<${titre} class="entree__terme"><a href="#${e.id}">${echappe(e.terme)}</a></${titre}>` +
      (e.cat ? `<span class="entree__cat">${echappe(e.cat)}</span>` : "") +
      `<p class="entree__def">${rendreDef(e)}</p>` + suites;
    e.texte = sansAccents((e.terme + " " + art.textContent)).toLowerCase();
    return art;
  }

  function rendreGlossaire() {
    const frag = document.createDocumentFragment();
    alphabet.innerHTML = "";
    for (const l of LETTRES) {
      const liste = entrees.filter((e) => e.lettre === l);
      const li = document.createElement("li");
      if (!liste.length) {
        li.innerHTML = `<span aria-label="${l}, aucun mot pour l’instant">${l}</span>`;
        alphabet.append(li);
        continue;
      }
      li.innerHTML = `<a href="#lettre-${l}" data-lettre="${l}" aria-label="${l}, ${liste.length} mot${liste.length > 1 ? "s" : ""}">${l}</a>`;
      alphabet.append(li);

      const sec = document.createElement("section");
      sec.className = "lettre";
      sec.id = `lettre-${l}`;
      sec.dataset.lettre = l;
      sec.innerHTML =
        `<h2 class="lettre__tete"><span class="plaque lettre__plaque" aria-hidden="true">${l}</span>` +
        `<span class="visually-hidden">${l}</span>` +
        `<span class="lettre__compte">${liste.length} mot${liste.length > 1 ? "s" : ""}</span></h2>`;
      for (const e of liste) sec.append(rendreEntree(e));
      frag.append(sec);
    }
    glossaire.append(frag);
  }

  function rendreMotDuJour() {
    if (!entrees.length) return;
    const jour = Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5);
    const e = entrees[jour % entrees.length];
    const art = rendreEntree(e, { titre: "h3" });
    art.removeAttribute("id");
    $("#motdujour-corps").append(art);
    $("#motdujour").hidden = false;
  }

  /* ——— Mise en lumière ——— */

  function eclairer(id) {
    const cible = document.getElementById(id);
    if (!cible) return;
    cible.classList.remove("eclaire");
    void cible.offsetWidth;
    cible.classList.add("eclaire");
    cible.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
    setTimeout(() => cible.classList.remove("eclaire"), 2600);
  }

  /* ——— Recherche ——— */

  function chercher(q) {
    const terme = sansAccents(q.trim()).toLowerCase();
    let visibles = 0;
    for (const sec of glossaire.querySelectorAll(".lettre")) {
      let n = 0;
      for (const art of sec.querySelectorAll(".entree")) {
        const e = parCle.get(art.dataset.cle);
        const ok = !terme || (e && e.texte.includes(terme));
        art.hidden = !ok;
        if (ok) n++;
      }
      sec.hidden = n === 0;
      visibles += n;
    }
    if (terme && !visibles) {
      const titre = encodeURIComponent(`Nouveau mot : ${q.trim()}`);
      etat.innerHTML =
        `Aucun mot ne correspond à « ${echappe(q.trim())} ». Le franco-maximaliste en conclut que ce mot n’existe pas encore. ` +
        `<a href="https://github.com/${DEPOT}/issues/new?title=${titre}">Le proposer sur GitHub</a>.`;
    } else {
      etat.textContent = terme ? `${visibles} mot${visibles > 1 ? "s" : ""} pour « ${q.trim()} ».` : "";
    }
  }

  /* ——— Le bouton English ——— */

  let minuterie;
  function non() {
    const boite = $("#non");
    boite.innerHTML =
      `<span class="plaque"><strong>Non.</strong><small>Ce dictionnaire n’existe qu’en français. La traduction est en cours de refus.</small></span>`;
    boite.classList.add("visible");
    const bouton = $("#english");
    bouton.classList.remove("secoue");
    void bouton.offsetWidth;
    bouton.classList.add("secoue");
    clearTimeout(minuterie);
    minuterie = setTimeout(() => boite.classList.remove("visible"), 3200);
  }

  /* ——— Lettre courante dans la barre ——— */

  function suivreLettre() {
    if (!("IntersectionObserver" in window)) return;
    const liens = new Map([...alphabet.querySelectorAll("a")].map((a) => [a.dataset.lettre, a]));
    const obs = new IntersectionObserver((vus) => {
      for (const v of vus) {
        if (!v.isIntersecting) continue;
        liens.forEach((a) => a.removeAttribute("aria-current"));
        const a = liens.get(v.target.dataset.lettre);
        if (a) a.setAttribute("aria-current", "true");
      }
    }, { rootMargin: "-40% 0px -55% 0px" });
    glossaire.querySelectorAll(".lettre").forEach((s) => obs.observe(s));
  }

  /* ——— Hauteur de la barre collante, pour que les mots ne passent pas dessous ——— */

  function mesurerBarre() {
    const h = document.querySelector(".barre").offsetHeight;
    document.documentElement.style.setProperty("--barre", `${h + 16}px`);
  }

  /* ——— Démarrage ——— */

  async function demarrer() {
    etat.textContent = "Le dictionnaire se met en place, comme un garçon de café : sans se presser.";
    const textes = await chargerTout();
    entrees = textes.flatMap((t, i) => (t ? analyser(LETTRES[i], t) : []));
    parCle = new Map(entrees.map((e) => [e.cle, e]));

    if (!entrees.length) {
      etat.innerHTML = `Les mots n’ont pas pu être chargés. Vérifiez votre connexion, ou lisez-les directement <a href="https://github.com/${DEPOT}/tree/main/dictionnaire">sur GitHub</a>.`;
      $("#compte").textContent = "";
      return;
    }

    etat.textContent = "";
    const n = entrees.length;
    $("#compte").textContent = `${n} mots, aucune modestie.`;
    rendreMotDuJour();
    rendreGlossaire();
    suivreLettre();
    mesurerBarre();
    addEventListener("resize", mesurerBarre);

    champ.addEventListener("input", () => chercher(champ.value));
    $("#hasard").addEventListener("click", () => {
      champ.value = "";
      chercher("");
      const e = entrees[Math.floor(Math.random() * entrees.length)];
      history.replaceState(null, "", "#" + e.id);
      eclairer(e.id);
    });
    $("#english").addEventListener("click", non);
    document.addEventListener("click", (ev) => {
      const a = ev.target.closest("a[href^='#mot-']");
      if (!a) return;
      ev.preventDefault();
      const id = a.getAttribute("href").slice(1);
      champ.value = "";
      chercher("");
      history.replaceState(null, "", "#" + id);
      eclairer(id);
    });

    if (location.hash.startsWith("#mot-")) eclairer(location.hash.slice(1));
    else if (location.hash.startsWith("#lettre-")) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }

  demarrer();
})();
