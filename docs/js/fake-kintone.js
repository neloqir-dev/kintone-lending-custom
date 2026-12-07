/*
 * kintone のまね（テストとデモで使う）。本物の kintone ではない。
 * kintone.events.on・kintone.api・kintone.api.url・kintone.app.getId・getFieldElements・getHeaderMenuSpaceElement だけ。
 * クエリは、このカスタマイズが使う形（=・!=・in・and・limit）だけを読む。
 */
(function (root) {
  "use strict";

  function tokenize(q) {
    var out = [], i = 0;
    while (i < q.length) {
      var c = q[i];
      if (/\s/.test(c)) { i++; continue; }
      if (c === '"') {
        var s = "";
        i++;
        while (i < q.length && q[i] !== '"') {
          if (q[i] === "\\") { i++; if (i >= q.length) throw new Error("クエリの書き方がちがいます（\\ で終わっている）"); }
          s += q[i++];
        }
        if (q[i] !== '"') throw new Error("クエリの書き方がちがいます（\" が閉じていない）");
        i++;
        out.push({ t: "str", v: s });
        continue;
      }
      if (c === "(" || c === ")" || c === ",") { out.push({ t: c }); i++; continue; }
      if (q.slice(i, i + 2) === "!=") { out.push({ t: "op", v: "!=" }); i += 2; continue; }
      if (c === "=") { out.push({ t: "op", v: "=" }); i++; continue; }
      var m = /^[^\s()",=!]+/.exec(q.slice(i));
      if (!m) throw new Error("クエリの書き方がちがいます：" + q.slice(i, i + 10));
      out.push({ t: "word", v: m[0] });
      i += m[0].length;
    }
    return out;
  }

  function parseQuery(q) {
    var tk = tokenize(q || ""), p = 0, conds = [], limit = 100;
    function next() { return tk[p++]; }
    while (p < tk.length) {
      var w = next();
      if (w.t === "word" && w.v === "limit") { limit = Number(next().v); continue; }
      if (w.t === "word" && w.v === "and") continue;
      if (w.t !== "word") throw new Error("クエリの書き方がちがいます");
      var field = w.v, op = next();
      if (op.t === "op") {
        var val = next();
        conds.push({ field: field, op: op.v, values: [val.v] });
      } else if (op.t === "word" && op.v === "in") {
        if (next().t !== "(") throw new Error("in のあとは (");
        var vals = [], x;
        while ((x = next()) && x.t !== ")") if (x.t === "str") vals.push(x.v);
        conds.push({ field: field, op: "in", values: vals });
      } else throw new Error("知らない書き方：" + JSON.stringify(op));
    }
    if (limit > 500) throw new Error("limit は 500 まで");
    return { conds: conds, limit: limit };
  }

  function match(rec, c) {
    var v = c.field === "$id" ? String(rec.$id.value) : String(rec[c.field] ? rec[c.field].value : "");
    if (c.op === "=") return v === String(c.values[0]);
    if (c.op === "!=") return v !== String(c.values[0]);
    return c.values.indexOf(v) >= 0;
  }

  function createFakeKintone(opts) {
    var handlers = [];
    var apps = opts.apps; // { appId: [record, ...] }
    var calls = [];
    var kintone = {
      events: {
        on: function (types, fn) {
          [].concat(types).forEach(function (t) { handlers.push({ type: t, fn: fn }); });
        },
      },
      api: function (path, method, params) {
        calls.push({ path: path, method: method, params: JSON.parse(JSON.stringify(params)) });
        return new Promise(function (resolve, reject) {
          if (opts.failApi) return reject({ code: "CB_IJ01", message: "（まね）読めませんでした" });
          if (method !== "GET" || !/\/k\/v1\/records\.json$/.test(path)) return reject({ message: "まねしていない API：" + method + " " + path });
          var rows = apps[params.app];
          if (!rows) return reject({ code: "GAIA_AP01", message: "アプリがありません" });
          try {
            var q = parseQuery(params.query);
          } catch (e) {
            return reject({ code: "GAIA_IQ11", message: e.message });
          }
          var found = rows.filter(function (r) { return q.conds.every(function (c) { return match(r, c); }); }).slice(0, q.limit);
          var pick = function (r) {
            if (!params.fields) return r;
            var o = {};
            params.fields.forEach(function (f) { if (r[f]) o[f] = r[f]; });
            return o;
          };
          resolve({ records: JSON.parse(JSON.stringify(found.map(pick))), totalCount: null });
        });
      },
      app: {
        getId: function () { return opts.appId; },
        getFieldElements: function (code) { return opts.getFieldElements ? opts.getFieldElements(code) : null; },
        getHeaderMenuSpaceElement: function () { return opts.headerSpace || null; },
      },
    };
    kintone.api.url = function (path) { return "https://example.cybozu.com" + path; };

    /** そのイベントのハンドラーを、kintone と同じ順で動かす。最後に返したものを返す */
    function trigger(type, event) {
      var list = handlers.filter(function (h) { return h.type === type; });
      var isChange = /\.change\./.test(type);
      var result = Promise.resolve(event);
      list.forEach(function (h) {
        result = result.then(function (ev) {
          var r = h.fn(ev || event);
          if (isChange && r && typeof r.then === "function") throw new Error("change のイベントは Promise を返せません（公式の決まり）");
          return r;
        });
      });
      return result;
    }

    return { kintone: kintone, trigger: trigger, calls: calls, handlers: handlers };
  }

  var api = { createFakeKintone: createFakeKintone, parseQuery: parseQuery };
  if (typeof module === "object" && module.exports) module.exports = api;
  root.FakeKintone = api;
})(typeof window !== "undefined" ? window : globalThis);
