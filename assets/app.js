(function () {
  "use strict";
  var page = document.body.dataset.page; // directing | mapping
  var waUrl = "https://wa.me/mfagal";
  var siteData = null;
  var esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  var safeUrl = function (u) {
    u = String(u || "").trim();
    return /^(https?:\/\/|assets\/|data\/|#|\/)/.test(u) ? u : "";
  };

  /* نص بديل وصفي للصور: تعليق الصورة + اسم العرض + سياق الصفحة */
  function imgAlt(caption, title) {
    var base = String(caption || "").trim();
    var ctx = page === "mapping" ? "فيديو مابينج مصطفى فجل" : "من إخراج مصطفى فجل";
    var parts = [];
    if (base) parts.push(base);
    if (title && base.indexOf(title) < 0) parts.push("عرض «" + title + "»");
    parts.push(ctx);
    return parts.join(" — ");
  }

  /* ---------- معرض الصور ---------- */
  var lb = document.getElementById("lightbox");
  var lbImg = lb.querySelector("img"), lbCap = lb.querySelector("figcaption"),
      lbCount = lb.querySelector(".lb-count");
  var gallery = [], gi = 0;
  function showLb() {
    var it = gallery[gi];
    lbImg.src = it.src; lbImg.alt = imgAlt(it.caption, it.title);
    lbCap.textContent = it.caption || "";
    lbCount.textContent = (gi + 1) + " / " + gallery.length;
  }
  function openGallery(images, start) {
    gallery = images; gi = start || 0; lb.hidden = false; showLb();
  }
  lb.querySelector(".lb-close").onclick = function () { lb.hidden = true; };
  lb.querySelector(".lb-next").onclick = function () { gi = (gi + 1) % gallery.length; showLb(); };
  lb.querySelector(".lb-prev").onclick = function () { gi = (gi - 1 + gallery.length) % gallery.length; showLb(); };
  lb.addEventListener("click", function (e) { if (e.target === lb) lb.hidden = true; });
  document.addEventListener("keydown", function (e) {
    if (lb.hidden) return;
    if (e.key === "Escape") lb.hidden = true;
    if (e.key === "ArrowLeft") lb.querySelector(".lb-next").click();
    if (e.key === "ArrowRight") lb.querySelector(".lb-prev").click();
  });
  var touchX = null;
  lb.addEventListener("touchstart", function (e) { touchX = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener("touchend", function (e) {
    if (touchX == null) return;
    var dx = e.changedTouches[0].clientX - touchX;
    if (Math.abs(dx) > 40) (dx < 0 ? lb.querySelector(".lb-next") : lb.querySelector(".lb-prev")).click();
    touchX = null;
  }, { passive: true });

  /* ---------- فيديوهات: شريط مصغّرات + مشغّل كبير ---------- */
  function posterFor(url) {
    var name = url.indexOf("al-saa-overture") > -1 ? "al-saa-overture-color"
      : url.split("/").pop().replace(/\.(mp4|webm|mov).*$/i, "");
    return "assets/images/poster-" + name + ".jpg";
  }
  function videoInfo(v) {
    var raw = String((typeof v === "string" ? v : v && v.url) || "");
    var url = safeUrl(raw);
    if (!url) return null;
    var title = (v && typeof v === "object" && v.title) || "فيديو";
    var yt = raw.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{6,})/);
    var vm = raw.match(/vimeo\.com\/(\d+)/);
    var isFile = /\.(mp4|webm|mov)($|\?)/i.test(raw);
    return {
      url: url, title: title,
      kind: yt ? "youtube" : vm ? "vimeo" : isFile ? "file" : "link",
      id: yt ? yt[1] : vm ? vm[1] : "",
      poster: yt ? "https://i.ytimg.com/vi/" + yt[1] + "/hqdefault.jpg"
        : isFile ? posterFor(raw) : ""
    };
  }
  function thumbHtml(info, i, active) {
    return '<button type="button" class="vthumb' + (active ? " on" : "") + '" data-vidx="' + i + '" ' +
      'aria-label="تشغيل: ' + esc(info.title) + '">' +
      (info.poster ? '<img src="' + esc(safeUrl(info.poster)) + '" alt="" loading="lazy" draggable="false">'
                   : '<span class="vthumb-blank" aria-hidden="true">🎬</span>') +
      '<span class="vthumb-play" aria-hidden="true">▶</span>' +
      '<span class="vthumb-title">' + esc(info.title) + "</span></button>";
  }
  function videoStripHtml(list) {
    if (!list.length) return "";
    return '<div class="videos"><p class="videos-label">🎬 فيديوهات العرض' +
      (list.length > 1 ? ' <small>— مرّر يمين وشمال واختار</small>' : "") + "</p>" +
      '<div class="vstrip" role="group" aria-label="فيديوهات العرض">' +
      list.map(function (info, i) { return thumbHtml(info, i, false); }).join("") +
      "</div></div>";
  }
  /* سحب الشريط بالماوس (اللمس بيمرّر طبيعي) ومنع فتح الفيديو بعد سحبة */
  function setupStripDrag(strip) {
    var down = false, startX = 0, startScroll = 0, moved = 0;
    strip.addEventListener("pointerdown", function (e) {
      if (e.pointerType !== "mouse") return;
      down = true; moved = 0; startX = e.clientX; startScroll = strip.scrollLeft;
    });
    strip.addEventListener("pointermove", function (e) {
      if (!down) return;
      var dx = e.clientX - startX;
      moved = Math.max(moved, Math.abs(dx));
      if (moved > 4) strip.scrollLeft = startScroll - dx;
    });
    ["pointerup", "pointercancel", "pointerleave"].forEach(function (ev) {
      strip.addEventListener(ev, function () {
        if (down && moved > 8) strip.dataset.draggedAt = String(Date.now());
        down = false;
      });
    });
  }

  var vModal = null, vList = [], vIdx = 0, vTitle = "", vBlobUrl = null;
  function buildVideoModal() {
    if (vModal) return vModal;
    vModal = document.createElement("div");
    vModal.className = "video-modal"; vModal.hidden = true;
    vModal.setAttribute("role", "dialog"); vModal.setAttribute("aria-modal", "true");
    vModal.innerHTML =
      '<div class="vm-box">' +
      '<div class="vm-head"><p class="vm-title"></p>' +
      '<button type="button" class="vm-close" aria-label="إغلاق الفيديو">✕</button></div>' +
      '<div class="vm-stage"></div>' +
      '<div class="vm-nav">' +
      '<button type="button" class="vm-prev" aria-label="الفيديو السابق">‹</button>' +
      '<div class="vstrip vm-strip" role="group" aria-label="كل فيديوهات العرض"></div>' +
      '<button type="button" class="vm-next" aria-label="الفيديو التالي">›</button></div>' +
      '<p class="vm-count" aria-live="polite"></p></div>';
    document.body.appendChild(vModal);
    vModal.querySelector(".vm-close").onclick = closeVideoModal;
    vModal.addEventListener("click", function (e) { if (e.target === vModal) closeVideoModal(); });
    vModal.querySelector(".vm-prev").onclick = function () { playVideoAt(vIdx - 1); };
    vModal.querySelector(".vm-next").onclick = function () { playVideoAt(vIdx + 1); };
    setupStripDrag(vModal.querySelector(".vm-strip"));
    document.addEventListener("keydown", function (e) {
      if (!vModal || vModal.hidden) return;
      if (e.key === "Escape") closeVideoModal();
      if (e.key === "ArrowLeft") playVideoAt(vIdx + 1);
      if (e.key === "ArrowRight") playVideoAt(vIdx - 1);
    });
    return vModal;
  }
  function stopStage() {
    var stage = vModal.querySelector(".vm-stage");
    var v = stage.querySelector("video");
    if (v) { v.pause(); v.removeAttribute("src"); v.load(); }
    stage.innerHTML = "";
    if (vBlobUrl) { URL.revokeObjectURL(vBlobUrl); vBlobUrl = null; }
  }
  function closeVideoModal() {
    if (!vModal) return;
    stopStage();
    vModal.hidden = true;
    document.body.style.overflow = "";
  }
  function playVideoAt(i) {
    if (!vList.length) return;
    vIdx = ((i % vList.length) + vList.length) % vList.length;
    var info = vList[vIdx];
    buildVideoModal();
    stopStage();
    vModal.querySelector(".vm-title").textContent = info.title;
    vModal.querySelector(".vm-count").textContent =
      vList.length > 1 ? (vIdx + 1) + " / " + vList.length : "";
    var strip = vModal.querySelector(".vm-strip");
    strip.innerHTML = vList.map(function (inf, j) { return thumbHtml(inf, j, j === vIdx); }).join("");
    strip.querySelectorAll(".vthumb").forEach(function (b) {
      b.onclick = function () {
        if (Date.now() - (+strip.dataset.draggedAt || 0) < 350) return;
        playVideoAt(+b.dataset.vidx);
      };
    });
    var on = strip.querySelector(".vthumb.on");
    if (on) on.scrollIntoView({ block: "nearest", inline: "center" });
    vModal.querySelector(".vm-prev").hidden = vList.length < 2;
    vModal.querySelector(".vm-next").hidden = vList.length < 2;
    var stage = vModal.querySelector(".vm-stage");
    if (info.kind === "youtube") {
      stage.innerHTML = '<iframe src="https://www.youtube-nocookie.com/embed/' + info.id +
        '?autoplay=1&rel=0" allowfullscreen title="' + esc(info.title) + '"></iframe>';
    } else if (info.kind === "vimeo") {
      stage.innerHTML = '<iframe src="https://player.vimeo.com/video/' + info.id +
        '?autoplay=1" allowfullscreen title="' + esc(info.title) + '"></iframe>';
    } else if (info.kind === "file") {
      stage.innerHTML = '<video controls autoplay playsinline preload="auto"' +
        (info.poster ? ' poster="' + esc(safeUrl(info.poster)) + '"' : "") + "></video>" +
        '<span class="video-loading">جاري تحميل الفيديو…</span>';
      var v = stage.querySelector("video"), load = stage.querySelector(".video-loading");
      var myIdx = vIdx;
      /* تحميل كـ blob عشان التقديم والتأخير يشتغلوا (السيرفر بيتجاهل Range) */
      fetch(info.url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.blob(); })
        .then(function (blob) {
          if (vModal.hidden || vIdx !== myIdx) return;
          vBlobUrl = URL.createObjectURL(blob);
          v.src = vBlobUrl;
          v.addEventListener("canplay", function () { load.hidden = true; }, { once: true });
          return v.play();
        })
        .catch(function () {
          if (vModal.hidden || vIdx !== myIdx) return;
          load.hidden = true; v.src = info.url; v.play();
        });
    } else {
      stage.innerHTML = '<a class="chip" href="' + esc(info.url) +
        '" target="_blank" rel="noopener">▶ شاهد الفيديو</a>';
    }
  }
  function openVideoModal(list, i, showTitle) {
    vList = list; vTitle = showTitle || "";
    buildVideoModal();
    vModal.hidden = false;
    document.body.style.overflow = "hidden";
    playVideoAt(i);
    vModal.querySelector(".vm-close").focus();
  }

  /* ---------- سلايد صور الكارت ---------- */
  var slideSeq = 0;
  var reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  function setupSlideshow(mediaEl, images, title) {
    if (images.length < 2) return { current: function () { return 0; } };
    var idx = 0, timer = null, paused = false, visible = false, loaded = {};
    var pausedUntil = 0, resumeTimer = null;
    var imgs = images.map(function (im, i) {
      var el = document.createElement("img");
      el.className = "slide-img" + (i === 0 ? " active" : "");
      el.alt = imgAlt(im.caption, title);
      el.loading = "lazy"; el.decoding = "async"; el.draggable = false;
      if (i === 0) { el.src = safeUrl(im.src); loaded[0] = true; }
      mediaEl.appendChild(el);
      return el;
    });
    var dots = document.createElement("div");
    dots.className = "slide-dots"; dots.setAttribute("aria-hidden", "true");
    images.forEach(function (_, i) {
      var d = document.createElement("i"); if (i === 0) d.className = "on"; dots.appendChild(d);
    });
    mediaEl.appendChild(dots);
    function preload(i) {
      i = (i + images.length) % images.length;
      if (!loaded[i]) { loaded[i] = true; imgs[i].src = safeUrl(images[i].src); }
    }
    function go(next) {
      preload(next);
      imgs[idx].classList.remove("active");
      dots.children[idx].classList.remove("on");
      idx = (next + images.length) % images.length;
      imgs[idx].classList.add("active");
      dots.children[idx].classList.add("on");
      preload(idx + 1);
    }
    function stop() { if (timer) { clearInterval(timer); timer = null; } }
    function start() {
      stop();
      if (reducedMotion.matches || paused || !visible || document.hidden) return;
      if (Date.now() < pausedUntil) return;
      timer = setInterval(function () { go(idx + 1); }, 3000);
    }
    /* تقليب بالصابع/الماوس يمين وشمال، والتقليب التلقائي يقف شوية بعده */
    function manualGo(dir) {
      go(idx + dir);
      pausedUntil = Date.now() + 6000;
      mediaEl.dataset.swipedAt = String(Date.now());
      stop();
      if (resumeTimer) clearTimeout(resumeTimer);
      resumeTimer = setTimeout(start, 6100);
    }
    var pDown = null;
    mediaEl.addEventListener("pointerdown", function (e) {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      pDown = { x: e.clientX, y: e.clientY, id: e.pointerId };
    });
    mediaEl.addEventListener("pointermove", function (e) {
      if (!pDown || e.pointerId !== pDown.id) return;
      var dx = e.clientX - pDown.x, dy = e.clientY - pDown.y;
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
        mediaEl.classList.add("dragging");
        imgs[idx].style.transform = "translateX(" + (dx * 0.35) + "px)";
      }
    });
    function pEnd(e) {
      if (!pDown || e.pointerId !== pDown.id) return;
      var dx = e.clientX - pDown.x;
      pDown = null;
      mediaEl.classList.remove("dragging");
      imgs[idx].style.transform = "";
      if (Math.abs(dx) > 42) manualGo(dx < 0 ? 1 : -1);
    }
    mediaEl.addEventListener("pointerup", pEnd);
    mediaEl.addEventListener("pointercancel", pEnd);
    // إزاحة بداية كل كارت حتى لا تتبدل كل الصور في نفس اللحظة
    var offset = (slideSeq++ % 5) * 600;
    var io = ("IntersectionObserver" in window) ? new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        visible = e.isIntersecting;
        if (visible) { preload(idx + 1); setTimeout(start, offset); }
        else stop();
      });
    }, { threshold: .25 }) : null;
    if (io) io.observe(mediaEl); else { visible = true; start(); }
    ["mouseenter", "touchstart", "focusin"].forEach(function (ev) {
      mediaEl.addEventListener(ev, function () { paused = true; stop(); }, { passive: true });
    });
    ["mouseleave", "touchend", "touchcancel", "focusout"].forEach(function (ev) {
      mediaEl.addEventListener(ev, function () { paused = false; start(); }, { passive: true });
    });
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) stop(); else start();
    });
    if (reducedMotion.addEventListener) reducedMotion.addEventListener("change", start);
    return { current: function () { return idx; } };
  }


  /* ---------- سلايد خلفية الهيدر ---------- */
  function setupHeroSlideshow(shows) {
    var box = document.getElementById("heroBg");
    if (!box) return;
    // توزيع الصور بالتناوب بين العروض حتى تظهر كل العروض، بحد أقصى 12 صورة
    // لو العرض فيه صور معلّمة hero (واضحة وكبيرة) نستخدمها هي بس في الهيدر،
    // عشان الصور الصغيرة ما تتكبرش على عرض الشاشة وتفقد ملامحها
    var anyMarked = shows.some(function (sh) {
      return (sh.images || []).some(function (i) { return i && i.hero && safeUrl(i.src); });
    });
    var pools = shows.map(function (sh) {
      var all = (sh.images || []).filter(function (i) { return i && safeUrl(i.src); });
      // لو فيه تعليم أصلًا، العرض اللي مالوش صورة معلّمة ما يدخلش الهيدر
      // (صوره أصغر من إنها تتكبر على الشاشة) لكنه ظاهر في الكروت عادي
      return anyMarked ? all.filter(function (i) { return i.hero; }) : all;
    });
    var slides = [], seen = {};
    for (var round = 0; slides.length < 12; round++) {
      var added = false;
      shows.forEach(function (sh, si) {
        var im = pools[si][round];
        if (im && slides.length < 12 && !seen[im.src]) {
          seen[im.src] = true; added = true;
          slides.push({ src: safeUrl(im.src), title: sh.title });
        }
      });
      if (!added) break;
    }
    if (!slides.length) return;
    var idx = 0, timer = null, paused = false, visible = false, loaded = {}, skipped = {};
    var imgs = slides.map(function (sl, i) {
      var el = document.createElement("img");
      el.alt = ""; el.decoding = "async";
      el.loading = i === 0 ? "eager" : "lazy";
      if (i === 0) el.classList.add("active");
      el.addEventListener("load", function () {
        // الصور الطولية (بوسترات غالبًا) لا تناسب خلفية عريضة
        if (el.naturalHeight > el.naturalWidth * 1.05 && slides.length > 1) {
          skipped[i] = true;
          if (i === idx) go(idx + 1);
        } else if (i === idx) {
          box.classList.add("ready");
        }
      });
      el.addEventListener("error", function () {
        skipped[i] = true;
        if (i === idx && slides.length > 1) go(idx + 1);
      });
      box.appendChild(el);
      return el;
    });
    var caption = document.createElement("div");
    caption.className = "hero-caption";
    box.appendChild(caption);
    var showNameEl = document.getElementById("heroShowName");
    function setCaption(t) {
      caption.textContent = t;
      if (showNameEl) showNameEl.textContent = t;
    }
    setCaption(slides[0].title);
    function preload(i) {
      i = ((i % slides.length) + slides.length) % slides.length;
      if (!loaded[i]) { loaded[i] = true; imgs[i].src = slides[i].src; }
      return i;
    }
    function nextUsable(from) {
      for (var n = 0; n < slides.length; n++) {
        var i = ((from + n) % slides.length + slides.length) % slides.length;
        if (!skipped[i]) return i;
      }
      return idx;
    }
    function go(next) {
      var target = nextUsable(next);
      preload(target);
      if (target === idx) { setCaption(slides[idx].title); return; }
      imgs[idx].classList.remove("active");
      idx = target;
      imgs[idx].classList.add("active");
      if (imgs[idx].complete && imgs[idx].naturalWidth) box.classList.add("ready");
      setCaption(slides[idx].title);
      preload(nextUsable(idx + 1));
    }
    function stop() { if (timer) { clearInterval(timer); timer = null; } }
    function start() {
      stop();
      if (slides.length < 2 || reducedMotion.matches || paused || !visible || document.hidden) return;
      timer = setInterval(function () { go(idx + 1); }, 4000);
    }
    preload(0);
    var hero = box.parentElement;
    var io = ("IntersectionObserver" in window) ? new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        visible = e.isIntersecting;
        if (visible) { preload(nextUsable(idx + 1)); start(); }
        else stop();
      });
    }, { threshold: .08 }) : null;
    if (io) io.observe(hero); else { visible = true; preload(1); start(); }
    ["mouseenter", "focusin"].forEach(function (ev) {
      hero.addEventListener(ev, function () { paused = true; stop(); }, { passive: true });
    });
    ["mouseleave", "focusout"].forEach(function (ev) {
      hero.addEventListener(ev, function () { paused = false; start(); }, { passive: true });
    });
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) stop(); else start();
    });
    if (reducedMotion.addEventListener) reducedMotion.addEventListener("change", start);
  }

  /* ---------- كارت عرض ---------- */
  function showCard(s, index) {
    var images = (s.images || []).filter(function (i) { return i && safeUrl(i.src); });
    var media = images.length === 1
      ? '<img src="' + esc(safeUrl(images[0].src)) + '" alt="' + esc(imgAlt(images[0].caption, s.title)) + '" loading="lazy">'
      : images.length ? ""
      : '<div class="placeholder">' + (page === "mapping" ? "◈" : "🎭") + "<small>" + esc(s.title) + "</small></div>";
    var meta = [];
    if (s.date || s.year) meta.push("<b>التاريخ:</b> " + esc(s.date || s.year));
    if (s.venue) meta.push("<b>المكان:</b> " + esc(s.venue));
    if (s.author) meta.push("<b>تأليف:</b> " + esc(s.author));
    if (s.director) meta.push("<b>إخراج:</b> " + esc(s.director));
    var awards = (s.awards || []).map(function (a) { return '<p class="award">🏆 ' + esc(a) + "</p>"; }).join("");
    var fields = (s.customFields || []).filter(function (f) { return f && f.label; });
    var fieldsHtml = fields.length
      ? '<table class="fields">' + fields.map(function (f) {
          return "<tr><td>" + esc(f.label) + "</td><td>" + esc(f.value) + "</td></tr>";
        }).join("") + "</table>" : "";
    var videoList = (s.videos || []).map(videoInfo).filter(Boolean);
    var videos = videoStripHtml(videoList);
    var sources = (s.sources || []).filter(function (x) { return x && safeUrl(x.url); })
      .map(function (x) { return '<a class="chip" href="' + esc(safeUrl(x.url)) + '" target="_blank" rel="noopener">' + esc(x.label || "مصدر") + "</a>"; }).join("");
    var galleryBtn = images.length
      ? '<button type="button" class="chip gallery-btn">صور أكتر (' + images.length + ")</button>" : "";
    var card = document.createElement("article");
    card.className = "card card--work";
    var num = ("0" + ((index || 0) + 1)).slice(-2);
    card.innerHTML =
      '<div class="card-media">' + media + '<span class="card-index" aria-hidden="true">' + num + "</span></div>" +
      '<div class="card-body"><h3>' + esc(s.title) + "</h3>" +
      (meta.length ? '<p class="meta">' + meta.join(" · ") + "</p>" : "") +
      (s.description ? '<p class="desc">' + esc(s.description) + "</p>" : "") +
      awards + fieldsHtml +
      (videos ? '<div class="videos">' + videos + "</div>" : "") +
      '<div class="card-links">' + galleryBtn + sources + "</div></div>";
    if (images.length) {
      var slide = setupSlideshow(card.querySelector(".card-media"), images, s.title);
      var open = function () {
        var mediaEl2 = card.querySelector(".card-media");
        if (Date.now() - (+mediaEl2.dataset.swipedAt || 0) < 400) return;
        openGallery(images.map(function (i) { return { src: safeUrl(i.src), caption: i.caption || s.title, title: s.title }; }), slide.current());
      };
      card.querySelector(".gallery-btn").onclick = open;
      card.querySelector(".card-media").style.cursor = "zoom-in";
      card.querySelector(".card-media").onclick = open;
    }
    if (videoList.length) {
      var strip = card.querySelector(".vstrip");
      setupStripDrag(strip);
      strip.querySelectorAll(".vthumb").forEach(function (b) {
        b.onclick = function () {
          if (Date.now() - (+strip.dataset.draggedAt || 0) < 350) return;
          openVideoModal(videoList, +b.dataset.vidx, s.title);
        };
      });
    }
    return card;
  }

  /* ---------- تحميل المحتوى ---------- */
  fetch("data/content.json", { cache: "no-cache" })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (data) {
      var site = data.site || {};
      document.getElementById("heroName").textContent = site.name || "مصطفى فجل";
      document.getElementById("heroBio").textContent = (page === "mapping" ? site.bioMapping : site.bio) || "";
      document.getElementById("comingSoon").textContent = (page === "mapping" ? site.comingSoonMapping : site.comingSoon) || "";
      document.getElementById("heroTagline").textContent = (page === "mapping" ? site.taglineMapping : site.tagline) || "";
      siteData = data;
      waUrl = safeUrl(site.whatsappUrl) || ("https://wa.me/" + (site.whatsappUsername || "mfagal"));
      var heroWa = document.getElementById("heroWhats");
      heroWa.href = waUrl;
      heroWa.textContent = "احجز عبر واتساب @" + (site.whatsappUsername || "mfagal");
      var contactWa = document.getElementById("contactWhats");
      if (contactWa) { contactWa.href = waUrl; contactWa.textContent = "@" + (site.whatsappUsername || "mfagal"); }
      var heroImg = document.getElementById("heroImage");
      if (heroImg && safeUrl(site.heroImage)) { heroImg.src = safeUrl(site.heroImage); heroImg.hidden = false; }

      var newsGrid = document.getElementById("newsGrid");
      if (newsGrid) {
        var news = (data.news || []).filter(function (n) { return n && n.visible !== false && n.title; });
        newsGrid.innerHTML = news.map(function (n) {
          return '<article class="card card--news"><div class="card-body">' +
            (n.date ? '<p class="meta">' + esc(n.date) + "</p>" : "") +
            "<h3>" + esc(n.title) + "</h3>" +
            (n.text ? '<p class="desc">' + esc(n.text) + "</p>" : "") +
            (safeUrl(n.url) ? '<div class="card-links"><a class="chip" href="' + esc(safeUrl(n.url)) + '" target="_blank" rel="noopener">' + esc(n.label || "رابط الخبر") + "</a></div>" : "") +
            "</div></article>";
        }).join("");
        var newsSection = document.getElementById("news");
        if (newsSection && !news.length) newsSection.hidden = true;
      }

      var shows = (page === "mapping" ? data.mappingShows : data.directingShows) || [];
      shows = shows.filter(function (s) { return s && s.visible !== false && s.title; });
      setupHeroSlideshow(shows);
      var grid = document.getElementById("showsGrid");
      grid.innerHTML = "";
      shows.forEach(function (s, i) { grid.appendChild(showCard(s, i)); });
      if (!shows.length) grid.innerHTML = '<p class="loading">لا توجد أعمال معروضة حاليًا.</p>';

      var awardCount = shows.reduce(function (n, s) { return n + (s.awards || []).length; }, 0);
      document.getElementById("counters").innerHTML =
        '<div class="counter"><b>' + shows.length + "</b><span>" + (page === "mapping" ? "عمل فيديو مابينج" : "عرض من إخراجي") + "</span></div>" +
        (awardCount ? '<div class="counter"><b>' + awardCount + "</b><span>جائزة وتكريم</span></div>" : "");

      var awardsGrid = document.getElementById("awardsGrid");
      if (awardsGrid) {
        var items = [];
        shows.forEach(function (s) { (s.awards || []).forEach(function (a) { items.push({ show: s.title, award: a }); }); });
        awardsGrid.innerHTML = items.map(function (i) {
          return '<article class="card card--award"><div class="card-body"><h3>🏆 ' + esc(i.show) + '</h3><p class="desc">' + esc(i.award) + "</p></div></article>";
        }).join("") || '<p class="loading">—</p>';
      }

      document.getElementById("quotesGrid").innerHTML = (data.quotes || []).map(function (q) {
        return '<article class="card card--quote"><div class="card-body"><p class="quote">“' + esc(q.text) + '”</p><footer>' + esc(q.source || "") + "</footer></div></article>";
      }).join("");
    })
    .catch(function () {
      document.getElementById("showsGrid").innerHTML =
        '<p class="loading">تعذّر تحميل المحتوى. لو بتفتح الملف من جهازك مباشرة، شغّل خادمًا محليًا بسيطًا (راجع README).</p>';
    });

  /* ---------- نموذج طلب الحجز على واتساب ---------- */
  var form = document.getElementById("briefForm");
  var status = document.getElementById("formStatus");
  function briefText() {
    var fd = new FormData(form), lines = [];
    lines.push(page === "mapping" ? "طلب مشروع فيديو مابينج من موقع مصطفى فجل" : "طلب حجز من موقع مصطفى فجل");
    var labels = { name: "الاسم", org: page === "mapping" ? "العرض/المشروع" : "الجهة/المسرح", type: "نوع الطلب", venue: "المكان", when: "الموعد", details: "تفاصيل الطلب" };
    Object.keys(labels).forEach(function (k) {
      var v = (fd.get(k) || "").toString().trim();
      if (v) lines.push(labels[k] + ": " + v);
    });
    return lines.join("\n");
  }
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    window.open(waUrl + "?text=" + encodeURIComponent(briefText()), "_blank");
    status.textContent = "اتفتح واتساب والطلب جاهز، دوس إرسال هناك.";
  });
  document.getElementById("copyBrief").onclick = function () {
    var done = function () { status.textContent = "اتنسخ الطلب، الصقه في أي محادثة."; };
    if (navigator.clipboard) navigator.clipboard.writeText(briefText()).then(done, done);
    else done();
  };
  var dl = document.getElementById("downloadBrief");
  if (dl) dl.onclick = function () {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([briefText()], { type: "text/plain;charset=utf-8" }));
    a.download = "موجز-المشروع.txt"; a.click();
    URL.revokeObjectURL(a.href);
  };


  /* ---------- تحميل السيرة الذاتية PDF ---------- */
  var cvBtn = document.getElementById("downloadCv");
  if (cvBtn) cvBtn.onclick = function () {
    var d = siteData || {}, site = d.site || {};
    if (!window.html2pdf) { alert("جاري تحميل أداة إنشاء PDF، حاول تاني بعد ثواني."); return; }
    var old = cvBtn.textContent; cvBtn.disabled = true; cvBtn.textContent = "جاري إنشاء PDF…";
    function showHtml(s) {
      var img = (s.images || []).filter(function (i) { return i && safeUrl(i.src); })[0];
      var meta = [s.date || s.year, s.venue, s.author ? "تأليف: " + s.author : "", s.director ? "إخراج: " + s.director : ""].filter(Boolean).join(" · ");
      var awards = (s.awards || []).map(function (a) { return '<div style="color:#8a6d1f">🏆 ' + esc(a) + "</div>"; }).join("");
      var fields = (s.customFields || []).filter(function (f) { return f && f.label; })
        .map(function (f) { return esc(f.label) + ": " + esc(f.value); }).join(" · ");
      var sources = (s.sources || []).filter(function (x) { return x && safeUrl(x.url); })
        .map(function (x) { return esc(x.label || "مصدر") + ": " + esc(safeUrl(x.url)); }).join("<br>");
      return '<div style="display:flex;gap:14px;border:1px solid #e3d9c8;border-radius:12px;padding:12px;margin:0 0 12px;page-break-inside:avoid;background:#fff">' +
        (img ? '<img src="' + esc(safeUrl(img.src)) + '" style="width:150px;height:100px;object-fit:cover;border-radius:8px;flex:none">' : "") +
        '<div style="flex:1"><div style="font-size:19px;font-weight:800;color:#2a1450">' + esc(s.title) + "</div>" +
        (meta ? '<div style="color:#666;font-size:12.5px">' + esc(meta) + "</div>" : "") +
        (s.description ? '<div style="font-size:13.5px;margin-top:4px">' + esc(s.description) + "</div>" : "") +
        awards +
        (fields ? '<div style="font-size:12.5px;color:#555;margin-top:4px">' + fields + "</div>" : "") +
        (sources ? '<div style="font-size:10.5px;color:#888;margin-top:5px;direction:ltr;text-align:left">' + sources + "</div>" : "") +
        "</div></div>";
    }
    function section(title, shows) {
      shows = (shows || []).filter(function (s) { return s && s.visible !== false && s.title; });
      if (!shows.length) return "";
      return '<h2 style="font-size:22px;color:#2a1450;border-bottom:3px solid #e8c56a;padding-bottom:6px;margin:26px 0 14px">' + title + "</h2>" + shows.map(showHtml).join("");
    }
    var quotes = (d.quotes || []).map(function (q) {
      return '<div style="border-right:4px solid #e8c56a;padding:6px 12px;margin:0 0 10px;background:#fbf7ee">“' + esc(q.text) + '”<div style="color:#888;font-size:12px">' + esc(q.source || "") + "</div></div>";
    }).join("");
    var el = document.createElement("div");
    el.dir = "rtl";
    el.style.cssText = "width:794px;padding:44px 48px;background:#fff;color:#222;font-family:'Segoe UI',Tahoma,Arial,sans-serif;line-height:1.75";
    el.innerHTML =
      '<div style="text-align:center;border-bottom:4px solid #2a1450;padding-bottom:18px">' +
      (safeUrl(site.heroImage) ? '<img src="' + esc(safeUrl(site.heroImage)) + '" style="width:120px;height:120px;object-fit:cover;border-radius:50%;border:3px solid #e8c56a">' : "") +
      '<div style="font-size:38px;font-weight:900;color:#2a1450">' + esc(site.name || "مصطفى فجل") + "</div>" +
      '<div style="color:#8a6d1f;font-size:16px">' + esc(site.tagline || "") + "</div>" +
      '<div style="color:#555;font-size:14px">فيديو مابينج ومؤثرات بصرية</div>' +
      '<div style="margin-top:8px;font-size:14px">واتساب: <b>@' + esc(site.whatsappUsername || "mfagal") + "</b> · https://wa.me/" + esc(site.whatsappUsername || "mfagal") + "</div></div>" +
      (site.bio ? '<p style="font-size:15px;margin:18px 0 0">' + esc(site.bio) + "</p>" : "") +
      (site.bioMapping ? '<p style="font-size:15px;margin:8px 0 0">' + esc(site.bioMapping) + "</p>" : "") +
      section("عروض من إخراجي", d.directingShows) +
      section("أعمال الفيديو مابينج", d.mappingShows) +
      (quotes ? '<h2 style="font-size:22px;color:#2a1450;border-bottom:3px solid #e8c56a;padding-bottom:6px;margin:26px 0 14px">قالوا عني</h2>' + quotes : "") +
      '<div style="text-align:center;color:#999;font-size:11px;margin-top:28px;border-top:1px solid #eee;padding-top:10px">مصطفى فجل — مخرج مسرحي ومصمم فيديو مابينج · واتساب @' + esc(site.whatsappUsername || "mfagal") + "</div>";
    var holder = document.createElement("div");
    holder.style.cssText = "position:fixed;left:-10000px;top:0";
    holder.appendChild(el); document.body.appendChild(holder);
    var imgs = el.querySelectorAll("img"), waits = [];
    imgs.forEach(function (im) {
      if (!im.complete) waits.push(new Promise(function (res) { im.onload = im.onerror = res; }));
    });
    Promise.all(waits).then(function () {
      return window.html2pdf().set({
        margin: [10, 10, 12, 10],
        filename: "مصطفى-فجل-سيرة-ذاتية.pdf",
        image: { type: "jpeg", quality: 0.92 },
        html2canvas: { scale: 2, useCORS: true, logging: false },
        jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
        pagebreak: { mode: ["css", "legacy"] }
      }).from(el).save();
    }).then(function () {
      holder.remove(); cvBtn.disabled = false; cvBtn.textContent = old;
    }).catch(function () {
      holder.remove(); cvBtn.disabled = false; cvBtn.textContent = old;
      alert("حصلت مشكلة في إنشاء PDF، حاول تاني.");
    });
  };

  /* ---------- خلفية بروجيكشن (صفحة المابينج) ---------- */
  var canvas = document.getElementById("projection");
  if (canvas) canvas.remove();
  var colorSw = document.getElementById("colorSwitch");
  if (colorSw) {
    var hueIdx = 0;
    colorSw.onclick = function () {
      hueIdx = (hueIdx + 1) % 3;
      document.body.classList.remove("hue-magenta", "hue-lime");
      if (hueIdx === 1) document.body.classList.add("hue-magenta");
      if (hueIdx === 2) document.body.classList.add("hue-lime");
    };
  }
  if (false && canvas) {
    var ctx = canvas.getContext("2d"), W, H, t = 0, mx = .5, my = .5;
    var hues = [[0, 229, 255], [255, 47, 179], [166, 255, 0]];
    var hi = 0;
    function resize() { W = canvas.width = innerWidth; H = canvas.height = innerHeight; }
    resize(); addEventListener("resize", resize);
    addEventListener("pointermove", function (e) { mx = e.clientX / innerWidth; my = e.clientY / innerHeight; }, { passive: true });
    var reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    function draw() {
      t += .0015;
      ctx.clearRect(0, 0, W, H);
      var c = hues[hi], rgb = function (a) { return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")"; };
      var vx = W * (.3 + mx * .4), vy = H * .32;
      ctx.strokeStyle = rgb(.10); ctx.lineWidth = 1;
      for (var i = -10; i <= 10; i++) {
        ctx.beginPath(); ctx.moveTo(vx, vy); ctx.lineTo(W / 2 + i * W * .14, H); ctx.stroke();
      }
      for (var j = 0; j < 12; j++) {
        var p = ((j / 12 + t * .12) % 1), y = vy + Math.pow(p, 2.2) * (H - vy);
        ctx.strokeStyle = rgb(.05 + p * .16);
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
      }
      for (var b = 0; b < 3; b++) {
        var bx = W * (.2 + b * .3) + Math.sin(t * 1.4 + b * 2.1) * W * .07;
        var grad = ctx.createLinearGradient(bx, 0, vx, vy);
        grad.addColorStop(0, rgb(.10)); grad.addColorStop(1, rgb(0));
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.moveTo(bx - 8, 0); ctx.lineTo(bx + 8, 0); ctx.lineTo(vx, vy); ctx.closePath(); ctx.fill();
      }
      for (var k = 0; k < 18; k++) {
        var px = (k * 137.5 + Math.sin(t + k) * 22) % W;
        var py = (k * 89.3 + t * 26 * (1 + (k % 5) / 5)) % H;
        ctx.fillStyle = rgb(.10 + .12 * Math.abs(Math.sin(t * 2 + k)));
        ctx.fillRect(px, py, 2, 2);
      }

      // مبنى واجهة بإضاءة + مكعبات سلكية دوارة
      var bw = Math.min(W*.52,560), bh = H*.34, bx0 = W/2-bw/2, by0 = vy-bh*.25;
      ctx.strokeStyle = rgb(.55); ctx.lineWidth = 1.6; ctx.strokeRect(bx0,by0,bw,bh);
      ctx.lineWidth = 1;
      for (var cx=1;cx<8;cx++){ctx.beginPath();ctx.moveTo(bx0+bw*cx/8,by0);ctx.lineTo(bx0+bw*cx/8,by0+bh);ctx.stroke();}
      for (var cy=1;cy<5;cy++){ctx.beginPath();ctx.moveTo(bx0,by0+bh*cy/5);ctx.lineTo(bx0+bw,by0+bh*cy/5);ctx.stroke();}
      for (var wnd=0;wnd<40;wnd++){
        if (Math.sin(wnd*12.9+Math.floor(t*1.5))>0.1){
          ctx.fillStyle=rgb(.20+.25*Math.abs(Math.sin(t*2+wnd)));
          ctx.fillRect(bx0+ (wnd%8)*bw/8+6, by0+Math.floor(wnd/8)*bh/5+6, bw/8-12, bh/5-12);
        }
      }
      // نقاط معايرة نابضة على الأركان
      [[bx0,by0],[bx0+bw,by0],[bx0,by0+bh],[bx0+bw,by0+bh],[W/2,by0+bh/2]].forEach(function(pt,i){
        var rr=5+3*Math.sin(t*4+i);
        ctx.strokeStyle=rgb(.9);ctx.beginPath();ctx.arc(pt[0],pt[1],rr,0,6.29);ctx.stroke();
        ctx.beginPath();ctx.moveTo(pt[0]-rr-6,pt[1]);ctx.lineTo(pt[0]+rr+6,pt[1]);ctx.moveTo(pt[0],pt[1]-rr-6);ctx.lineTo(pt[0],pt[1]+rr+6);ctx.stroke();
      });
      function cube(cx0,cy0,size,rot){
        var pts=[];
        for(var i2=0;i2<8;i2++){
          var X=(i2&1?1:-1),Y=(i2&2?1:-1),Z=(i2&4?1:-1);
          var xr=X*Math.cos(rot)-Z*Math.sin(rot), zr=X*Math.sin(rot)+Z*Math.cos(rot);
          var yr=Y*Math.cos(rot*.7)-zr*Math.sin(rot*.7);
          var sc=size/(2.6+zr*.35);
          pts.push([cx0+xr*sc,cy0+yr*sc]);
        }
        ctx.strokeStyle=rgb(.75);ctx.lineWidth=1.4;
        [[0,1],[1,3],[3,2],[2,0],[4,5],[5,7],[7,6],[6,4],[0,4],[1,5],[2,6],[3,7]].forEach(function(e){
          ctx.beginPath();ctx.moveTo(pts[e[0]][0],pts[e[0]][1]);ctx.lineTo(pts[e[1]][0],pts[e[1]][1]);ctx.stroke();
        });
      }
      cube(W*.14,H*.30,Math.min(W,H)*.11,t);
      cube(W*.86,H*.24,Math.min(W,H)*.085,-t*1.3);
      cube(W*.82,H*.68,Math.min(W,H)*.07,t*.8);
      if (!reduced) requestAnimationFrame(draw);
    }
    draw();
    var sw = document.getElementById("colorSwitch");
    if (sw) sw.onclick = function () {
      hi = (hi + 1) % hues.length;
      document.body.classList.remove("hue-magenta", "hue-lime");
      if (hi === 1) document.body.classList.add("hue-magenta");
      if (hi === 2) document.body.classList.add("hue-lime");
      if (reduced) draw();
    };
  }
})();

