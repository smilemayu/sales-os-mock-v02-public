/* 営業強化OS 3画面モック：SVGグラフ（外部ライブラリなし）
 * 約束：値なし（未入力・集計不可など）は棒・点を描かず、その位置に状態の文言を出す。0 は 0 として描く。
 * 系列は色と形（実績＝塗り、目標＝斜線の枠、選択支店＝四角の点、全社＝丸の点）で区別し、凡例に文字を出す。 */
(function (root) {
  "use strict";
  const C = {};
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const COLORS = { actual: "#2563eb", target: "#64748b", main: "#111827", select: "#b45309", sub: "#94a3b8" };
  let uid = 0;

  function niceMax(v) {
    if (v <= 0) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
    return 10 * p;
  }
  function ticks(max) {
    // 件数なので目盛りは整数にする
    let n = 4;
    for (const k of [4, 5, 2, 3]) { if (Number.isInteger(max / k)) { n = k; break; } }
    if (max <= 5 && Number.isInteger(max)) n = max;
    const out = []; for (let i = 0; i <= n; i++) out.push(max * i / n); return out;
  }
  const fmtTick = v => (Math.round(v * 10) / 10).toString();

  function legendHtml(series) {
    return '<div class="legend">' + series.map(s => {
      let sw;
      if (s.kind === "target") sw = `<span class="sw" style="border:1.5px solid ${COLORS.target};background:repeating-linear-gradient(45deg,#fff 0 2px,#cbd5e1 2px 4px)"></span>`;
      else if (s.kind === "line") sw = `<span class="sw" style="height:3px;background:${s.color}"></span>`;
      else sw = `<span class="sw" style="background:${s.color || COLORS.actual}"></span>`;
      return `<span>${sw}${esc(s.name)}</span>`;
    }).join("") + "</div>";
  }

  /**
   * 集合棒グラフ
   * opt = { categories:[{id,label}], series:[{name, kind:'actual'|'target', values:[{value:number|null,label:string}]}],
   *         horizontal:bool, unit:'件', selectedId, onSelect(id), height, title }
   */
  C.bar = function (el, opt) {
    const id = "c" + (++uid);
    const W = Math.max(280, Math.round(el.clientWidth || 600));
    const cats = opt.categories, S = opt.series, nS = S.length;
    const allVals = S.flatMap(s => s.values.map(v => v.value)).filter(v => typeof v === "number");
    const max = opt.max || niceMax(Math.max(2, ...allVals));
    const tk = ticks(max);
    let svg = "";
    const defs = `<defs><pattern id="h${id}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#fff"/><line x1="0" y1="0" x2="0" y2="6" stroke="#cbd5e1" stroke-width="3"/></pattern></defs>`;
    const barStyle = s => s.kind === "target"
      ? `fill="url(#h${id})" stroke="${COLORS.target}" stroke-width="1.5"`
      : `fill="${s.color || COLORS.actual}"`;
    let H;
    if (opt.horizontal) {
      const padL = opt.padLeft || 96, padR = 70, padT = 8, padB = 26;
      const band = Math.max(28, 12 + nS * 16);
      H = padT + padB + band * cats.length;
      const pw = W - padL - padR;
      const x = v => padL + pw * v / max;
      tk.forEach(t => { svg += `<line x1="${x(t)}" y1="${padT}" x2="${x(t)}" y2="${H - padB}" stroke="#eef0f3"/><text x="${x(t)}" y="${H - padB + 16}" font-size="11" fill="#6b7280" text-anchor="middle">${fmtTick(t)}</text>`; });
      svg += `<text x="${W - padR + 4}" y="${H - padB + 16}" font-size="11" fill="#6b7280">（${esc(opt.unit || "件")}）</text>`;
      cats.forEach((c, i) => {
        const y0 = padT + band * i;
        const sel = opt.selectedId && opt.selectedId === c.id;
        if (sel) svg += `<rect x="0" y="${y0 + 1}" width="${W}" height="${band - 2}" fill="#fff4e5"/>`;
        svg += `<text class="bar" data-id="${esc(c.id)}" x="${padL - 6}" y="${y0 + band / 2 + 4}" font-size="12" text-anchor="end" fill="${sel ? COLORS.select : "#374151"}" font-weight="${sel ? 700 : 400}">${sel ? "▶ " : ""}${esc(c.label)}</text>`;
        const bh = Math.min(14, (band - 10) / nS);
        S.forEach((s, j) => {
          const v = s.values[i];
          const y = y0 + (band - bh * nS) / 2 + bh * j;
          if (v && typeof v.value === "number") {
            svg += `<rect class="bar" data-id="${esc(c.id)}" x="${padL}" y="${y}" width="${Math.max(0.5, x(v.value) - padL)}" height="${bh - 2}" ${barStyle(s)}><title>${esc(c.label + " " + s.name + "：" + v.value + (opt.unit || "件"))}</title></rect>`;
            svg += `<text x="${x(v.value) + 4}" y="${y + bh - 4}" font-size="11" fill="#374151">${v.value}</text>`;
          } else if (v && v.label === "") {
          } else {
            svg += `<text class="bar" data-id="${esc(c.id)}" x="${padL + 4}" y="${y + bh - 4}" font-size="11" fill="#6b21a8" font-weight="700">${esc(s.name)}：${esc(v ? v.label : "値なし")}</text>`;
          }
        });
      });
      svg += `<line x1="${padL}" y1="${padT}" x2="${padL}" y2="${H - padB}" stroke="#9ca3af"/>`;
    } else {
      const padL = 40, padR = 12, padT = 18, padB = opt.padBottom || 44;
      H = opt.height || 240;
      const ph = H - padT - padB, pw = W - padL - padR;
      const y = v => padT + ph - ph * v / max;
      const band = pw / cats.length;
      tk.forEach(t => { svg += `<line x1="${padL}" y1="${y(t)}" x2="${W - padR}" y2="${y(t)}" stroke="#eef0f3"/><text x="${padL - 6}" y="${y(t) + 4}" font-size="11" fill="#6b7280" text-anchor="end">${fmtTick(t)}</text>`; });
      svg += `<text x="4" y="${padT - 6}" font-size="11" fill="#6b7280">（${esc(opt.unit || "件")}）</text>`;
      cats.forEach((c, i) => {
        const x0 = padL + band * i;
        const sel = opt.selectedId && opt.selectedId === c.id;
        if (sel) svg += `<rect x="${x0 + 1}" y="${padT}" width="${band - 2}" height="${ph + padB - 4}" fill="#fff4e5"/>`;
        const bw = Math.min(30, (band - 12) / nS);
        S.forEach((s, j) => {
          const v = s.values[i];
          const xb = x0 + (band - bw * nS) / 2 + bw * j;
          if (v && typeof v.value === "number") {
            svg += `<rect class="bar" data-id="${esc(c.id)}" x="${xb}" y="${y(v.value)}" width="${bw - 3}" height="${Math.max(0.5, y(0) - y(v.value))}" ${barStyle(s)}><title>${esc(c.label + " " + s.name + "：" + v.value + (opt.unit || "件"))}</title></rect>`;
            svg += `<text x="${xb + (bw - 3) / 2}" y="${y(v.value) - 3}" font-size="11" fill="#374151" text-anchor="middle">${v.value}</text>`;
          } else if (v && v.label === "") {
          } else {
            svg += `<text class="bar" data-id="${esc(c.id)}" x="${xb + (bw - 3) / 2}" y="${y(0) - 6}" font-size="10" fill="#6b21a8" font-weight="700" text-anchor="middle" writing-mode="tb">${esc(v ? v.label : "値なし")}</text>`;
          }
        });
        const lines = String(c.label).split("\n");
        lines.forEach((ln, k) => {
          svg += `<text class="bar" data-id="${esc(c.id)}" x="${x0 + band / 2}" y="${H - padB + 16 + k * 14}" font-size="12" text-anchor="middle" fill="${sel ? COLORS.select : "#374151"}" font-weight="${sel ? 700 : 400}">${k === 0 && sel ? "▲ " : ""}${esc(ln)}</text>`;
        });
      });
      svg += `<line x1="${padL}" y1="${y(0)}" x2="${W - padR}" y2="${y(0)}" stroke="#9ca3af"/>`;
    }
    el.innerHTML = `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opt.title || "棒グラフ")}">${defs}${svg}</svg></div>` + legendHtml(S);
    if (opt.onSelect) el.querySelectorAll(".bar").forEach(b => b.addEventListener("click", () => opt.onSelect(b.getAttribute("data-id"))));
  };

  /**
   * 折れ線グラフ
   * opt = { categories:[label], series:[{name, values:[{value,label}], style:'main'|'select'|'sub'}], unit, onSelect(index), selectedIndex, height, max }
   * max を省くと値から目盛りの上限を決める。上限は C.lineMax(series) で事前に知ることができる
   * 値なしの点は描かず、線を切る。値なしの理由はグラフ下に文字で出す。
   */
  C.line = function (el, opt) {
    const W = Math.max(280, Math.round(el.clientWidth || 600));
    const H = opt.height || 220;
    const padL = 40, padR = 16, padT = 18, padB = 30;
    const cats = opt.categories;
    const all = opt.series.flatMap(s => s.values.map(v => v.value)).filter(v => typeof v === "number");
    const max = opt.max || niceMax(Math.max(2, ...all));
    const ph = H - padT - padB, pw = W - padL - padR;
    const x = i => padL + (cats.length === 1 ? pw / 2 : pw * i / (cats.length - 1));
    const y = v => padT + ph - ph * v / max;
    let svg = "";
    ticks(max).forEach(t => { svg += `<line x1="${padL}" y1="${y(t)}" x2="${W - padR}" y2="${y(t)}" stroke="#eef0f3"/><text x="${padL - 6}" y="${y(t) + 4}" font-size="11" fill="#6b7280" text-anchor="end">${fmtTick(t)}</text>`; });
    svg += `<text x="4" y="${padT - 6}" font-size="11" fill="#6b7280">（${esc(opt.unit || "件")}）</text>`;
    cats.forEach((c, i) => {
      const sel = opt.selectedIndex === i;
      if (sel) svg += `<rect x="${x(i) - 18}" y="${padT}" width="36" height="${ph}" fill="#fff4e5"/>`;
      svg += `<text class="pt" data-i="${i}" x="${x(i)}" y="${H - 10}" font-size="12" text-anchor="middle" fill="${sel ? COLORS.select : "#374151"}" font-weight="${sel ? 700 : 400}">${esc(c)}</text>`;
    });
    const missing = [];
    const order = ["sub", "main", "select"];
    const ser = opt.series.slice().sort((a, b) => order.indexOf(a.style) - order.indexOf(b.style));
    ser.forEach(s => {
      const color = s.color || COLORS[s.style] || COLORS.actual;
      const w = s.style === "sub" ? 1.5 : 3;
      let d = "", pen = false;
      s.values.forEach((v, i) => {
        if (v && typeof v.value === "number") { d += (pen ? "L" : "M") + x(i) + " " + y(v.value) + " "; pen = true; }
        else { pen = false; missing.push(`${s.name} ${cats[i]}：${v ? v.label : "値なし"}`); }
      });
      svg += `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" ${s.dash ? 'stroke-dasharray="5 4"' : ""}/>`;
      s.values.forEach((v, i) => {
        if (!(v && typeof v.value === "number")) return;
        if (s.style === "select") svg += `<rect class="pt" data-i="${i}" x="${x(i) - 4.5}" y="${y(v.value) - 4.5}" width="9" height="9" fill="${color}"><title>${esc(s.name + " " + cats[i] + "：" + v.value + (opt.unit || "件"))}</title></rect>`;
        else svg += `<circle class="pt" data-i="${i}" cx="${x(i)}" cy="${y(v.value)}" r="${s.style === "sub" ? 3 : 4.5}" fill="${s.style === "sub" ? "#fff" : color}" stroke="${color}" stroke-width="1.5"><title>${esc(s.name + " " + cats[i] + "：" + v.value + (opt.unit || "件"))}</title></circle>`;
        if (s.style !== "sub") svg += `<text x="${x(i)}" y="${y(v.value) - 8}" font-size="11" text-anchor="middle" fill="${color}" font-weight="700">${v.value}</text>`;
      });
    });
    const legend = legendHtml(opt.series.map(s => ({ name: s.name, kind: "line", color: s.color || COLORS[s.style] || COLORS.actual })));
    const miss = missing.length ? `<div class="note">描いていない点：${missing.map(esc).join("／")}</div>` : "";
    el.innerHTML = `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opt.title || "折れ線グラフ")}">${svg}</svg></div>` + legend + miss;
    if (opt.onSelect) el.querySelectorAll(".pt").forEach(p => { p.style.cursor = "pointer"; p.addEventListener("click", () => opt.onSelect(+p.getAttribute("data-i"))); });
  };
  /** 折れ線の目盛り上限（C.line が使うのと同じ計算）。見出しに縦軸の範囲を書くために使う */
  C.lineMax = series => niceMax(Math.max(2, ...series.flatMap(s => s.values.map(v => v.value)).filter(v => typeof v === "number")));
  C.COLORS = COLORS;
  C.niceMax = niceMax;
  root.Charts = C;
})(window);
