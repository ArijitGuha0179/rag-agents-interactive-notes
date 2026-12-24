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

/* Highlighter (25 Dec 2026): select text → pick a colour; click a highlight to add a note or remove it.
   Saved in localStorage "ragn-hl" as {id, sec, start, end, quote, color, note, t}; offsets count characters
   of the section's readable text (SVG and rendered maths are skipped). */
(() => {
  const KEY = "ragn-hl", COLORS = ["yellow", "green", "pink", "blue"];
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; } };
  let hls = load();
  const save = () => { localStorage.setItem(KEY, JSON.stringify(hls)); refreshCount(); if (panel.classList.contains("open")) drawPanel(); };
  const SKIP = "svg, .katex, script, style, textarea, input, button, select, #hl-bar, .widget canvas";

  const textNodes = root => {
    const out = [], w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: n => (n.parentElement && n.parentElement.closest(SKIP)) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    for (let n; (n = w.nextNode());) out.push(n);
    return out;
  };
  const secText = sec => textNodes(sec).map(n => n.data).join("");

  function rangeToOffsets(range, sec) {
    let pos = 0, start = -1, end = -1;
    for (const n of textNodes(sec)) {
      const len = n.data.length;
      if (range.intersectsNode(n)) {
        const a = n === range.startContainer ? range.startOffset : 0;
        const b = n === range.endContainer ? range.endOffset : len;
        if (a < b) { if (start < 0) start = pos + a; end = pos + b; }
      }
      pos += len;
    }
    return start < 0 ? null : { start, end };
  }

  function wrap(h, sec) {
    let pos = 0;
    for (const n of textNodes(sec)) {
      const len = n.data.length, a = Math.max(h.start - pos, 0), b = Math.min(h.end - pos, len);
      pos += len;
      if (a >= b) continue;
      let node = n;
      if (a > 0) node = node.splitText(a);
      if (b - a < node.data.length) node.splitText(b - a);
      if (!node.data.trim()) continue;          // don't paint whitespace between blocks
      const m = document.createElement("mark");
      m.className = "hl hl-" + h.color + (h.note ? " has-note" : "");
      m.dataset.hl = h.id;
      if (h.note) m.title = h.note;
      node.parentNode.insertBefore(m, node); m.appendChild(node);
      if (pos >= h.end) break;
    }
  }
  function unwrap(id) {
    document.querySelectorAll(`mark.hl[data-hl="${id}"]`).forEach(m => {
      const p = m.parentNode; while (m.firstChild) p.insertBefore(m.firstChild, m); p.removeChild(m); p.normalize();
    });
  }
  function restore(h) {                           // re-find the text even if the notes were edited since
    const sec = document.getElementById(h.sec); if (!sec) return false;
    const txt = secText(sec);
    if (txt.slice(h.start, h.end) !== h.quote) {
      let best = -1, i = txt.indexOf(h.quote);
      while (i >= 0) { if (best < 0 || Math.abs(i - h.start) < Math.abs(best - h.start)) best = i; i = txt.indexOf(h.quote, i + 1); }
      if (best < 0) return false;
      h.start = best; h.end = best + h.quote.length;
    }
    wrap(h, sec); return true;
  }

  /* floating bar */
  const bar = document.createElement("div");
  bar.id = "hl-bar";
  bar.innerHTML = COLORS.map(c => `<button class="hl-dot hl-${c}" data-c="${c}" title="${c}"></button>`).join("") +
    `<button class="hl-act" data-a="note" title="add or edit a note">📝</button><button class="hl-act" data-a="del" title="remove highlight">🗑</button>` +
    `<div class="hl-note"><textarea rows="3" placeholder="Your note…"></textarea><button class="hl-act" data-a="savenote">Save note</button></div>`;
  let pending = null, current = null;            // pending: new selection; current: clicked highlight id
  const hideBar = () => { bar.classList.remove("show", "edit", "noting"); pending = current = null; };
  function showBar(rect, mode) {
    bar.classList.add("show"); bar.classList.toggle("edit", mode === "edit"); bar.classList.remove("noting");
    const w = bar.offsetWidth, x = Math.min(Math.max(rect.left + rect.width / 2 - w / 2 + scrollX, 8 + scrollX), scrollX + innerWidth - w - 8);
    let y = rect.top + scrollY - bar.offsetHeight - 10;
    if (rect.top < 120) y = rect.bottom + scrollY + 10;    // keep it below the fixed top bar
    bar.style.left = x + "px"; bar.style.top = y + "px";
  }

  function onSelect() {
    const sel = getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return;
    const range = sel.getRangeAt(0), anc = range.commonAncestorContainer;
    const el = anc.nodeType === 1 ? anc : anc.parentElement;
    if (el.closest("#hl-bar, #hl-panel, #sidebar, #topbar, input, textarea")) return;
    const startEl = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
    const sec = startEl.closest("section.stage"); if (!sec || !sec.id) return;
    const off = rangeToOffsets(range, sec); if (!off) return;
    const quote = secText(sec).slice(off.start, off.end);
    if (!quote.trim()) return;
    pending = { sec: sec.id, ...off, quote }; current = null;
    showBar(range.getBoundingClientRect(), "new");
  }

  bar.addEventListener("mousedown", e => { if (!e.target.closest("textarea")) e.preventDefault(); });   // keep the selection
  bar.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.c) {
      if (pending) {
        const h = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ...pending, color: b.dataset.c, note: "", t: Date.now() };
        hls.push(h); wrap(h, document.getElementById(h.sec)); getSelection().removeAllRanges(); save(); hideBar();
      } else if (current) {
        const h = hls.find(x => x.id === current); h.color = b.dataset.c;
        document.querySelectorAll(`mark.hl[data-hl="${h.id}"]`).forEach(m => m.className = "hl hl-" + h.color + (h.note ? " has-note" : ""));
        save(); hideBar();
      }
    } else if (b.dataset.a === "del" && current) {
      unwrap(current); hls = hls.filter(x => x.id !== current); save(); hideBar();
    } else if (b.dataset.a === "note" && current) {
      bar.classList.add("noting"); const ta = bar.querySelector("textarea");
      ta.value = (hls.find(x => x.id === current) || {}).note || ""; ta.focus();
    } else if (b.dataset.a === "savenote" && current) {
      const h = hls.find(x => x.id === current); h.note = bar.querySelector("textarea").value.trim();
      document.querySelectorAll(`mark.hl[data-hl="${h.id}"]`).forEach(m => { m.classList.toggle("has-note", !!h.note); m.title = h.note; });
      save(); hideBar();
    }
  });

  document.addEventListener("mouseup", e => { if (!e.target.closest("#hl-bar")) setTimeout(onSelect, 0); });
  document.addEventListener("touchend", e => { if (!e.target.closest("#hl-bar")) setTimeout(onSelect, 350); });
  document.addEventListener("click", e => {
    if (e.target.closest("#hl-bar")) return;
    const m = e.target.closest("mark.hl");
    if (m && getSelection().isCollapsed) { pending = null; current = m.dataset.hl; showBar(m.getBoundingClientRect(), "edit"); return; }
    if (!pending) hideBar();
  });
  document.addEventListener("selectionchange", () => { if (pending && getSelection().isCollapsed) hideBar(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") { hideBar(); panel.classList.remove("open"); } });

  /* "Highlights" panel */
  const panel = document.createElement("aside");
  panel.id = "hl-panel";
  const esc = s => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const secTitle = id => { const h = document.querySelector(`#${CSS.escape(id)} h2`); return h ? h.textContent.trim() : id; };
  let filter = "all";
  function drawPanel() {
    const order = [...document.querySelectorAll("section.stage")].map(s => s.id);
    const list = hls.filter(h => filter === "all" || h.color === filter)
      .sort((a, b) => order.indexOf(a.sec) - order.indexOf(b.sec) || a.start - b.start);
    let html = `<div class="hl-ph"><b>Highlights (${hls.length})</b><button data-p="close" title="close">✕</button></div>
      <div class="hl-filt"><button data-f="all" class="${filter === "all" ? "on" : ""}">all</button>${COLORS.map(c => `<button data-f="${c}" class="hl-dot hl-${c} ${filter === c ? "on" : ""}" title="${c}"></button>`).join("")}</div>`;
    if (!list.length) html += `<p class="hl-empty">No highlights yet. Select any text in the notes and pick a colour.</p>`;
    let last = "";
    for (const h of list) {
      if (h.sec !== last) { html += `<div class="hl-sec">${esc(secTitle(h.sec))}</div>`; last = h.sec; }
      html += `<div class="hl-item hl-b-${h.color}" data-go="${h.id}"><div class="hl-q">${esc(h.quote.length > 220 ? h.quote.slice(0, 220) + "…" : h.quote)}</div>${h.note ? `<div class="hl-n">📝 ${esc(h.note)}</div>` : ""}</div>`;
    }
    html += `<div class="hl-foot"><button data-p="export">Export as Markdown</button><button data-p="clear">Clear all</button></div>`;
    panel.innerHTML = html;
  }
  panel.addEventListener("click", e => {
    const b = e.target.closest("button"), it = e.target.closest(".hl-item");
    if (b && b.dataset.f) { filter = b.dataset.f; drawPanel(); return; }
    if (b && b.dataset.p === "close") { panel.classList.remove("open"); return; }
    if (b && b.dataset.p === "clear") {
      if (hls.length && confirm(`Remove all ${hls.length} highlights? This can't be undone.`)) { hls.forEach(h => unwrap(h.id)); hls = []; save(); }
      return;
    }
    if (b && b.dataset.p === "export") {
      const order = [...document.querySelectorAll("section.stage")].map(s => s.id);
      let md = "# My highlights: RAG and AI Agents notes\n", last = "";
      [...hls].sort((a, b) => order.indexOf(a.sec) - order.indexOf(b.sec) || a.start - b.start).forEach(h => {
        if (h.sec !== last) { md += `\n## ${secTitle(h.sec)}\n\n`; last = h.sec; }
        md += `> ${h.quote.replace(/\s+/g, " ").trim()}\n` + (h.note ? `\nNote: ${h.note}\n` : "") + "\n";
      });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([md], { type: "text/markdown" })); a.download = "rag-notes-highlights.md"; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      return;
    }
    if (it) {
      const m = document.querySelector(`mark.hl[data-hl="${it.dataset.go}"]`); if (!m) return;
      const d = m.closest("details"); if (d) d.open = true;
      m.scrollIntoView({ block: "center" });
      document.querySelectorAll(`mark.hl[data-hl="${it.dataset.go}"]`).forEach(x => { x.classList.remove("flash"); void x.offsetWidth; x.classList.add("flash"); });
    }
  });
  const btn = document.createElement("button");
  btn.id = "hlbtn"; btn.title = "your highlights and notes";
  const refreshCount = () => { btn.textContent = `🖍 Highlights${hls.length ? " (" + hls.length + ")" : ""}`; };
  btn.onclick = () => { panel.classList.toggle("open"); if (panel.classList.contains("open")) drawPanel(); };

  function init() {
    document.body.append(bar, panel);
    const dark = document.getElementById("darkbtn");
    dark ? dark.before(btn) : document.getElementById("topbar")?.append(btn);
    const lost = hls.filter(h => !restore(h)).length;
    if (lost) console.warn(`highlighter: ${lost} highlight(s) could not be placed (text changed)`);
    hls.sort((a, b) => a.t - b.t); refreshCount();
    localStorage.setItem(KEY, JSON.stringify(hls));   // keep any re-anchored offsets
  }
  // wait until KaTeX has rendered, so offsets are taken on the final text
  window.addEventListener("load", () => setTimeout(init, 60));
})();
