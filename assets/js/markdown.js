/* 极简 Markdown 渲染器（无依赖）
   支持：# 标题、**加粗**、*强调*、`代码`、```代码块```、
   - 无序列表、1. 有序列表、> 引用、--- 分隔线、[链接](url)、![图片](url)
*/
(function () {
  function esc(s) {
    return s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function inline(s) {
    var out = esc(s);
    out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
    out = out.replace(
      /!\[([^\]]*)\]\(([^)\s]+)\)/g,
      '<img alt="$1" src="$2" loading="lazy">'
    );
    out = out.replace(
      /\[([^\]]+)\]\(([^)\s]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
    );
    out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    out = out.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
    return out;
  }

  function render(src) {
    if (!src) return "";
    var text = String(src).replace(/\r\n/g, "\n").trim();
    var blocks = text.split(/\n{2,}/);
    var html = "";

    for (var i = 0; i < blocks.length; i++) {
      var b = blocks[i].trim();
      if (!b) continue;

      // 代码块
      if (/^```/.test(b)) {
        var body = b.replace(/^```[^\n]*\n?/, "").replace(/```$/, "");
        html += "<pre><code>" + esc(body.replace(/\n$/, "")) + "</code></pre>";
        continue;
      }

      // 标题
      var h = b.match(/^(#{1,4})\s+([\s\S]*)$/);
      if (h && h[2].indexOf("\n") === -1) {
        var lv = Math.min(h[1].length + 1, 4);
        html += "<h" + lv + ">" + inline(h[2]) + "</h" + lv + ">";
        continue;
      }

      // 分隔线
      if (/^(-{3,}|\*{3,})$/.test(b)) {
        html += "<hr>";
        continue;
      }

      var lines = b.split("\n");

      // 引用
      if (/^>\s?/.test(lines[0])) {
        var q = lines
          .map(function (l) {
            return l.replace(/^>\s?/, "");
          })
          .join("\n")
          .trim();
        html += "<blockquote>" + render(q) + "</blockquote>";
        continue;
      }

      // 无序列表
      if (/^[-*+]\s+/.test(lines[0])) {
        var ul = lines
          .filter(function (l) {
            return /^[-*+]\s+/.test(l);
          })
          .map(function (l) {
            return "<li>" + inline(l.replace(/^[-*+]\s+/, "")) + "</li>";
          })
          .join("");
        html += "<ul>" + ul + "</ul>";
        continue;
      }

      // 有序列表
      if (/^\d+\.\s+/.test(lines[0])) {
        var ol = lines
          .filter(function (l) {
            return /^\d+\.\s+/.test(l);
          })
          .map(function (l) {
            return "<li>" + inline(l.replace(/^\d+\.\s+/, "")) + "</li>";
          })
          .join("");
        html += "<ol>" + ol + "</ol>";
        continue;
      }

      // 段落
      html += "<p>" + lines.map(inline).join("<br>") + "</p>";
    }

    return html;
  }

  window.mdToHtml = render;
})();