/* ===== مؤثرات إضافية: غبار ذهبي، ميل الكروت، دخول العناصر ===== */
(function () {
  "use strict";
  var reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var page = document.body.dataset.page;
  // دخول قوي عند التمرير (يشمل الكروت اللي بتتحمل من content.json)
  var io = ("IntersectionObserver" in window && !reduced) ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
  }, { threshold: 0, rootMargin: "0px 0px -6% 0px" }) : null;
  function watch(root) {
    (root || document).querySelectorAll(".card,.section h2,.counter").forEach(function (el) {
      if (el.dataset.revealed) return; el.dataset.revealed = "1";
      if (io) {
        // تدرّج دخول الكروت داخل نفس الشبكة (stagger بحد أقصى ~0.42s)
        var sibs = el.parentElement ? Array.prototype.indexOf.call(el.parentElement.children, el) : 0;
        el.style.setProperty("--reveal-delay", Math.min(Math.max(sibs, 0), 6) * 70 + "ms");
        el.classList.add("reveal"); io.observe(el);
      }
    });
  }
  watch();
  new MutationObserver(function () { watch(); }).observe(document.body, { childList: true, subtree: true });
})();

/* ===== طبقة واجهة v2: شعاع تقدّم، تنقّل نشط، عدّادات، بارالاكس =====
   ميكانيكا GSAP ScrollTrigger (scrub/stagger/parallax) منفّذة أصليًا
   بـ IntersectionObserver + rAF بدون مكتبات خارجية. */
