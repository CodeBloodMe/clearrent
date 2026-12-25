// Automated verification suite for ClearRent (zero dependencies, runs on Node 22+).
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { scrubPii, assertNoPiiLeak, signDossier, verifyDossier, sha256Hex } from "../clearrent-hub/lib/clearrent-scrub.js";
import { WalkScopeApp } from "../clearrent-livability/script.js";
import { StatuteBookApp } from "../clearrent-tenantlaw/script.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

let passed = 0;
async function test(name, fn) {
  await fn();
  console.log(`PASS  ${name}`);
  passed += 1;
}

// Preload StatuteBook rules directly from disk for Node environment
const rulesRaw = await readFile(path.join(root, "clearrent-tenantlaw", "rules.json"), "utf8");
StatuteBookApp.data = JSON.parse(rulesRaw);
StatuteBookApp.hash = await sha256Hex(rulesRaw);

await test("PII scrubber removes name, SSN, email, phone, account, routing, passport, unit & street while keeping rent/deposit", () => {
  const sample = `Tenant: Maya Chen | Email: maya.chen@example.com | Phone: (415) 555-0192 | SSN: 123-45-6789
Premises: 742 Evergreen Terrace, Apt 4B
Bank Account: 994821004455 | Routing Number: 121000358 | Passport: P9842104
Monthly rent is $3,200. Security deposit is $6,400.`;
  const res = scrubPii(sample, ["Maya Chen"]);
  assert.equal(res.redactedText.includes("Maya Chen"), false);
  assert.equal(res.redactedText.includes("123-45-6789"), false);
  assert.equal(res.redactedText.includes("maya.chen@example.com"), false);
  assert.equal(res.redactedText.includes("415"), false);
  assert.equal(res.redactedText.includes("994821004455"), false);
  assert.equal(res.redactedText.includes("121000358"), false);
  assert.equal(res.redactedText.includes("P9842104"), false);
  assert.equal(res.redactedText.includes("742 Evergreen Terrace"), false);
  assert.equal(res.redactedText.includes("Apt 4B"), false);
  assert.equal(res.redactedText.includes("$3,200"), true, "must preserve rent amount");
  assert.equal(res.redactedText.includes("$6,400"), true, "must preserve deposit amount");
  assert.ok(res.totalRedactions >= 8);
  const leak = assertNoPiiLeak(res.redactedText, ["Maya Chen"]);
  assert.equal(leak.clean, true, "expected zero leaks, got: " + leak.leaks.join(", "));
});

await test("Egress leak detector catches raw SSN, email, phone, and private name", () => {
  const check = assertNoPiiLeak("Call Maya Chen at (415) 555-0192 or maya@example.com SSN 123-45-6789", ["Maya Chen"]);
  assert.equal(check.clean, false);
  assert.ok(check.leaks.includes("SSN"));
  assert.ok(check.leaks.includes("EMAIL"));
  assert.ok(check.leaks.includes("PHONE"));
});

await test("StatuteBook flags illegal CA 2-month deposit, 45-day return, waiver & non-refundable deposit", async () => {
  const res = await StatuteBookApp.auditLeaseClauses(
    "US-CA",
    "Monthly rent is $3,200. Non-refundable security deposit is $6,400, returned within 45 days. Tenant agrees to waive all statutory rights and landlord may enter at any time without notice."
  );
  assert.equal(res.ok, true);
  assert.ok(res.failCount >= 3, "expected at least 3 statutory fails in CA lease");
  const ids = res.findings.map((f) => f.id);
  assert.ok(ids.includes("deposit-cap"));
  assert.ok(ids.includes("deposit-return"));
  assert.ok(ids.includes("rights-waiver"));
  assert.ok(ids.includes("entry-without-notice"));
  assert.ok(ids.includes("non-refundable-deposit"));
});

await test("StatuteBook flags NY $95 app fee (> $20 cap) and 10% late fee (> 5% cap)", async () => {
  const res = await StatuteBookApp.auditLeaseClauses(
    "US-NY",
    "Monthly rent is $2,800. Application fee is $95. Security deposit is $2,800. Late fee of 10% applies."
  );
  const fee = res.findings.find((f) => f.id === "application-fee");
  const late = res.findings.find((f) => f.id === "late-fee-pct");
  const dep = res.findings.find((f) => f.id === "deposit-cap");
  assert.equal(fee?.severity, "fail");
  assert.equal(late?.severity, "fail");
  assert.equal(dep?.severity, "pass");
});

await test("StatuteBook flags England 8-week deposit and £250 referencing fee under Tenant Fees Act 2019", async () => {
  const res = await StatuteBookApp.auditLeaseClauses(
    "GB-ENG",
    "Monthly rent is £2,200. Tenancy deposit is 8 weeks' rent. Referencing fee is £250."
  );
  assert.equal(res.findings.find((f) => f.id === "deposit-cap")?.severity, "fail");
  assert.equal(res.findings.find((f) => f.id === "application-fee")?.severity, "fail");
});

await test("StatuteBook refuses unsupported jurisdictions honestly", async () => {
  const res = await StatuteBookApp.auditLeaseClauses("XX-NONE", "Rent is $1,000.");
  assert.equal(res.ok, false);
  assert.match(res.reason, /Unsupported jurisdiction/);
});

await test("ECDSA P-256 + SHA-256 dossier verifies clean and catches 1-byte tampering", async () => {
  const dossier = await signDossier({ verdict: "Red Flags Found", failCount: 3, area: "San Francisco" });
  const good = await verifyDossier(dossier);
  assert.equal(good.valid, true);
  assert.equal(good.shaMatches, true);
  assert.equal(good.signatureValid, true);

  // Tamper 1 field
  dossier.body.failCount = 2;
  const bad = await verifyDossier(dossier);
  assert.equal(bad.valid, false);
  assert.equal(bad.shaMatches, false);
  assert.equal(bad.signatureValid, false);
});

await test("WalkScope deterministic walkability score handles empty vs dense counts cleanly", () => {
  assert.equal(WalkScopeApp.scoreCounts({ transit: 0, grocery: 0, health: 0, parks: 0, schools: 0 }), 0);
  assert.equal(WalkScopeApp.scoreCounts({ transit: 10, grocery: 5, health: 4, parks: 3, schools: 2 }), 100);
});

await test("PII scrubber keeps prose like 'enter the unit at any time' intact while redacting 'Apt 4B' and 'Flat 2'", () => {
  const res = scrubPii("Premises: Apt 4B, Flat 2. Landlord may enter the unit at any time without notice.");
  assert.equal(res.redactedText.includes("4B"), false);
  assert.equal(res.redactedText.includes("Flat 2"), false);
  assert.equal(res.redactedText.includes("enter the unit at any time without notice"), true);
});

console.log(`\nALL ${passed} TESTS PASSED`);
