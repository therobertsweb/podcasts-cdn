/*!
 * The People Voice – Podcast widget
 * Instalación: <script src="podcast-widget.js" defer></script>
 * Opciones (atributos data-* en el <script>):
 *   data-api          URL de la API (default: https://podcasts.fayettevillethepeoplevoice.com)
 *   data-article-url  Plantilla del artículo. {id}, {title} y {slug}. Default: /blog/{slug}
 *   data-start        "minimized" (default) | "maximized"; solo se usa hasta que el usuario cambie el estado
 *   data-no-fetch     Si está presente, no llama a la API; la app móvil (WebView)
 *                     envía los episodios con window.PodcastWidget.setEpisodes([...])
 *
 * Puente con la app móvil (WebView): al tocar "Leer artículo relacionado" se envía
 * {type:"article", id, title, url} a la app y NO se navega dentro del WebView:
 *   - React Native: window.ReactNativeWebView.postMessage(JSON)
 *   - iOS (WKWebView): webkit.messageHandlers.podcast.postMessage(obj)
 *   - Android: window.Android.onPodcastArticle(JSON)
 * Sin puente, abre el enlace normalmente.
 */
(function () {
  "use strict";
  // A client-side router may execute this script again after navigation.
  if (window.PodcastWidget && window.PodcastWidget.mount) {
    window.PodcastWidget.mount();
    return;
  }
  var script = document.currentScript;
  var cfg = {
    api: (script && script.dataset.api) || "https://podcasts.fayettevillethepeoplevoice.com",
    articleUrl: (script && script.dataset.articleUrl) || "https://fayettevillethepeoplevoice.com/blog/{slug}",
    start: (script && script.dataset.start) || "minimized",
    noFetch: !!(script && script.hasAttribute("data-no-fetch")),
  };

  var CSS = `
:host{all:initial;--accent:#d00000;--heading:#2d465e;--text:#212529;--bg:#fff;--surface:#f0f1f2;
  --border:rgba(33,37,41,.15);--shadow:0 12px 30px rgba(33,37,41,.18);--radius:14px;
  font-family:Roboto,system-ui,-apple-system,"Segoe UI",Arial,sans-serif}
:host(.dark){--heading:#fff;--text:#fff;--bg:#252525;--surface:#060606;--border:rgba(255,255,255,.15);--shadow:0 12px 30px rgba(0,0,0,.6)}
*{box-sizing:border-box}
button{font:inherit;color:inherit;background:none;border:0;cursor:pointer;padding:0}
button:focus-visible,a:focus-visible{outline:3px solid rgba(208,0,0,.4);outline-offset:2px}
.wrap{position:fixed;right:20px;bottom:20px;z-index:2147483000;color:var(--text)}
.wrap[hidden]{display:none}
.card{background:var(--bg);border:1px solid var(--border);border-radius:var(--radius);box-shadow:var(--shadow);overflow:hidden}
h2,h3,.title{font-family:Montserrat,sans-serif;color:var(--heading);margin:0}
.ico{width:36px;height:36px;border-radius:50%;display:grid;place-items:center;font-size:16px;line-height:1;transition:background .2s}
.ico:hover{background:rgba(208,0,0,.1)}
.play{background:var(--accent);color:#fff;width:44px;height:44px;font-size:18px}
.play:hover{background:#a80000}
.bar{height:4px;background:var(--border);border-radius:2px;cursor:pointer;position:relative}
.bar i{position:absolute;inset:0 auto 0 0;width:0;background:var(--accent);border-radius:2px}

/* minimizado */
.mini{display:flex;align-items:center;gap:10px;padding:8px 8px 12px;width:min(340px,calc(100vw - 40px));position:relative}
.mini img{width:48px;height:48px;border-radius:10px;object-fit:cover;background:var(--surface);flex:none}
.mini .meta{flex:1;min-width:0;cursor:pointer}
.mini .tag{font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:var(--accent);font-weight:700}
.mini .title{font-size:14px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mini .bar{position:absolute;left:0;right:0;bottom:0;border-radius:0}

/* maximizado */
.full{width:min(380px,calc(100vw - 40px));max-height:calc(100vh - 40px);display:flex;flex-direction:column}
.head{display:flex;align-items:center;gap:4px;padding:10px 8px 10px 16px;border-bottom:1px solid var(--border)}
.head h2{flex:1;font-size:15px;font-weight:800}
.head h2 b{color:var(--accent)}
.np{padding:16px;text-align:center}
.np img{width:100%;max-width:220px;aspect-ratio:1;object-fit:cover;border-radius:var(--radius);background:var(--surface);box-shadow:var(--shadow)}
.np .title{font-size:17px;font-weight:700;margin-top:12px}
.np .by{font-size:13px;opacity:.7;margin-top:2px}
.time{display:flex;justify-content:space-between;font-size:11px;opacity:.7;margin:6px 0 2px}
.ctrl{display:flex;justify-content:center;align-items:center;gap:14px;margin-top:8px}
.art{display:inline-block;margin-top:14px;padding:8px 16px;border:1px solid var(--accent);color:var(--accent);border-radius:999px;font-size:13px;font-weight:600;text-decoration:none;transition:.2s}
.art:hover{background:var(--accent);color:#fff}
.list{overflow:auto;border-top:1px solid var(--border);background:var(--surface);flex:1;min-height:0;max-height:240px}
.row{display:flex;gap:10px;align-items:center;padding:8px 12px;width:100%;text-align:left}
.row:hover{background:rgba(208,0,0,.06)}
.row.on{background:rgba(208,0,0,.12)}
.row img{width:40px;height:40px;border-radius:8px;object-fit:cover;background:var(--bg);flex:none}
.row span{flex:1;min-width:0;font-size:13px;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.row small{display:block;opacity:.6;font-size:11px;font-weight:400}
.msg{padding:16px;font-size:13px;text-align:center}
@media(max-width:480px){.wrap{right:10px;bottom:10px}}
`;

  var modeKey = "the-people-voice:podcast-widget:mode";
  function savedMode() {
    try {
      var mode = window.localStorage.getItem(modeKey);
      if (mode === "minimized" || mode === "maximized" || mode === "closed") return mode;
    } catch (err) {}
    return cfg.start === "maximized" ? "maximized" : "minimized";
  }
  function setMode(mode) {
    state.mode = mode;
    try { window.localStorage.setItem(modeKey, mode); } catch (err) {}
    render();
  }

  var host = document.createElement("div");
  var root = host.attachShadow({ mode: "open" });
  var state = { eps: [], i: 0, mode: savedMode(), playing: false };
  var audio = new Audio();
  audio.preload = "none";
  var playbackKey = "the-people-voice:podcast-widget:playback:" + cfg.api;
  var pendingRestore = null;
  var lastSaved = 0;
  var savedPlayback = null;
  try { savedPlayback = JSON.parse(window.sessionStorage.getItem(playbackKey)); } catch (err) {}

  function persistPlayback() {
    var e = cur();
    if (!e) return;
    var snapshot = pendingRestore || {
      time: isFinite(audio.currentTime) ? audio.currentTime : 0,
      playing: !audio.paused && !audio.ended
    };
    try {
      window.sessionStorage.setItem(playbackKey, JSON.stringify({
        id: e.id, audio_url: e.audio_url, time: snapshot.time,
        playing: snapshot.playing, rate: audio.playbackRate,
        volume: audio.volume, muted: audio.muted
      }));
    } catch (err) {}
  }
  function play() {
    var result = audio.play();
    if (result && result.catch) result.catch(function () {
      state.playing = false;
      persistPlayback();
      render();
    });
  }
  function sameEpisode(a, b) {
    return a && b && ((a.id != null && b.id != null && String(a.id) === String(b.id)) || a.audio_url === b.audio_url);
  }
  function restorePlayback() {
    if (!pendingRestore) return;
    var snapshot = pendingRestore;
    pendingRestore = null;
    audio.currentTime = Math.min(snapshot.time, isFinite(audio.duration) ? audio.duration : snapshot.time);
    if (snapshot.playing && state.mode !== "closed") play();
    progress();
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmt(t) {
    if (!isFinite(t)) return "0:00";
    var m = Math.floor(t / 60), s = Math.floor(t % 60);
    return m + ":" + (s < 10 ? "0" : "") + s;
  }
  function cur() { return state.eps[state.i]; }
  function asName(value) {
    if (typeof value === "string") return value;
    if (value && typeof value === "object") return value.name || value.full_name || value.username || "";
    if (Array.isArray(value)) return value.map(asName).filter(Boolean).join(", ");
    return "";
  }
  function articleSlug(article) {
    if (article && article.slug) return String(article.slug).replace(/^\/+|\/+$/g, "");
    var title = String((article && article.title) || "").trim();
    // Person-led articles use /blog/last-first-; other article URLs follow the
    // full headline, preserving capitalization and encoding punctuation later.
    var match = title.match(/^([^:]+):/);
    if (match) {
      var name = match[1].trim(), parts = name.split(/\s+/);
      if (parts.length === 2 && !/\b(the|when|what|why|how|a|an|is|are|to|of|for|and)\b/i.test(name)) {
        return (parts[1] + "-" + parts[0] + "-").toLowerCase();
      }
    }
    return title.replace(/\s+/g, "-");
  }
  // These articles have opaque, CMS-generated slugs. The episodes API currently
  // supplies only their IDs and titles, so their URLs cannot be inferred from a headline.
  // Explicit URLs or slugs from the API take precedence over this compatibility map.
  var articleSlugsById = {
    "3629": "mobile-f6aa2176a620f79a6fa6b6a89e821e97",
    "3223": "mobile-5f97d76264eea30bae68aadaa5aafe94"
  };
  function authorFromArticleTitle(article) {
    var match = article && article.title && String(article.title).match(/^([^:]+):/);
    if (!match) return "";
    var name = match[1].trim(), parts = name.split(/\s+/);
    // Infer a byline only from a short, name-like prefix; article headlines can also contain colons.
    if (parts.length < 2 || parts.length > 3 || /\b(the|when|what|why|how|a|an|is|are|to|of|for|and)\b/i.test(name)) return "";
    return name;
  }
  function normalizeEpisode(x) {
    if (!x || typeof x !== "object") return null;
    var audioUrl = x.audio_url || x.audioUrl || x.audio || x.mp3 || x.enclosure_url || x.media_url;
    if (!audioUrl) return null;
    var article = x.article || x.related_article || x.relatedArticle || null;
    var articleAuthor = article && (article.author || article.author_name || article.authorName || article.byline);
    var titleAuthor = authorFromArticleTitle(article);
    return {
      id: x.id, title: x.title || x.name || "No title avaible",
      author: asName(articleAuthor) || titleAuthor || asName(x.author || x.author_name || x.authorName || x.artist || x.host || x.publisher) || "",
      cover_url: x.cover_url || x.cover || x.image_url || x.image || x.artwork || "",
      audio_url: audioUrl, article: article && typeof article === "object" ? article : null
    };
  }
  function articleHref(a) {
    if (!a) return null;
    var suppliedUrl = a.url || a.link || a.href;
    if (suppliedUrl) {
      // The podcast API returns the news API slug (for example "holloway-ginger-").
      // Turn slugs into the site's real article route while preserving full URLs and paths.
      if (/^https?:\/\//i.test(suppliedUrl) || suppliedUrl.indexOf("//") === 0) return suppliedUrl;
      if (suppliedUrl.charAt(0) === "/") return "https://fayettevillethepeoplevoice.com" + suppliedUrl;
      return "https://fayettevillethepeoplevoice.com/blog/" + suppliedUrl.split("/").map(encodeURIComponent).join("/");
    }
    if (!a.id && !a.title && !a.slug) return null;
    var slug = a.slug ? articleSlug(a) : (articleSlugsById[a.id] || articleSlug(a));
    return cfg.articleUrl
      .replace("{id}", encodeURIComponent(a.id == null ? "" : a.id))
      .replace("{title}", encodeURIComponent(a.title || ""))
      .replace("{slug}", slug.split("/").map(encodeURIComponent).join("/"));
  }
  function sendToApp(msg) {
    var json = JSON.stringify(msg);
    try {
      if (window.ReactNativeWebView) { window.ReactNativeWebView.postMessage(json); return true; }
      if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.podcast) {
        window.webkit.messageHandlers.podcast.postMessage(msg); return true;
      }
      if (window.Android && window.Android.onPodcastArticle) { window.Android.onPodcastArticle(json); return true; }
    } catch (err) {}
    return false;
  }
  function setEpisodes(list) {
    var previous = cur();
    var episodes = (Array.isArray(list) ? list : []).map(normalizeEpisode).filter(Boolean);
    // An empty refresh must not interrupt an episode already playing.
    if (previous && !episodes.some(function (e) { return sameEpisode(e, previous); })) episodes.push(previous);
    state.eps = episodes;
    var target = previous || savedPlayback;
    var index = episodes.findIndex(function (e) { return sameEpisode(e, target); });
    state.i = index < 0 ? 0 : index;
    state.error = episodes.length ? false : "La API respondió, pero no encontré episodios con una URL de audio.";
    var e = cur();
    if (e && !(previous && sameEpisode(previous, e))) {
      if (index >= 0 && savedPlayback) {
        pendingRestore = {
          time: Math.max(0, Number(savedPlayback.time) || 0),
          playing: savedPlayback.playing === true
        };
        if (savedPlayback.rate > 0 && isFinite(savedPlayback.rate)) audio.playbackRate = savedPlayback.rate;
        if (savedPlayback.volume >= 0 && savedPlayback.volume <= 1) audio.volume = savedPlayback.volume;
        audio.muted = savedPlayback.muted === true;
        audio.preload = "metadata";
      }
      audio.src = e.audio_url;
    }
    if (e) savedPlayback = null;
    render();
  }
  function mount() {
    if (document.body && !host.isConnected) document.body.appendChild(host);
  }
  window.PodcastWidget = { setEpisodes: setEpisodes, mount: mount };
  function syncTheme() {
    var d = document.documentElement.getAttribute("data-bs-theme") === "dark";
    host.classList.toggle("dark", d);
  }

  function render() {
    var e = cur();
    if (state.mode === "closed") { root.innerHTML = "<style>" + CSS + "</style>"; return; }
    var body;
    if (!e && state.mode === "minimized") {
      body = '<div class="card mini">' +
        '<div class="meta" data-a="max"><div class="tag">Podcast</div><div class="title">' +
        esc(state.error || "Loging…") + '</div></div>' +
        '<button class="ico" data-a="max" aria-label="Maximizar">⤢</button>' +
        '<button class="ico" data-a="close" aria-label="Cerrar">✕</button></div>';
    } else if (!e) {
      body = '<div class="card full"><div class="msg">' + (state.error || "Loging…") + "</div></div>";
    } else if (state.mode === "minimized") {
      body = '<div class="card mini">' +
        '<img src="' + esc(e.cover_url) + '" alt="">' +
        '<div class="meta" data-a="max"><div class="tag">' + (state.i === 0 ? "Last podcast" : "Podcast") + '</div><div class="title">' + esc(e.title) + "</div></div>" +
        '<button class="ico play" data-a="toggle" aria-label="Play/Pause">' + (state.playing ? "❚❚" : "▶") + "</button>" +
        '<button class="ico" data-a="max" aria-label="Maximizar">⤢</button>' +
        '<button class="ico" data-a="close" aria-label="Cerrar">✕</button>' +
        '<div class="bar" data-a="seek"><i></i></div></div>';
    } else {
      var href = articleHref(e.article);
      body = '<div class="card full">' +
        '<div class="head"><h2>The People <b>Voice</b> Podcasts</h2>' +
        '<button class="ico" data-a="min" aria-label="Minimizar">–</button>' +
        '<button class="ico" data-a="close" aria-label="Cerrar">✕</button></div>' +
        '<div class="np"><img src="' + esc(e.cover_url) + '" alt="">' +
        '<div class="title">' + esc(e.title) + '</div><div class="by">' + esc(e.author) + "</div>" +
        '<div class="bar" data-a="seek" style="margin-top:14px"><i></i></div>' +
        '<div class="time"><span class="t-cur">0:00</span><span class="t-dur">0:00</span></div>' +
        '<div class="ctrl"><button class="ico" data-a="prev" aria-label="Anterior">⏮</button>' +
        '<button class="ico play" data-a="toggle" aria-label="Reproducir/Pausar">' + (state.playing ? "❚❚" : "▶") + "</button>" +
        '<button class="ico" data-a="next" aria-label="Siguiente">⏭</button></div>' +
        (href ? '<a class="art" data-a="article" href="' + esc(href) + '">📰 Read related article</a>' : "") + "</div>" +
        '<div class="list">' + state.eps.map(function (x, n) {
          return '<button class="row' + (n === state.i ? " on" : "") + '" data-a="pick" data-n="' + n + '">' +
            '<img src="' + esc(x.cover_url) + '" alt=""><span>' + esc(x.title) + "<small>" + esc(x.author) + "</small></span></button>";
        }).join("") + "</div></div>";
    }
    root.innerHTML = "<style>" + CSS + '</style><div class="wrap">' + body + "</div>";
    progress();
  }

  function progress() {
    var p = audio.duration ? (audio.currentTime / audio.duration) * 100 : 0;
    root.querySelectorAll(".bar i").forEach(function (b) { b.style.width = p + "%"; });
    var c = root.querySelector(".t-cur"), d = root.querySelector(".t-dur");
    if (c) c.textContent = fmt(audio.currentTime);
    if (d) d.textContent = fmt(audio.duration);
  }

  function load(n, autoplay) {
    if (n < 0 || n >= state.eps.length) return;
    if (n === state.i) { if (autoplay) play(); return; }
    pendingRestore = null;
    state.i = n;
    state.playing = false;
    audio.src = cur().audio_url;
    persistPlayback();
    if (autoplay) play();
    render();
  }

  root.addEventListener("click", function (ev) {
    var t = ev.target.closest("[data-a]");
    if (!t) return;
    var a = t.dataset.a;
    if (a === "toggle") { audio.paused ? play() : audio.pause(); }
    else if (a === "max") setMode("maximized");
    else if (a === "min") setMode("minimized");
    else if (a === "close") { pendingRestore = null; audio.pause(); persistPlayback(); setMode("closed"); }
    else if (a === "next") load(state.i + 1, true);
    else if (a === "prev") load(state.i - 1, true);
    else if (a === "pick") load(+t.dataset.n, true);
    else if (a === "article") {
      var e = cur(), msg = { type: "article", id: e.article.id, title: e.article.title, url: articleHref(e.article) };
      if (sendToApp(msg)) ev.preventDefault();
    }
    else if (a === "seek" && audio.duration) {
      var r = t.getBoundingClientRect();
      audio.currentTime = ((ev.clientX - r.left) / r.width) * audio.duration;
    }
  });

  audio.addEventListener("timeupdate", function () {
    progress();
    if (Date.now() - lastSaved > 1000) { persistPlayback(); lastSaved = Date.now(); }
  });
  audio.addEventListener("loadedmetadata", function () { restorePlayback(); progress(); });
  audio.addEventListener("play", function () { state.playing = true; persistPlayback(); render(); });
  audio.addEventListener("pause", function () { state.playing = false; persistPlayback(); render(); });
  ["seeked", "ratechange", "volumechange"].forEach(function (event) {
    audio.addEventListener(event, persistPlayback);
  });
  window.addEventListener("pagehide", persistPlayback);
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden") persistPlayback();
  });
  audio.addEventListener("ended", function () {
    persistPlayback();
    if (state.i + 1 < state.eps.length) {
      load(state.i + 1, true);
    } else {
      state.playing = false;
      render();
    }
  });
  audio.addEventListener("error", function () {
    state.error = "This audio could not be played. Check that the URL of the file is public and valid.";
    render();
  });

  function init() {
    mount();
    new MutationObserver(mount).observe(document.documentElement, { childList: true, subtree: true });
    syncTheme();
    new MutationObserver(syncTheme).observe(document.documentElement, { attributes: true, attributeFilter: ["data-bs-theme"] });
    render();
    if (cfg.noFetch) return;
    var eps = [];
    (function next(page) {
      fetch(cfg.api.replace(/\/$/, "") + "/episodes?page=" + encodeURIComponent(page), {
        mode: "cors",
        credentials: "omit"
      })
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function (d) {
          var rows = Array.isArray(d) ? d : (d.data || d.episodes || []);
          if (!Array.isArray(rows)) throw new Error("unrecognized response format");
          eps = eps.concat(rows.map(normalizeEpisode).filter(Boolean));
          var nextPage = d.next_page || (d.links && d.links.next ? page + 1 : null);
          if (nextPage && page < 10) return next(nextPage);
          setEpisodes(eps);
        })
        .catch(function (err) {
          var detail = err && err.message === "Failed to fetch"
            ? "La API debe permitir CORS para este dominio."
            : (err.message || "error de red");
          state.error = "The podcasts could not be uploaded. Check the API, CORS and connection URL. (" + detail + ")";
          render();
        });
    })(1);
  }

  if (document.body) init(); else document.addEventListener("DOMContentLoaded", init);
})();