(function () {
  "use strict";
  var reduced = matchMedia("(prefers-reduced-motion: reduce)");

  /* شعاع تقدّم القراءة + زر العودة للأعلى + بارالاكس الهيدر */
  var beam = document.getElementById("scrollBeam");
  var backTop = document.getElementById("backTop");
  var heroBg = document.getElementById("heroBg");
  var hero = heroBg ? heroBg.parentElement : null;
  var ticking = false;
  function onScroll() {
    if (ticking) return; ticking = true;
    requestAnimationFrame(function () {
      ticking = false;
      var max = document.documentElement.scrollHeight - innerHeight;
      var p = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
      if (beam) beam.style.transform = "scaleX(" + p + ")";
      if (backTop) {
        var show = scrollY > 600;
        backTop.hidden = !show;
        backTop.classList.toggle("show", show);
      }
      // بارالاكس خفيف: ديسكتوب فقط، transform فقط، ويتوقف بعد الهيدر
      if (heroBg && hero && !reduced.matches && innerWidth > 768) {
        var y = Math.min(scrollY, hero.offsetHeight) * 0.08;
        heroBg.style.transform = "translateY(" + y.toFixed(1) + "px)";
      } else if (heroBg && heroBg.style.transform) {
        heroBg.style.transform = "";
      }
    });
  }
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", onScroll, { passive: true });
  onScroll();
  if (backTop) backTop.addEventListener("click", function () {
    scrollTo({ top: 0, behavior: reduced.matches ? "auto" : "smooth" });
  });

  /* تمييز القسم الحالي في التنقّل */
  var navLinks = {};
  document.querySelectorAll('.nav nav a[href^="#"]').forEach(function (a) {
    navLinks[a.getAttribute("href").slice(1)] = a;
  });
  if ("IntersectionObserver" in window) {
    var spy = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        Object.keys(navLinks).forEach(function (id) {
          var on = id === e.target.id;
          navLinks[id].classList.toggle("active", on);
          if (on) navLinks[id].setAttribute("aria-current", "true");
          else navLinks[id].removeAttribute("aria-current");
        });
      });
    }, { rootMargin: "-38% 0px -55% 0px" });
    Object.keys(navLinks).forEach(function (id) {
      var sec = document.getElementById(id);
      if (sec) spy.observe(sec);
    });
  }

  /* عدّادات تعدّ مرة واحدة عند الظهور (القيمة النهائية كما هي من المحتوى) */
  function countUp(el) {
    var target = parseInt(el.textContent, 10);
    if (isNaN(target) || target <= 0 || reduced.matches) return;
    var dur = 1100, start = null;
    el.textContent = "0";
    function step(ts) {
      if (!start) start = ts;
      var p = Math.min(1, (ts - start) / dur);
      var eased = 1 - Math.pow(1 - p, 3); // easeOutCubic
      el.textContent = String(Math.round(target * eased));
      if (p < 1) requestAnimationFrame(step);
      else el.textContent = String(target);
    }
    requestAnimationFrame(step);
  }
  var counted = new WeakSet();
  function watchCounters() {
    document.querySelectorAll(".counter b").forEach(function (b) {
      if (counted.has(b)) return; counted.add(b);
      if (!("IntersectionObserver" in window)) { countUp(b); return; }
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (e.isIntersecting) { io.disconnect(); countUp(b); }
        });
      }, { threshold: .4 });
      io.observe(b);
    });
  }
  watchCounters();
  new MutationObserver(watchCounters).observe(document.body, { childList: true, subtree: true });
})();
