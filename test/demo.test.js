"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("デモ（docs/js）は、kintone に入れる JS と同じ中身（作り直し忘れが無い）", () => {
  const pairs = [["src/lending-rules.js"], ["src/desktop.js"], ["src/desktop.css"], ["demo/fake-kintone.js"], ["demo/data.js"]];
  for (const [p] of pairs) {
    const a = fs.readFileSync(path.join(__dirname, "..", p), "utf8");
    const b = fs.readFileSync(path.join(__dirname, "..", "docs/js", path.basename(p)), "utf8");
    assert.equal(b, a, `${p} と docs/js が違う。scripts/build-demo.sh を動かす`);
  }
});

test("kintone に入れる JS は、ほかのライブラリも外の URL も使わない", () => {
  for (const p of ["src/lending-rules.js", "src/desktop.js"]) {
    const s = fs.readFileSync(path.join(__dirname, "..", p), "utf8");
    assert.doesNotMatch(s, /https?:\/\/|require\(|import /, p);
    assert.doesNotMatch(s, /innerHTML/, `${p}：画面に文字を入れるときは textContent を使う`);
  }
});
