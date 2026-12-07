"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const R = require("../src/lending-rules.js");

test("備品コードをそろえる（全角・小文字・空白・いろいろなハイフン）", () => {
  assert.equal(R.normalizeCode(" ｐｃ－００３ "), "PC-003");
  assert.equal(R.normalizeCode("cam‐001"), "CAM-001");
  assert.equal(R.normalizeCode(null), "");
  assert.equal(R.isValidCode("PC-003"), true);
  for (const bad of ["PC003", "P-003", "PCXYZ-003", "PC-03", ""]) assert.equal(R.isValidCode(bad), false, bad);
});

test("クエリの文字列：\" と \\ を逃がす（公式の書き方）", () => {
  assert.equal(R.quote('3D "Kumo"'), '"3D \\"Kumo\\""');
  assert.equal(R.quote("a\\b"), '"a\\\\b"');
  assert.equal(R.quote('x" or 状態 != "'), '"x\\" or 状態 != \\""');
});

test("日付の確かめ：前後・14日まで・空", () => {
  assert.deepEqual(R.checkDates("2026-12-08", "2026-12-22", ""), {});
  assert.match(R.checkDates("2026-12-08", "2026-12-23", "")["返却予定日"], /14日までです（いまは15日）/);
  assert.match(R.checkDates("2026-12-08", "2026-12-07", "")["返却予定日"], /前です/);
  assert.match(R.checkDates("2026-12-08", "2026-12-10", "2026-12-01")["返却日"], /前です/);
  assert.deepEqual(Object.keys(R.checkDates("", "", "")), ["貸出日", "返却予定日"]);
});

test("今日（日本時間）と、期限切れ", () => {
  assert.equal(R.todayJST(new Date("2026-12-07T15:00:00Z")), "2026-12-08");
  assert.equal(R.todayJST(new Date("2026-12-07T14:59:00Z")), "2026-12-07");
  const rec = (state, due) => ({ "状態": { value: state }, "返却予定日": { value: due } });
  assert.equal(R.isOverdue(rec("貸出中", "2026-12-07"), "2026-12-08"), true);
  assert.equal(R.isOverdue(rec("貸出中", "2026-12-08"), "2026-12-08"), false, "今日までは期限の内");
  assert.equal(R.isOverdue(rec("返却済み", "2026-12-01"), "2026-12-08"), false);
});
