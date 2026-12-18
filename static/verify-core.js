"use strict";
// This stage sees four aggregate amounts, never a voucher register.
function reconcileTotals(rows, totals) {
  const diffs = [];
  for (const [label, limits] of Object.entries(totals)) {
    const actual = [0, 0];
    for (const row of rows)
      if (row.label === label)
        actual[row.value > 0 ? 0 : 1] += Math.abs(row.value);
    limits.forEach((expected, i) => {
      if (actual[i] !== expected)
        diffs.push({
          label,
          side: i ? "Credit" : "Debit",
          expected,
          observed: actual[i],
          short: expected - actual[i],
        });
    });
  }
  return diffs;
}
// Deliberately separate ID lookup: a reprint is internal evidence only.
function registerMissing(rows, register) {
  const seen = new Set(rows.map((x) => x.ref));
  return [...new Set(register.filter((x) => !seen.has(x)))];
}
function readEvidenceCSV(text) {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  function parse(line) {
    let pos = 0;
    const cells = [],
      pattern = /("(?:[^"]|"")*"|[^",]*)(,|$)/y;
    for (;;) {
      pattern.lastIndex = pos;
      const m = pattern.exec(line);
      if (!m) throw Error("Invalid CSV quoting");
      cells.push(
        (m[1].startsWith('"')
          ? m[1].slice(1, -1).replaceAll('""', '"')
          : m[1]
        ).trim(),
      );
      if (!m[2]) return cells;
      pos = pattern.lastIndex;
    }
  }
  const names = parse(lines.shift()).map((x) => x.toLowerCase());
  if (new Set(names).size !== names.length) throw Error("Duplicate columns");
  return lines.flatMap((raw, i) => {
    if (!raw.trim()) return [];
    const cells = parse(raw);
    if (cells.length !== names.length)
      throw Error("Column count at line " + (i + 2));
    const obj = Object.fromEntries(names.map((n, k) => [n, cells[k]]));
    if (
      !/^-?(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d{1,2})?$/.test(
        obj.amount,
      )
    )
      throw Error("Invalid signed INR amount at line " + (i + 2));
    const [w, f = ""] = obj.amount.replaceAll(",", "").split(".");
    return [{ ...obj, value: Number(w + f.padEnd(2, "0")), line: i + 2, raw }];
  });
}
// Cross-source verification requires a posted bank transaction and a unique
// mapping from its external reference to a voucher. Never link by amount alone.
function verifyExternal(rows, bank, invoices, history) {
  const norm = (s) =>
    String(s ?? "")
      .trim()
      .toUpperCase();
  const exists = new Set((rows || []).map((x) => norm(x.ref)));
  const groups = new Map(),
    findings = [];
  const companies = new Set();
  const placeholder = /^(?:0+|[-–—]+|N[./]?A\.?|NULL|NONE)$/;
  const byInvoice = new Map();
  const invoiceIds = new Map();
  for (const [kind, list] of Object.entries({ bank, invoices, history })) {
    for (const x of list) {
      const org = norm(x.company),
        acct = norm(x.account),
        id = norm(x.utr);
      if (!id || placeholder.test(id)) {
        throw Error(
          kind +
            " line " +
            x.line +
            " · Invalid UTR. Replace the missing or placeholder reference with a real transaction ID.",
        );
      }
      const invoice = norm(x.invoice);
      if (invoice && !placeholder.test(invoice)) {
        if (!byInvoice.has(invoice)) byInvoice.set(invoice, new Set());
        byInvoice.get(invoice).add(id);
        if (!invoiceIds.has(id)) invoiceIds.set(id, new Set());
        invoiceIds.get(id).add(invoice);
      }
      if (
        !org ||
        !acct ||
        !Number.isSafeInteger(x.value) ||
        !x.value ||
        !/^\d{4}-\d{2}-\d{2}$/.test(x.date) ||
        !Number.isFinite(Date.parse(x.date)) ||
        new Date(x.date).toISOString().slice(0, 10) !== x.date ||
        !norm(x.status) ||
        (rows !== null && kind !== "bank" && !norm(x.voucher))
      )
        throw Error(
          "Check " +
            kind +
            " line " +
            x.line +
            " for missing fields or invalid dates.",
        );
      companies.add(JSON.stringify([org, acct]));
      if (!groups.has(id))
        groups.set(id, { bank: [], invoices: [], history: [] });
      groups.get(id)[kind].push(x);
    }
  }
  if (companies.size !== 1 || !bank.length)
    throw Error(
      "Use records for one company and account with a nonempty statement.",
    );
  // Keep links bounded even when thousands of rows reuse one invoice number.
  const alerts = new Map();
  for (const [invoice, ids] of byInvoice) {
    if (ids.size > 1)
      alerts.set(invoice, {
        invoice,
        count: ids.size,
        references: Array.from(ids).sort().slice(0, 10),
      });
  }
  for (const [id, g] of groups) {
    const links = [...g.invoices, ...g.history],
      all = [...g.bank, ...links];
    const refs = new Set(links.map((x) => norm(x.voucher)).filter(Boolean));
    const ref = refs.size === 1 ? [...refs][0] : "";
    const issue =
      g.bank.length !== 1
        ? "Missing or repeated bank reference"
        : !links.length
          ? "No supporting record"
          : refs.size > 1 || g.invoices.length > 1 || g.history.length > 1
            ? "Ambiguous mapping"
            : !["POSTED", "CLEARED", "SETTLED"].includes(
                  norm(g.bank[0].status),
                ) ||
                g.invoices.some((x) => norm(x.status) !== "PAID") ||
                g.history.some(
                  (x) =>
                    !["POSTED", "SETTLED", "COMPLETED"].includes(
                      norm(x.status),
                    ),
                )
              ? "Check settlement or reversal"
              : all.some((x) => x.value !== g.bank[0].value)
                ? "Amount or direction conflict"
                : all.some((x) => x.date !== g.bank[0].date)
                  ? "Date conflict"
                  : rows === null
                    ? !g.invoices.length
                      ? "No invoice match"
                      : !g.history.length
                        ? "No history match"
                        : "Three records agree"
                    : exists.has(ref)
                      ? "Voucher ID present"
                      : "Referenced ID absent";
    const invoiceLinks = Array.from(invoiceIds.get(id) || [], (key) =>
      alerts.get(key),
    ).filter(Boolean);
    const warning = "Multiple references for one invoice";
    // Retain settlement and missing-record findings, even for a shared invoice.
    const combined = !invoiceLinks.length
      ? issue
      : issue === "Three records agree"
        ? warning
        : issue + " · " + warning;
    findings.push({
      id,
      ref,
      issue: combined,
      primaryIssue: issue,
      invoiceLinks,
      proof: g,
    });
  }
  return findings;
}
if (typeof module !== "undefined")
  module.exports = {
    reconcileTotals,
    registerMissing,
    readEvidenceCSV,
    verifyExternal,
  };
