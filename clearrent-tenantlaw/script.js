// StatuteBook Tenant Law Desk — deterministic clause auditor backed by verbatim statutory rules.
// Plain code compares lease terms against published caps; no LLM invents limits or citations.

export class StatuteBookApp {
  static data = null;
  static hash = null;

  static async load() {
    if (StatuteBookApp.data) return { data: StatuteBookApp.data, sha256: StatuteBookApp.hash };
    const url = new URL("./rules.json", import.meta.url).href;
    const text = await (await fetch(url)).text();
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    StatuteBookApp.hash = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
    StatuteBookApp.data = JSON.parse(text);
    return { data: StatuteBookApp.data, sha256: StatuteBookApp.hash };
  }

  static async listJurisdictions() {
    const { data, sha256 } = await StatuteBookApp.load();
    return {
      ok: true,
      publisher: data.publisher,
      rulesSha256: sha256,
      jurisdictions: Object.entries(data.jurisdictions).map(([code, j]) => ({
        code,
        label: j.label,
        currency: j.currency,
        ruleCount: j.rules.length,
      })),
    };
  }

  static async getRules(jurisdiction) {
    const { data, sha256 } = await StatuteBookApp.load();
    const j = data.jurisdictions[jurisdiction];
    if (!j) {
      return { ok: false, reason: `Jurisdiction "${jurisdiction}" is not in StatuteBook yet. Supported: ${Object.keys(data.jurisdictions).join(", ")}.` };
    }
    return { ok: true, jurisdiction, rulesSha256: sha256, disclaimer: data.disclaimer, ...j };
  }

