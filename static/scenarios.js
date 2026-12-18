// Fictional records generated afresh for the walkthrough and regression tests.
function casesFor(name) {
  const payments = [
    { utr: "AX81", invoice: "INV-410", value: -1200000 },
    {
      utr: "AX92",
      invoice: name === "clean" ? "INV-411" : "INV-410",
      value: name === "split" ? -300000 : -1200000,
    },
  ];
  if (name === "null" || name === "none") payments[0].utr = name.toUpperCase();
  return ["Posted", "Paid", "Completed"].map((status, source) =>
    payments.map((p, i) => ({
      company: "Orchid Demo",
      account: "TRAINING",
      date: i ? "2026-04-08" : "2026-04-07",
      line: i + 2,
      utr: p.utr,
      value: p.value,
      status: name === "reversal" && source === 0 && i ? "Reversed" : status,
      ...(source === 1 ? { invoice: p.invoice } : {}),
      ...(source !== 0 ? { voucher: "V-" + (80 + i) } : {}),
    })),
  );
}
if (typeof module !== "undefined") module.exports = { casesFor };
