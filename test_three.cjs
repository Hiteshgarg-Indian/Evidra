const assert = require("node:assert/strict"),
  run = require("./static/three.js");
const src = ["statement", "cashbook", "tally"].map((name) => ({
  name,
  text: require("fs").readFileSync("static/three/" + name + ".csv", "utf8"),
}));
const result = run(src),
  row = (ref) => result.rows.find((x) => x.ref === ref);
assert.deepEqual(row("NEFT801").totals, [-1850000, -1850000, -1580000]);
assert.equal(row("UTR702").status, "Matched");
assert.deepEqual(row("FEE303").totals, [-29500, null, null]);
assert.equal(row("IMPS606").totals[2], null);
assert.equal(row("CHQ499").totals[0], null);
assert.equal(row("CHQ440").proofs.length, 4);
assert.equal(row("UPI552").title, "Dates differ");
function change(from, to) {
  return run(
    src.map((x, i) => (i !== 2 ? x : { ...x, text: x.text.replace(from, to) })),
  );
}
for (const [x, y] of [
  ["DEMO01", "OTHER"],
  ["Sample", "Other"],
  ["2025-03", "2025-04"],
  ["Tally", "Bank"],
  ["15800", "1.234"],
  ["NEFT801", ""],
  ["03/03", "31/02"],
  ["03/03", "03/04"],
])
  assert.throws(() => change(x, y));
assert.equal(
  change("15800", "18500").rows.find((x) => x.ref === "NEFT801").status,
  "Matched",
);
assert.equal(
  change(",,15800,", ",18500,,").rows.find((x) => x.ref === "NEFT801").title,
  "Direction differs",
);
assert.equal(
  change("15800", '"1,23,450.99"').rows.find((x) => x.ref === "NEFT801")
    .totals[2],
  -12345099,
);
console.log("18 checks passed");
