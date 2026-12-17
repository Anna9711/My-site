/* 写作后台：直接读写 GitHub 仓库里的 content/posts.json
   配置（用户名 / 仓库 / 分支 / Token）只存在本机 localStorage。 */
(function () {
  var LS_KEY = "rs_site_cfg";
  var API = "https://api.github.com";
  var $ = function (s) {
    return document.querySelector(s);
  };

  var cfg = null;
  var fileSha = null;
  var posts = [];
  var currentId = null;
  var dirty = false;
  var busy = false;

  /* ---------- 基础工具 ---------- */
  function setStatus(text, kind) {
    var el = $("#status");
    el.textContent = text;
    el.className = "status" + (kind ? " " + kind : "");
  }

  function errMsg(e) {
    return (e && e.message) || "未知错误";
  }

  function b64enc(str) {
    var bytes = new TextEncoder().encode(str);
    var bin = "";
    var chunk = 0x8000;
    for (var i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  function b64dec(b64) {
    var bin = atob(String(b64).replace(/\s/g, ""));
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function today() {
    var d = new Date();
    var m = ("0" + (d.getMonth() + 1)).slice(-2);
    var day = ("0" + d.getDate()).slice(-2);
    return d.getFullYear() + "-" + m + "-" + day;
  }

  function uid() {
    return "note-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /* ---------- GitHub API ---------- */
  function gh(path, opts) {
    opts = opts || {};
    var url = API + "/repos/" + cfg.owner + "/" + cfg.repo + "/" + path;
    var headers = {
      Authorization: "Bearer " + cfg.token,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
    };
    if (opts.method === "PUT") headers["Content-Type"] = "application/json";
    return fetch(url, {
      method: opts.method || "GET",
      headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      cache: "no-store",
    }).then(function (res) {
      if (res.status === 404) {
        var e = new Error("NOT_FOUND");
        e.status = 404;
        throw e;
      }
      if (res.status === 401 || res.status === 403) {
        throw new Error("Token 无效或没有该仓库的读写权限（" + res.status + "）");
      }
      if (!res.ok) {
        return res.text().then(function (t) {
          var msg = "GitHub 返回 " + res.status;
          try {
            msg += "：" + (JSON.parse(t).message || "");
          } catch (e) {}
          throw new Error(msg);
        });
      }
      return res.json();
    });
  }

  /* ---------- 配置 ---------- */
  function loadCfg() {
    try {
      cfg = JSON.parse(localStorage.getItem(LS_KEY) || "null");
    } catch (e) {
      cfg = null;
    }
    return cfg;
  }

  function saveCfg(next) {
    cfg = next;
    localStorage.setItem(LS_KEY, JSON.stringify(next));
  }

  function cfgReady() {
    return !!(cfg && cfg.owner && cfg.repo && cfg.token);
  }

  function openModal() {
    $("#modal").classList.add("is-open");
    if (cfg) {
      $("#c-owner").value = cfg.owner || "";
      $("#c-repo").value = cfg.repo || "";
      $("#c-branch").value = cfg.branch || "main";
      $("#c-token").value = cfg.token || "";
    }
  }

  function closeModal() {
    $("#modal").classList.remove("is-open");
  }

  /* ---------- 读取内容 ---------- */
  function loadPosts() {
    if (!cfgReady()) {
      setStatus("未连接 GitHub，点「设置」开始", "err");
      openModal();
      return Promise.resolve();
    }
    setStatus("正在读取仓库…");
    return gh("contents/content/posts.json?ref=" + encodeURIComponent(cfg.branch))
      .then(function (data) {
        fileSha = data.sha;
        var json = JSON.parse(b64dec(data.content));
        posts = (json && json.posts) || [];
        posts.sort(function (a, b) {
          return String(b.date).localeCompare(String(a.date));
        });
        renderList();
        if (posts.length && !currentId) {
          selectPost(posts[0].id, true);
        }
        setStatus("已连接 " + cfg.owner + "/" + cfg.repo + " · " + posts.length + " 篇", "ok");
      })
      .catch(function (e) {
        if (e.status === 404) {
          fileSha = null;
          posts = [];
          renderList();
          setStatus("仓库里还没有 content/posts.json，发布第一篇时会自动创建", "ok");
          newPost();
        } else {
          setStatus("读取失败：" + errMsg(e), "err");
        }
      });
  }

  /* ---------- 列表 ---------- */
  function renderList() {
    var box = $("#post-list");
    $("#list-count").textContent = posts.length;
    if (!posts.length) {
      box.innerHTML = '<p class="hint" style="padding:8px">还没有文章，点右上角「新建」。</p>';
      return;
    }
    box.innerHTML = posts
      .map(function (p) {
        return (
          '<button class="post-item' +
          (p.id === currentId ? " is-on" : "") +
          '" data-id="' +
          esc(p.id) +
          '"><b>' +
          esc(p.title || "未命名") +
          "</b><span>" +
          esc(p.date || "") +
          "</span></button>"
        );
      })
      .join("");
  }

  /* ---------- 表单 ---------- */
  function collect() {
    return {
      id: currentId || uid(),
      title: $("#f-title").value.trim(),
      date: $("#f-date").value || today(),
      tags: $("#f-tags")
        .value.split(/[,，]/)
        .map(function (t) {
          return t.trim();
        })
        .filter(Boolean),
      summary: $("#f-summary").value.trim(),
      body: $("#f-body").value,
    };
  }

  function fill(p) {
    currentId = p ? p.id : null;
    $("#f-title").value = p ? p.title || "" : "";
    $("#f-date").value = p ? p.date || today() : today();
    $("#f-tags").value = p ? (p.tags || []).join(", ") : "";
    $("#f-summary").value = p ? p.summary || "" : "";
    $("#f-body").value = p ? p.body || "" : "";
    renderPreview();
    renderList();
  }

  function newPost() {
    if (dirty && !confirm("当前修改还没发布，确定新建一篇吗？")) return;
    fill(null);
    dirty = true;
    $("#f-title").focus();
    setStatus("新草稿（未发布）");
  }

  function selectPost(id, silent) {
    if (!silent && dirty && !confirm("当前修改还没发布，确定切换吗？")) return;
    var p = null;
    for (var i = 0; i < posts.length; i++) {
      if (posts[i].id === id) {
        p = posts[i];
        break;
      }
    }
    if (!p) return;
    fill(p);
    dirty = false;
    setStatus("正在编辑：" + (p.title || "未命名"), "ok");
  }

  function upsertLocal(draft) {
    var hit = -1;
    for (var i = 0; i < posts.length; i++) {
      if (posts[i].id === draft.id) {
        hit = i;
        break;
      }
    }
    if (hit > -1) posts[hit] = draft;
    else posts.push(draft);
    posts.sort(function (a, b) {
      return String(b.date).localeCompare(String(a.date));
    });
    currentId = draft.id;
    renderList();
  }

  /* ---------- 预览 ---------- */
  function renderPreview() {
    var d = collect();
    var tags = (d.tags || [])
      .map(function (t) {
        return '<span class="tag">' + esc(t) + "</span>";
      })
      .join("");
    $("#preview").innerHTML =
      '<div class="article__meta"><span>' +
      esc(d.date) +
      "</span>" +
      (tags ? "<span>·</span>" + tags : "") +
      "</div>" +
      "<h1>" +
      esc(d.title || "（还没有标题）") +
      "</h1>" +
      (d.summary ? '<p class="article__summary">' + esc(d.summary) + "</p>" : "") +
      '<div class="article__body">' +
      (window.mdToHtml ? window.mdToHtml(d.body) : esc(d.body)) +
      "</div>";
    $("#preview-meta").textContent = d.body ? d.body.replace(/\s/g, "").length + " 字" : "PREVIEW";
  }

  /* ---------- 发布 ---------- */
  function publish() {
    if (busy) return;
    if (!cfgReady()) {
      openModal();
      return;
    }
    var draft = collect();
    if (!draft.title) {
      alert("请先写标题。");
      $("#f-title").focus();
      return;
    }
    if (!draft.body.trim()) {
      alert("正文还是空的。");
      $("#f-body").focus();
      return;
    }
    upsertLocal(draft);

    busy = true;
    setStatus("正在发布…");
    var payload = JSON.stringify(
      { updated: new Date().toISOString(), posts: posts },
      null,
      2
    );
    var body = {
      message: "发布思考：" + draft.title,
      content: b64enc(payload),
      branch: cfg.branch || "main",
    };
    if (fileSha) body.sha = fileSha;

    gh("contents/content/posts.json", { method: "PUT", body: body })
      .then(function (res) {
        fileSha = res.content.sha;
        dirty = false;
        setStatus("已发布 · 约 1 分钟后线上可见", "ok");
      })
      .catch(function (e) {
        setStatus("发布失败：" + errMsg(e), "err");
        alert("发布失败：" + errMsg(e) + "\n\n内容已保存在本地编辑框，稍后可重试。");
      })
      .then(function () {
        busy = false;
      });
  }

  /* ---------- 删除 ---------- */
  function removeCurrent() {
    if (!currentId) {
      fill(null);
      return;
    }
    var p = null;
    for (var i = 0; i < posts.length; i++) {
      if (posts[i].id === currentId) p = posts[i];
    }
    if (!confirm("删除《" + ((p && p.title) || "未命名") + "》？发布后会从线上移除。")) return;
    posts = posts.filter(function (x) {
      return x.id !== currentId;
    });
    currentId = null;
    dirty = true;
    fill(posts.length ? posts[0] : null);
    renderList();
    setStatus("已从草稿列表删除，点「保存并发布」同步到线上", "err");
  }

  /* ---------- 图片上传 ---------- */
  function uploadImage(file) {
    if (!cfgReady()) {
      openModal();
      return;
    }
    if (busy) return;
    if (file.size > 4 * 1024 * 1024) {
      alert("图片超过 4MB，建议压缩后再传。");
      return;
    }
    busy = true;
    setStatus("正在上传图片…");
    var reader = new FileReader();
    reader.onload = function () {
      var dataUrl = String(reader.result);
      var base64 = dataUrl.split(",")[1];
      var ext = (file.name.split(".").pop() || "png").toLowerCase();
      if (!/^(png|jpg|jpeg|gif|webp|svg)$/.test(ext)) ext = "png";
      var path =
        "assets/uploads/" + Date.now() + "-" + Math.random().toString(36).slice(2, 6) + "." + ext;

      gh("contents/" + path, {
        method: "PUT",
        body: {
          message: "上传图片：" + file.name,
          content: base64,
          branch: cfg.branch || "main",
        },
      })
        .then(function (res) {
          var url =
            (res.content && res.content.download_url) ||
            "https://raw.githubusercontent.com/" +
              cfg.owner +
              "/" +
              cfg.repo +
              "/" +
              (cfg.branch || "main") +
              "/" +
              path;
          insertAtCursor($("#f-body"), "\n![" + (file.name || "图片") + "](" + url + ")\n");
          renderPreview();
          dirty = true;
          setStatus("图片已上传并插入正文", "ok");
        })
        .catch(function (e) {
          setStatus("图片上传失败：" + errMsg(e), "err");
        })
        .then(function () {
          busy = false;
        });
    };
    reader.readAsDataURL(file);
  }

  function insertAtCursor(el, text) {
    var start = el.selectionStart || 0;
    var end = el.selectionEnd || 0;
    el.value = el.value.slice(0, start) + text + el.value.slice(end);
    el.selectionStart = el.selectionEnd = start + text.length;
    el.focus();
  }

  /* ---------- 事件绑定 ---------- */
  function bind() {
    $("#btn-settings").addEventListener("click", openModal);
    $("#btn-close-modal").addEventListener("click", closeModal);
    $("#modal").addEventListener("click", function (e) {
      if (e.target === this) closeModal();
    });

    $("#btn-save-cfg").addEventListener("click", function () {
      var next = {
        owner: $("#c-owner").value.trim(),
        repo: $("#c-repo").value.trim(),
        branch: $("#c-branch").value.trim() || "main",
        token: $("#c-token").value.trim(),
      };
      if (!next.owner || !next.repo || !next.token) {
        $("#cfg-hint").textContent = "三项都要填：用户名、仓库名、Token。";
        return;
      }
      saveCfg(next);
      $("#cfg-hint").textContent = "";
      closeModal();
      fileSha = null;
      loadPosts();
    });

    $("#btn-logout").addEventListener("click", function () {
      localStorage.removeItem(LS_KEY);
      cfg = null;
      fileSha = null;
      posts = [];
      currentId = null;
      fill(null);
      renderList();
      setStatus("已清除本机连接信息");
      closeModal();
    });

    $("#btn-new").addEventListener("click", newPost);
    $("#btn-publish").addEventListener("click", publish);
    $("#btn-delete").addEventListener("click", removeCurrent);

    $("#btn-duplicate").addEventListener("click", function () {
      var d = collect();
      currentId = null;
      fill({ id: uid(), title: (d.title || "未命名") + "（副本）", date: today(), tags: d.tags, summary: d.summary, body: d.body });
      dirty = true;
      setStatus("已复制为新草稿");
    });

    $("#post-list").addEventListener("click", function (e) {
      var btn = e.target.closest(".post-item");
      if (btn) selectPost(btn.getAttribute("data-id"));
    });

    ["#f-title", "#f-date", "#f-tags", "#f-summary", "#f-body"].forEach(function (sel) {
      $(sel).addEventListener("input", function () {
        dirty = true;
        renderPreview();
        if (!busy) setStatus("有未发布的修改");
      });
    });

    $("#btn-image").addEventListener("click", function () {
      $("#file-image").click();
    });
    $("#file-image").addEventListener("change", function () {
      if (this.files && this.files[0]) uploadImage(this.files[0]);
      this.value = "";
    });

    window.addEventListener("beforeunload", function (e) {
      if (dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    bind();
    fill(null);
    loadCfg();
    if (cfg) {
      $("#c-owner").value = cfg.owner || "";
      $("#c-repo").value = cfg.repo || "";
      $("#c-branch").value = cfg.branch || "main";
      $("#c-token").value = cfg.token || "";
    }
    if (cfgReady()) loadPosts();
    else {
      setStatus("未连接 GitHub，点「设置」开始", "err");
      openModal();
    }
  });
})();
