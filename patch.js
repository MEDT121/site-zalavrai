/* ===== ZalaVrai — branchement automatique (inscriptions, points, classement) =====
   Ajouté avant </body>. Si /api est absent, le site garde son comportement
   actuel (fiches à copier / WhatsApp) : dégradation propre, rien ne casse. */
(function () {
  "use strict";

  /* >>> À REMPLIR PAR LA TEAM quand le numéro Mobile Money sera décidé <<<
     Tant que "numero" est vide, le site affiche « numéro à confirmer par la Team ». */
  var PAYMENT_INFO = {
    operateur: "Vodacom M-Pesa ou Airtel Money",
    numero: "+243 816 722 901 (Vodacom) ou +243 978 444 167 (Airtel)",
    nomDuCompte: "Jaspe Awongi, coordonnatrice Team ZalaVrai"
  };

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  var refParam = new URLSearchParams(location.search).get("ref") || "";

  function api(path, options) {
    return fetch(path, Object.assign(
      { headers: { "content-type": "application/json" } }, options || {}
    )).then(function (r) {
      return r.json().catch(function () { return { ok: false }; }).then(function (data) {
        if (!r.ok || data.ok === false) {
          var e = new Error(data.message || "Le service automatique n'est pas encore disponible.");
          e.data = data; throw e;
        }
        return data;
      });
    });
  }
  function box(id) {
    var el = $(id);
    if (!el) return null;
    el.style.display = "block";
    return el;
  }
  function show(id, html, isError) {
    var el = box(id); if (!el) return;
    el.innerHTML = html;
    el.style.borderColor = isError ? "#e4572e" : "#d9a441";
    el.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  function busy(btn, on, label) {
    if (!btn) return;
    btn.disabled = on;
    if (on) { btn.dataset.label = btn.textContent; btn.textContent = "Envoi en cours…"; }
    else if (btn.dataset.label) btn.textContent = label || btn.dataset.label;
  }
  function fmtDollars(n) { return String(Number(n).toFixed(2)).replace(".", ",").replace(",00", ""); }
  /* État partagé entre les sections de la page (corrections du
     2026-12-14, bugs 3 et 6) : ce que la personne fait dans une section
     (déclaration de tournée, photo, options d'inscription) doit se
     retrouver dans les autres — même identité, même avancement. La
     fiche corrigée (plus bas) lit cet état ; la déclaration réussie le
     remplit via syncDeclarationToFiche. */
  var zvShared = { inscriptionTouched: false, photo: false, publicationSite: false, tournee: null };
  var syncDeclarationToFiche = null;
  var RESULT_STYLE = "display:none;margin-top:16px;padding:16px 18px;border:2px solid #d9a441;" +
    "border-radius:16px;background:rgba(217,164,65,.10);line-height:1.55";
  var BTN_STYLE = "margin-top:14px;padding:13px 22px;border:0;border-radius:999px;cursor:pointer;" +
    "font-weight:800;font-size:1rem;background:linear-gradient(135deg,#d9a441,#f2c14e);color:#2a1454;width:100%";
  var INPUT_STYLE = "width:100%;padding:12px 14px;border-radius:12px;border:1px solid #cbbfe0;margin:6px 0 12px;font-size:1rem";

  /* Pré-remplir le code d'invitation depuis ?ref= */
  ["in-ref", "ts-ref"].forEach(function (id) {
    var el = $(id);
    if (el && refParam && !el.value) el.value = refParam;
  });

  /* ---------- 1. Création du lien ambassadeur ---------- */
  (function ambassador() {
    var nameEl = $("amb-name"), codeEl = $("amb-code");
    if (!nameEl || !codeEl) return;
    var wrap = document.createElement("div");
    wrap.innerHTML =
      '<label for="amb-tel">Ton numéro de téléphone (WhatsApp) — pour créer ton lien officiel</label>' +
      '<input id="amb-tel" type="tel" autocomplete="tel" placeholder="+243 …" style="' + INPUT_STYLE + '">' +
      '<button type="button" id="amb-create" style="' + BTN_STYLE + '">Créer mon lien officiel</button>' +
      '<div id="amb-result" style="' + RESULT_STYLE + '" aria-live="polite"></div>';
    var anchor = codeEl.closest(".code-box") || codeEl;
    anchor.parentNode.insertBefore(wrap, anchor.nextSibling);

    $("amb-create").addEventListener("click", function () {
      var btn = this, name = nameEl.value.trim(), phone = $("amb-tel").value.trim();
      if (!name || !phone) {
        show("amb-result", "Écris le <strong>nom de ta famille</strong> et ton <strong>numéro de téléphone</strong>, puis appuie sur « Créer mon lien officiel ».", true);
        return;
      }
      busy(btn, true);
      api("/api/ambassadors", { method: "POST", body: JSON.stringify({ name: name, phone: phone }) })
        .then(function (d) {
          var link = location.origin + d.linkPath;
          codeEl.value = d.code;
          codeEl.dispatchEvent(new Event("input", { bubbles: true }));
          nameEl.dispatchEvent(new Event("input", { bubbles: true }));
          /* État partagé (bug 6) : le code créé ici sert partout — il est
             gardé sur ce téléphone (la page /lien et la porte /photo le
             relisent) et pré-rempli dans le formulaire de tournée. */
          try { localStorage.setItem("zv-mon-code", d.code); } catch (e) {}
          var pc = $("pub-code"); if (pc && !pc.value) pc.value = d.code;
          var pt = $("pub-tel"); if (pt && !pt.value) pt.value = phone;
          show("amb-result",
            "✅ <strong>Ton lien officiel est créé !</strong><br>" +
            "Ton code d'ambassadeur : <strong style='font-size:1.15rem'>" + esc(d.code) + "</strong><br>" +
            "Ton lien personnalisé : <a href='" + esc(link) + "'>" + esc(link) + "</a><br><br>" +
            "🔐 <strong>Ton code secret personnel : <span style='font-size:1.25rem;letter-spacing:1px'>" + esc(d.secret) + "</span></strong><br>" +
            "<strong>Note-le maintenant et garde-le pour toi seul : il ne sera plus jamais affiché.</strong> " +
            "Il te servira à voir tes points et à suivre tes points et tes gains. Ne le partage avec personne.<br><br>" +
            "Ton lien ouvre <strong>ta page personnelle</strong> : la personne y choisit « Ma photo / ma vidéo », " +
            "« Acheter un billet » ou « Mon challenge ». Chaque billet <strong>inscrit et payé</strong> par ton lien te donne <strong>30 points</strong>. " +
            "Choisis ton <strong>objectif</strong> (forfait 1 Go dès 20 points, casquette à 300, complet à 800) et avance tournée après tournée !");
        })
        .catch(function (e) {
          show("amb-result", "⚠️ " + esc(e.message) +
            "<br>Si le problème continue, écris à la Team dans le groupe WhatsApp de l'événement.", true);
        })
        .then(function () { busy(btn, false); });
    });
  })();

  /* ---------- 2. Inscription famille ---------- */
  (function registration() {
    var nameEl = $("in-name");
    if (!nameEl) return;
    var wrap = document.createElement("div");
    wrap.innerHTML =
      '<button type="button" id="in-submit" style="' + BTN_STYLE + '">Envoyer mon inscription à la Team</button>' +
      '<div id="in-result" style="' + RESULT_STYLE + '" aria-live="polite"></div>';
    var out = $("in-out");
    var anchor = out ? (out.previousElementSibling || out) : nameEl;
    anchor.parentNode.insertBefore(wrap, anchor);

    $("in-submit").addEventListener("click", function () {
      var btn = this;
      var persons = (parseInt(($("in-adults") || {}).value, 10) || 0) +
                    (parseInt(($("in-kids") || {}).value, 10) || 0);
      var payload = {
        familyName: nameEl.value.trim(),
        phone: ($("in-tel") || {}).value ? $("in-tel").value.trim() : "",
        persons: persons,
        commune: ($("in-commune") || {}).value ? $("in-commune").value.trim() : "",
        ambassadorCode: (($("in-ref") || {}).value || refParam || "").trim() || undefined
      };
      if (!payload.familyName || !payload.phone || persons < 1) {
        show("in-result", "Remplis le <strong>nom de la famille</strong>, le <strong>téléphone</strong> et le <strong>nombre de personnes</strong>, puis réessaie.", true);
        return;
      }
      busy(btn, true);
      api("/api/registrations", { method: "POST", body: JSON.stringify(payload) })
        .then(function (d) {
          /* Correction du 2026-12-14 (bug 2) : l'API ne renvoie que le
             prix de l'inscription ; la confirmation doit demander le
             TOTAL GÉNÉRAL affiché par le formulaire (inscription +
             options t-shirt personnalisé et casquettes choisies dans la
             même page), avec le détail. Avant : la confirmation
             affichait 25 $ alors que le total général affiché était
             de 50 $ — la personne ne savait plus quoi payer. */
          var persoQty = Math.max(parseInt(($("in-perso-qty") || {}).value, 10) || 0, 0);
          var capQty = Math.max(parseInt(($("in-cap-qty") || {}).value, 10) || 0, 0);
          var persoTotal = Math.min(persoQty, 2) * 15 + Math.max(persoQty - 2, 0) * 7.5;
          var capTotal = capQty * 5;
          var grand = (Number(d.total) || 0) + persoTotal + capTotal;
          var pay = PAYMENT_INFO.numero
            ? "Paie <strong>" + esc(fmtDollars(grand)) + " dollars</strong> par Mobile Money" +
              (PAYMENT_INFO.operateur ? " (" + esc(PAYMENT_INFO.operateur) + ")" : "") +
              " au numéro <strong>" + esc(PAYMENT_INFO.numero) + "</strong>" +
              (PAYMENT_INFO.nomDuCompte ? " — compte : <strong>" + esc(PAYMENT_INFO.nomDuCompte) + "</strong>" : "") +
              ", puis envoie la preuve de paiement à la Team dans le groupe WhatsApp avec ton code d'inscription."
            : "Le paiement se fait par Mobile Money : <strong>numéro à confirmer par la Team</strong> " +
              "(il sera annoncé dans le groupe WhatsApp de l'événement). Garde ton code d'inscription, " +
              "la Team te dira où payer <strong>" + esc(fmtDollars(grand)) + " dollars</strong>.";
          show("in-result",
            "✅ <strong>Inscription reçue, " + esc(d.familyName || payload.familyName) + " !</strong><br>" +
            "Ton code d'inscription : <strong style='font-size:1.15rem'>" + esc(d.id) + "</strong><br>" +
            "Personnes : <strong>" + esc(d.persons) + "</strong> · Inscription : <strong>" + esc(d.total) +
            " dollars</strong> (t-shirt normal inclus pour chacun)." +
            (persoQty ? "<br>T-shirt(s) personnalisé(s) : <strong>" + persoQty + "</strong> — <strong>" + esc(fmtDollars(persoTotal)) + " dollars</strong>." : "") +
            (capQty ? "<br>Casquette(s) ZalaVrai : <strong>" + capQty + "</strong> — <strong>" + esc(fmtDollars(capTotal)) + " dollars</strong>." : "") +
            "<br><strong>Total général à payer : " + esc(fmtDollars(grand)) + " dollars</strong>" +
            ((persoQty || capQty) ? " (inscription + options choisies ci-dessus)." : ".") + "<br><br>" + pay + "<br><br>" +
            "Dès que la Team confirme ton paiement, ton inscription est validée automatiquement — " +
            "et tu reçois <strong>automatiquement ton propre lien personnel</strong> : la Team te le transmet, " +
            "avec ton code secret, et tu deviens ambassadeur à ton tour (continuité : un billet vendu = un nouvel ambassadeur).");
          refreshStatus();
        })
        .catch(function (e) {
          show("in-result", "⚠️ " + esc(e.message) +
            "<br>Tu peux aussi copier ta fiche ci-dessous et l'envoyer à la Team dans le groupe WhatsApp.", true);
        })
        .then(function () { busy(btn, false); });
    });
  })();

  /* ---------- 3. Publication simple (+5) + classement + places ---------- */
  function refreshStatus() {
    var el = $("zv-status");
    if (!el) return;
    api("/api/status").then(function (d) {
      var q = d.quotas || {};
      var parts = [];
      if (!q.registrationsOpen) parts.push("<strong>Les inscriptions sont fermées pour le moment.</strong>");
      else {
        parts.push("<strong>" + esc(q.families) + " famille(s)</strong> déjà inscrite(s)" +
          (q.familiesRemaining != null ? " · <strong>" + esc(q.familiesRemaining) + " place(s) famille</strong> restante(s)" : "") +
          (q.participantsRemaining != null ? " · <strong>" + esc(q.participantsRemaining) + " place(s)</strong> restante(s)" : "") + ".");
      }
      parts.push("<strong>70 familles seulement</strong> (500 personnes) : quand c'est plein, les inscriptions se ferment.");
      el.innerHTML = "📍 " + parts.join(" ");
      el.style.display = "block";
    }).catch(function () { el.style.display = "none"; });
  }
  function refreshLeaderboard() {
    var el = $("zv-leaderboard");
    if (!el) return;
    api("/api/leaderboard").then(function (d) {
      var rows = d.leaderboard || [];
      if (!rows.length) {
        el.innerHTML = "<p>Le classement commence bientôt : crée ton lien et partage-le pour être le premier !</p>";
      } else {
        el.innerHTML = "<ol style='margin:10px 0;padding-left:26px;line-height:1.9'>" + rows.slice(0, 10).map(function (r) {
          return "<li><strong>" + esc(r.name) + "</strong> — " + esc(r.points) + " pts (" +
            esc(r.familiesCount) + " famille(s) amenée(s)" + (r.level ? " · " + esc(r.level) : "") + ")</li>";
        }).join("") + "</ol>";
      }
      el.style.display = "block";
    }).catch(function () { el.style.display = "none"; });
  }

  /* ---------- Objectifs du challenge (échelle verrouillée le 2026-12-14,
     9 objectifs depuis l'ajout du « Billet offert » le même jour) ---------- */
  var OBJECTIFS_AFFICHES = [
    ["Forfait 1 Go", 20, 0, 40], ["Forfait 3 Go", 50, 1, 35], ["Forfait 5 Go", 80, 3, 30],
    ["Forfait 20 Go mensuel", 250, 8, 25], ["Billet offert (entrée + t-shirt normal inclus)", 250, 8, 25],
    ["Casquette", 300, 5, 20], ["T-shirt", 500, 8, 15],
    ["T-shirt personnalisé", 650, 10, 10], ["Complet t-shirt + casquette", 800, 12, 5]
  ];
  function objectifsCardHTML() {
    var rows = OBJECTIFS_AFFICHES.map(function (o) {
      return "<tr><td style='padding:7px 8px;border-bottom:1px solid #e3d9f2'><strong>" + o[0] + "</strong></td>" +
        "<td style='padding:7px 8px;border-bottom:1px solid #e3d9f2;text-align:center'>" + o[1] + " pts</td>" +
        "<td style='padding:7px 8px;border-bottom:1px solid #e3d9f2;text-align:center'>" + (o[2] ? o[2] + " pers." : "—") + "</td>" +
        "<td style='padding:7px 8px;border-bottom:1px solid #e3d9f2;text-align:center'>" + o[3] + " ❤️</td></tr>";
    }).join("");
    return '<div class="card" style="margin-top:28px" id="zv-objectifs">' +
      "<h3>🎯 Le challenge : choisis ton objectif, avance tournée après tournée</h3>" +
      "<p><strong>Comment on gagne des points :</strong> une <strong>vidéo</strong> = <strong>5 points par plateforme</strong> " +
      "(TikTok, Facebook, statut WhatsApp), une <strong>photo</strong> = <strong>3 points par plateforme</strong>, " +
      "et la <strong>tournée complète</strong> (les 3 plateformes le même jour) donne <strong>+5 points de bonus</strong> : " +
      "tournée vidéo = <strong>20 points</strong>, tournée photo = <strong>14 points</strong>. Une tournée comptée par jour. " +
      "Un <strong>billet inscrit et payé par ton lien</strong> = <strong>30 points</strong>.</p>" +
      "<p>Chaque objectif demande <strong>3 conditions</strong> : les points du tour, un nombre de personnes payées via ton lien, " +
      "et des <strong>j'aime minimum</strong> sur au moins une de tes vidéos (TikTok ET Facebook). Plus le gain est grand, " +
      "moins on demande de j'aime : ce sont les personnes amenées qui prouvent le sommet.</p>" +
      '<table style="width:100%;border-collapse:collapse;font-size:.98rem"><thead><tr>' +
      "<th style='text-align:left;padding:7px 8px'>Gain</th><th style='padding:7px 8px'>Points</th>" +
      "<th style='padding:7px 8px'>Personnes payées</th><th style='padding:7px 8px'>J'aime min.</th></tr></thead>" +
      "<tbody>" + rows + "</tbody></table>" +
      "<p>À chaque gain : ton <strong>compteur du tour repart à zéro</strong>, ton historique est conservé, " +
      "et tu choisis un nouvel objectif.</p>" +
      '<a href="/lien' + (refParam ? "?ref=" + encodeURIComponent(refParam) : "") + '" style="' + BTN_STYLE + ';display:block;text-align:center;text-decoration:none;box-sizing:border-box">Ouvrir ma page personnelle (mon challenge, mes boutons) →</a>' +
      "</div>";
  }

  (function pointsExtras() {
    var section = $("points");
    if (!section) return;
    var objWrap = document.createElement("div");
    objWrap.innerHTML = objectifsCardHTML();
    section.insertBefore(objWrap, section.children[3] || null);

    var wrap = document.createElement("div");
    wrap.innerHTML =
      '<div class="card" style="margin-top:28px">' +
      "<h3>Déclarer ma tournée du jour</h3>" +
      "<p>Tu as publié <strong>la même photo ou la même vidéo</strong> sur tes plateformes ? Coche celles que tu as couvertes " +
      "et colle le lien de chaque publication (c'est ta preuve — la Team ouvre le lien, vérifie et valide). " +
      "<strong>Vidéo : 5 points par plateforme · Photo : 3 points par plateforme · Tournée complète (les 3) : +5 de bonus.</strong> " +
      "Une tournée comptée par jour et par personne.</p>" +
      '<label for="pub-code">Ton code d\'ambassadeur</label>' +
      '<input id="pub-code" type="text" placeholder="ZV-…" style="' + INPUT_STYLE + '">' +
      '<label for="pub-tel">Ton numéro de téléphone (celui de ton lien)</label>' +
      '<input id="pub-tel" type="tel" autocomplete="tel" placeholder="+243 …" style="' + INPUT_STYLE + '">' +
      "<label>Qu'as-tu publié ?</label>" +
      '<div style="display:flex;gap:10px;margin:6px 0 12px">' +
      '<button type="button" id="pub-type-photo" style="flex:1;padding:13px;border-radius:14px;border:2px solid #cbbfe0;background:#fff;font-weight:800;cursor:pointer">📸 Photo (3 pts / plateforme)</button>' +
      '<button type="button" id="pub-type-video" style="flex:1;padding:13px;border-radius:14px;border:2px solid #cbbfe0;background:#fff;font-weight:800;cursor:pointer">🎬 Vidéo (5 pts / plateforme)</button>' +
      "</div>" +
      '<label for="pub-tt">Lien de ta publication TikTok (si publiée)</label>' +
      '<input id="pub-tt" type="url" placeholder="https://www.tiktok.com/…" style="' + INPUT_STYLE + '">' +
      '<label for="pub-fb">Lien de ta publication Facebook (si publiée)</label>' +
      '<input id="pub-fb" type="url" placeholder="https://www.facebook.com/…" style="' + INPUT_STYLE + '">' +
      '<label style="display:flex;gap:10px;align-items:flex-start;line-height:1.45;margin:2px 0 10px">' +
      '<input id="pub-wa" type="checkbox" style="width:auto;transform:scale(1.4);margin-top:4px">' +
      "<span>Je l'ai aussi publiée sur <strong>mon statut WhatsApp</strong> (la Team la voit dans le groupe).</span></label>" +
      '<p id="pub-preview" aria-live="polite" style="margin:4px 0 10px;font-weight:800"></p>' +
      '<button type="button" id="pub-submit" style="' + BTN_STYLE + '">Déclarer ma tournée</button>' +
      '<div id="pub-result" style="' + RESULT_STYLE + '" aria-live="polite"></div>' +
      "</div>" +
      '<div class="card" style="margin-top:28px">' +
      "<h3>🏆 Classement en direct des ambassadeurs</h3>" +
      '<div id="zv-status" style="display:none;margin:10px 0"></div>' +
      '<div id="zv-leaderboard" style="display:none"></div>' +
      "<p>La finale aura lieu le jour J : les <strong>10 premiers</strong> seront proclamés sur place " +
      "et recevront des <strong>cadeaux surprises</strong>, le samedi 27 février 2027 au Jardin botanique de Kinshasa.</p>" +
      "</div>";
    section.appendChild(wrap);

    var pubType = "video";
    function paintType() {
      [["pub-type-photo", "photo"], ["pub-type-video", "video"]].forEach(function (pair) {
        var el = $(pair[0]); if (!el) return;
        var active = pubType === pair[1];
        el.style.borderColor = active ? "#d9a441" : "#cbbfe0";
        el.style.background = active ? "rgba(217,164,65,.16)" : "#fff";
      });
      preview();
    }
    function covered() {
      var list = [];
      if ($("pub-tt").value.trim()) list.push("tiktok");
      if ($("pub-fb").value.trim()) list.push("facebook");
      if ($("pub-wa").checked) list.push("whatsapp");
      return list;
    }
    function preview() {
      var n = covered().length;
      var per = pubType === "video" ? 5 : 3;
      var pts = n * per + (n === 3 ? 5 : 0);
      $("pub-preview").textContent = n === 0 ? "Couvre au moins une plateforme pour déclarer ta tournée."
        : "Cette tournée rapportera " + pts + " points après validation de la Team" + (n === 3 ? " (bonus tournée complète inclus 🎉)" : "") + ".";
      return pts;
    }
    /* État partagé (bug 6) : si la personne a déjà un code et un numéro
       quelque part dans la page (lien créé, fiche, inscription, code
       gardé sur le téléphone), le formulaire de tournée les reprend —
       elle ne doit pas les retaper dans chaque section. */
    (function prefillPub() {
      var saved = "";
      try { saved = localStorage.getItem("zv-mon-code") || ""; } catch (e) {}
      var ambVal = (($("amb-code") || {}).value || "").trim();
      var preCode = refParam || (ambVal.indexOf("·") < 0 ? ambVal : "") || saved;
      if (preCode && !$("pub-code").value) $("pub-code").value = preCode.toUpperCase();
      var preTel = ((($("fiche-tel") || {}).value || ($("in-tel") || {}).value || "")).trim();
      if (preTel && !$("pub-tel").value) $("pub-tel").value = preTel;
    })();

    $("pub-type-photo").addEventListener("click", function () { pubType = "photo"; paintType(); });
    $("pub-type-video").addEventListener("click", function () { pubType = "video"; paintType(); });
    ["pub-tt", "pub-fb"].forEach(function (id) { $(id).addEventListener("input", preview); });
    $("pub-wa").addEventListener("change", preview);
    paintType();

    $("pub-submit").addEventListener("click", function () {
      var btn = this;
      var platforms = covered();
      var payload = {
        code: $("pub-code").value.trim(),
        phone: $("pub-tel").value.trim(),
        type: pubType,
        platforms: platforms,
        links: { tiktok: $("pub-tt").value.trim() || undefined, facebook: $("pub-fb").value.trim() || undefined }
      };
      if (!payload.code || !payload.phone) {
        show("pub-result", "Remplis ton <strong>code</strong> et ton <strong>téléphone</strong>.", true);
        return;
      }
      if (!platforms.length) {
        show("pub-result", "Couvre <strong>au moins une plateforme</strong> : colle un lien TikTok ou Facebook, ou coche le statut WhatsApp.", true);
        return;
      }
      busy(btn, true);
      api("/api/publications", { method: "POST", body: JSON.stringify(payload) })
        .then(function (d) {
          show("pub-result", "✅ <strong>" + esc(d.message || "Tournée déclarée.") + "</strong><br>" +
            "La Team ouvre tes liens, relève les j'aime, valide — et republie ta publication sur les pages officielles.");
          /* État partagé (bug 6) : la déclaration réussie se répercute
             dans les autres sections (fiche, code d'ambassadeur, état
             des points) au lieu de rester enfermée dans ce formulaire. */
          if (typeof syncDeclarationToFiche === "function") syncDeclarationToFiche(payload);
          refreshLeaderboard();
        })
        .catch(function (e) { show("pub-result", "⚠️ " + esc(e.message), true); })
        .then(function () { busy(btn, false); });
    });

    refreshStatus();
    refreshLeaderboard();
  })();

  /* ---------- Case vidéo : le guide (porte photo et section cadre) ---------- */
  (function videoCase() {
    var cadre = $("cadre");
    if (!cadre) return;
    // ⚠️ MODÈLE DE TEXTE DE PAROLE — la Team peut le modifier ici.
    var TEXTE_PAROLE_MODELE =
      "Bonjour, moi c'est [ton nom] ! Le samedi 27 février 2027, au Jardin botanique de Kinshasa, " +
      "on laisse les téléphones de côté pour une matinée en famille : « Papa, Maman, regardez-moi ! » " +
      "Des jeux, un pique-nique, des photos — sans écran. Moi, je serai là ! " +
      "Toi aussi, utilise mon lien personnel : fais ta photo ou ta vidéo, achète ton billet, " +
      "et reçois à ton tour ton propre lien. On se retrouve là-bas, en famille !";
    var codeConnu = refParam || (($("amb-code") || {}).value || "");
    var bloc = document.createElement("div");
    bloc.className = "zv-video-case";
    bloc.style.cssText = "margin-top:26px;border:3px solid #c9971c;border-radius:22px;padding:18px;background:linear-gradient(160deg,#fff8ec,#ffe9bd);color:#241636";
    bloc.innerHTML =
      "<h3 style='margin:0 0 8px'>🎬 La case vidéo — parle face caméra, deviens ambassadeur</h3>" +
      "<p style='line-height:1.55'>La vidéo vaut <strong>plus que la photo</strong> : <strong>5 points par plateforme</strong>. " +
      "Filme-toi en <strong>vertical (9:16)</strong>, comme un statut WhatsApp, <strong>30 à 60 secondes</strong> de parole, puis publie " +
      "sur <strong>TikTok, Facebook et ton statut WhatsApp</strong> : la tournée complète rapporte <strong>20 points</strong>.</p>" +
      "<div style='display:flex;gap:16px;flex-wrap:wrap;align-items:flex-start'>" +
      "<div aria-hidden='true' style='width:170px;aspect-ratio:9/16;border-radius:18px;background:#2a1454;color:#fff;position:relative;overflow:hidden;flex:none;margin:0 auto'>" +
      "<div style='position:absolute;top:0;left:0;right:0;background:#c9971c;color:#241636;font-weight:900;text-align:center;padding:8px 6px;font-size:.8rem;line-height:1.3'>Papa, Maman, regardez-moi !<br>27 février 2027</div>" +
      "<div style='position:absolute;top:38%;left:0;right:0;text-align:center;font-size:.85rem;color:#e9e2f7;padding:0 10px'>TOI,<br>face caméra 🎥</div>" +
      "<div style='position:absolute;bottom:0;left:0;right:0;background:#fff;color:#241636;padding:8px;text-align:center'>" +
      "<div style='font-weight:900;font-size:.85rem' id='zv-vc-name'>Ton nom</div>" +
      "<div style='font-weight:800;font-size:.8rem;color:#8a5a00' id='zv-vc-code'>" + esc(codeConnu || "ZV-TON-CODE") + "</div>" +
      "<div id='zv-vc-qr' style='width:74px;height:74px;margin:5px auto;background:#fff;display:grid;place-items:center;border:1px solid #ddd'></div>" +
      "<div style='font-size:.72rem;font-weight:800;word-break:break-all' id='zv-vc-short'></div>" +
      "</div></div>" +
      "<div style='flex:1;min-width:min(300px,100%);line-height:1.55'>" +
      "<p style='margin-top:0'><strong>Le bandeau du haut</strong> porte le nom de l'événement. <strong>Le bandeau du bas</strong> porte " +
      "<strong>ton nom, ton code, le QR de ton lien personnel et l'adresse courte en gros caractères</strong> — garde les bandeaux " +
      "dans les <strong>zones sûres</strong> (pas collés tout en haut ni tout en bas : WhatsApp pose ses boutons par-dessus). " +
      "Même repartagée, ta vidéo garde sa porte : celui qui la regarde appuie sur ton lien, achète son billet ou fait sa vidéo, " +
      "et entre dans le groupe.</p>" +
      "<label for='zv-vc-code-input' style='font-weight:700'>Ton code d'ambassadeur (pour préparer ta légende)</label>" +
      '<input id="zv-vc-code-input" type="text" placeholder="ZV-…" value="' + esc(codeConnu) + '" style="' + INPUT_STYLE + '">' +
      "<p><strong>📜 Texte de parole modèle</strong> (30 à 60 secondes, dis-le avec tes mots) :</p>" +
      '<p id="zv-vc-script" style="background:#fff;border:1px solid #e3d9f2;border-radius:12px;padding:12px;line-height:1.55">' + esc(TEXTE_PAROLE_MODELE) + "</p>" +
      '<button type="button" id="zv-vc-copy-script" style="' + BTN_STYLE + '">Copier le texte de parole</button>' +
      "<p style='margin-top:14px'><strong>✍️ Ta légende prête à coller</strong> (le lien est cliquable sous ta vidéo) :</p>" +
      '<p id="zv-vc-caption" style="background:#fff;border:1px solid #e3d9f2;border-radius:12px;padding:12px;line-height:1.55;word-break:break-word"></p>' +
      '<button type="button" id="zv-vc-copy-caption" style="' + BTN_STYLE + '">Copier ma légende avec mon lien</button>' +
      "<p style='margin-top:14px'><strong>📣 Après publication, déclare ta tournée</strong> — tes liens sont ta preuve : " +
      "la Team les ouvre, relève tes j'aime, valide tes points et republie ta vidéo sur les pages officielles.</p>" +
      '<a href="/#points" style="' + BTN_STYLE + ';display:block;text-align:center;text-decoration:none;box-sizing:border-box">Déclarer ma tournée du jour →</a>' +
      "</div></div>";
    cadre.appendChild(bloc);

    function shortLink(code) { return location.origin + "/lien?ref=" + encodeURIComponent(code || "ZV-TON-CODE"); }
    // Un vrai code ressemble à ZV-NOM-XXX(X). Le champ amb-code du site
    // affiche un masque « ZV-······ » tant qu'aucun code n'existe : ne
    // JAMAIS construire de lien avec ce masque (ce serait un lien mort).
    // ⚠️ DEUX formats réels coexistent (correction du 2026-12-14,
    // bug 1) : le code créé par l'API se termine par 4 caractères
    // (ZV-MBUYI-AB12), le code calculé localement par le site pour
    // l'aperçu par 3 (ZV-MBUYI-A3K). La première version de cette garde
    // n'acceptait que le format API : un vrai code au format du site,
    // tapé à la main, était rejeté en silence — ni la légende, ni la
    // maquette, ni le QR ne se mettaient à jour.
    function validCode(v) { return /^ZV-[A-Z0-9]{1,10}-[A-Z0-9]{3,4}$/i.test(String(v || "").trim()); }
    function vcName() {
      return (($("fam-name") || {}).value || "").trim()
        || (($("amb-name") || {}).value || "").trim()
        || (($("fiche-name") || {}).value || "").trim().replace(/^famille\s+/i, "");
    }
    function scriptText() {
      var n = vcName();
      return TEXTE_PAROLE_MODELE.replace("[ton nom]", n || "[ton nom]");
    }
    var lastQrText = null, vcCode = "";
    function refreshVc(syncField) {
      var typed = ($("zv-vc-code-input").value || "").trim();
      var created = (($("amb-code") || {}).value || "").trim();
      var code = validCode(typed) ? typed : validCode(created) ? created : validCode(codeConnu) ? codeConnu : "";
      code = code ? code.toUpperCase() : "";
      vcCode = code;
      // Reprise du code fraîchement créé sur la page (ou nettoyage du
      // masque) — sauf pendant que l'utilisateur tape le sien.
      if (syncField) {
        if (code && code !== typed) $("zv-vc-code-input").value = code;
        else if (!code && typed && !validCode(typed)) $("zv-vc-code-input").value = "";
      }
      $("zv-vc-code").textContent = code || "ZV-TON-CODE";
      var name = vcName();
      if (name) $("zv-vc-name").textContent = name;
      // Le texte de parole affiché suit le nom EN DIRECT (avant : il
      // gardait « [ton nom] » pour toujours, et c'est ce texte brut qui
      // partait dans le presse-papiers).
      $("zv-vc-script").textContent = scriptText();
      var link = shortLink(code);
      $("zv-vc-short").textContent = link.replace(/^https?:\/\//, "");
      $("zv-vc-caption").textContent =
        "🎬 Moi aussi, je serai là ! « Papa, Maman, regardez-moi ! » — samedi 27 février 2027, Jardin botanique de Kinshasa. " +
        "Matinée sans téléphone, en famille 📵 👉 Mon lien personnel : " + link +
        " — appuie, fais ta photo ou ta vidéo, achète ton billet et reçois ton propre lien ! #ZalaVrai #PapaMamanRegardezMoi #Kinshasa";
      var qrBox = $("zv-vc-qr");
      if (qrBox && window.QRCode) {
        if (link !== lastQrText) { // ne pas régénérer le QR à chaque frappe
          try {
            qrBox.innerHTML = "";
            new window.QRCode(qrBox, { text: link, width: 72, height: 72 });
            lastQrText = link;
          } catch (e) { qrBox.textContent = "QR"; }
        }
      } else if (qrBox) { qrBox.textContent = "QR"; }
    }
    function flashBtn(btn, label) {
      if (!btn.dataset.orig) btn.dataset.orig = btn.textContent;
      btn.textContent = label;
      setTimeout(function () { btn.textContent = btn.dataset.orig; }, 3400);
    }
    function copyText(text, btn) {
      // N'afficher « Copié » que si la copie a RÉELLEMENT réussi :
      // presse-papiers moderne, sinon repli sélection + copie classique,
      // sinon message honnête (l'utilisateur copie le texte à la main).
      var fallback = function () {
        try {
          var ta = document.createElement("textarea");
          ta.value = text;
          ta.style.cssText = "position:fixed;opacity:0";
          document.body.appendChild(ta);
          ta.select();
          var done = document.execCommand && document.execCommand("copy");
          ta.remove();
          if (done) flashBtn(btn, "✅ Copié !");
          else flashBtn(btn, "⚠️ Copie impossible ici : touche le texte, sélectionne tout et copie à la main");
        } catch (e) {
          flashBtn(btn, "⚠️ Copie impossible ici : touche le texte, sélectionne tout et copie à la main");
        }
      };
      if (navigator.clipboard && navigator.clipboard.writeText)
        navigator.clipboard.writeText(text).then(function () { flashBtn(btn, "✅ Copié !"); }, fallback);
      else fallback();
    }
    // Copie refusée HONNÊTEMENT (bug 1) : si le texte contient encore un
    // emplacement vide (« [ton nom] » ou un lien sans vrai code), on ne
    // copie pas un texte inutilisable en annonçant « Copié ! » — on dit
    // ce qui manque.
    function denyCopy(btn, label) { flashBtn(btn, label); }
    $("zv-vc-code-input").addEventListener("input", function () { refreshVc(false); });
    if ($("amb-code")) $("amb-code").addEventListener("input", function () { refreshVc(true); });
    if ($("fam-name")) $("fam-name").addEventListener("input", function () { refreshVc(false); });
    if ($("amb-name")) $("amb-name").addEventListener("input", function () { refreshVc(false); });
    if ($("fiche-name")) $("fiche-name").addEventListener("input", function () { refreshVc(false); });
    $("zv-vc-copy-script").addEventListener("click", function () {
      if (!vcName()) {
        denyCopy(this, "⚠️ Écris d'abord ton nom (cadre ou fiche) : le texte contient encore « [ton nom] »");
        return;
      }
      copyText(scriptText(), this);
    });
    $("zv-vc-copy-caption").addEventListener("click", function () {
      if (!vcCode) {
        denyCopy(this, "⚠️ Écris d'abord ton vrai code d'ambassadeur ci-dessus : sans lui, ta légende n'a pas ton lien personnel");
        return;
      }
      copyText($("zv-vc-caption").textContent, this);
    });
    refreshVc(true);
  })();

  /* ---------- Fiche corrigée + état partagé (bugs 3 et 6) ----------
     La fiche WhatsApp du site (son script « fiche unique ») partait avec
     des données JAMAIS saisies : ses champs nombre d'adultes/enfants
     valent 2 et 2 par défaut, donc son total annonçait toujours
     « 4 personnes · 30 dollars · TOTAL GÉNÉRAL » même sans aucune
     inscription, et « … » pour l'identité vide (bug 3). Et une
     déclaration de tournée réussie (formulaire ci-dessus) ne se
     retrouvait ni dans la fiche, ni dans la section ambassadeur —
     « Publication : pas encore déclarée », nom vide (bug 6).
     Correctif SANS toucher au site exporté : on suit ce que la
     personne saisit réellement (zvShared), on reconstruit la fiche
     avec uniquement ces données, on la substitue à window.zvFicheText
     (utilisée par les envois WhatsApp inscription/commande et par la
     zone « ma fiche »), on intercepte le bouton d'envoi de la fiche
     (qui, lui, lit la fiche interne du site) et on garde la zone
     « ma fiche » (#in-out) synchronisée. */
  (function ficheCorrigee() {
    var TEAM_WA = "243816722901"; // Jaspe Awongi, coordonnatrice (même numéro que le site)
    function v(id) { var el = $(id); return el ? el.value.trim() : ""; }
    function ficheMoney(n) { return n.toFixed(2).replace(".", ",").replace(",00", "") + " dollars"; }

    /* Valeurs présentes au chargement : ce sont les défauts de la page,
       pas une saisie. On retient aussi tout événement de saisie. */
    var def = { adults: v("in-adults"), kids: v("in-kids"), perso: v("in-perso-qty"), cap: v("in-cap-qty") };
    ["in-adults", "in-kids", "in-perso-qty", "in-cap-qty", "in-sizes", "in-perso-sizes",
     "ts-type", "ts-qty", "ts-size"].forEach(function (id) {
      var el = $(id); if (!el) return;
      var mark = function () { zvShared.inscriptionTouched = true; };
      el.addEventListener("input", mark);
      el.addEventListener("change", mark);
    });
    ["photo-input", "photo-camera-input"].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener("change", function () { if (this.files && this.files[0]) zvShared.photo = true; });
    });
    ["download", "share-photo"].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener("click", function () { zvShared.photo = true; });
    });
    var dp = $("declare-pub");
    if (dp) dp.addEventListener("click", function () {
      // Le gestionnaire du site (enregistré avant) a déjà validé :
      // fiche remplie + lien présent = déclaration prise en compte.
      if (v("pub-link") && v("fiche-name") && v("fiche-tel")) zvShared.publicationSite = true;
    });

    function inscSaisie() {
      if (zvShared.inscriptionTouched) return true;
      return v("in-adults") !== def.adults || v("in-kids") !== def.kids ||
             v("in-perso-qty") !== def.perso || v("in-cap-qty") !== def.cap;
    }
    function totaux() {
      var adults = parseInt(v("in-adults"), 10) || 0, kids = parseInt(v("in-kids"), 10) || 0;
      var perso = Math.max(parseInt(v("in-perso-qty"), 10) || 0, 0);
      var cap = Math.max(parseInt(v("in-cap-qty"), 10) || 0, 0);
      var total = adults + kids;
      var inscription = Math.min(total, 2) * 10 + Math.max(total - 2, 0) * 5;
      var persoTotal = Math.min(perso, 2) * 15 + Math.max(perso - 2, 0) * 7.5;
      var capTotal = cap * 5;
      return { adults: adults, kids: kids, total: total, perso: perso, cap: cap,
        inscription: inscription, persoTotal: persoTotal, capTotal: capTotal,
        grand: inscription + persoTotal + capTotal };
    }

    function correctedFicheText() {
      var t = totaux();
      var name = v("fiche-name") || v("in-name");
      var tel = v("fiche-tel") || v("in-tel");
      var commune = v("fiche-commune") || v("in-commune");
      var code = v("amb-code"); if (code.indexOf("·") >= 0) code = "";
      var link = v("amb-link") || v("frame-link");
      var lines = ["FICHE FAMILLE UNIQUE — Papa, Maman, regardez-moi !",
        "Team ZalaVrai · Matinée sans téléphone · Samedi 27 février 2027 · Jardin botanique de Kinshasa · Rassemblement 8h00",
        "", "1) MA FICHE"];
      // QUE du réel : aucune ligne d'identité vide, aucun « … ».
      if (name) lines.push("Famille : " + name);
      if (tel) lines.push("Téléphone WhatsApp : " + tel);
      if (commune) lines.push("Commune : " + commune);
      if (code) lines.push("Mon code d'ambassadeur : " + code);
      if (link) lines.push("Mon lien personnalisé (ma page personnelle) : " + link);
      if (v("fiche-ref")) lines.push("Code d'ambassadeur de la famille qui nous a invités : " + v("fiche-ref"));
      lines.push("", "2) MA PHOTO ET MA PUBLICATION");
      lines.push("Photo « Moi aussi, je serai là ! » : " + (zvShared.photo ? "créée (gratuite)" : "pas encore créée"));
      if (zvShared.tournee) {
        var tr = zvShared.tournee;
        var plats = tr.platforms.map(function (p) {
          return p === "tiktok" ? "TikTok" : p === "facebook" ? "Facebook" : "statut WhatsApp";
        }).join(", ");
        var lnks = [tr.links.tiktok, tr.links.facebook].filter(Boolean).join(" · ");
        lines.push("Publication déclarée (tournée " + (tr.type === "video" ? "vidéo" : "photo") + " : " + plats + ")" +
          (lnks ? " : " + lnks : "") + " — points à valider par la Team.");
      } else if (zvShared.publicationSite && v("pub-link")) {
        // Repli (déclaration faite sur la page complète) : on annonce la
        // tournée déclarée au NOUVEAU barème — vidéo 5 points par
        // plateforme, photo 3 points, +5 si les trois plateformes sont
        // couvertes le même jour (Point 5 validé le 2026-12-14).
        lines.push("Publication déclarée (tournée : vidéo 5 points par plateforme, photo 3 points, +5 si les trois plateformes sont couvertes le même jour) : " + v("pub-link"));
        lines.push("Points de la tournée : à valider par la Team.");
      } else {
        lines.push("Publication : pas encore déclarée.");
      }
      lines.push("", "3) MON INSCRIPTION");
      if (inscSaisie() && (t.total > 0 || t.perso > 0 || t.cap > 0)) {
        lines.push("Personnes inscrites : " + t.total + " (" + t.adults + " adulte(s), " + t.kids + " enfant(s))");
        lines.push("Tailles des t-shirts normaux inclus : " + (v("in-sizes") || "à préciser"));
        lines.push("Inscription : " + ficheMoney(t.inscription) + " (10 dollars par personne, t-shirt normal inclus ; 5 dollars dès la troisième personne)");
        if (t.perso > 0) lines.push("T-shirts personnalisés avec ma photo : " + t.perso + " — " + ficheMoney(t.persoTotal) + " · Tailles : " + (v("in-perso-sizes") || "à préciser"));
        if (t.cap > 0) lines.push("Casquettes ZalaVrai : " + t.cap + " — " + ficheMoney(t.capTotal));
        lines.push("TOTAL GÉNÉRAL À PAYER : " + ficheMoney(t.grand));
      } else {
        lines.push("Inscription : pas encore complétée (je la compléterai dans la même fiche).");
      }
      lines.push("", "4) PAIEMENT ET CONFIRMATION",
        "Paiement Mobile Money : Vodacom M-Pesa +243 816 722 901 · Airtel Money +243 978 444 167",
        "Merci à la Team de confirmer en reprenant mon code d'ambassadeur : la publication et ses points, le paiement, l'inscription et les t-shirts.",
        "Si le paiement est confirmé et que nous sommes venus par le lien d'un ambassadeur, merci de lui donner ses 30 points.");
      return lines.join("\n");
    }
    window.zvFicheText = correctedFicheText;

    function fixInOut() {
      var out = $("in-out");
      if (!out) return;
      var t = correctedFicheText();
      if (out.value !== t) out.value = t;
    }
    document.addEventListener("input", fixInOut);
    document.addEventListener("click", function () { setTimeout(fixInOut, 0); });

    /* Le bouton « Envoyer ma fiche » du site lit SA fiche interne (avec
       les données inventées) : on intercepte son clic en phase de
       capture, avant son gestionnaire, quand l'identité minimale est
       là (sinon on laisse le site afficher son propre message). */
    document.addEventListener("click", function (e) {
      var btn = e.target && e.target.closest ? e.target.closest("#fiche-whatsapp") : null;
      if (!btn) return;
      var name = v("fiche-name") || v("in-name"), tel = v("fiche-tel") || v("in-tel");
      if (!name || !tel) return;
      e.preventDefault();
      e.stopPropagation();
      window.open("https://wa.me/" + TEAM_WA + "?text=" + encodeURIComponent(correctedFicheText()), "_blank", "noopener");
      // Peindre l'étape « envoi » comme le ferait le site (son état
      // interne reste le sien ; l'affichage, lui, dit la vérité).
      var li = document.querySelector('[data-step="envoi"]');
      if (li) {
        li.classList.add("done");
        var st = li.querySelector(".st");
        if (st) st.textContent = "Fiche envoyée — confirmation de la Team en attente";
      }
      var toastEl = $("toast");
      if (toastEl) {
        toastEl.textContent = "WhatsApp s'ouvre avec ta fiche complète : appuie sur Envoyer.";
        toastEl.classList.add("show");
        setTimeout(function () { toastEl.classList.remove("show"); }, 3800);
      }
    }, true);

    /* Bug 6 : après une déclaration de tournée réussie, répercuter
       l'identité et l'état dans TOUTE la page, par les mécanismes du
       site lui-même (sa synchronisation de fiche, son bouton de
       déclaration) — pas par un état parallèle. */
    syncDeclarationToFiche = function (payload) {
      var code = String(payload.code || "").trim().toUpperCase();
      var phone = String(payload.phone || "").trim();
      zvShared.tournee = {
        type: payload.type, platforms: (payload.platforms || []).slice(),
        links: { tiktok: (payload.links || {}).tiktok || "", facebook: (payload.links || {}).facebook || "" }
      };
      zvShared.photo = true; // une tournée publiée suppose la photo/vidéo faite
      if (code) { try { localStorage.setItem("zv-mon-code", code); } catch (e) {} }
      var finish = function (nom) {
        // 1) L'identité entre dans la fiche du site (seulement si elle
        //    y est absente : on n'écrase jamais ce que la personne a
        //    elle-même écrit) ; sa synchronisation la propage partout.
        if (nom && $("fiche-name") && !$("fiche-name").value.trim())
          $("fiche-name").value = /^famille\s/i.test(nom) ? nom : "Famille " + nom;
        if (phone && $("fiche-tel") && !$("fiche-tel").value.trim())
          $("fiche-tel").value = phone;
        if ($("fiche-tel")) $("fiche-tel").dispatchEvent(new Event("input", { bubbles: true }));
        if ($("fiche-name")) $("fiche-name").dispatchEvent(new Event("input", { bubbles: true }));
        // 2) Le VRAI code dans la case du site — APRÈS la synchronisation,
        //    car elle peut y écrire le code local de simulation du site.
        if (code && $("amb-code")) {
          $("amb-code").value = code;
          $("amb-code").dispatchEvent(new Event("input", { bubbles: true }));
        }
        // 3) La publication est marquée déclarée dans l'état du site,
        //    par SON bouton (qui exige fiche remplie + lien) : on lui
        //    donne le premier lien de la tournée comme preuve.
        var link = zvShared.tournee.links.tiktok || zvShared.tournee.links.facebook || "";
        if (link && $("pub-link") && $("declare-pub")) {
          if (!$("pub-link").value.trim()) $("pub-link").value = link;
          if ((($("fiche-name") || {}).value || "").trim() && (($("fiche-tel") || {}).value || "").trim())
            $("declare-pub").click();
        }
        fixInOut();
      };
      if (code) {
        api("/api/ambassador?code=" + encodeURIComponent(code))
          .then(function (d) { finish(d && d.name ? d.name : ""); })
          .catch(function () { finish(""); });
      } else finish("");
    };

    fixInOut();
  })();
})();

