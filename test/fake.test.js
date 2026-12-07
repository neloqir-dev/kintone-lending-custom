"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { parseQuery } = require("../demo/fake-kintone.js");
const R = require("../src/lending-rules.js");

test("まねのクエリ：逃がした文字列を元に戻して読む", () => {
  const q = parseQuery("備品コード = " + R.quote('3D "Kumo" \\ x') + ' and 状態 in ("貸出中", "返却済み") and $id != 5 limit 1');
  assert.deepEqual(q.conds, [
    { field: "備品コード", op: "=", values: ['3D "Kumo" \\ x'] },
    { field: "状態", op: "in", values: ["貸出中", "返却済み"] },
    { field: "$id", op: "!=", values: ["5"] },
  ]);
  assert.equal(q.limit, 1);
});

test("まねのクエリ：逃がしていない文字列はエラー（本物でも書き方のエラーになる）", () => {
  assert.throws(() => parseQuery('備品コード = "a"b" limit 1'));
  assert.throws(() => parseQuery("x = 1 limit 501"), /500/);
});
