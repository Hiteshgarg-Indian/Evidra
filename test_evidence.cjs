const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const inspect = require("./static/blind-check.js");
const {
  verifyExternal,
  readEvidenceCSV,
  registerMissing,
  reconcileTotals,
} = require("./static/verify-core.js");
const files = ["bank", "invoices", "history"].map((name) =>
  readEvidenceCSV(fs.readFileSync("static/verify/" + name + ".csv", "utf8")),
);
const postings = require("./static/verify/postings.json");
test("distinguish agreement, missing invoice and a possible reversal", () => {
  const results = verifyExternal(null, ...files);
  assert.deepEqual(
    results.map((r) => r.issue),
    ["Three records agree", "No invoice match", "Check settlement or reversal"],
  );
  assert.equal(results[0].proof.bank[0].value, -450025);
  assert.equal(results[0].proof.bank[0].line, 2);
});
test("reject mixed accounts", () => {
  const other = structuredClone(files);
  other[1][0].account = "OTHER";
  assert.throws(() => verifyExternal(null, ...other), /one company/);
});
test("a repeated reference needs review", () => {
  const repeated = structuredClone(files);
  repeated[0].push(repeated[0][0]);
  assert.equal(
    verifyExternal(null, ...repeated)[0].issue,
    "Missing or repeated bank reference",
  );
});
test("one missing line breaks the balance", () => {
  assert.equal(inspect(postings.slice(1)).issues[0].signal, "One side absent");
});
test("a missing whole voucher can leave a balanced book", () => {
  const remaining = [];
  assert.deepEqual(inspect(remaining).issues, []);
  assert.equal(
    reconcileTotals(remaining, { "Cash book": [0, 100] })[0].short,
    100,
  );
  assert.deepEqual(registerMissing(remaining, ["PAY/6"]), ["PAY/6"]);
});
test("a balanced repetition is still flagged", () => {
  assert.equal(
    inspect([...postings, ...postings]).issues[0].signal,
    "Repeated balanced set",
  );
});
