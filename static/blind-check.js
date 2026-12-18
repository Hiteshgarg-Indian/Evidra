"use strict";
// No reference data, expected totals, mutation labels, or retained state.
function inspectPostings(rows) {
  const buckets = new Map(),
    series = new Map(),
    issues = [],
    holes = [];
  for (const { ref, label, value } of rows) {
    if (
      !Number.isSafeInteger(value) ||
      !value ||
      typeof label !== "string" ||
      !label.trim() ||
      typeof ref !== "string" ||
      !ref.trim()
    )
      throw Error(
        "Expected a voucher ID, book label and nonzero integer paise.",
      );
    if (!buckets.has(ref)) buckets.set(ref, []);
    buckets.get(ref).push({ label, value });
  }
  for (const [ref, lines] of buckets) {
    const m = /^(.+?)(\d{1,12})$/.exec(ref);
    if (m) {
      const key = m[1] + "|" + m[2].length;
      if (!series.has(key)) series.set(key, []);
      series
        .get(key)
        .push({ ref, num: Number(m[2]), prefix: m[1], width: m[2].length });
    }
    const counts = new Map();
    let debit = 0,
      credit = 0;
    for (const { label, value } of lines) {
      if (value > 0) debit += value;
      else credit -= value;
      const k = JSON.stringify([label, value]);
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    if (!Number.isSafeInteger(debit) || !Number.isSafeInteger(credit))
      throw Error("Voucher exceeds exact amount range.");
    const gap = debit - credit;
    const repeated = [...counts]
      .filter(([key, n]) => n > 1)
      .map(([key, n]) => [...JSON.parse(key), n]);
    let signal = "";
    if (!debit || !credit) signal = "One side absent";
    else if (
      !gap &&
      repeated.length === counts.size &&
      new Set(counts.values()).size === 1
    )
      signal = "Repeated balanced set";
    else if (gap && repeated.some(([, v, n]) => v * (n - 1) === gap))
      signal = "Repeated posting";
    else if (gap) signal = "Amount imbalance";
    if (signal) issues.push({ ref, signal, debit, credit, gap });
  }
  // Gaps are hints only. Never assume a first/last ID or contiguous numbering.
  for (const group of series.values()) {
    group.sort((a, b) => a.num - b.num);
    for (let i = 1; i < group.length; i++) {
      const a = group[i - 1],
        b = group[i];
      if (b.num - a.num > 1)
        holes.push({
          before: a.ref,
          after: b.ref,
          prefix: a.prefix,
          width: a.width,
          from: a.num + 1,
          to: b.num - 1,
        });
    }
  }
  return { issues, holes, seen: buckets.size };
}
if (typeof module !== "undefined") module.exports = inspectPostings;
if (typeof self !== "undefined" && typeof document === "undefined") {
  self.onmessage = (e) => self.postMessage(inspectPostings(e.data));
}
