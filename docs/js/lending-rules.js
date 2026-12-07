/*
 * 備品の貸し出し台帳：決まりだけを集めた所（画面にも kintone にも触らない）。
 * kintone には、このファイルを desktop.js より先に読みこませる。
 */
(function (root) {
  "use strict";

  var MAX_DAYS = 14; // 借りられるのは14日まで（架空の会社の決まり）

  /** 備品コードをそろえる：全角→半角、小文字→大文字、前後の空白を取る。例：「ｐｃ－００３」→「PC-003」 */
  function normalizeCode(s) {
    return String(s == null ? "" : s)
      .replace(/[！-～]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xfee0); })
      .replace(/[‐－―ー]/g, "-")
      .trim()
      .toUpperCase();
  }

  function isValidCode(s) {
    return /^[A-Z]{2,4}-\d{3}$/.test(s);
  }

  /** kintone のクエリの文字列：" は \"、\ は \\ にする（cybozu developer network「クエリの書き方」） */
  function quote(s) {
    return '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
  }

  /** 日本時間の今日（"YYYY-MM-DD"） */
  function todayJST(now) {
    var d = new Date((now ? now.getTime() : Date.now()) + 9 * 3600 * 1000);
    return d.toISOString().slice(0, 10);
  }

  function daysBetween(a, b) {
    return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);
  }

  /** 日付の確かめ。エラーがあれば { フィールドコード: 文 } を返す（無ければ空） */
  function checkDates(lent, due, returned) {
    var errors = {};
    if (!lent) errors["貸出日"] = "貸出日を入れてください。";
    if (!due) errors["返却予定日"] = "返却予定日を入れてください。";
    if (lent && due) {
      var days = daysBetween(lent, due);
      if (days < 0) errors["返却予定日"] = "返却予定日が貸出日より前です。";
      else if (days > MAX_DAYS) errors["返却予定日"] = "貸し出しは" + MAX_DAYS + "日までです（いまは" + days + "日）。";
    }
    if (returned && lent && daysBetween(lent, returned) < 0) errors["返却日"] = "返却日が貸出日より前です。";
    return errors;
  }

  /** 期限を過ぎて、まだ返していないか */
  function isOverdue(record, today) {
    return record["状態"].value === "貸出中" && !!record["返却予定日"].value && record["返却予定日"].value < today;
  }

  var api = { MAX_DAYS: MAX_DAYS, normalizeCode: normalizeCode, isValidCode: isValidCode, quote: quote, todayJST: todayJST, daysBetween: daysBetween, checkDates: checkDates, isOverdue: isOverdue };
  if (typeof module === "object" && module.exports) module.exports = api;
  root.LendingRules = api;
})(typeof window !== "undefined" ? window : globalThis);
