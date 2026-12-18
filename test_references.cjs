const { test } = require("node:test");
const assert = require("node:assert/strict");
const { verifyExternal } = require("./static/verify-core.js");
const { casesFor } = require("./static/scenarios.js");
function check(name, patch = () => {}) {
  const files = casesFor(name);
  patch(...files);
  return verifyExternal(null, ...files);
}
for (const token of [
  "NULL",
  "none",
  "  NuLl  ",
  "N/A",
  "0",
  "-",
  "",
  "0000",
  "N.A.",
]) {
  test(
    "reject placeholder " + JSON.stringify(token) + " in each source",
    () => {
      for (const pos of [0, 1, 2]) {
        assert.throws(
          () =>
            check("clean", (...lists) => {
              lists[pos][0].utr = token;
            }),
          /invalid UTR/i,
        );
      }
    },
  );
}
test("two distinct references on one invoice flag both payments", () => {
  const result = check("repeat");
  assert.equal(result.length, 2);
  for (const row of result) {
    assert.equal(row.issue, "Multiple references for one invoice");
    assert.deepEqual(row.invoiceLinks[0].references, ["AX81", "AX92"]);
  }
});
test("split payments also require review without a duplicate verdict", () => {
  const r = check("split");
  assert.ok(r.every((x) => x.issue === "Multiple references for one invoice"));
});
test("a reversal remains visible alongside the invoice warning", () => {
  const r = check("reversal");
  assert.match(r[1].issue, /settlement or reversal/);
  assert.equal(r[1].invoiceLinks.length, 1);
});
test("case and surrounding whitespace are normalized", () => {
  const r = check("repeat", (b, i) => {
    i[1].invoice = "  inv-410  ";
  });
  assert.equal(r[1].invoiceLinks.length, 1);
});
test("a repeated row is not a second reference", () => {
  const r = check("clean", (b, i) => i.push({ ...i[0] }));
  assert.equal(r[0].issue, "Ambiguous mapping");
  assert.deepEqual(r[0].invoiceLinks, []);
});
test("equal amounts with distinct invoices stay matched", () => {
  assert.ok(check("clean").every((r) => r.issue === "Three records agree"));
});
test("unknown invoice values do not create false links", () => {
  for (const missing of [undefined, "", "N/A", "NONE", "NULL"]) {
    const r = check("repeat", (b, i) =>
      i.forEach((x) => (x.invoice = missing)),
    );
    assert.ok(r.every((x) => !x.invoiceLinks.length));
  }
});
test("distinct references from payment history also count", () => {
  const r = check("clean", (b, i, h) => {
    h[1].invoice = i[0].invoice;
    delete i[1].invoice;
  });
  assert.equal(r[0].invoiceLinks.length, 1);
});
test("a valid reference containing NONE is retained", () => {
  const r = check("clean", (...files) =>
    files.forEach((f) => (f[0].utr = "NONE-14")),
  );
  assert.equal(r[0].issue, "Three records agree");
});
test("all three linked payments retained irrespective of row order", () => {
  const r = check("repeat", (...files) =>
    files.forEach((f) => f.unshift({ ...f[0], utr: "AX47" })),
  );
  assert.ok(r.every((x) => x.invoiceLinks[0].references.length === 3));
});
