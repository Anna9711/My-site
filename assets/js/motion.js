/* 动效层：滚动进度、首屏退场、光标光晕、数字滚动、方法论连线 */
(function () {
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var finePointer = window.matchMedia("(pointer: fine)").matches;

  function clamp(v, a, b) {
    return Math.min(b, Math.max(a, v));
  }

  var hero = document.querySelector(".hero");
  var bar = document.querySelector(".progress__bar");
  var methodWrap = document.querySelector(".method-wrap");
  var ticking = false;

  function onFrame() {
    var y = window.pageYOffset || document.documentElement.scrollTop;
    var docH = document.documentElement.scrollHeight - window.innerHeight;

    if (bar) {
      bar.style.transform = "scaleX(" + (docH > 0 ? clamp(y / docH, 0, 1) : 0) + ")";
    }

    if (hero && !reduceMotion) {
      var exit = clamp(y / Math.max(1, hero.offsetHeight * 0.85), 0, 1);
      hero.style.setProperty("--hero-exit", exit.toFixed(3));
    }

    if (methodWrap) {
      var r = methodWrap.getBoundingClientRect();
      var vh = window.innerHeight;
      var p = clamp((vh * 0.86 - r.top) / Math.max(1, r.height + vh * 0.18), 0, 1);
      methodWrap.style.setProperty("--method-progress", p.toFixed(3));
    }

    ticking = false;
  }

  function requestFrame() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(onFrame);
  }

  window.addEventListener("scroll", requestFrame, { passive: true });
  window.addEventListener("resize", requestFrame);
  requestFrame();

  /* 光标光晕：只改 CSS 变量，不触发重排 */
  var spot = document.querySelector(".hero__spot");
  if (hero && spot && finePointer && !reduceMotion) {
    var tx = 72;
    var ty = 22;
    var cx = 72;
    var cy = 22;
    var raf = null;

    var loop = function () {
      cx += (tx - cx) * 0.08;
      cy += (ty - cy) * 0.08;
      spot.style.setProperty("--mx", cx.toFixed(2) + "%");
      spot.style.setProperty("--my", cy.toFixed(2) + "%");
      if (Math.abs(tx - cx) > 0.12 || Math.abs(ty - cy) > 0.12) {
        raf = requestAnimationFrame(loop);
      } else {
        raf = null;
      }
    };

    hero.addEventListener("pointermove", function (e) {
      var r = hero.getBoundingClientRect();
      tx = ((e.clientX - r.left) / r.width) * 100;
      ty = ((e.clientY - r.top) / r.height) * 100;
      if (!spot.classList.contains("is-on")) spot.classList.add("is-on");
      if (!raf) raf = requestAnimationFrame(loop);
    });

    hero.addEventListener("pointerleave", function () {
      spot.classList.remove("is-on");
    });
  }

  /* 数字滚动：进入视口一次，1200ms easeOutExpo */
  function countUp(el) {
    var target = parseFloat(el.getAttribute("data-count"));
    var dec = parseInt(el.getAttribute("data-dec") || "0", 10);
    var suffix = el.getAttribute("data-suffix") || "";
    var start = performance.now();
    var dur = 1200;

    function tick(now) {
      var p = Math.min(1, (now - start) / dur);
      var eased = 1 - Math.pow(2, -10 * p);
      el.textContent = (target * eased).toFixed(dec) + suffix;
      if (p < 1) requestAnimationFrame(tick);
      else el.textContent = target.toFixed(dec) + suffix;
    }
    requestAnimationFrame(tick);
  }

  var counters = document.querySelectorAll("[data-count]");
  if (counters.length) {
    if (reduceMotion || !("IntersectionObserver" in window)) {
      Array.prototype.forEach.call(counters, function (el) {
        el.textContent =
          parseFloat(el.getAttribute("data-count")).toFixed(
            parseInt(el.getAttribute("data-dec") || "0", 10)
          ) + (el.getAttribute("data-suffix") || "");
      });
    } else {
      var cio = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (en) {
            if (en.isIntersecting) {
              countUp(en.target);
              cio.unobserve(en.target);
            }
          });
        },
        { threshold: 0.4 }
      );
      Array.prototype.forEach.call(counters, function (el) {
        cio.observe(el);
      });
    }
  }
})();
