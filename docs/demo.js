// デモの画面：kintone の代わりに、フォームの値でイベントオブジェクトを作り、カスタマイズの返したものを画面に戻す。
// 保存はこのページの中だけ（どこにも送らない）。
(function () {
  "use strict";
  var D = window.LendingDemoData;
  var $ = function (id) { return document.getElementById(id); };
  var lending = JSON.parse(JSON.stringify(D.lending));
  var nextId = 107;
  var fake = window.FakeKintone.createFakeKintone({
    apps: { 11: D.master, 12: lending },
    appId: 12,
    headerSpace: $("header-space"),
    getFieldElements: function (code) {
      return code === "返却予定日" ? Array.prototype.slice.call(document.querySelectorAll("#rows td.due")) : null;
    },
  });
  window.kintone = fake.kintone;
  var logEl = $("log");
  function log(html) {
    var li = document.createElement("li");
    li.innerHTML = html; // 中身はこのファイルで作った文字だけ（下の esc を通す）
    logEl.insertBefore(li, logEl.firstChild);
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  var origApi = fake.kintone.api;
  fake.kintone.api = function (path, method, params) {
    log("API（まね）：<code>" + esc(method) + " /k/v1/records.json</code> app " + esc(params.app) + "・<code>" + esc(params.query) + "</code>");
    return origApi.apply(this, arguments);
  };
  fake.kintone.api.url = origApi.url;

  // カスタマイズを読みこむ（kintone と同じ順）
  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = src; s.onload = resolve; s.onerror = reject;
      document.body.appendChild(s);
    });
  }

  var FIELDS = ["備品コード", "備品名", "借りる人", "貸出日", "返却予定日"];
  var record = null;

  function fromForm() {
    FIELDS.forEach(function (f) { record[f].value = $("f-" + f).value; });
    return record;
  }
  function toForm(ev) {
    if (!ev || !ev.record) return;
    record = ev.record;
    FIELDS.forEach(function (f) {
      var input = $("f-" + f), r = record[f];
      input.value = r.value || "";
      input.disabled = !!r.disabled;
      var msg = r.error || "";
      $("e-" + f).textContent = msg;
      if (msg) { input.setAttribute("aria-invalid", "true"); input.setAttribute("aria-describedby", "e-" + f); }
      else { input.removeAttribute("aria-invalid"); input.removeAttribute("aria-describedby"); }
    });
    var top = $("top-error");
    top.textContent = ev.error || "";
    top.hidden = !ev.error;
  }
  function hasError(ev) {
    return !!ev.error || FIELDS.concat(["返却日"]).some(function (f) { return ev.record[f] && ev.record[f].error; });
  }
  function run(type, extra) {
    log("イベント：<code>" + esc(type) + "</code>");
    var ev = { type: type, appId: 12, record: fromForm() };
    Object.keys(extra || {}).forEach(function (k) { ev[k] = extra[k]; });
    return fake.trigger(type, ev).then(function (res) {
      if (res === false) return null;
      toForm(res);
      return res;
    });
  }
  function blank() {
    var f = function (v) { return { value: v }; };
    return { "備品コード": f(""), "備品名": f(""), "借りる人": f($("f-借りる人").value), "貸出日": f(""), "返却予定日": f("2026-12-15"), "返却日": f(""), "状態": f("") }; // 返却予定日は、入れた体で始める
  }

  function renderList() {
    var tbody = $("rows");
    tbody.innerHTML = "";
    lending.forEach(function (r) {
      var tr = document.createElement("tr");
      if (Number(r.$id.value) >= 107) tr.className = "new";
      [["$id", ""], ["備品名", ""], ["借りる人", ""], ["貸出日", ""], ["返却予定日", "due"], ["状態", ""]].forEach(function (c) {
        var td = document.createElement("td");
        td.textContent = c[0] === "備品名" ? r["備品名"].value + "（" + r["備品コード"].value + "）" : r[c[0]].value;
        if (c[1]) td.className = c[1];
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    log("イベント：<code>app.record.index.show</code>（" + lending.length + "件）");
    return fake.trigger("app.record.index.show", { type: "app.record.index.show", appId: 12, viewType: "list", viewId: 1, records: lending, offset: 0, size: lending.length });
  }

  ["lending-rules.js", "desktop.js"].reduce(function (p, f) { return p.then(function () { return loadScript("js/" + f); }); }, Promise.resolve())
    .then(function () {
      window.LendingRules.todayJST = function () { return D.today; }; // デモの「今日」
      renderList();
      record = blank();
      return run("app.record.create.show");
    })
    .then(function () {
      ["備品コード", "貸出日", "返却予定日"].forEach(function (f) {
        $("f-" + f).addEventListener("change", function () { run("app.record.create.change." + f); });
      });
      $("f-借りる人").addEventListener("input", function () { record["借りる人"].value = this.value; });
      Array.prototype.forEach.call(document.querySelectorAll("[data-try]"), function (b) {
        b.addEventListener("click", function () {
          $("f-備品コード").value = b.getAttribute("data-try");
          run("app.record.create.change.備品コード").then(function () { $("f-備品コード").focus(); });
        });
      });
      $("form").addEventListener("submit", function (e) {
        e.preventDefault();
        FIELDS.forEach(function (f) { if (record[f]) record[f].error = null; });
        run("app.record.create.submit").then(function (ev) {
          if (!ev || hasError(ev)) { log("→ 保存しませんでした（エラーを出したため）"); var first = document.querySelector('[aria-invalid="true"]') || $("top-error"); if (first && !first.hidden) first.focus && first.focus(); return; }
          var r = JSON.parse(JSON.stringify(ev.record));
          r.$id = { value: String(nextId++) };
          FIELDS.concat(["返却日", "状態"]).forEach(function (f) { delete r[f].disabled; delete r[f].error; });
          lending.push(r);
          log("→ 保存しました（このページの中だけ。番号 " + r.$id.value + "）");
          renderList();
          toForm({ record: blank() }); // 画面を空に戻してから、次の追加の画面を開く
          return run("app.record.create.show");
        });
      });
    });
})();
