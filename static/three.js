"use strict";
// One physical CSV line per posting. No dependency on a report or expected answers.
function compareThree(files) {
  const roles = ["Bank", "Cashbook", "Tally"],
    labels = ["Bank", "Cash book", "Tally"];
  const norm = (x) => x.trim().replace(/\s+/g, " ").toUpperCase();
  const requireThat = (ok, msg) => {
    if (!ok) throw Error(msg);
  };
  requireThat(files.length === 3, "Supply three CSV files.");
  function fields(line, where) {
    const cells = [];
    let pos = 0;
    const field = /("(?:[^"]|"")*"|[^",]*)(,|$)/y;
    while (true) {
      field.lastIndex = pos;
      const m = field.exec(line);
      requireThat(m, "Invalid CSV quoting at " + where);
      cells.push(
        m[1].startsWith('"') ? m[1].slice(1, -1).replaceAll('""', '"') : m[1],
      );
      if (!m[2]) return cells;
      pos = field.lastIndex;
    }
  }
  function paise(s, loc) {
    s = s.trim().replace(/^₹\s*/, "");
    if (!s) return 0;
    requireThat(
      /^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d{1,2})?$/.test(
        s,
      ),
      "Invalid INR amount at " + loc,
    );
    const [whole, fraction = ""] = s.replaceAll(",", "").split(".");
    const value = Number(whole + fraction.padEnd(2, "0"));
    requireThat(
      Number.isSafeInteger(value) && value <= 800000000000,
      "Amount exceeds supported range at " + loc,
    );
    return value;
  }
  let identity;
  const keys = new Set();
  const sources = files.map(({ name, text }, i) => {
    const lines = text.replace(/^\uFEFF/, "").split(/\r\n|\n|\r/);
    const headers = fields(lines.shift(), name).map((x) =>
      x.trim().toLowerCase(),
    );
    requireThat(
      new Set(headers).size === headers.length &&
        [
          "company",
          "account",
          "period",
          "source",
          "date",
          "reference",
          "debit",
          "credit",
        ].every((x) => headers.includes(x)),
      labels[i] + " needs unique columns matching the sample template.",
    );
    const groups = new Map(),
      entries = [];
    lines.forEach((line, j) => {
      if (!line.trim()) return;
      const loc = labels[i] + " line " + (j + 2),
        cells = fields(line, loc);
      requireThat(
        cells.length === headers.length,
        "Check column count at " + loc,
      );
      const row = Object.fromEntries(
        headers.map((h, k) => [h, cells[k].trim()]),
      );
      const id = [norm(row.company), norm(row.account), row.period];
      requireThat(
        id[0] && id[1] && /^\d{4}-(0[1-9]|1[012])$/.test(id[2]),
        "Missing company, account or YYYY-MM period at " + loc,
      );
      identity ??= id;
      requireThat(
        identity.every((x, k) => x === id[k]),
        "Company, account or month differs at " + loc,
      );
      requireThat(
        norm(row.source) === roles[i].toUpperCase(),
        "Wrong source at " + loc + ". Expected " + roles[i],
      );
      const day = row.date.replace(/^(\d\d)[/-](\d\d)[/-](\d{4})$/, "$3-$2-$1");
      requireThat(
        /^\d{4}-\d\d-\d\d$/.test(day) &&
          day.slice(0, 7) === id[2] &&
          Number.isFinite(Date.parse(day)) &&
          new Date(day).toISOString().startsWith(day),
        "Invalid date or period at " + loc,
      );
      const ref = row.reference.toUpperCase();
      requireThat(
        ref.length <= 100 && !/^(?:0*|[-–—]+|N[./]?A\.?|NONE|NULL)$/.test(ref),
        "Use a shared transaction reference at " + loc,
      );
      const dr = paise(row.debit, loc),
        cr = paise(row.credit, loc);
      requireThat(
        Boolean(dr) !== Boolean(cr),
        "Use one positive amount at " + loc,
      );
      const value = i === 0 ? cr - dr : dr - cr;
      const entry = { line: j + 2, ref, value, day, raw: line };
      entries.push(entry);
      requireThat(entries.length <= 5000, "Limit each CSV to 5,000 entries.");
      keys.add(ref);
      if (!groups.has(ref)) groups.set(ref, []);
      groups.get(ref).push(entry);
    });
    requireThat(entries.length, "No rows for " + labels[i]);
    return { groups, entries, name, header: text.split(/[\r\n]/, 1)[0] };
  });
  const rows = Array.from(keys, (ref) => {
    const sets = sources.map((x) => x.groups.get(ref) || []);
    const totals = sets.map((g) =>
      g.length ? g.reduce((s, x) => s + x.value, 0) : null,
    );
    const issues = [];
    sets.forEach((g, i) => {
      if (!g.length) issues.push("No " + labels[i] + " match");
      else if (g.length > 1)
        issues.push("Repeated " + labels[i] + " reference");
    });
    const present = totals.filter((v) => v !== null);
    if (new Set(present).size > 1)
      issues.push(
        new Set(present.map(Math.sign)).size > 1
          ? "Direction differs"
          : "Amount differs",
      );
    if (new Set(sets.flat().map((x) => x.day)).size > 1)
      issues.push("Dates differ");
    const proofs = sets.flatMap((g, i) =>
      g.map((x) => ({
        ...x,
        source: i,
        label: labels[i] + " · line " + x.line,
      })),
    );
    return {
      ref,
      totals,
      issues,
      proofs,
      title: issues[0] || "Entries agree",
      status: issues.length ? "Review" : "Matched",
    };
  });
  rows.sort(
    (a, b) => Number(a.status === "Matched") - Number(b.status === "Matched"),
  );
  return {
    kind: "three",
    org: identity[0] + " · …" + identity[1].slice(-4) + " · " + identity[2],
    rows,
    sources: sources.map(({ groups, ...src }) => src),
  };
}
if (typeof module !== "undefined") module.exports = compareThree;
