/* 営業強化OS 3画面モック：画面共通の表示処理 */
(function (root) {
  "use strict";
  const M = root.Model;
  const U = {};
  U.esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  U.$ = (sel, el) => (el || document).querySelector(sel);
  U.$$ = (sel, el) => Array.from((el || document).querySelectorAll(sel));

  /** セル表示：値は「n件」、値なしは状態語。data-* に詳細を持たせ、クリックで詳細ダイアログ */
  U.val = function (c, opt) {
    opt = opt || {};
    const det = opt.detail ? ` data-detail="${U.esc(JSON.stringify(opt.detail))}"` : "";
    const cls = opt.detail ? " clickable" : "";
    if (c.kind === "value") return `<span class="vv${cls}"${det}><span class="num">${c.value}</span><span class="unit">件</span></span>`;
    if (c.kind === "none") return `<span class="state none${cls}"${det}>${U.esc(c.label)}</span>`;
    return `<span class="state${cls}"${det}>${U.esc(c.label)}</span>`;
  };
  U.pt = c => ({ value: c.kind === "value" ? c.value : null, label: c.label });

  /** 詳細情報（数値の出所と状態） */
  U.detailFor = function (scope, period, metric, which, extra) {
    return Object.assign({ 対象: scope, 期間: period, 指標: M.metricLabel(metric) + "（" + metric + "）", 区分: which === "T" ? "目標" : "実績" }, extra || {});
  };
  U.cellDetail = function (rep, period, metric, which) {
    const c = M.cell(rep, period, metric, which);
    const r = M.repById[rep];
    return U.detailFor(r.name, period, metric, which, {
      表示: c.label, 状態: c.kind === "value" ? "値あり" : c.label,
      状態の意味: c.kind === "value" ? "数値が入力されている（0を含む）" : (M.statusMeaning[c.status] || "原本に該当する項目がない"),
      入力元: c.src ? "KPIサンプル v0.4『" + c.src + "』" : "—"
    });
  };
  U.aggDetail = function (scopeLabel, res, period, metric, which, rule) {
    return U.detailFor(scopeLabel, period, metric, which, { 表示: res.label, 集計の規則: rule, 既知差分: res.knownDiff ? "Excel v0.4 の全社（支店合算）セルは「集計不可（5支店）」。画面は設計書 v0.2 D-9 により「目標なし」" : "—" });
  };
  /** 状態列：実績と目標のそれぞれの状態を文字で示す（達成・未達の判定はしない） */
  U.pairState = function (a, t) {
    if (a.kind === "none" && t.kind === "none") return `<span class="state none">項目なし</span>`;
    if (a.kind === "value" && t.kind === "value") return `<span class="okstate">実績・目標とも値あり</span>`;
    const part = (nm, c) => c.kind === "value" ? `<span class="okstate">${nm}：値あり</span>` : `<span class="okstate">${nm}：</span><span class="state${c.kind === "none" ? " none" : ""}">${U.esc(c.label)}</span>`;
    return part("実績", a) + " " + part("目標", t);
  };
  U.pairStateText = (a, t) => (a.kind === "none" && t.kind === "none") ? "項目なし"
    : (a.kind === "value" && t.kind === "value") ? "実績・目標とも値あり"
    : "実績：" + (a.kind === "value" ? "値あり" : a.label) + " 目標：" + (t.kind === "value" ? "値あり" : t.label);
  U.RULE_BRANCH = "所属全員が「値あり」のときだけ合計。欠けがあれば「集計不可（未確定n件）」";
  U.RULE_COMPANY = "5支店がすべて数値のときだけ合計。欠けた支店があれば「集計不可（n支店）」。5支店とも目標なしなら「目標なし」";

  // 詳細ダイアログ
  let back;
  U.openDetail = function (obj, title) {
    if (!back) {
      back = document.createElement("div");
      back.className = "dlg-back";
      back.innerHTML = `<div class="dlg" role="dialog" aria-modal="true"><button class="btn close" type="button">閉じる</button><h3></h3><dl></dl><p class="note">表示を確かめるための詳細です。データは変更されません。</p></div>`;
      document.body.appendChild(back);
      back.addEventListener("click", e => { if (e.target === back || e.target.classList.contains("close")) back.classList.remove("open"); });
    }
    back.querySelector("h3").textContent = title || "数値の詳細";
    back.querySelector("dl").innerHTML = Object.entries(obj).map(([k, v]) => `<dt>${U.esc(k)}</dt><dd>${U.esc(v)}</dd>`).join("");
    back.classList.add("open");
  };
  document.addEventListener("click", e => {
    const t = e.target.closest("[data-detail]");
    if (t) { e.stopPropagation(); U.openDetail(JSON.parse(t.getAttribute("data-detail"))); }
  }, true);

  /** パンくず。items=[{label, onClick|null}] */
  U.crumb = function (el, items, onClear) {
    el.innerHTML = items.map((it, i) => {
      const last = i === items.length - 1;
      const part = !last && it.onClick ? `<button type="button" data-i="${i}">${U.esc(it.label)}</button>` : `<span class="${last ? "cur" : ""}">${U.esc(it.label)}</span>`;
      return part + (last ? "" : '<span class="sep">＞</span>');
    }).join("") + (onClear ? ' <button type="button" class="btn" data-clear="1">選択をすべて解除</button><span class="note">（表示を戻すだけで、データは消えません）</span>' : "");
    el.querySelectorAll("button[data-i]").forEach(b => b.addEventListener("click", () => items[+b.getAttribute("data-i")].onClick()));
    const c = el.querySelector("[data-clear]");
    if (c) c.addEventListener("click", onClear);
  };

  /** 週／月の切替部品 */
  U.periodControl = function (el, state, onChange) {
    const list = state.ptype === "week" ? M.weeks : M.months;
    el.innerHTML = `<span class="seg" role="group" aria-label="期間の種類"><button type="button" data-t="week" aria-pressed="${state.ptype === "week"}">週</button><button type="button" data-t="month" aria-pressed="${state.ptype === "month"}">月</button></span>
      <select class="ctl" aria-label="期間ID">${list.map(p => `<option ${p === state.period ? "selected" : ""}>${p}</option>`).join("")}</select>`;
    el.querySelectorAll("button[data-t]").forEach(b => b.addEventListener("click", () => {
      const t = b.getAttribute("data-t");
      if (t === state.ptype) return;
      if (t === "month") { state.lastWeek = state.period; state.ptype = "month"; state.period = state.lastMonth || "M-03"; }
      else { state.lastMonth = state.period; state.ptype = "week"; state.period = state.lastWeek || "W-04"; }
      onChange();
    }));
    el.querySelector("select").addEventListener("change", e => {
      state.period = e.target.value;
      if (state.ptype === "week") state.lastWeek = state.period; else state.lastMonth = state.period;
      onChange();
    });
  };
  root.UI = U;
})(window);
