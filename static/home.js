"use strict";
const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
});
const money = (n) => (n === null ? "No match" : currency.format(n / 100));
const modes = {
  three: {
    labels: ["Bank", "Cash book", "Tally"],
    files: ["statement", "cashbook", "tally"],
  },
  verify: {
    labels: ["Bank", "Paid invoices", "History"],
    files: ["bank", "invoices", "history"],
  },
};
let records = [],
  visible = [],
  current,
  org,
  mode,
  sources,
  filter,
  tab = 0;
const reviewed = new Set();
const filters = {
  review: "Needs review",
  matched: "Matched",
  all: "All records",
  reviewed: "Reviewed",
};
const includes = (row, key) =>
  key === "all" ||
  (key === "reviewed" ? reviewed.has(row.ref) : row.status === key);

function load(files, kind, sample) {
  let result, name;
  if (kind === "three") {
    const comparison = compareThree(files);
    name = comparison.org;
    result = comparison.rows.map((row) => ({
      ...row,
      status: row.issues.length ? "review" : "matched",
      evidence: files.map((_, i) => row.proofs.filter((p) => p.source === i)),
    }));
  } else {
    const lists = files.map((f) => readEvidenceCSV(f.text));
    if (lists.some((list) => !list.length || list.length > 5000))
      throw Error("Each file needs 1–5,000 records.");
    const matches = verifyExternal(null, ...lists);
    const months = new Set(lists.flat().map((r) => r.date.slice(0, 7)));
    if (months.size !== 1) throw Error("Choose one calendar month.");
    name = lists[0][0].company + " · " + [...months][0];
    result = matches.map((m) => {
      const evidence = [m.proof.bank, m.proof.invoices, m.proof.history];
      const ok = m.issue === "Three records agree";
      return {
        ref: m.id,
        invoiceLinks: m.invoiceLinks,
        status: ok ? "matched" : "review",
        title: m.issue,
        issues: ok ? [] : [m.issue],
        evidence,
        totals: evidence.map((rows) =>
          rows.length === 1 ? rows[0].value : null,
        ),
      };
    });
  }
  org = (sample ? "Fictional demo · " : "") + name;
  mode = kind;
  records = result;
  sources = files.map((f) => f.name);
  reviewed.clear();
  choose(records.some((r) => r.status === "review") ? "review" : "all");
}
function choose(key) {
  filter = key;
  current = null;
  tab = 0;
  $("find").value = "";
  render();
}
function render() {
  $("org").textContent = org;
  $("tools").textContent = mode === "three" ? "Invoice demo" : "Ledger demo";
  $("progress").max = records.length;
  $("progress").value = reviewed.size;
  $("progressText").textContent =
    reviewed.size + " of " + records.length + " reviewed";
  const q = $("find").value.trim().toLowerCase().replaceAll(",", "");
  $("clear").hidden = !q;
  $("counts").innerHTML = Object.entries(filters)
    .map(([k, label]) => {
      const active = !q && k === filter;
      return `<button data-filter="${k}" aria-pressed="${active}" class="${active ? "active" : ""}"><span>${label}</span><b>${records.filter((r) => includes(r, k)).length}</b></button>`;
    })
    .join("");
  visible = records.filter((r) =>
    q
      ? [
          r.ref,
          r.title,
          ...(r.invoiceLinks || []).map((x) => x.invoice),
          ...r.totals.map(money),
        ]
          .join(" ")
          .toLowerCase()
          .replaceAll(",", "")
          .includes(q)
      : includes(r, filter),
  );
  if (!visible.includes(current)) current = visible[0];
  $("count").textContent = current
    ? visible.indexOf(current) + 1 + " of " + visible.length
    : "0 results";
  $("list").innerHTML = visible
    .map(
      (r, i) =>
        `<button data-index="${i}" class="${current === r ? "selected" : ""}" aria-pressed="${current === r}"><b>${reviewed.has(r.ref) ? "✓ " : ""}${esc(r.ref)}</b><small>${esc(r.title)}</small></button>`,
    )
    .join("");
  $("method").textContent =
    (mode === "three"
      ? "Amounts are totals per reference. Bank debits and credits in the books both represent outflows."
      : "Records are grouped by UTR. The first conflict per reference is shown alongside any shared invoice warning. Repeated rows are shown separately.") +
    " Review marks last until reload or import. Export includes the original rows.";
  if (!current) {
    $("detail").textContent =
      "No records here. Select another filter or clear your search.";
    return;
  }
  const r = current,
    done = reviewed.has(r.ref),
    labels = modes[mode].labels;
  const cards = labels
    .map(
      (l, i) =>
        `<button data-source="${i}"><small>${l} ↗</small>${r.evidence[i].length > 1 && mode === "verify" ? "Multiple rows" : money(r.totals[i])}</button>`,
    )
    .join("");
  const evidence = labels
    .map(
      (l, i) =>
        `<details class="source" id="src${i}" open><summary>${l} · ${esc(sources[i])}</summary>${r.evidence[i].map((x) => `<p class="raw">Line ${x.line} · ${esc(x.raw)}</p>`).join("") || "<p>No exact reference in this file.</p>"}</details>`,
    )
    .join("");
  const hint =
    r.status === "matched"
      ? "The checked fields agree. These files alone cannot confirm final settlement."
      : r.evidence.some((g) => g.length > 1)
        ? "Check the source rows for split entries or duplicate postings. A repeated reference alone cannot prove a second payment."
        : r.evidence.some((g) => !g.length)
          ? "Check reference spelling, timing and file coverage before treating a row as missing."
          : "Compare the source rows and check the original transaction before making a correction.";
  const amounts = r.totals.filter((x) => x !== null);
  const gap =
    amounts.length > 1 ? Math.max(...amounts) - Math.min(...amounts) : 0;
  const linked = (r.invoiceLinks || [])
    .map(
      (link) =>
        `<div class="explain"><h3>${esc(link.invoice)} · ${link.count} references</h3><p>Check for a split payment, retry, reversal or reuse of an invoice number. This does not prove duplicate settlement.</p>${link.references
          .filter((id) => id !== r.ref)
          .map(
            (id) =>
              `<button data-related="${esc(id)}">Inspect ${esc(id)} →</button>`,
          )
          .join(
            " ",
          )}${link.count > 10 ? "<p>Showing the first 10 references. Search by invoice for the full group.</p>" : ""}</div>`,
    )
    .join("");
  const overview = `<div class="amounts">${cards}</div><div class="explain"><h3>${esc(r.issues.join(" · ") || r.title)}</h3>${gap ? `<p>Largest difference <strong>${money(gap)}</strong></p>` : ""}<p>${hint}</p></div>${linked}<button class="jump" data-tab="1">Inspect source rows →</button>`;
  $("detail").innerHTML =
    `<div class="line"><span class="tag ${r.status === "matched" ? "ok" : ""}">${filters[r.status]}</span><small>${done ? "✓ Reviewed" : "Unreviewed"} · INR</small></div>
 <h2 class="hero">${esc(r.ref)}</h2><div class="views"><button data-tab="0" aria-pressed="${!tab}">Overview</button><button data-tab="1" aria-pressed="${!!tab}">Source records</button></div>
 ${tab ? evidence : overview}
 <div class="actions"><button id="review" class="primary">${done ? "Undo review" : "✓ Mark reviewed"}</button><div><button id="prev" aria-label="Previous" ${r === visible[0] ? "disabled" : ""}>←</button> <button id="next" ${r === visible.at(-1) ? "disabled" : ""}>Next →</button></div></div>`;
}
function move(index) {
  current = visible[index];
  render();
  $("list")
    .querySelector(".selected")
    ?.scrollIntoView({ block: "nearest", inline: "nearest" });
}
$("counts").onclick = (e) => {
  const b = e.target.closest("button");
  if (b) choose(b.dataset.filter);
};
$("list").onclick = (e) => {
  const b = e.target.closest("button");
  if (b) move(+b.dataset.index);
};
$("detail").onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.related) {
    $("find").value = "";
    filter = "all";
    current = records.find((row) => row.ref === b.dataset.related);
    tab = 1;
    render();
    $("list")
      .querySelector(".selected")
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
    return;
  }
  if (b.id === "review") {
    if (reviewed.has(current.ref)) reviewed.delete(current.ref);
    else reviewed.add(current.ref);
    render();
  } else if (b.id === "prev" || b.id === "next")
    move(visible.indexOf(current) + (b.id === "prev" ? -1 : 1));
  else if (b.dataset.tab !== undefined || b.dataset.source !== undefined) {
    tab = Number(b.dataset.tab ?? 1);
    render();
    if (b.dataset.source !== undefined)
      $("src" + b.dataset.source)
        .querySelector("summary")
        .focus();
    else
      $("detail")
        .querySelector("[aria-pressed=true]")
        .focus({ preventScroll: true });
  }
};
$("find").oninput = () => {
  current = null;
  tab = 0;
  render();
};
$("clear").onclick = () => {
  $("find").value = "";
  render();
  $("find").focus();
};
document.addEventListener("keydown", (e) => {
  if (
    $("importer").open ||
    e.target.closest("input,select") ||
    e.metaKey ||
    e.ctrlKey ||
    e.altKey
  )
    return;
  if (e.key === "/") {
    e.preventDefault();
    $("find").focus();
  }
  if (e.key === "ArrowRight") $("next")?.click();
  if (e.key === "ArrowLeft") $("prev")?.click();
});
function setup() {
  const kind = $("mode").value;
  $("error").textContent = "";
  $("files").innerHTML = modes[kind].labels
    .map(
      (l, i) =>
        `<label>${l} · <a download href="static/${kind}/${modes[kind].files[i]}.csv">Sample CSV ↓</a><input type="file" accept=".csv" required></label>`,
    )
    .join("");
}
$("mode").onchange = setup;
$("add").onclick = () => {
  setup();
  $("importer").showModal();
};
$("close").onclick = () => $("importer").close();
async function openSet(sample) {
  const kind = $("mode").value;
  try {
    const inputs = [...$("files").querySelectorAll("input")];
    const files = await Promise.all(
      modes[kind].files.map(async (slug, i) => {
        const name = slug + ".csv";
        if (sample) {
          const res = await fetch("static/" + kind + "/" + name);
          if (!res.ok) throw Error("Sample unavailable.");
          return { name, text: await res.text() };
        }
        const f = inputs[i].files[0];
        if (f.size > 5000000) throw Error("Maximum file size is 5 MB.");
        return { name: f.name, text: await f.text() };
      }),
    );
    load(files, kind, sample);
    $("importer").close();
  } catch (err) {
    if (!$("importer").open) $("importer").showModal();
    $("error").textContent = sample
      ? "Serve the demo over HTTP using the README instructions."
      : err.message;
  }
}
$("sample").onclick = () => openSet(true);
$("tools").onclick = () => {
  if (
    reviewed.size &&
    !confirm(
      "Replace this review with fictional data? Export first to keep your marks.",
    )
  )
    return;
  $("mode").value = mode === "three" ? "verify" : "three";
  setup();
  openSet(true);
};
$("form").onsubmit = (e) => {
  e.preventDefault();
  openSet(false);
};
$("export").onclick = () => {
  const rows = records.map((r) => ({ ...r, reviewed: reviewed.has(r.ref) }));
  const blob = new Blob(
    [JSON.stringify({ org, mode, sources, rows }, null, 2)],
    { type: "application/json" },
  );
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "Evidra-payments.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
};
setup();
openSet(true);
