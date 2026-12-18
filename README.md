# Evidra

**Trace a payment discrepancy back to the entries behind it.**

**[Try the live demo](https://hiteshgarg-indian.github.io/Evidra/)** · [Explore six payment cases](https://hiteshgarg-indian.github.io/Evidra/walkthrough.html)

Open the demo in your browser with no installation or sign-in. Start with the fictional payment **NEFT801** and select the Tally amount to see the original entries.

![Stage](https://img.shields.io/badge/status-in%20development-126653)
![Runtime](https://img.shields.io/badge/browser-no%20dependencies-244745)

A bank statement shows ₹18,500 leaving an account. The cash book agrees. The Tally ledger shows ₹15,800. Which record needs checking?

Evidra groups transactions by reference, normalizes money direction and shows the original CSV lines behind each difference. In the example above, it surfaces a **₹2,700 discrepancy**. A reviewer can inspect the source entries before deciding whether a correction is needed.

This repository contains the **browser-based reconciliation demo** of a larger project. It uses deterministic checks and fictional INR records. No AI model, bank connection, sign-in or API key is required.

## Run locally (optional)

With Git and Python 3 installed, run the following commands.

```sh
git clone https://github.com/Hiteshgarg-Indian/Evidra.git
cd Evidra
python3 -m http.server 8080 --bind 127.0.0.1
```

Open [localhost:8080](http://127.0.0.1:8080) in a modern browser. On Windows, use `py -m http.server 8080 --bind 127.0.0.1`. The sample CSVs load over HTTP, so opening the HTML file directly will skip the demo. Stop the server with Ctrl+C.

## Explore six reference checks

Click **Explore six payment reference checks** on the dashboard or open the [live walkthrough](https://hiteshgarg-indian.github.io/Evidra/walkthrough.html). Inspect the six fictional source rows in each scenario.

- The importer rejects missing or placeholder UTRs such as NULL and NONE, including mixed case and surrounding whitespace.
- Within one company, account and month, the invoice check compares distinct UTRs for each supplied invoice ID across the three CSVs. It ignores blank and placeholder invoice IDs. Matching uses uppercase text with outer spaces removed. The ledger-only import has no invoice comparison.
- Shared invoice numbers require review even when amounts differ. Split payments, retries, reversals and different suppliers reusing a number can all explain a match. Without a valid invoice ID, this check cannot link the transfers.
- The dashboard shows up to ten reference IDs per linked invoice. Search by invoice to see the entire group. Existing settlement warnings remain visible.

## Try a two-minute review

1. Start with **NEFT801**. Select the Tally amount to inspect its original row alongside the bank and cash book entries.
2. Open **CHQ440**. Two Tally lines share a reference. Check both before concluding that a payment was duplicated.
3. Select **Mark reviewed** and open **Reviewed**. This tracks your work without changing the original finding.
4. Switch to **Invoice demo** and search for **EXAMPLE3**. The invoice says paid, the bank row says reversed and the history has no matching row. Settlement needs investigation.

Press **/** to search across all groups and use **←** and **→** to move between records. **Export** saves the current review as JSON, including source rows. Review marks are held in memory and clear when you reload or replace the data.

| Fictional dataset                                        | References | Need review | Matched |
| -------------------------------------------------------- | ---------: | ----------: | ------: |
| [Bank, cash book and Tally](static/three)                |          7 |           6 |       1 |
| [Bank, paid invoices and payment history](static/verify) |          3 |           2 |       1 |

## Import a redacted sample

Choose **Import CSV**, select a comparison and download the three templates. Use one company, account and calendar month. Each file may contain up to 5,000 rows and 5 MB. Use one physical line per entry.

| Comparison | Required fields                                                  | Convention                                                                                                        |
| ---------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Ledger     | Company, Account, Period, Source, Date, Reference, Debit, Credit | Use YYYY-MM for Period and Bank, Cashbook or Tally for Source. Put a positive value in exactly one amount column. |
| Invoice    | Company, Account, Date, UTR, Amount, Status                      | Use YYYY-MM-DD for dates and negative amounts for money out. Invoice and Voucher are optional.                    |

The ledger check treats a bank debit and a credit in the books as the same direction. Amounts are compared in integer paise. The invoice check uses the unique transaction reference (UTR) and reports the first conflict it finds. See [the status checks](static/verify-core.js) for supported labels.

## How the checks work

- [Ledger comparison](static/three.js) groups exact references and checks counts, dates, direction and totals.
- [Payment verification](static/verify-core.js) compares invoice and bank status, transaction history and signed amounts.
- [Voucher checks](static/blind-check.js) look for imbalances and repeated postings. The tests also demonstrate how removing an entire voucher can leave the books balanced. Separate totals and a register can expose that gap.

## Tests

Use Node.js 20 or later from the repository root. No package installation is needed.

```sh
node test_three.cjs
node --test test_evidence.cjs test_references.cjs
```

The first command runs 18 ledger assertions. The second runs six evidence and voucher tests plus 19 reference tests. These small examples test specific behaviors. They do not measure accuracy on unfamiliar businesses or reproduce the larger private benchmark.

## Scope and privacy

- The browser reads your selected files locally. Keep real financial data outside the served directory. Exports include raw rows and may contain sensitive details.
- Exact references can miss renamed transactions. Timing differences, split entries and reversals need human review. Matching records alone cannot establish a beneficiary credit.
- The experimental PDF reader, AI models, original financial documents and private email integrations are outside this release.
- Planned work includes more flexible column mapping, settlement-date tolerances and evaluation on additional authorized, redacted datasets.

## Feedback

[Open an issue](https://github.com/Hiteshgarg-Indian/Evidra/issues) with the steps, expected result and observed result. Use invented records and remove all identifying details.

Built by [Hitesh Garg](https://github.com/Hiteshgarg-Indian).
