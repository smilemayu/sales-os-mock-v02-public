/* 営業強化OS 3画面モック：データと集計の共通モデル
 * 集計規則は情報設計書 v0.2 第2.4章（Excel v0.4 の 12 集計ビュー_S4 と同じ。全社の「目標なし」だけ D-9 の既知差分）。
 * カード・グラフ・表はすべてこのモデルの結果を読む。画面ごとに再計算しない。 */
(function (root) {
  "use strict";
  const D = root.MOCK_DATA;
  const M = {};
  M.data = D;
  M.reps = D.reps;
  M.branches = D.branches;
  M.metrics = D.metrics;
  M.metricById = Object.fromEntries(D.metrics.map(m => [m.id, m]));
  M.repById = Object.fromEntries(D.reps.map(r => [r.id, r]));
  M.branchById = Object.fromEntries(D.branches.map(b => [b.id, b]));
  M.statusLabel = Object.fromEntries(D.statuses.map(s => [s.code, s.label]));
  M.statusMeaning = Object.fromEntries(D.statuses.map(s => [s.code, s.meaning]));
  M.weeks = D.periods.filter(p => p.type === "week").sort((a, b) => a.order - b.order).map(p => p.id);
  M.months = D.periods.filter(p => p.type === "month").sort((a, b) => a.order - b.order).map(p => p.id);
  M.HOT_NOTE = "HOT-01〜04の支店合計は集計保留です。HOT-05は算出不可です";
  M.WEEKLY_NOTICE = "週次の記録です。選択中の月には紐づいていません";

  // 事実テーブル：key = rep|period|metric -> {t, ts, a, as, src}
  const facts = new Map();
  const put = (rows, src) => rows.forEach(r => facts.set(r[0] + "|" + r[1] + "|" + r[2], { t: r[3], ts: r[4], a: r[5], as: r[6], src }));
  put(D.monthly, "05 月次入力");
  put(D.weekly, "06 週次入力（KPI・HOT・KDI共通）");
  put(D.process, "07 商談プロセス週次");
  M.fact = (rep, period, metric) => facts.get(rep + "|" + period + "|" + metric) || null;

  /** 個人の値。戻り値 {value:number|null, status:code, label:string, kind:"value"|"state"|"none", src} */
  M.cell = function (rep, period, metric, which) {
    const f = M.fact(rep, period, metric);
    if (!f) return { value: null, status: "NONE", label: "項目なし", kind: "none", src: null };
    const st = which === "T" ? f.ts : f.as;
    const v = which === "T" ? f.t : f.a;
    if (st === "VALUE") return { value: v, status: st, label: v + "件", kind: "value", src: f.src };
    return { value: null, status: st, label: M.statusLabel[st] || st, kind: "state", src: f.src };
  };

  const repsOf = br => D.reps.filter(r => r.branch === br);
  M.repsOf = repsOf;

  /** 支店集計（v0.4 の支店行の式と同じ） */
  M.aggBranch = function (br, period, metric, which) {
    if (!M.metricById[metric]) return { value: null, kind: "none", label: "項目なし", status: "NONE" };
    return aggOver(repsOf(br), period, metric, which);
  };
  function aggOver(reps, period, metric, which) {
    const mt = M.metricById[metric];
    if (mt.agg !== "ok") return { value: null, kind: "state", label: mt.agg === "none" ? "算出不可" : "集計保留", status: "HOLD" };
    const cells = reps.map(r => M.cell(r.id, period, metric, which)).filter(c => c.kind !== "none");
    const ne = cells.length, nv = cells.filter(c => c.kind === "value").length;
    if (ne === 0) return { value: null, kind: "state", label: "対象なし", status: "EMPTY" };
    if (nv === ne) { const s = cells.reduce((a, c) => a + c.value, 0); return { value: s, kind: "value", label: s + "件", status: "VALUE" }; }
    if (cells.every(c => c.status === "NO_TARGET")) return { value: null, kind: "state", label: "目標なし", status: "NO_TARGET" };
    if (cells.every(c => c.status === "UNDEFINED")) return { value: null, kind: "state", label: "定義確認中", status: "UNDEFINED" };
    return { value: null, kind: "state", label: "集計不可（未確定" + (ne - nv) + "件）", status: "PARTIAL", missing: ne - nv };
  }
  /** 全社（5支店の合算）。5支店がすべて「目標なし」なら「目標なし」（設計書 v0.2 D-9。Excel の支店合算セルとは既知の差分） */
  M.aggCompany = function (period, metric, which) {
    const mt = M.metricById[metric];
    if (!mt) return { value: null, kind: "none", label: "項目なし", status: "NONE" };
    if (mt.agg !== "ok") return { value: null, kind: "state", label: mt.agg === "none" ? "算出不可" : "集計保留", status: "HOLD" };
    const bs = D.branches.map(b => M.aggBranch(b.id, period, metric, which));
    const nums = bs.filter(b => b.kind === "value");
    if (nums.length === bs.length) { const s = nums.reduce((a, b) => a + b.value, 0); return { value: s, kind: "value", label: s + "件", status: "VALUE" }; }
    if (bs.every(b => b.status === "NO_TARGET")) return { value: null, kind: "state", label: "目標なし", status: "NO_TARGET", knownDiff: true };
    return { value: null, kind: "state", label: "集計不可（" + (bs.length - nums.length) + "支店）", status: "PARTIAL", missing: bs.length - nums.length };
  };
  /** 全社の照合行（25人から直接）。画面には出さず検算に使う */
  M.aggDirect = (period, metric, which) => aggOver(D.reps, period, metric, which);

  M.action = (rep, week) => D.actions.find(a => a.rep === rep && a.week === week) || null;

  /** 入力の揃い具合（実績）。対象：週次は 06・07 の全指標（HOT-05 を除く）、月次は 05 の全指標（定義確認中を除く） */
  M.inputStatus = function (repList, period) {
    const isWeek = period.startsWith("W");
    let notEntered = 0, notAcquired = 0, total = 0;
    repList.forEach(r => D.metrics.forEach(m => {
      const f = M.fact(r.id, period, m.id);
      if (!f || f.as === "UNDEFINED") return;
      total++;
      if (f.as === "NOT_ENTERED") notEntered++;
      if (f.as === "NOT_ACQUIRED") notAcquired++;
    }));
    let actionsEntered = null;
    if (isWeek) actionsEntered = repList.filter(r => { const a = M.action(r.id, period); return a && a.status === "VALUE"; }).length;
    return { notEntered, notAcquired, total, actionsEntered };
  };
  M.repHasMissing = function (rep, period) {
    return D.metrics.some(m => { const f = M.fact(rep, period, m.id); return f && (f.as === "NOT_ENTERED" || f.as === "NOT_ACQUIRED"); });
  };
  M.metricLabel = id => {
    const m = M.metricById[id];
    if (!m) return id + '（原本に項目なし）';
    return m.segment ? m.label + "（" + m.segment + "）" : m.label;
  };
  M.prevPeriod = p => {
    const list = p.startsWith("W") ? M.weeks : M.months;
    const i = list.indexOf(p);
    return i > 0 ? list[i - 1] : null;
  };
  root.Model = M;
})(typeof window !== "undefined" ? window : globalThis);
