"use strict";
const cases = [
  [
    "null",
    "NULL",
    "Can NULL identify a payment?",
    "The import stops at the first invalid UTR. Correct the reference in the original file before comparing records.",
  ],
  [
    "none",
    "NONE",
    "What if all three files say NONE?",
    "Identical placeholders cannot identify a transfer. Even agreement across three files is insufficient.",
  ],
  [
    "repeat",
    "Shared invoice",
    "One invoice, two ₹12,000 transfers",
    "Each reference agrees across the three files. The same invoice appears under two references. Check the beneficiary credits and any reversals before concluding it was paid twice.",
  ],
  [
    "split",
    "Split amounts",
    "What if the amounts differ?",
    "These could be instalments. Compare both payments with the invoice total and payment schedule.",
  ],
  [
    "reversal",
    "Reversal",
    "What if one payment was reversed?",
    "The second bank row says Reversed. The shared invoice warning remains visible alongside the settlement conflict.",
  ],
  [
    "clean",
    "Control",
    "Same amount, different invoices",
    "The references are valid and the invoices are distinct. Equal amounts alone do not trigger a duplicate warning.",
  ],
];
const $ = (id) => document.getElementById(id);
function table(headers, rows) {
  const t = document.createElement("table");
  for (const [i, cells] of [headers, ...rows].entries()) {
    const tr = document.createElement("tr");
    t.append(tr);
    for (const value of cells) {
      const td = document.createElement(i ? "td" : "th");
      td.textContent = value;
      tr.append(td);
    }
  }
  return t;
}
const amount = (x) => "₹" + (Math.abs(x.value) / 100).toLocaleString("en-IN");
function show(n) {
  const [name, label, title, note] = cases[n],
    files = casesFor(name);
  $("steps").replaceChildren(
    ...cases.map(([id, text], i) => {
      const b = document.createElement("button");
      b.textContent = text;
      b.setAttribute("aria-pressed", String(i === n));
      b.onclick = () => show(i);
      return b;
    }),
  );
  $("position").textContent = "CASE " + (n + 1) + " OF " + cases.length;
  $("caseTitle").textContent = title;
  $("inputs").replaceChildren(
    table(
      ["UTR", "Invoice", "Outflow", "Bank"],
      files[0].map((x, i) => [x.utr, files[1][i].invoice, amount(x), x.status]),
    ),
  );
  const result = $("result");
  result.replaceChildren();
  result.className = "warn";
  function line(text) {
    const el = document.createElement("p");
    el.textContent = text;
    result.append(el);
  }
  const heading = document.createElement("h3");
  result.append(heading);
  try {
    const findings = verifyExternal(null, ...files);
    const flagged = findings.filter(
      (x) => x.issue !== "Three records agree",
    ).length;
    heading.textContent = flagged
      ? flagged + " payments need review"
      : "Both references matched";
    if (!flagged) result.className = "";
    for (const x of findings) line(x.id + " · " + x.issue);
  } catch (err) {
    if (!err.message.includes("Invalid UTR")) throw err;
    heading.textContent = "Import blocked";
    line(err.message);
  }
  line(note);
  $("source").replaceChildren(
    table(
      ["File", "Line", "UTR", "Invoice", "Outflow", "Status"],
      files.flatMap((list, i) =>
        list.map((x) => [
          ["Bank", "Invoices", "History"][i],
          x.line,
          x.utr,
          x.invoice || "—",
          amount(x),
          x.status,
        ]),
      ),
    ),
  );
  $("prev").disabled = n === 0;
  $("prev").onclick = () => show(n - 1);
  $("next").textContent = n === cases.length - 1 ? "Restart ↻" : "Next case →";
  $("next").onclick = () => show((n + 1) % cases.length);
  history.replaceState(null, "", "#" + name);
}
show(
  Math.max(
    0,
    cases.findIndex(([id]) => id === location.hash.slice(1)),
  ),
);