  // Deterministic regex extraction + rule comparison on ALREADY-REDACTED lease text.
  static async auditLeaseClauses(jurisdiction, redactedText, monthlyRent = null) {
    const { data, sha256 } = await StatuteBookApp.load();
    const j = data.jurisdictions[jurisdiction];
    if (!j) {
      return { ok: false, reason: `Unsupported jurisdiction "${jurisdiction}".` };
    }

    const text = String(redactedText || "");
    const lower = text.toLowerCase();
    const findings = [];
    const ruleById = (sub) => j.rules.find((r) => r.citation.toLowerCase().includes(sub) || r.id.includes(sub)) || j.rules[0];

    // 1. Detect monthly rent if not passed
    let rent = Number(monthlyRent || 0);
    if (!rent) {
      const mRent = text.match(/monthly\s+rent[^$£\d]{0,20}?[$£]?\s*([\d,]+(?:\.\d{1,2})?)/i)
        || text.match(/rent\s+(?:of|is|:)\s*[$£]\s*([\d,]+(?:\.\d{1,2})?)/i);
      if (mRent) rent = Number(mRent[1].replace(/,/g, ""));
    }

    // 2. Security deposit extraction (either dollar/pound amount or "X months' rent")
    let depositAmount = null;
    let depositMonths = null;
    const mDepAmt = text.match(/security\s+deposit[^$£\d]{0,30}?[$£]\s*([\d,]+(?:\.\d{1,2})?)/i)
      || text.match(/deposit\s+(?:of|is|:)\s*[$£]\s*([\d,]+(?:\.\d{1,2})?)/i);
    if (mDepAmt) depositAmount = Number(mDepAmt[1].replace(/,/g, ""));
    const mDepMo = text.match(/(\d+(?:\.\d+)?)\s*(?:months?|mos?\.?)\s*(?:'|’|of)?\s*rent[^.\n]{0,30}?deposit|deposit[^.\n]{0,40}?(\d+(?:\.\d+)?)\s*(?:months?|mos?\.?)\s*(?:'|’|of)?\s*rent/i);
    if (mDepMo) depositMonths = Number(mDepMo[1] || mDepMo[2]);
    const mDepWk = text.match(/deposit[^.\n]{0,40}?(\d+(?:\.\d+)?)\s*weeks?\s*(?:'|’|of)?\s*rent/i);
    if (mDepWk) depositMonths = Number(mDepWk[1]) / 4.333;

    if (depositAmount && rent > 0 && depositMonths == null) {
      depositMonths = depositAmount / rent;
    }

    if (j.maxDepositMonths != null && depositMonths != null) {
      const r = ruleById("deposit");
      const exceeds = depositMonths > j.maxDepositMonths + 0.02;
      findings.push({
        id: "deposit-cap",
        severity: exceeds ? "fail" : "pass",
        title: exceeds
          ? `Security deposit exceeds statutory cap (${depositMonths.toFixed(2)} mo vs max ${j.maxDepositMonths} mo)`
          : `Security deposit within statutory cap (${depositMonths.toFixed(2)} mo ≤ ${j.maxDepositMonths} mo)`,
        detail: depositAmount && rent ? `Extracted deposit ${depositAmount.toLocaleString()} on rent ${rent.toLocaleString()}/mo. ${j.depositExceptionNote}` : j.depositExceptionNote,
        citation: r.citation,
        quote: r.quote,
        sourceUrl: r.sourceUrl,
      });
    } else if (j.maxDepositMonths != null && depositAmount && !rent) {
      findings.push({
        id: "deposit-cap-unknown-rent",
        severity: "warn",
        title: `Deposit detected (${depositAmount.toLocaleString()}), monthly rent needed to verify cap`,
        detail: `Enter monthly rent to check against the ${j.maxDepositMonths}-month statutory limit.`,
        citation: ruleById("deposit").citation,
        quote: ruleById("deposit").quote,
        sourceUrl: ruleById("deposit").sourceUrl,
      });
    }

    // 3. Deposit return deadline
    const mReturn = text.match(/(?:return(?:ed|s|ing)?|refund(?:ed|s|ing)?)[^.\n]{0,45}?\b(\d{1,3})\s*(?:calendar\s*)?days/i);
    if (mReturn && j.depositReturnDays != null) {
      const days = Number(mReturn[1]);
      const r = ruleById("return") || j.rules[0];
      const exceeds = days > j.depositReturnDays;
      findings.push({
        id: "deposit-return",
        severity: exceeds ? "fail" : "pass",
        title: exceeds
          ? `Deposit return deadline too slow (${days} days vs statutory max ${j.depositReturnDays} days)`
          : `Deposit return deadline complies (${days} days ≤ ${j.depositReturnDays} days)`,
        detail: `Lease specifies ${days} days after move-out.`,
        citation: r.citation,
        quote: r.quote,
        sourceUrl: r.sourceUrl,
      });
    }

    // 4. Application / admin / referencing fees
    const mAppFee = text.match(/(?:application|screening|admin(?:istrative)?|referencing)\s+fee[^$£\d]{0,25}?[$£]\s*([\d,]+(?:\.\d{1,2})?)/i);
    if (mAppFee && j.maxApplicationFee != null) {
      const fee = Number(mAppFee[1].replace(/,/g, ""));
      const r = ruleById("fees") || j.rules[0];
      const exceeds = fee > j.maxApplicationFee;
      findings.push({
        id: "application-fee",
        severity: exceeds ? "fail" : "pass",
        title: exceeds
          ? `Upfront fee exceeds statutory limit (${fee} vs max ${j.maxApplicationFee})`
          : `Application fee within statutory limit (${fee} ≤ ${j.maxApplicationFee})`,
        detail: `Detected application/admin/referencing fee of ${fee}.`,
        citation: r.citation,
        quote: r.quote,
        sourceUrl: r.sourceUrl,
      });
    }

    // 5. Late fee % check
    const mLatePct = text.match(/late\s+fee[^%\n]{0,35}?\b(\d+(?:\.\d+)?)\s*%/i);
    if (mLatePct && j.lateFeeCap && j.lateFeeCap.percent != null) {
      const pct = Number(mLatePct[1]);
      const r = ruleById("late") || ruleById("fees") || j.rules[0];
      const exceeds = pct > j.lateFeeCap.percent;
      findings.push({
        id: "late-fee-pct",
        severity: exceeds ? "fail" : "pass",
        title: exceeds
          ? `Late fee exceeds statutory benchmark (${pct}% vs ${j.lateFeeCap.percent}%)`
          : `Late fee percentage within benchmark (${pct}% ≤ ${j.lateFeeCap.percent}%)`,
        detail: j.lateFeeCap.rule === "lesser"
          ? `Cap is lesser of ${j.lateFeeCap.percent}% of rent or $${j.lateFeeCap.flatUsd}.`
          : `Safe harbor benchmark is ${j.lateFeeCap.percent}% of rent.`,
        citation: r.citation,
        quote: r.quote,
        sourceUrl: r.sourceUrl,
      });
    }

    // 6. Rights waiver / "as-is" / unilateral entry red flags
    const waiverHit = /waiv(?:e|es|ing)\s+(?:any|all|the)?\s*(?:tenant\s*)?(?:statutory\s*)?(?:rights|habitability|notice|remedies|trial\s+by\s+jury)/i.test(text);
    if (waiverHit) {
      const r = ruleById("waiver") || j.rules[0];
      findings.push({
        id: "rights-waiver",
        severity: "fail",
        title: "Broad waiver of tenant rights detected (often void by statute)",
        detail: "The lease appears to waive statutory tenant rights or remedies.",
        citation: r.citation,
        quote: r.quote,
        sourceUrl: r.sourceUrl,
      });
    }

    const entryHit = /enter(?:\s+the\s+(?:premises|unit|property))?\s+at\s+any\s+time(?:\s+without\s+(?:prior\s+)?notice)?/i.test(text);
    if (entryHit) {
      const entryRule = j.rules.find((r) => r.id.includes("entry"));
      findings.push({
        id: "entry-without-notice",
        severity: entryRule ? "fail" : "warn",
        title: "Entry without prior notice clause detected",
        detail: entryRule
          ? "Lease appears to waive mandatory written advance notice for non-emergency entry."
          : "Most jurisdictions require advance written notice (typically 24–48 hours) except in emergencies.",
        citation: entryRule ? entryRule.citation : "Entry notice statutory check",
        quote: entryRule ? entryRule.quote : "Verify local written notice period before signing; unrestricted entry is commonly unenforceable.",
        sourceUrl: entryRule ? entryRule.sourceUrl : j.rules[0].sourceUrl,
      });
    }

    if (lower.includes("non-refundable") && lower.includes("deposit")) {
      findings.push({
        id: "non-refundable-deposit",
        severity: "warn",
        title: "\"Non-refundable deposit\" language detected",
        detail: "In many jurisdictions, money labeled as a security deposit must be refundable subject to documented deductions.",
        citation: (ruleById("deposit") || j.rules[0]).citation,
        quote: (ruleById("deposit") || j.rules[0]).quote,
        sourceUrl: (ruleById("deposit") || j.rules[0]).sourceUrl,
      });
    }

    const failCount = findings.filter((f) => f.severity === "fail").length;
    const warnCount = findings.filter((f) => f.severity === "warn").length;
    const verdict = failCount > 0 ? "Red Flags Found" : warnCount > 0 ? "Review Cautions" : findings.length > 0 ? "No Statutory Violations Detected" : "No Matching Clauses Found";

    return {
      ok: true,
      jurisdiction,
      jurisdictionLabel: j.label,
      currency: j.currency,
      extractedRent: rent || null,
      extractedDepositAmount: depositAmount,
      extractedDepositMonths: depositMonths != null ? Number(depositMonths.toFixed(2)) : null,
      verdict,
      failCount,
      warnCount,
      findings,
      rulesSha256: sha256,
      disclaimer: data.disclaimer,
      auditedAt: new Date().toISOString(),
    };
  }
}

if (typeof document !== "undefined") {
  StatuteBookApp.load().then(({ data, sha256 }) => {
    const sel = document.getElementById("in-jur");
    if (sel) {
      sel.innerHTML = Object.entries(data.jurisdictions).map(([c, j]) => `<option value="${c}">${j.label}</option>`).join("");
    }
    const h = document.getElementById("rules-hash");
    if (h) h.textContent = "rules.json SHA-256: " + sha256;
  });
  document.getElementById("btn-audit")?.addEventListener("click", async () => {
    const jur = document.getElementById("in-jur").value;
    const txt = document.getElementById("in-text").value;
    const out = document.getElementById("out");
    out.textContent = JSON.stringify(await StatuteBookApp.auditLeaseClauses(jur, txt), null, 2);
  });
}
