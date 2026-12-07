"use strict";
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { createFakeKintone } = require("../demo/fake-kintone.js");
const data = require("../demo/data.js");

const read = (p) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");

// 画面の部品のまね（index.show で使う所だけ）
function fakeElement() {
  const el = {
    id: "", className: "", textContent: "", attrs: {}, children: [], classes: new Set(),
    classList: { add: (c) => el.classes.add(c), contains: (c) => el.classes.has(c) },
    setAttribute: (k, v) => { el.attrs[k] = v; },
    appendChild: (c) => { el.children.push(c); return c; },
  };
  return el;
}

/** kintone に読みこませるのと同じ順（lending-rules.js → desktop.js）で、まねの kintone の上に読みこむ */
function load(opts = {}) {
  const apps = { 11: JSON.parse(JSON.stringify(data.master)), 12: JSON.parse(JSON.stringify(data.lending)), ...(opts.apps || {}) };
  const header = fakeElement();
  const cells = opts.cells || [];
  const all = [header];
  const fake = createFakeKintone({ apps, appId: 12, headerSpace: header, getFieldElements: (code) => (code === "返却予定日" ? cells : null), failApi: opts.failApi });
  const document = {
    createElement: () => { const e = fakeElement(); all.push(e); return e; },
    getElementById: (id) => all.concat(header.children).find((e) => e.id === id) || null,
  };
  const ctx = vm.createContext({ kintone: fake.kintone, document, console });
  ctx.window = ctx;
  vm.runInContext(read("src/lending-rules.js"), ctx, { filename: "lending-rules.js" });
  ctx.LendingRules.todayJST = () => opts.today || data.today; // 「今日」を決める
  vm.runInContext(read("src/desktop.js"), ctx, { filename: "desktop.js" });
  return { ...fake, apps, header, cells, ctx };
}

const f = (v) => ({ value: v });
function newRecord(over = {}) {
  return { "備品コード": f(""), "備品名": f(""), "借りる人": f("山内 こはる"), "貸出日": f(""), "返却予定日": f(""), "返却日": f(""), "状態": f(""), ...over };
}

module.exports = { load, newRecord, f, fakeElement, data };