/* ===== 4. T-shirts normal et personnalisé (photo du cadre) ===== */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var refParam = new URLSearchParams(location.search).get("ref") || "";
  var SIZES = ["Adulte S","Adulte M","Adulte L","Adulte XL","Adulte XXL",
    "Enfant 3-4 ans","Enfant 5-6 ans","Enfant 7-8 ans","Enfant 9-10 ans","Enfant 11-12 ans","Enfant 13-14 ans"];
  var INPUT = "width:100%;padding:12px 14px;border-radius:12px;border:1px solid #cbbfe0;margin:6px 0 12px;font-size:1rem";
  var BTN = "margin-top:14px;padding:14px 22px;border:0;border-radius:999px;cursor:pointer;font-weight:800;" +
    "font-size:1.05rem;background:linear-gradient(135deg,#e4572e,#f2c14e);color:#2a1454;width:100%";
  var RESULT = "display:none;margin-top:16px;padding:16px 18px;border:2px solid #d9a441;border-radius:16px;" +
    "background:rgba(217,164,65,.10);line-height:1.55";
  function customTotal(qty) {
    qty = Math.max(1, Math.min(20, parseInt(qty, 10) || 1));
    return Math.min(qty, 2) * 15 + Math.max(qty - 2, 0) * 7.5;
  }
  function money(amount) {
    return Number(amount).toFixed(2).replace(/\.00$/, "").replace(".", ",");
  }
  function pricingText(qty) {
    qty = Math.max(1, Math.min(20, parseInt(qty, 10) || 1));
    var detail = qty <= 2 ? qty + " × 15 dollars"
      : "2 × 15 dollars + " + (qty - 2) + " × 7,50 dollars dès la troisième";
    return detail + " = " + money(customTotal(qty)) + " dollars";
  }

  /* --- Section t-shirt : modèles animés visibles (léger, sans GIF) --- */
  var tsh = $("tshirt");
  if (tsh) {
    if (!$("zv-modeles-style")) {
      var style = document.createElement("style");
      style.id = "zv-modeles-style";
      style.textContent =
        ".zv-modeles{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(340px,90vw),1fr));gap:20px;align-items:stretch;margin-top:18px}" +
        ".zv-modele{position:relative;overflow:hidden;border-radius:22px;border:3px solid #c9971c;background:linear-gradient(160deg,#fff8ec,#ffe9bd);padding:16px;box-sizing:border-box;text-align:center;touch-action:pan-y}" +
        ".zv-stage{position:relative;height:min(560px,118vw);display:flex;align-items:center;justify-content:center;perspective:900px}" +
        ".zv-stage img{position:absolute;max-width:94%;max-height:100%;width:auto;height:auto;border-radius:16px;box-shadow:0 18px 38px rgba(42,20,84,.22);opacity:0;transform:rotateY(72deg) scale(.94);transition:opacity .65s ease,transform .65s ease;pointer-events:none}" +
        ".zv-stage img.zv-on{opacity:1;transform:rotateY(0) scale(1)}" +
        ".zv-cap-stage{height:min(560px,118vw)}" +
        ".zv-cap-img{opacity:1!important;animation:zv-cap-float 4.8s ease-in-out infinite;transform-origin:50% 60%}" +
        "@keyframes zv-cap-float{0%,100%{transform:rotate(-2deg) scale(.98) translateY(4px)}50%{transform:rotate(2deg) scale(1.045) translateY(-8px)}}" +
        ".zv-modele.zv-paused .zv-cap-img{animation-play-state:paused}" +
        ".zv-price{display:inline-block;margin:8px auto 4px;padding:9px 16px;border-radius:999px;background:#2a1454;color:#fff;font-weight:900;font-size:1.05rem}" +
        ".zv-price b{color:#f2c14e}" +
        ".zv-caption{min-height:74px;line-height:1.45;margin-top:10px}" +
        ".zv-dots{font-size:1rem;letter-spacing:5px;color:#8a5a00;min-height:24px}" +
        ".zv-nav{display:flex;justify-content:center;gap:10px;margin-top:6px}" +
        ".zv-nav button{border:2px solid #c9971c;background:#fff;color:#2a1454;border-radius:999px;padding:9px 16px;font-weight:800;cursor:pointer}" +
        "@media (prefers-reduced-motion:reduce){.zv-stage img{transition:none}.zv-cap-img{animation:none}}";
      document.head.appendChild(style);
    }
    var card = document.createElement("div");
    card.className = "card"; card.style.marginTop = "28px";
    card.innerHTML =
      "<h3>👕 Les modèles animés : t-shirt et casquette ZalaVrai</h3>" +
      "<p>Regarde le t-shirt tourner : <strong>devant normal → derrière → devant personnalisé</strong>. " +
      "Touche un modèle pour mettre l'animation en pause. " +
      "<strong>Tailles adultes S à XXL et enfants de 3-4 ans à 13-14 ans.</strong></p>" +
      '<div class="zv-modeles">' +
        '<div class="zv-modele" id="zv-tshirt-modele" aria-label="Modèle de t-shirt animé">' +
          '<div class="zv-stage" id="zv-tshirt-stage">' +
            '<img class="zv-on" src="assets/tshirt-normal.webp" alt="Devant du t-shirt normal ZalaVrai" loading="lazy" decoding="async">' +
            '<img src="assets/tshirt-derriere.webp" alt="Derrière du t-shirt ZalaVrai avec le grand logo" loading="lazy" decoding="async">' +
            '<img src="assets/tshirt-modele.webp" alt="Devant du t-shirt personnalisé ZalaVrai avec la photo de famille" loading="lazy" decoding="async">' +
          '</div>' +
          '<div class="zv-price" id="zv-tshirt-price">T-shirt normal : <b>inclus dans l\'inscription</b></div>' +
          '<div class="zv-caption" id="zv-tshirt-caption" aria-live="polite"></div>' +
          '<div class="zv-dots" id="zv-tshirt-dots" aria-hidden="true"></div>' +
          '<div class="zv-nav"><button type="button" id="zv-tshirt-prev">← Précédent</button>' +
          '<button type="button" id="zv-tshirt-next">Suivant →</button></div>' +
        '</div>' +
        '<div class="zv-modele" id="zv-casquette-modele" aria-label="Modèle de casquette animé">' +
          '<div class="zv-stage zv-cap-stage">' +
            '<img class="zv-cap-img" src="assets/casquette.webp" alt="Casquette ZalaVrai rouge et blanche au logo doré" loading="lazy" decoding="async">' +
          '</div>' +
          '<div class="zv-price">Casquette ZalaVrai : <b>5 dollars</b> en option</div>' +
          '<div class="zv-caption"><strong>La casquette du jour J</strong><br>' +
          'Rouge et blanche, pouce doré brodé, « Matinée sans téléphone » sur la visière. ' +
          'Commande-la dans le formulaire ci-dessous.</div>' +
          '<div class="zv-dots" aria-hidden="true">●</div>' +
        '</div>' +
      '</div>' +
      "<p style='margin-top:16px'><strong>✨ T-shirt personnalisé de ta famille.</strong> " +
      "Prends ta photo de famille dans le cadre ci-dessus, publie-la sur TikTok, Facebook et ton statut WhatsApp, puis déclare ta tournée pour tes points, " +
      "puis appuie sur le bouton du cadre : ta photo part directement à la Team pour être imprimée sur ton t-shirt. " +
      "Tu n'as aucune autre photo à envoyer. La commande est activée dès que ton paiement est confirmé.</p>" +
      '<button type="button" id="tsh-goto-cadre" style="' + BTN + '">📸 Faire ma photo et commander mon t-shirt personnalisé</button>';
    tsh.appendChild(card);

    var views = [
      { price: "T-shirt normal : <b>inclus dans l'inscription</b>",
        caption: "<strong>Devant normal</strong><br>Dans la case centrale : le sujet du jour, « Matinée sans téléphone — Déconnectés pour mieux se retrouver », sans photo." },
      { price: "Derrière du t-shirt : <b>grand logo ZalaVrai</b>",
        caption: "<strong>Derrière validé</strong><br>Le pouce doré, ZalaVrai en noir, la devise et « Matinée sans téléphone » en rouge." },
      { price: "T-shirt personnalisé : <b>15 $, 7,50 $ dès la troisième</b>",
        caption: "<strong>Devant personnalisé avec ta photo</strong><br>Les deux premiers d'une même famille à 15 dollars, puis 7,50 dollars dès la troisième : 3 = 37,50 $, 4 = 45 $, 5 = 52,50 $." }
    ];
    var imgs = card.querySelectorAll("#zv-tshirt-stage img");
    var viewIdx = 0, viewPaused = false, resumeTimer = null;
    function showView(n) {
      viewIdx = (n + views.length) % views.length;
      imgs.forEach(function (img, i) { img.classList.toggle("zv-on", i === viewIdx); });
      $("zv-tshirt-price").innerHTML = views[viewIdx].price;
      $("zv-tshirt-caption").innerHTML = views[viewIdx].caption;
      $("zv-tshirt-dots").textContent = views.map(function (_, i) {
        return i === viewIdx ? "●" : "○";
      }).join(" ");
    }
    function pauseModels() {
      viewPaused = true;
      card.querySelectorAll(".zv-modele").forEach(function (m) { m.classList.add("zv-paused"); });
      clearTimeout(resumeTimer);
    }
    function resumeModels() {
      clearTimeout(resumeTimer);
      resumeTimer = setTimeout(function () {
        viewPaused = false;
        card.querySelectorAll(".zv-modele").forEach(function (m) { m.classList.remove("zv-paused"); });
      }, 4000);
    }
    showView(0);
    setInterval(function () {
      if (!viewPaused && !document.hidden) showView(viewIdx + 1);
    }, 3200);
    card.querySelectorAll(".zv-modele").forEach(function (m) {
      ["pointerdown", "touchstart", "mouseenter"].forEach(function (ev) {
        m.addEventListener(ev, pauseModels, { passive: true });
      });
      ["pointerup", "touchend", "mouseleave"].forEach(function (ev) {
        m.addEventListener(ev, resumeModels, { passive: true });
      });
    });
    $("zv-tshirt-prev").addEventListener("click", function () { pauseModels(); showView(viewIdx - 1); resumeModels(); });
    $("zv-tshirt-next").addEventListener("click", function () { pauseModels(); showView(viewIdx + 1); resumeModels(); });
    $("tsh-goto-cadre").addEventListener("click", function () {
      var c = $("cadre"); if (c) c.scrollIntoView({ behavior: "smooth" });
    });
  }

  /* --- Galerie animée : nos équipements visuels + commande casquette --- */
  if (tsh) {
    var gal = document.createElement("div");
    gal.className = "card"; gal.style.marginTop = "28px";
    var slides = [
      ["assets/tshirt-normal.webp", "T-shirt normal — inclus dans l'inscription", "Le sujet du jour dans la case centrale, sans photo."],
      ["assets/tshirt-modele.webp", "T-shirt personnalisé — 15 $, 7,50 $ dès la troisième", "Avec la photo de ta famille prise dans le cadre."],
      ["assets/tshirt-derriere.webp", "Le derrière du t-shirt", "Le grand logo ZalaVrai et le nom de l'événement."],
      ["assets/casquette.webp", "Casquette ZalaVrai — 5 $ en option", "Commande-la ci-dessous, paiement Mobile Money."],
      ["assets/polo-team.webp", "Polo Team ZalaVrai — modèle", "Présentation seulement, prix à déterminer par la Team."],
      ["assets/sweat-capuche.webp", "Sweat à capuche ZalaVrai — modèle", "Présentation seulement, prix à déterminer par la Team."],
      ["assets/affiche.webp", "L'affiche de l'événement", "À coller partout dans Kinshasa."],
      ["assets/depliant-recto.webp", "Le dépliant — recto", "À distribuer aux familles."],
      ["assets/depliant-verso.webp", "Le dépliant — verso", "Programme, prix, challenge et points."],
      ["assets/bache.webp", "La bâche du jour J", "Le grand fond photo au Jardin botanique."],
      ["assets/petit-drapeau.webp", "Le petit drapeau ZalaVrai", "Aux couleurs du mouvement, à agiter pendant les jeux et la photo géante."]
    ];
    gal.innerHTML =
      "<h3>🎨 Nos équipements visuels</h3>" +
      "<p>T-shirts, casquette, polo, sweat, affiche, dépliant et bâche : tout l'univers visuel de l'événement. " +
      "La galerie défile toute seule, touche-la pour la mettre en pause.</p>" +
      '<div id="zv-gal" style="position:relative;overflow:hidden;border-radius:18px;background:#fff8ec;' +
      'border:3px solid #c9971c;min-height:340px">' +
      slides.map(function (s, i) {
        return '<figure data-slide="' + i + '" style="margin:0;position:absolute;inset:0;display:flex;' +
          'flex-direction:column;align-items:center;justify-content:center;padding:18px;box-sizing:border-box;' +
          'opacity:' + (i === 0 ? "1" : "0") + ';transition:opacity .7s ease;pointer-events:none">' +
          '<img src="' + s[0] + '" alt="' + esc(s[1]) + '" loading="lazy" ' +
          'style="max-width:min(520px,88vw);max-height:430px;width:auto;height:auto;border-radius:14px">' +
          '<figcaption style="margin-top:12px;text-align:center;line-height:1.45">' +
          "<strong>" + esc(s[1]) + "</strong><br>" + esc(s[2]) + "</figcaption></figure>";
      }).join("") +
      '<div id="zv-gal-dots" style="position:absolute;left:0;right:0;bottom:8px;text-align:center;font-size:13px;color:#8a5a00"></div></div>' +
      '<div style="margin-top:22px;border-top:2px dashed #c9971c;padding-top:18px">' +
      "<h4 style='margin:0 0 8px'>🧢 Commander ma casquette ZalaVrai — 5 dollars</h4>" +
      "<p>La casquette rouge et blanche au logo doré, en option pour le jour J.</p>" +
      '<label for="cap-name">Nom</label><input id="cap-name" type="text" style="' + INPUT + '">' +
      '<label for="cap-tel">Téléphone</label>' +
      '<input id="cap-tel" type="tel" autocomplete="tel" placeholder="+243 …" style="' + INPUT + '">' +
      '<label for="cap-qty">Quantité</label>' +
      '<input id="cap-qty" type="number" min="1" max="20" value="1" style="' + INPUT + '">' +
      '<p id="cap-total" aria-live="polite" style="margin:-4px 0 14px;padding:12px 14px;border-radius:12px;' +
      'background:#fff3d6;border:2px solid #c9971c"></p>' +
      '<button type="button" id="cap-submit" style="' + BTN + '"></button>' +
      '<div id="cap-result" style="' + RESULT + '" aria-live="polite"></div></div>';
    tsh.appendChild(gal);

    var figs = gal.querySelectorAll("[data-slide]"), dots = $("zv-gal-dots"), idx = 0, paused = false;
    function showSlide(n) {
      idx = (n + figs.length) % figs.length;
      figs.forEach(function (f, i) { f.style.opacity = i === idx ? "1" : "0"; });
      dots.textContent = figs.length ? (idx + 1) + " / " + figs.length : "";
      var box = $("zv-gal"), fig = figs[idx];
      if (box && fig) box.style.minHeight = Math.max(340, fig.scrollHeight) + "px";
    }
    showSlide(0);
    setInterval(function () { if (!paused && !document.hidden) showSlide(idx + 1); }, 3400);
    ["pointerdown", "touchstart", "mouseenter"].forEach(function (ev) {
      gal.addEventListener(ev, function () { paused = true; }, { passive: true });
    });
    ["pointerup", "touchend", "mouseleave"].forEach(function (ev) {
      gal.addEventListener(ev, function () { setTimeout(function () { paused = false; }, 4000); }, { passive: true });
    });

    function capQty() { return Math.max(1, Math.min(20, parseInt($("cap-qty").value, 10) || 1)); }
    function refreshCap() {
      var q = capQty();
      $("cap-total").innerHTML = "Total : <strong>" + money(q * 5) + " dollars</strong> (" + q + " × 5 dollars)";
      $("cap-submit").textContent = "🧢 Commander " + q + " casquette(s) — " + money(q * 5) + " dollars";
    }
    $("cap-qty").addEventListener("input", refreshCap); refreshCap();
    $("cap-submit").addEventListener("click", function () {
      var btn = this, name = $("cap-name").value.trim(), phone = $("cap-tel").value.trim();
      function showCap(html, bad) {
        var r = $("cap-result"); r.style.display = "block";
        r.style.background = bad ? "#fde8e9" : "#e9f7ee";
        r.style.border = "2px solid " + (bad ? "#d81f2a" : "#2e9e5b");
        r.innerHTML = html;
      }
      if (!name || !phone) { showCap("Remplis ton <strong>nom</strong> et ton <strong>téléphone</strong>.", true); return; }
      btn.disabled = true; var old = btn.textContent; btn.textContent = "Envoi de ta commande…";
      fetch("/api/caps", { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: name, phone: phone, quantity: capQty() }) })
        .then(function (r) { return r.json().catch(function () { return { ok: false }; })
          .then(function (d) { if (!r.ok || d.ok === false) throw new Error(d.message || "Service indisponible."); return d; }); })
        .then(function (d) {
          showCap("✅ <strong>Commande reçue, " + esc(d.name) + " !</strong><br>" +
            "Ton code de commande : <strong style='font-size:1.15rem'>" + esc(d.id) + "</strong><br>" +
            esc(d.quantity) + " casquette(s) ZalaVrai · Total : <strong>" + money(d.total) + " dollars</strong>.<br><br>" +
            "Paie par Mobile Money : <strong>Vodacom M-Pesa +243 816 722 901</strong> ou " +
            "<strong>Airtel Money +243 978 444 167</strong> — compte <strong>Jaspe Awongi, coordonnatrice Team ZalaVrai</strong>. " +
            "Envoie ensuite la preuve de paiement à la Team dans le groupe WhatsApp avec ton code de commande.<br><br>" +
            "Dès que la Team confirme ton paiement, ta casquette est réservée pour le jour J. 🎉");
        })
        .catch(function (e) {
          showCap("⚠️ " + esc(e.message) + "<br>Si le problème continue, écris à la Team dans le groupe WhatsApp.", true);
        })
        .then(function () { btn.disabled = false; btn.textContent = old; });
    });
  }

  /* --- Cadre photo : bouton commande personnalisée --- */
  var cadre = $("cadre"), canvas = $("frame");
  if (!cadre || !canvas) return;
  var wrap = document.createElement("div");
  wrap.className = "card"; wrap.style.marginTop = "28px";
  wrap.innerHTML =
    "<h3>👕 Je veux ce t-shirt personnalisé — 15 $, 7,50 $ dès la troisième</h3>" +
    "<p>Ta photo du cadre ci-dessus sera imprimée sur ton t-shirt de l'événement. " +
    "Vérifie bien que c'est <strong>ta photo de famille</strong> dans le cadre, publie-la sur TikTok, Facebook et ton statut WhatsApp, puis déclare ta tournée " +
    "pour tes points, puis commande ici : la photo part automatiquement à la Team, rien d'autre à envoyer.</p>" +
    '<label for="ct-name">Nom de la famille</label><input id="ct-name" type="text" style="' + INPUT + '">' +
    '<label for="ct-tel">Ton numéro de téléphone (WhatsApp)</label>' +
    '<input id="ct-tel" type="tel" autocomplete="tel" placeholder="+243 …" style="' + INPUT + '">' +
    '<label for="ct-size">Taille du t-shirt</label><select id="ct-size" style="' + INPUT + '">' +
    SIZES.map(function (s) { return '<option value="' + esc(s) + '">' + esc(s) + "</option>"; }).join("") + "</select>" +
    '<label for="ct-qty">Quantité (15 $ les deux premiers, 7,50 $ dès la troisième)</label>' +
    '<input id="ct-qty" type="number" min="1" max="20" value="1" style="' + INPUT + '">' +
    '<p id="ct-total" aria-live="polite" style="margin:-4px 0 14px;padding:12px 14px;border-radius:12px;' +
    'background:rgba(217,164,65,.14);font-weight:800;line-height:1.45"></p>' +
    '<label for="ct-ref">Code de la famille qui t\'a invité (si tu en as un)</label>' +
    '<input id="ct-ref" type="text" placeholder="ZV-…" style="' + INPUT + '">' +
    '<label style="display:flex;gap:10px;align-items:flex-start;line-height:1.45">' +
    '<input id="ct-consent" type="checkbox" style="width:auto;transform:scale(1.4);margin-top:4px">' +
    "<span>J'autorise la Team ZalaVrai à imprimer cette photo de ma famille sur mon t-shirt personnalisé. " +
    "Elle ne sera utilisée que pour cette impression.</span></label>" +
    '<button type="button" id="ct-submit" style="' + BTN + '"></button>' +
    '<div id="ct-result" style="' + RESULT + '" aria-live="polite"></div>';
  cadre.appendChild(wrap);
  if (refParam) $("ct-ref").value = refParam;
  function refreshCustomTotal() {
    var qty = Math.max(1, Math.min(20, parseInt($("ct-qty").value, 10) || 1));
    $("ct-total").innerHTML = "💰 Total à payer : <strong>" + money(customTotal(qty)) + " dollars</strong><br>" +
      "<span style='font-weight:600'>" + pricingText(qty) + "</span>";
    $("ct-submit").textContent = "👕 Commander mon t-shirt personnalisé — " + money(customTotal(qty)) + " dollars";
  }
  $("ct-qty").addEventListener("input", refreshCustomTotal);
  $("ct-qty").addEventListener("change", refreshCustomTotal);
  refreshCustomTotal();

  function showCt(html, isError) {
    var el = $("ct-result");
    el.style.display = "block"; el.innerHTML = html;
    el.style.borderColor = isError ? "#e4572e" : "#d9a441";
    el.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  function compressedFrame() {
    var widths = [900, 760, 620], qualities = [0.82, 0.72, 0.62];
    for (var i = 0; i < widths.length; i++) {
      var w = Math.min(widths[i], canvas.width), h = Math.round(canvas.height * w / canvas.width);
      var c = document.createElement("canvas"); c.width = w; c.height = h;
      c.getContext("2d").drawImage(canvas, 0, 0, w, h);
      var url = c.toDataURL("image/jpeg", qualities[i]);
      if (url.length < 1900000) return url; // < ~1,4 Mo binaire
    }
    return url;
  }
  $("ct-submit").addEventListener("click", function () {
    var btn = this;
    var payload = {
      familyName: $("ct-name").value.trim(),
      phone: $("ct-tel").value.trim(),
      size: $("ct-size").value,
      quantity: parseInt($("ct-qty").value, 10) || 0,
      ambassadorCode: $("ct-ref").value.trim() || undefined,
      consent: $("ct-consent").checked
    };
    if (!payload.familyName || !payload.phone || payload.quantity < 1) {
      showCt("Remplis le <strong>nom de la famille</strong>, le <strong>téléphone</strong> et la <strong>quantité</strong>.", true); return;
    }
    if (!payload.consent) {
      showCt("Coche l'<strong>autorisation d'impression</strong> de ta photo pour commander.", true); return;
    }
    btn.disabled = true; var old = btn.textContent; btn.textContent = "Envoi de ta photo à la Team…";
    payload.photoDataUrl = compressedFrame();
    fetch("/api/custom-tshirts", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify(payload) })
      .then(function (r) { return r.json().catch(function () { return { ok: false }; })
        .then(function (d) { if (!r.ok || d.ok === false) throw new Error(d.message || "Service indisponible."); return d; }); })
      .then(function (d) {
        showCt("✅ <strong>Commande reçue, famille " + esc(d.familyName) + " !</strong><br>" +
          "Ton code de commande : <strong style='font-size:1.15rem'>" + esc(d.id) + "</strong><br>" +
          esc(d.quantity) + " t-shirt(s) personnalisé(s) taille <strong>" + esc(d.size) + "</strong> · " +
          "Total : <strong>" + money(d.total) + " dollars</strong> (" + pricingText(d.quantity) + ").<br><br>" +
          "Paie par Mobile Money : <strong>Vodacom M-Pesa +243 816 722 901</strong> ou " +
          "<strong>Airtel Money +243 978 444 167</strong> — compte <strong>Jaspe Awongi, coordonnatrice Team ZalaVrai</strong>. " +
          "Envoie ensuite la preuve de paiement à la Team dans le groupe WhatsApp avec ton code de commande.<br><br>" +
          "Dès que la Team confirme ton paiement, ta commande est activée et ta photo part à l'impression. 🎉");
      })
      .catch(function (e) {
        showCt("⚠️ " + esc(e.message) + "<br>Si le problème continue, écris à la Team dans le groupe WhatsApp.", true);
      })
      .then(function () { btn.disabled = false; btn.textContent = old; });
  });

  /* ---------- Harmonisation du contenu validée point par point le
     2026-12-14 (points 1 à 8 + retrait du numéro retiré) ----------
     L'export index.html n'est jamais modifié : toutes les corrections de
     ses textes statiques passent par cette chirurgie DOM ciblée. On MASQUE
     (display:none) plutôt qu'on ne supprime : le script interne de l'index
     se lie à certains éléments sans garde (ex. le simulateur). */
  (function harmonizeValidatedContent() {
    function q(sel, root) { return (root || document).querySelector(sel); }
    function qa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
    function hide(el) { if (el) el.style.display = "none"; }
    function setText(el, value) { if (el) el.textContent = value; }
    function setHTML(el, value) { if (el) el.innerHTML = value; }
    function byText(sel, needle, root) {
      return qa(sel, root).filter(function (el) { return el.textContent.indexOf(needle) >= 0; })[0] || null;
    }
    function replaceText(root, pairs) {
      if (!root) return;
      var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      var nodes = [];
      while (walker.nextNode()) {
        var n = walker.currentNode;
        if (n.parentElement && !/^(SCRIPT|STYLE)$/.test(n.parentElement.tagName)) nodes.push(n);
      }
      nodes.forEach(function (n) {
        var v = n.nodeValue;
        pairs.forEach(function (p) { v = v.split(p[0]).join(p[1]); });
        if (v !== n.nodeValue) n.nodeValue = v;
      });
    }
    var POINT2 = "La personne qui entre par ton lien reçoit son propre lien et gagne ses points par ses propres publications. Toi, tu gagnes +30 points pour chaque billet payé par ton lien — rien d'autre. Les +30 tombent dès que le paiement est confirmé par la Team.";
    var TARIFS_COURT = "10 dollars par personne, t-shirt normal inclus ; dès la troisième personne de la même famille : 5 dollars. Options : t-shirt personnalisé 15 dollars (7,50 dollars dès la troisième), casquette 5 dollars.";

    /* Lien personnel = /lien?ref= : le script interne produit désormais
       directement le bon lien (page personnelle, QR codes compris). On
       garde une correction des VALEURS produites (légende du cadre,
       champs lien) après chaque régénération, au cas où une ancienne
       forme réapparaîtrait. */
    function toPersonalLinks(v) {
      return String(v || "")
        .replace(/(https?:\/\/[^\s?#]+)\/\?ref=([A-Za-z0-9\-]+)#inscription/g, "$1/lien?ref=$2")
        .replace(/(https?:\/\/[^\s?#]+)\/\?ref=([A-Za-z0-9\-]+)#cadre/g, "$1/photo?ref=$2");
    }
    function fixLinkFields() {
      ["amb-link", "frame-link"].forEach(function (id) {
        var el = $(id);
        if (el && el.value) { var nv = toPersonalLinks(el.value); if (nv !== el.value) el.value = nv; }
      });
    }
    function fixCaption() {
      var c = $("caption"); if (!c) return;
      var v = c.value;
      v = v.replace("Inscris ta famille ici, tu arrives directement sur l'inscription avec mon code déjà rempli :",
        "Voici ma page personnelle — fais ta photo, achète ton billet, suis ton challenge :");
      v = v.replace("Scanne aussi le QR code sur ma photo : il t'amène directement à l'inscription.",
        "Scanne aussi le QR code sur ma photo : il t'amène sur ma page personnelle.");
      v = toPersonalLinks(v);
      if (v !== c.value) c.value = v;
    }
    function fixGenerated() { fixCaption(); fixLinkFields(); }
    fixGenerated();
    document.addEventListener("click", function () { setTimeout(fixGenerated, 0); }, true);
    document.addEventListener("input", function () { setTimeout(fixGenerated, 0); }, true);
    /* Toasts du script interne : mêmes corrections, au fil de l'eau. */
    var toastEl = document.getElementById("toast");
    if (toastEl && window.MutationObserver) {
      var fixingToast = false;
      new MutationObserver(function () {
        if (fixingToast) return;
        var v = toastEl.textContent;
        var nv = v.replace("Publie-la sur ta page et sur la page ZalaVrai : 5 points.",
            "Publie-la sur TikTok, Facebook et ton statut WhatsApp, puis déclare ta tournée.")
          .replace("il ouvre directement l'inscription, avec ton code déjà rempli", "il ouvre ta page personnelle");
        if (nv !== v) { fixingToast = true; toastEl.textContent = nv; fixingToast = false; }
      }).observe(toastEl, { childList: true, characterData: true, subtree: true });
    }

    /* CONTACTS — retirer le numéro retiré de tous les blocs contacts
       (déjà absent de la source ; filet de sécurité). */
    qa('a[href="tel:+243895097513"]').forEach(function (a) {
      var parent = a.parentNode, prev = a.previousSibling, next = a.nextSibling;
      a.remove();
      if (prev && prev.nodeType === 3)
        prev.nodeValue = prev.nodeValue.replace(/Téléphones\s*:?\s*$/, "Téléphone : ");
      if (next && next.nodeType === 3)
        next.nodeValue = next.nodeValue.replace(/^\s*et\s+/, "");
      if (parent) parent.normalize();
    });

    /* « 3<sup>e</sup> » -> « troisième » partout dans les textes statiques. */
    qa("sup").forEach(function (sup) {
      if (sup.textContent.trim() !== "e") return;
      var prev = sup.previousSibling;
      if (!prev || prev.nodeType !== 3) return;
      if (/dès le 3\s*$/.test(prev.nodeValue)) prev.nodeValue = prev.nodeValue.replace(/dès le 3\s*$/, "dès la troisième");
      else if (/3\s*$/.test(prev.nodeValue)) prev.nodeValue = prev.nodeValue.replace(/3\s*$/, "troisième");
      else return;
      sup.remove();
    });

    /* Harmonisations globales simples (Point 8). */
    replaceText(document.body, [
      ["Zala Vrai", "ZalaVrai"],
      ["challenge des vues", "challenge aux points"]
    ]);

    /* Accueil : porte événement sans marche ni prix à gagner. */
    var doorEv = q("#deux-univers .door.ev");
    if (doorEv) {
      setText(q(".door-body > p", doorEv),
        "La Matinée sans téléphone au Jardin botanique de Kinshasa : jeux sans écran, pique-nique et le challenge en ligne.");
      var doorLi = qa(".door-body li", doorEv)[2];
      setText(doorLi, "Les gains du challenge et l'inscription de ta famille");
    }
    /* Bandeau mouvement : une seule définition (celle de la présentation). */
    setText(q("#mouvement p.lead"),
      "« Papa, Maman, regardez-moi ! » n'est qu'une action de ZalaVrai : derrière, il y a une conviction, 10 valeurs, une mission, une vision, 6 canaux d'action, des activités phares et un serment. Voici ZalaVrai expliqué en profondeur.");
    /* Bios Team dédupliquées : le nom et le rôle sont déjà dans l'en-tête. */
    var leaders = qa(".leader");
    if (leaders[0]) setText(q(".leader-body p", leaders[0]),
      "C'est elle qui coordonne la plateforme et porte la voix du mouvement sur le terrain : dans les interviews, devant la bâche ZalaVrai, au contact des jeunes et des familles de Kinshasa.");
    if (leaders[1]) setText(q(".leader-body p", leaders[1]),
      "C'est lui qui mobilise les jeunes et les familles, fait connaître les actions du mouvement et rassemble la Team sur le terrain, commune par commune, quartier par quartier.");
    /* Vidéos : une seule intro en tête de section, la note garde les archives. */
    setText(q(".vid-note"),
      "Ces vidéos racontent nos actions déjà menées, notamment autour de la soirée du 31 mai 2026.");

    /* Projet phare : tarifs courts et programme sans marche. */
    setText(q(".flagship .offer-line.main"),
      "Inscription : 10 dollars par personne — t-shirt normal inclus · 5 dollars dès la troisième personne de la même famille");
    setText(qa(".flagship .offer-line.alt")[0],
      "En option : t-shirt personnalisé avec ta photo de famille 15 dollars (7,50 dollars dès la troisième) · Casquette ZalaVrai 5 dollars");
    setText(q(".flagship .offer-line.dup-mobile"),
      "🕗 Rassemblement 8h00 au Jardin botanique · Jeux dès 9h30 · Finale 12h15 · Clôture 13h00");
    var statCouleurs = qa(".stats .stat")[1];
    if (statCouleurs) statCouleurs.innerHTML = "<b>27</b><span>février 2027, le jour J</span>";

    /* PARTICIPER — chemin unique, fiche, cartes. */
    var chemin = qa("#chemin-unique li");
    if (chemin[1]) chemin[1].innerHTML = '<a href="#cadre">2 · Ma photo gratuite</a> — je publie, puis je déclare ma tournée';
    if (chemin[2]) chemin[2].innerHTML = '<a href="#points">3 · Mon lien</a> — je partage : +30 points pour chaque billet payé par mon lien';
    hide(q("#participer > p.sub")); /* paragraphe redondant sous le bandeau 4 étapes */
    setText(q('label[for="fiche-ref"]'), "Code d'ambassadeur de la famille qui m'a invité");
    var stepPub = q('.fiche-steps li[data-step="publication"] span span');
    setText(stepPub, "Publie sur TikTok, Facebook et ton statut WhatsApp, puis déclare ta tournée.");
    var stepLien = q('.fiche-steps li[data-step="lien"] span span');
    setText(stepLien, "Ils ouvrent ta page personnelle : +30 points pour chaque billet payé par ton lien — rien d'autre.");
    var stepEnvoi = q('.fiche-steps li[data-step="envoi"] span span');
    setText(stepEnvoi, "Une seule fiche envoyée à la Team sur WhatsApp ; elle confirme le paiement et les points en reprenant ton code d'ambassadeur.");
    setText(q("#participer .hub-card.featured p"), "Photo → Publier → Déclare ta tournée.");
    var hubLien = qa("#participer .hub-card")[1];
    if (hubLien) setText(q("p", hubLien), POINT2);

    /* ÉVÉNEMENT — programme validé, sans marche, sans couleurs, jeux sans prix (cadeaux surprises pour les 10 premiers du challenge). */
    var jeuCard = qa("#evenement .grid3 article")[0];
    if (jeuCard) setText(q("p", jeuCard),
      "Les familles tournent par stations de jeux : jeux d'adresse, jeux d'équipe, défis parents-enfants et jeux traditionnels. Toutes les familles jouent, sans élimination et sans prix : on joue pour le plaisir d'être ensemble.");
    setText(q("#programme .schedule-head p"),
      "On se rassemble à 8h00, directement au Jardin botanique de Kinshasa, et la matinée avance ensuite pas à pas, sans courir.");
    var tl = qa("#programme .timeline > li");
    if (tl[0]) {
      setText(q("h4", tl[0]), "Rassemblement au Jardin botanique de Kinshasa");
      setText(q("p", tl[0]), "Accueil des familles directement au Jardin botanique : vérification des inscriptions et remise des t-shirts. Arrivez à l'heure, en famille.");
    }
    hide(tl[1]); /* 8h30 marche de santé : supprimée */
    hide(tl[2]); /* 9h15 arrivée : supprimée, le rassemblement est au Jardin */
    if (tl[3]) setText(q("p", tl[3]),
      "Rotation des stations : jeux d'adresse, jeux d'équipe, défis parents-enfants et jeux traditionnels. Parents et enfants jouent ensemble, jamais l'un contre l'autre. Les jeux sont sans prix : on joue en famille, pour le plaisir.");
    if (tl[6]) {
      setText(q("h4", tl[6]), "Finale du challenge : les 10 premiers");
      setText(q("p", tl[6]), "Le grand suspense : la finale du challenge en ligne, avec la proclamation des 10 premiers sur place et leurs cadeaux surprises. Les gains sont ceux des objectifs du challenge, gagnés avant le jour J.");
    }
    setText(q("#programme .schedule-note"),
      "Rassemblement à 8h00 directement au Jardin botanique de Kinshasa. Jeux en famille à 9h30, pique-nique à 11h00, lettre de l'enfant et photo de famille à 11h45, finale du challenge à 12h15, photo géante et clôture à 13h00.");

    /* CADRE — publie, puis déclare ta tournée (Point 5). */
    var photoSteps = q("#cadre .photo-steps");
    if (photoSteps) {
      photoSteps.setAttribute("aria-label", "Photo en quatre gestes : photo, publier, coller le lien, déclarer ta tournée");
      var spans = qa("span", photoSteps);
      if (spans[3]) spans[3].innerHTML = "<b>4</b> · Déclare ta tournée";
    }
    setHTML($("publish-hint"),
      "Ta photo et la légende partent ensemble. Publie, puis <strong>déclare ta tournée</strong> : publie sur TikTok, Facebook et ton statut WhatsApp, puis reviens ici déclarer ta tournée (juste en dessous) : tes liens sont ta preuve.");
    setText(q("#declarer-publication h3"), "Après publication : déclare ta tournée");
    setText(q("#declarer-publication .declare-intro"),
      "C'est comme ça que la Team voit ta publication, relève tes j'aime et valide les points de ta tournée.");
    var retour = qa("#declarer-publication .return-steps li");
    if (retour[0]) retour[0].innerHTML = '<span class="n">1</span><span>Publie ta photo ou ta vidéo sur TikTok, Facebook et ton statut WhatsApp.</span>';
    if (retour[1]) retour[1].innerHTML = '<span class="n">2</span><span>Sur ta publication, appuie sur ⋯ puis « Copier le lien ».</span>';
    if (retour[2]) retour[2].innerHTML = '<span class="n">3</span><span>Reviens sur cette page et colle le lien dans la case ci-dessous.</span>';
    if (retour[3]) retour[3].innerHTML = '<span class="n">4</span><span>Appuie sur Déclarer, puis envoie ta fiche à la Team sur WhatsApp : elle vérifie et valide.</span>';
    setText($("declare-pub"), "4 · Déclarer ma tournée");
    var frameHint = byText("#cadre details.photo-more .hint", "Qui scanne ton QR code");
    setText(frameHint, POINT2);
    var frameLinkInput = $("frame-link");
    if (frameLinkInput) frameLinkInput.setAttribute("aria-label", "Mon lien personnalisé — ma page personnelle");
    var doubleHint = byText("#cadre details.photo-more .hint", "Double partage");
    setText(doubleHint, "Tournée : vidéo 5 points par plateforme, photo 3 points par plateforme, +5 si tu fais les trois le même jour — une tournée par jour.");

    /* POINTS — Point 1 : tout l'ancien système disparaît. */
    setText(q("#points > p.sub"),
      "Publie ta photo ou ta vidéo dans le cadre officiel sur TikTok, Facebook et ton statut WhatsApp : vidéo 5 points par plateforme, photo 3 points, +5 si tu fais les trois le même jour — une tournée par jour. Un billet payé par ton lien = +30 points. Choisis un objectif, atteins-le, reçois ton gain, puis repars pour un nouvel objectif. Ton historique ne se perd jamais.");
    hide(q("#points .points-hero"));
    hide(q("#points p.no-screen"));
    hide(q("#points .levels"));
    hide(q("#points .sim"));
    hide($("points-status")); /* statut régénéré par le script interne à l'ancien barème */
    var pointsCards = qa("#points .grid2 > article");
    hide(pointsCards[1]); /* article « prix à gagner » + bonus 5/10 familles */
    if (pointsCards[0]) {
      setText(q("p", pointsCards[0]),
        "Écris le nom de ta famille : ton code d'ambassadeur est généré aussitôt. Partage-le avec le message prêt à envoyer.");
      setText(q('label[for="amb-link"]', pointsCards[0]), "Ton lien personnalisé — il ouvre ta page personnelle");
      var ambLinkInput = $("amb-link");
      if (ambLinkInput) ambLinkInput.setAttribute("aria-label", "Ton lien personnalisé qui ouvre ta page personnelle");
      var notes = qa(".share-note", pointsCards[0]);
      if (notes[0]) setText(notes[0],
        "Teste-le ici même : le bouton « Tester mon lien » te montre exactement ce que voit la personne qui reçoit ton lien — elle arrive sur ta page personnelle. De là, elle peut créer sa photo gratuite, acheter son billet ou suivre son challenge. Envoie ensuite ton lien dans tes groupes WhatsApp et sur tes réseaux.");
      var qrText = byText("#points .card p", "Ton QR code personnel");
      setText(qrText, "Ton QR code personnel. Il contient ton lien personnalisé avec ton code d'ambassadeur : les gens le scannent et arrivent sur ta page personnelle. Un billet payé par ton lien = +30 points. Imprime-le pour les affiches et les églises, ou envoie-le en image dans tes groupes.");
      setText(q(".hint", pointsCards[0]), POINT2);
    }

    /* OFFRE — tarifs complets une seule fois, courts ailleurs ; plus de
       podium ni de prix le jour J (Point 4). */
    setText(q("#tshirt .kicker"), "L'offre, en clair — inscription, t-shirts et casquette");
    var priceBannerP = q("#tshirt .price-banner p");
    setText(priceBannerP,
      "Chaque personne inscrite à 10 dollars reçoit le t-shirt normal de la Matinée sans téléphone — le cadre officiel avec, au centre, le sujet du jour « Matinée sans téléphone — Déconnectés pour mieux se retrouver ». Les deux premières personnes paient 10 dollars chacune, puis chaque personne supplémentaire paie 5 dollars, t-shirt normal toujours inclus pour chacun. Famille de 3 : 25 dollars. Famille de 4 : 30 dollars. Famille de 5 : 35 dollars.");
    var aRetenir = byText("#tshirt p.hint", "À retenir");
    setText(aRetenir, "À retenir : " + TARIFS_COURT);
    hide(q("#tshirt h3.block-title"));
    hide(q("#tshirt p.no-screen"));
    hide(q("#tshirt .gain-types"));
    hide(byText("#tshirt p.hint", "Une même famille peut gagner dans les deux"));
    var finaleBanner = q("#tshirt .finale-banner");
    if (finaleBanner) replaceText(finaleBanner, [["vues", "points"]]);
    hide(q("#tshirt .pass-ticket")); /* ancien bonus ambassadeur 5/10 familles */
    qa("#tshirt .podium").forEach(hide);
    qa("#tshirt .prize-tag").forEach(hide);
    hide(q("#tshirt > .grid2")); /* cartes d'idées de prix */
    hide(byText("#tshirt p.hint", "petits prix récompenseront"));
    hide(byText("#tshirt p.hint", "En résumé")); /* bloc « En résumé » supprimé */
    var commandeHint = byText("#commande-tshirt p.hint", "Choisis bien ton article");
    setText(commandeHint,
      "Choisis bien ton article : " + TARIFS_COURT + " Indique le type, la taille et la quantité : le prix se calcule tout seul et tout est rattaché à ta fiche famille unique (même nom, même numéro, même code d'ambassadeur). Tu peux aussi choisir ces options directement dans l'inscription, avec le total général.");
    qa("#ts-type option").forEach(function (opt) {
      if (opt.textContent.indexOf("personnalisé") >= 0)
        opt.textContent = "T-shirt personnalisé avec ma photo de famille — 15 $ (7,50 $ dès la troisième)";
    });

    /* INSCRIPTION — un seul bloc de paiement court sous le formulaire. */
    setText(q('label[for="in-ref"]'), "Code d'ambassadeur de la famille qui t'a invité (si tu en as un)");
    var payBlock = qa("#inscription .price-calc")[0];
    setHTML(payBlock,
      "<strong>Paiement Mobile Money</strong><br>Vodacom M-Pesa : <b>+243 816 722 901</b><br>Airtel Money : <b>+243 978 444 167</b><br>Compte : <b>Jaspe Awongi, coordonnatrice Team ZalaVrai</b>.<br>Paie le total général affiché ci-dessous, puis envoie ta fiche à la Team avec la preuve de paiement : la Team confirme en reprenant ton code d'ambassadeur, et l'ambassadeur qui t'a invité reçoit ses 30 points dès confirmation.");
    setText(q("#inscription .share-note"),
      "Le bouton ouvre WhatsApp avec toute ta fiche déjà écrite en un seul message, adressée à Jaspe Awongi, coordonnatrice de la Team ZalaVrai : tu n'as plus qu'à appuyer sur Envoyer et joindre ta preuve de paiement.");

    /* RÉSEAUX — le lien personnel expliqué juste. */
    var netCard0 = qa("#reseaux .net-card")[0];
    if (netCard0) setText(q("p", netCard0),
      "Rejoins le groupe WhatsApp de l'événement : les preuves du challenge, la vie du groupe et les annonces de la Team.");
    setText(q("#reseaux .share-note"),
      "Tu es ambassadeur ? Partage plutôt ton lien personnalisé : un billet payé par ton lien = +30 points.");

    /* FAQ — programme, nouveau système, cadeaux surprises pour les 10 premiers, jeux sans prix. */
    var faq = qa("#faq details");
    function faqP(i, value) { if (faq[i]) setText(q("p", faq[i]), value); }
    faqP(0, "Le samedi 27 février 2027, au Jardin botanique de Kinshasa. Rassemblement des familles à 8h00, directement au Jardin botanique. Ensuite : jeux en famille à 9h30, pique-nique à 11h00, lettre de l'enfant et photo de famille à 11h45, finale du challenge et proclamation des 10 premiers à 12h15, photo géante et clôture à 13h00.");
    hide(faq[1]); /* question « marche de santé » : supprimée */
    faqP(4, "Une seule fiche par famille : nom, WhatsApp, commune. Ton code d'ambassadeur et ton lien sont créés automatiquement. Ensuite : ta photo, tes publications, ton inscription — tout passe par cette même fiche.");
    faqP(5, "Non, c'est gratuit. Tu n'as pas besoin d'acheter ton inscription d'abord : ouvre le cadre photo, mets ta photo dans l'affiche, télécharge-la et publie-la sur TikTok, Facebook et ton statut WhatsApp, puis déclare ta tournée pour tes points.");
    faqP(6, "Publie ta tournée du jour (photo ou vidéo sur TikTok, Facebook et WhatsApp), envoie le lien de ta publication dans le groupe WhatsApp : la Team valide et tes points tombent. Un billet payé par ton lien = +30 points.");
    faqP(7, "L'inscription coûte 10 dollars par personne, et le t-shirt normal est inclus pour chaque personne inscrite. Dès la troisième personne de la même famille, chaque personne supplémentaire ne paie que 5 dollars : famille de 3 = 25 dollars, famille de 4 = 30 dollars, famille de 5 = 35 dollars, t-shirt normal inclus pour chacun.");
    if (faq[9]) {
      setText(q("summary", faq[9]), "Quels sont les gains du challenge ?");
      faqP(9, "Les gains sont ceux des objectifs du challenge en ligne : forfaits (1 Go, 3 Go, 5 Go, 20 Go), billet offert, casquette, t-shirt, t-shirt personnalisé et le complet — tu choisis ton objectif et tu avances par tes tournées et les billets payés par ton lien. La finale et la proclamation des 10 premiers auront lieu le jour J, le 27 février 2027 : les 10 premiers du classement recevront des cadeaux surprises. Le jour J lui-même, les jeux sont sans prix : on joue en famille, pour le plaisir.");
    }
    faqP(10, "Le jour J seulement ! Le challenge se joue en ligne dès maintenant (tournées, points), mais la finale et la proclamation des 10 premiers auront lieu pendant la Matinée sans téléphone, le samedi 27 février 2027 au Jardin botanique de Kinshasa. Participants au challenge, venez à l'événement pour découvrir votre classement : les 10 premiers recevront leurs cadeaux surprises.");
    hide(faq[11]); /* « casquette et t-shirt offerts » : ancien système */
    faqP(12, "Un simple clic ne donne aucun point. Les points de tournée exigent le lien de ta publication, envoyé dans le groupe WhatsApp, et la validation de la Team. Les 30 points tombent quand le paiement de l'inscription passe réellement par ton lien personnalisé et que la Team confirme le paiement. Un numéro de téléphone ne peut valider qu'une seule fois, et on ne peut pas s'inscrire soi-même par son propre lien.");

    /* Pied de page : programme sans marche. */
    var footLine = byText("p", "Marche de santé 8h30");
    setText(footLine, "« Papa, Maman, regardez-moi ! » — Matinée sans téléphone, samedi 27 février 2027, Jardin botanique de Kinshasa. Rassemblement des familles à 8h00 · Jeux 9h30 · Pique-nique 11h00 · Finale 12h15 · Clôture 13h00.");
  })();
})();
