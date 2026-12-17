/* 站点脚本：读取 content/posts.json 并渲染 */
(function () {
  var DATA_URL = "content/posts.json";

  function $(sel, root) {
    return (root || document).querySelector(sel);
  }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function fmtDate(d) {
    if (!d) return "";
    var parts = String(d).split("-");
    if (parts.length < 3) return d;
    return parts[0] + "." + parts[1] + "." + parts[2];
  }

  function readTime(body) {
    var n = String(body || "").replace(/\s/g, "").length;
    return Math.max(1, Math.round(n / 400)) + " 分钟";
  }

  function fetchPosts() {
    return fetch(DATA_URL + "?v=" + Date.now(), { cache: "no-store" })
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      })
      .then(function (data) {
        var posts = (data && data.posts) || [];
        posts.sort(function (a, b) {
          return String(b.date).localeCompare(String(a.date));
        });
        return posts;
      });
  }

  function noteCard(p, i) {
    var tags = (p.tags || [])
      .slice(0, 3)
      .map(function (t) {
        return '<span class="tag">' + esc(t) + "</span>";
      })
      .join("");
    return (
      '<a class="note-card reveal" href="note.html?id=' +
      encodeURIComponent(p.id) +
      '" style="transition-delay:' +
      Math.min(i * 70, 280) +
      'ms">' +
      '<div class="note-card__top"><span>' +
      fmtDate(p.date) +
      '</span><span class="arrow">→</span></div>' +
      "<h3>" +
      esc(p.title) +
      "</h3>" +
      "<p>" +
      esc(p.summary) +
      "</p>" +
      (tags ? '<div class="note-card__tags">' + tags + "</div>" : "") +
      "</a>"
    );
  }

  /* ------- 首页：最新 3 篇 ------- */
  function renderLatest() {
    var box = $("#latest-notes");
    if (!box) return;
    fetchPosts()
      .then(function (posts) {
        if (!posts.length) {
          box.innerHTML = '<p class="empty">还没有发布内容。</p>';
          return;
        }
        box.innerHTML = posts.slice(0, 3).map(noteCard).join("");
        observeReveals();
      })
      .catch(function () {
        box.innerHTML =
          '<p class="empty">内容加载失败，请刷新页面重试。</p>';
      });
  }

  /* ------- 思考列表页 ------- */
  function renderNotesPage() {
    var box = $("#notes-list");
    if (!box) return;
    var activeTag = "全部";
    var keyword = "";
    var all = [];

    function paint() {
      var list = all.filter(function (p) {
        var okTag =
          activeTag === "全部" || (p.tags || []).indexOf(activeTag) > -1;
        var text = (p.title + " " + p.summary + " " + (p.body || "")).toLowerCase();
        var okKey = !keyword || text.indexOf(keyword.toLowerCase()) > -1;
        return okTag && okKey;
      });
      box.innerHTML = list.length
        ? list.map(noteCard).join("")
        : '<p class="empty">没有匹配的内容，换个关键词试试。</p>';
      var count = $("#notes-count");
      if (count) count.textContent = list.length + " 篇";
      observeReveals();
    }

    fetchPosts()
      .then(function (posts) {
        all = posts;
        var tagSet = {};
        posts.forEach(function (p) {
          (p.tags || []).forEach(function (t) {
            tagSet[t] = (tagSet[t] || 0) + 1;
          });
        });
        var bar = $("#tag-filters");
        if (bar) {
          var tags = Object.keys(tagSet).sort(function (a, b) {
            return tagSet[b] - tagSet[a];
          });
          bar.innerHTML = ["全部"]
            .concat(tags)
            .map(function (t) {
              return (
                '<button class="filter-tag' +
                (t === "全部" ? " is-on" : "") +
                '" data-tag="' +
                esc(t) +
                '">' +
                esc(t) +
                "</button>"
              );
            })
            .join("");
          bar.addEventListener("click", function (e) {
            var btn = e.target.closest(".filter-tag");
            if (!btn) return;
            Array.prototype.forEach.call(
              bar.children,
              function (c) {
                c.classList.remove("is-on");
              }
            );
            btn.classList.add("is-on");
            activeTag = btn.getAttribute("data-tag");
            paint();
          });
        }
        var search = $("#notes-search");
        if (search) {
          search.addEventListener("input", function () {
            keyword = this.value.trim();
            paint();
          });
        }
        paint();
      })
      .catch(function () {
        box.innerHTML = '<p class="empty">内容加载失败，请刷新页面重试。</p>';
      });
  }

  /* ------- 文章详情页 ------- */
  function renderArticle() {
    var root = $("#article");
    if (!root) return;
    var id = new URLSearchParams(location.search).get("id");

    fetchPosts()
      .then(function (posts) {
        var idx = -1;
        for (var i = 0; i < posts.length; i++) {
          if (posts[i].id === id) {
            idx = i;
            break;
          }
        }
        if (idx === -1) {
          root.innerHTML =
            '<p class="empty">没有找到这篇文章，可能已被移除。 <a href="notes.html" style="color:var(--accent)">返回全部思考 →</a></p>';
          return;
        }
        var p = posts[idx];
        document.title = p.title + " · 孙睿迎";
        var tags = (p.tags || [])
          .map(function (t) {
            return '<span class="tag">' + esc(t) + "</span>";
          })
          .join("");
        var prev = posts[idx + 1];
        var next = posts[idx - 1];

        root.innerHTML =
          '<div class="article__meta"><span>' +
          fmtDate(p.date) +
          "</span><span>·</span><span>" +
          readTime(p.body) +
          "阅读</span>" +
          (tags ? "<span>·</span>" : "") +
          tags +
          "</div>" +
          "<h1>" +
          esc(p.title) +
          "</h1>" +
          (p.summary ? '<p class="article__summary">' + esc(p.summary) + "</p>" : "") +
          '<div class="article__body">' +
          (window.mdToHtml ? window.mdToHtml(p.body) : esc(p.body)) +
          "</div>" +
          '<div class="article__foot">' +
          '<span>写于 ' +
          fmtDate(p.date) +
          " · 孙睿迎</span>" +
          '<div style="display:flex;gap:12px">' +
          (prev
            ? '<a class="btn btn--ghost btn--sm" href="note.html?id=' +
              encodeURIComponent(prev.id) +
              '">← 上一篇</a>'
            : "") +
          (next
            ? '<a class="btn btn--ghost btn--sm" href="note.html?id=' +
              encodeURIComponent(next.id) +
              '">下一篇 →</a>'
            : "") +
          "</div></div>";
      })
      .catch(function () {
        root.innerHTML = '<p class="empty">内容加载失败，请刷新页面重试。</p>';
      });
  }

  /* ------- 动效 / 导航 ------- */
  var io = null;
  function observeReveals() {
    var items = document.querySelectorAll(".reveal:not(.in)");
    if (!("IntersectionObserver" in window)) {
      Array.prototype.forEach.call(items, function (el) {
        el.classList.add("in");
      });
      return;
    }
    if (!io) {
      io = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (en) {
            if (en.isIntersecting) {
              en.target.classList.add("in");
              io.unobserve(en.target);
            }
          });
        },
        { threshold: 0.08, rootMargin: "0px 0px -40px 0px" }
      );
    }
    Array.prototype.forEach.call(items, function (el) {
      io.observe(el);
    });
  }

  function initNav() {
    var toggle = $(".nav__toggle");
    var links = $(".nav__links");
    if (toggle && links) {
      toggle.addEventListener("click", function () {
        links.classList.toggle("is-open");
      });
    }
    var y = $("#year");
    if (y) y.textContent = new Date().getFullYear();
  }

  function initHeroSignal() {
    var box = $(".signal");
    if (!box) return;
    var n = 22;
    var html = "";
    for (var i = 0; i < n; i++) {
      var h = 24 + Math.round(Math.abs(Math.sin(i * 0.8)) * 62);
      html +=
        '<i style="height:' +
        h +
        "%;animation-delay:" +
        (i * 70) +
        'ms"></i>';
    }
    box.innerHTML = html;
  }

  document.addEventListener("DOMContentLoaded", function () {
    initNav();
    initHeroSignal();
    observeReveals();
    renderLatest();
    renderNotesPage();
    renderArticle();
  });
})();
