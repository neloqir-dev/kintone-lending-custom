/* 見本（架空のデータ）：架空の会社「みなと設計」の備品と貸し出し。人の名前も架空 */
(function (root) {
  "use strict";
  function f(v) { return { value: v }; }
  function item(id, code, name, kind, ok) {
    return { $id: f(String(id)), "備品コード": f(code), "備品名": f(name), "区分": f(kind), "貸出": f(ok ? "できる" : "できない") };
  }
  function lend(id, code, name, who, lent, due, returned) {
    return {
      $id: f(String(id)), "備品コード": f(code), "備品名": f(name), "借りる人": f(who),
      "貸出日": f(lent), "返却予定日": f(due), "返却日": f(returned || ""), "状態": f(returned ? "返却済み" : "貸出中"),
    };
  }
  var data = {
    today: "2026-12-08",
    master: [
      item(1, "PC-001", "ノートパソコン 14型（1）", "パソコン", true),
      item(2, "PC-002", "ノートパソコン 14型（2）", "パソコン", true),
      item(3, "PC-003", "ノートパソコン 16型", "パソコン", true),
      item(4, "PJ-001", "プロジェクター（小）", "会議", true),
      item(5, "CAM-001", "デジタルカメラ", "撮影", true),
      item(6, "CAM-002", "ドローン", "撮影", false),
      item(7, "MS-001", "レーザー距離計", "測る", true),
      item(8, "MS-002", "3D スキャナー \"Kumo\"", "測る", true),
    ],
    lending: [
      lend(101, "PC-001", "ノートパソコン 14型（1）", "比嘉 みなみ", "2026-11-25", "2026-12-05"),
      lend(102, "PJ-001", "プロジェクター（小）", "宮城 そら", "2026-12-07", "2026-12-09"),
      lend(103, "CAM-001", "デジタルカメラ", "金城 はると", "2026-11-28", "2026-12-04", "2026-12-03"),
      lend(104, "MS-001", "レーザー距離計", "新垣 ゆな", "2026-11-30", "2026-12-07"),
      lend(105, "PC-002", "ノートパソコン 14型（2）", "大城 れん", "2026-12-01", "2026-12-12"),
      lend(106, "MS-002", "3D スキャナー \"Kumo\"", "玉城 あおい", "2026-12-02", "2026-12-16"),
    ],
  };
  if (typeof module === "object" && module.exports) module.exports = data;
  root.LendingDemoData = data;
})(typeof window !== "undefined" ? window : globalThis);
