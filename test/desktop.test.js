"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { load, newRecord, f, fakeElement, data } = require("./helpers.js");

test("追加の画面を開く：貸出日は今日、備品名と状態は手で変えられない", async () => {
  const k = load();
  const ev = await k.trigger("app.record.create.show", { type: "app.record.create.show", appId: 12, record: newRecord() });
  assert.equal(ev.record["貸出日"].value, "2026-12-08");
  assert.equal(ev.record["状態"].value, "貸出中");
  assert.equal(ev.record["備品名"].disabled, true);
  assert.equal(ev.record["返却日"].disabled, true);
});

test("備品コードを変える：書き方をそろえ、形がちがえばその場で知らせる。API は呼ばない", async () => {
  const k = load();
  const type = "app.record.create.change.備品コード";
  let ev = await k.trigger(type, { type, record: newRecord({ "備品コード": f("ｐｃ－００３"), "備品名": f("古い名前") }) });
  assert.equal(ev.record["備品コード"].value, "PC-003");
  assert.equal(ev.record["備品コード"].error, null);
  assert.equal(ev.record["備品名"].value, "");
  ev = await k.trigger(type, { type, record: newRecord({ "備品コード": f("pc3") }) });
  assert.match(ev.record["備品コード"].error, /英字2〜4文字/);
  assert.equal(k.calls.length, 0, "change のイベントは Promise を返せないので、API は保存のときに呼ぶ");
});

test("日付を変える：14日より長いと、その場でエラー", async () => {
  const k = load();
  const type = "app.record.create.change.返却予定日";
  const ev = await k.trigger(type, { type, record: newRecord({ "貸出日": f("2026-12-08"), "返却予定日": f("2026-12-31") }) });
  assert.match(ev.record["返却予定日"].error, /14日まで/);
  const ok = await k.trigger(type, { type, record: newRecord({ "貸出日": f("2026-12-08"), "返却予定日": f("2026-12-15") }) });
  assert.equal(ok.record["返却予定日"].error, null);
});

const submit = (k, rec, type = "app.record.create.submit", recordId) =>
  k.trigger(type, { type, appId: 12, recordId, record: newRecord({ "貸出日": f("2026-12-08"), "返却予定日": f("2026-12-15"), ...rec }) });

test("保存：備品マスタから名前を入れ、状態は貸出中", async () => {
  const k = load();
  const ev = await submit(k, { "備品コード": f("pc-003") });
  assert.equal(ev.error, undefined);
  assert.equal(ev.record["備品コード"].value, "PC-003");
  assert.equal(ev.record["備品名"].value, "ノートパソコン 16型");
  assert.equal(ev.record["状態"].value, "貸出中");
  assert.equal(k.calls[0].params.app, 11);
  assert.equal(k.calls[0].params.query, '備品コード = "PC-003" limit 1');
  assert.equal(k.calls[1].params.query, '備品コード = "PC-003" and 状態 in ("貸出中") limit 1');
});

test("保存：マスタに無い・貸し出していない備品はフィールドのエラー", async () => {
  const k = load();
  assert.match((await submit(k, { "備品コード": f("PC-999") })).record["備品コード"].error, /備品マスタにありません/);
  assert.match((await submit(k, { "備品コード": f("CAM-002") })).record["備品コード"].error, /ドローン（CAM-002）は、いま貸し出していません/);
});

test("保存：同じ備品が貸出中なら、画面の上にエラー（保存は止まる）", async () => {
  const k = load();
  const ev = await submit(k, { "備品コード": f("PC-001") });
  assert.equal(ev.error, "ノートパソコン 14型（1） は、比嘉 みなみさんに貸出中です（返却予定日 2026-12-05）。");
});

test("保存：返したもの（返却済み）は、貸出中の数に入らない", async () => {
  const k = load();
  const ev = await submit(k, { "備品コード": f("CAM-001") });
  assert.equal(ev.error, undefined);
});

test("編集で保存：自分のレコードは除く。返却日を入れたら返却済みにし、重なりを確かめない", async () => {
  const k = load();
  let ev = await submit(k, { "備品コード": f("PC-002"), "貸出日": f("2026-12-01"), "返却予定日": f("2026-12-12") }, "app.record.edit.submit", 105);
  assert.equal(ev.error, undefined);
  assert.match(k.calls[1].params.query, /\$id != 105/);
  const before = k.calls.length;
  ev = await submit(k, { "備品コード": f("PC-001"), "貸出日": f("2026-11-25"), "返却予定日": f("2026-12-05"), "返却日": f("2026-12-08") }, "app.record.edit.submit", 101);
  assert.equal(ev.record["状態"].value, "返却済み");
  assert.equal(k.calls.length - before, 1, "マスタだけ引く");
});

test('保存：名前に " がある備品も、クエリが壊れない', async () => {
  const k = load();
  const ev = await submit(k, { "備品コード": f("MS-002") });
  assert.equal(ev.error, '3D スキャナー "Kumo" は、玉城 あおいさんに貸出中です（返却予定日 2026-12-16）。');
});

test("保存：日付がおかしいときは、API を呼ばずに止める", async () => {
  const k = load();
  const ev = await submit(k, { "備品コード": f("PC-003"), "返却予定日": f("2026-12-01") });
  assert.match(ev.record["返却予定日"].error, /前です/);
  assert.equal(k.calls.length, 0);
});

test("保存：API が失敗したら、画面の上に知らせて保存を止める", async () => {
  const k = load({ failApi: true });
  const ev = await submit(k, { "備品コード": f("PC-003") });
  assert.match(ev.error, /読めませんでした/);
});

test("一覧：期限を過ぎたものに印を付け、件数を出す。何度起きても件数の欄は1つ", async () => {
  const cells = data.lending.map(() => fakeElement());
  const k = load({ cells });
  const event = { type: "app.record.index.show", viewType: "list", records: data.lending, offset: 0, size: data.lending.length };
  await k.trigger("app.record.index.show", event);
  await k.trigger("app.record.index.show", event);
  const marked = cells.map((c) => c.classList.contains("lending-overdue"));
  assert.deepEqual(marked, [true, false, false, true, false, false]); // 101 と 104（103 は返却済み）
  assert.equal(k.header.children.length, 1);
  assert.equal(k.header.children[0].textContent, "このページで期限を過ぎた貸出：2件");
});

test("一覧：表の形でないとき（カレンダーなど）は何もしない", async () => {
  const k = load();
  const ev = await k.trigger("app.record.index.show", { type: "app.record.index.show", viewType: "calendar", records: {} });
  assert.equal(ev.viewType, "calendar");
  assert.equal(k.header.children.length, 0);
});

test("change のイベントで Promise を返すと、まねの kintone もエラーにする（公式の決まり）", async () => {
  const k = load();
  k.kintone.events.on("app.record.create.change.借りる人", () => Promise.resolve());
  await assert.rejects(k.trigger("app.record.create.change.借りる人", { record: newRecord() }), /Promise を返せません/);
});
