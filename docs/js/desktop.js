/*
 * 備品の貸し出し台帳（kintone のアプリ）のカスタマイズ。PC 用。
 * 先に lending-rules.js を読みこませておく。
 *
 * 公式の決まり（cybozu developer network、2026-12-07 に読んだ）に合わせた所：
 * - 値を変えた・エラーを出したときは、イベントオブジェクトを return する（しないと反映されない）
 * - 値が変わったときのイベント（change）は Promise を返せない → 備品マスタを引くのは保存のとき（submit）に回す
 * - submit は Promise を返せる。エラー（フィールドの error・画面上部の event.error）を出すと、保存は止まる
 * - 一覧の表示（index.show）はページ送り・絞りこみ・並べかえのたびに起きる → 足した要素が重ならないようにする
 */
(function (kintone, R) {
  "use strict";

  // 備品マスタのアプリの ID。kintone の環境ごとにちがうので、ここだけ書きかえる（運用の手順.md）
  var CONFIG = { masterAppId: 11 };

  var SHOW = ["app.record.create.show", "app.record.edit.show"];
  var CODE_CHANGE = ["app.record.create.change.備品コード", "app.record.edit.change.備品コード"];
  var DATE_CHANGE = [
    "app.record.create.change.貸出日", "app.record.create.change.返却予定日",
    "app.record.edit.change.貸出日", "app.record.edit.change.返却予定日", "app.record.edit.change.返却日",
  ];
  var SUBMIT = ["app.record.create.submit", "app.record.edit.submit"];

  // 1. 開いたとき：自動で入れる欄は、手で変えられないようにする。追加のときは貸出日を今日に
  kintone.events.on(SHOW, function (event) {
    var r = event.record;
    r["備品名"].disabled = true;
    r["状態"].disabled = true;
    if (event.type === "app.record.create.show") {
      if (!r["貸出日"].value) r["貸出日"].value = R.todayJST();
      r["状態"].value = "貸出中";
      r["返却日"].disabled = true; // 返すのは、あとで編集するとき
    }
    return event;
  });

  // 2. 備品コードを変えたとき：書き方をそろえるだけ（ここでは API を呼ばない。Promise を返せないため）
  kintone.events.on(CODE_CHANGE, function (event) {
    var r = event.record;
    var code = R.normalizeCode(r["備品コード"].value);
    r["備品コード"].value = code;
    r["備品名"].value = ""; // 古い名前を残さない。保存のときに、備品マスタから入れ直す
    r["備品コード"].error = code && !R.isValidCode(code) ? "「PC-003」のように、英字2〜4文字・ハイフン・数字3けたで入れてください。" : null;
    return event;
  });

  // 3. 日付を変えたとき：その場で確かめる
  kintone.events.on(DATE_CHANGE, function (event) {
    var r = event.record;
    var errors = R.checkDates(r["貸出日"].value, r["返却予定日"].value, r["返却日"] ? r["返却日"].value : null);
    ["貸出日", "返却予定日", "返却日"].forEach(function (f) {
      if (!r[f]) return;
      // まだ入れていない欄の「入れてください」は、変えた欄の分だけ出す
      var changed = event.type.split(".").pop() === f;
      r[f].error = errors[f] && (changed || !/入れてください/.test(errors[f])) ? errors[f] : null;
    });
    return event;
  });

  // 4. 保存するとき：備品マスタを引き、同じ備品の貸出中が無いかを確かめる（Promise を返す）
  kintone.events.on(SUBMIT, function (event) {
    var r = event.record;
    var code = R.normalizeCode(r["備品コード"].value);
    r["備品コード"].value = code;
    if (!R.isValidCode(code)) {
      r["備品コード"].error = "備品コードの形がちがいます。";
      return event;
    }
    var dateErrors = R.checkDates(r["貸出日"].value, r["返却予定日"].value, r["返却日"].value);
    var keys = Object.keys(dateErrors);
    if (keys.length) {
      keys.forEach(function (f) { r[f].error = dateErrors[f]; });
      return event;
    }
    r["状態"].value = r["返却日"].value ? "返却済み" : "貸出中";

    var master = kintone.api(kintone.api.url("/k/v1/records.json", true), "GET", {
      app: CONFIG.masterAppId,
      query: "備品コード = " + R.quote(code) + " limit 1",
      fields: ["備品コード", "備品名", "貸出"],
    });
    return master
      .then(function (resp) {
        var item = resp.records[0];
        if (!item) {
          r["備品コード"].error = code + " は備品マスタにありません。";
          return null;
        }
        if (item["貸出"].value !== "できる") {
          r["備品コード"].error = item["備品名"].value + "（" + code + "）は、いま貸し出していません。";
          return null;
        }
        r["備品名"].value = item["備品名"].value;
        if (r["状態"].value !== "貸出中") return null;
        // 同じ備品が、ほかの人に貸出中になっていないか（編集のときは自分のレコードを除く）
        var query = "備品コード = " + R.quote(code) + ' and 状態 in ("貸出中")';
        if (event.type === "app.record.edit.submit") query += " and $id != " + Number(event.recordId);
        return kintone.api(kintone.api.url("/k/v1/records.json", true), "GET", {
          app: kintone.app.getId(),
          query: query + " limit 1",
          fields: ["$id", "借りる人", "返却予定日"],
        });
      })
      .then(function (resp) {
        if (resp && resp.records.length) {
          var other = resp.records[0];
          event.error = r["備品名"].value + " は、" + other["借りる人"].value + "さんに貸出中です（返却予定日 " + other["返却予定日"].value + "）。";
        }
        return event;
      })
      .catch(function () {
        event.error = "備品マスタを読めませんでした。時間をおいて、もう一度保存してください。";
        return event;
      });
  });

  // 5. 一覧：期限を過ぎたものに色を付け、上に件数を出す
  kintone.events.on("app.record.index.show", function (event) {
    if (event.viewType !== "list") return event;
    var today = R.todayJST();
    var cells = kintone.app.getFieldElements("返却予定日") || [];
    var count = 0;
    event.records.forEach(function (rec, i) {
      if (!R.isOverdue(rec, today)) return;
      count++;
      if (cells[i]) {
        cells[i].classList.add("lending-overdue");
        cells[i].setAttribute("title", "期限を過ぎています");
      }
    });
    var space = kintone.app.getHeaderMenuSpaceElement();
    if (space) {
      var label = document.getElementById("lending-overdue-count"); // 何度も起きるので、作るのは1回だけ
      if (!label) {
        label = document.createElement("span");
        label.id = "lending-overdue-count";
        label.className = "lending-overdue-count";
        label.setAttribute("role", "status");
        space.appendChild(label);
      }
      label.textContent = count ? "このページで期限を過ぎた貸出：" + count + "件" : "";
    }
    return event;
  });
})(kintone, window.LendingRules);
