/* Additions (22 Dec 2026): scored quizzes, progress tracker, study-order checklist.
   Loaded after app.js; its DOMContentLoaded handler runs after app.js's, so it re-binds the quiz buttons. */
(() => {
  const Q = s => [...document.querySelectorAll(s)];
  const STORE = "ragn-quiz2";
  const load = () => { try { return JSON.parse(localStorage.getItem(STORE) || "{}"); } catch { return {}; } };
  const save = s => localStorage.setItem(STORE, JSON.stringify(s));

  function quizKey(quiz, i) {
    const sec = quiz.closest("section.stage");
    return (sec ? sec.id : "x") + ":" + i;
  }

  function initScoredQuizzes() {
    const state = load();
    const perSection = {};
    Q(".quiz").forEach(quiz => {
      const sec = quiz.closest("section.stage"); const sid = sec ? sec.id : "x";
      perSection[sid] = (perSection[sid] || 0) + 1;
      const key = quizKey(quiz, perSection[sid]);
      quiz.dataset.qkey = key;
      const qbs = [...quiz.querySelectorAll(".qblock")];
      const qt = quiz.querySelector(".qt");
      const badge = document.createElement("span"); badge.className = "qscore";
      if (qt) qt.after(badge); else quiz.prepend(badge);
      const st = state[key] || (state[key] = {});
      const paint = () => {
        const answered = Object.keys(st).length;
        const right = qbs.filter((b, i) => st[i] !== undefined && +st[i] === +b.dataset.ans).length;
        badge.innerHTML = `Score <b>${right}/${qbs.length}</b> · answered ${answered}/${qbs.length}<button type="button">reset</button>`;
        badge.querySelector("button").onclick = () => {
          for (const k of Object.keys(st)) delete st[k];
          save(state);
          qbs.forEach(b => { b.querySelectorAll(".opt").forEach(o => o.classList.remove("right", "wrong")); const ex = b.querySelector(".expl"); if (ex) ex.style.display = "none"; });
          paint(); document.dispatchEvent(new CustomEvent("quizchange"));
        };
      };
      const show = (b, pick) => {
        const ans = +b.dataset.ans; const opts = [...b.querySelectorAll(".opt")]; const ex = b.querySelector(".expl");
        opts.forEach(o => o.classList.remove("right", "wrong"));
        if (opts[pick]) opts[pick].classList.add(pick === ans ? "right" : "wrong");
        if (opts[ans]) opts[ans].classList.add("right");
        if (ex) ex.style.display = "block";
      };
      qbs.forEach((b, i) => {
        [...b.querySelectorAll(".opt")].forEach((o, j) => {
          o.onclick = () => {
            if (st[i] === undefined) { st[i] = j; save(state); }   // the first answer is the one scored
            show(b, j); paint(); document.dispatchEvent(new CustomEvent("quizchange"));
          };
        });
        if (st[i] !== undefined) show(b, +st[i]);
      });
      paint();
    });
    save(state);
  }

  function sectionScores() {
    const state = load(); const out = {};
    Q(".quiz").forEach(quiz => {
      const sec = quiz.closest("section.stage"); if (!sec) return;
      const st = state[quiz.dataset.qkey] || {};
      const qbs = [...quiz.querySelectorAll(".qblock")];
      const o = out[sec.id] || (out[sec.id] = { right: 0, answered: 0, total: 0 });
      o.total += qbs.length;
      qbs.forEach((b, i) => { if (st[i] !== undefined) { o.answered++; if (+st[i] === +b.dataset.ans) o.right++; } });
    });
    return out;
  }

  function initTracker() {
    const box = document.getElementById("tracker"); if (!box) return;
    const draw = () => {
      const done = (() => { try { return JSON.parse(localStorage.getItem("ragn-done") || "{}"); } catch { return {}; } })();
      const sc = sectionScores();
      let tr = 0, ta = 0, tt = 0, und = 0, n = 0;
      const rows = Q("section.stage").map(sec => {
        const h2 = sec.querySelector("h2"); const s = sc[sec.id] || { right: 0, answered: 0, total: 0 };
        tr += s.right; ta += s.answered; tt += s.total; n++; if (done[sec.id]) und++;
        const pct = s.total ? Math.round(100 * s.right / s.total) : 0;
        return `<tr><td><a href="#${sec.id}">${h2 ? h2.textContent : sec.id}</a></td><td>${done[sec.id] ? '<span class="ok">✓</span>' : ""}</td>` +
          `<td>${s.total ? `${s.right}/${s.total}` : "–"}</td><td>${s.total ? `<div class="bar2"><i style="width:${pct}%"></i></div>` : ""}</td></tr>`;
      }).join("");
      box.querySelector(".trk").innerHTML =
        `<p><b>${und}/${n}</b> stages marked understood · quiz score <b>${tr}/${tt}</b> (${ta} answered). Saved in this browser only.</p>` +
        `<table><tr><th>Stage</th><th>Understood</th><th>Quiz</th><th></th></tr>${rows}</table>`;
    };
    document.addEventListener("quizchange", draw);
    document.addEventListener("change", e => { if (e.target.closest(".understood")) setTimeout(draw, 0); });
    draw();
  }

  function initStudyOrder() {
    const KEY = "ragn-study";
    const st = (() => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } })();
    Q(".studyorder input[data-k]").forEach(i => {
      i.checked = !!st[i.dataset.k];
      i.onchange = () => { st[i.dataset.k] = i.checked; localStorage.setItem(KEY, JSON.stringify(st)); };
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    initScoredQuizzes(); initTracker(); initStudyOrder();
    Q(".papers a, .lsrc a").forEach(a => { a.target = "_blank"; a.rel = "noopener"; });
  });
})();
