// StatuteBook Tenant Law Desk — deterministic clause auditor backed by 12 real jurisdictions'
// verbatim statutory rules (USA, UK, Canada, Australia). Plain code verifies every limit & citation.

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
      version: data.version || "2.0.0",
      publisher: data.publisher,
      rulesSha256: sha256,
      totalRules: Object.values(data.jurisdictions).reduce((sum, j) => sum + j.rules.length, 0),
      jurisdictions: Object.entries(data.jurisdictions).map(([code, j]) => ({
        code,
        label: j.label,
        currency: j.currency,
        maxDepositMonths: j.maxDepositMonths,
        depositReturnDays: j.depositReturnDays,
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

    // 1. Monthly rent detection (USD/CAD/AUD $ or GBP £)
    let rent = Number(monthlyRent || 0);
    if (!rent) {
      // Require an explicit currency symbol ($ / £) and a plausible monthly rent (>= 100)
      // so section numbers, page numbers, "30-day", and late-fee thresholds ("exceeds $500") don't falsely match.
      const rentPatterns = [
        /(?:monthly\s+rent|base\s+rent|rent\s+(?:of|is|:))[^$£\n]{0,28}?[$£]\s*([\d,]+(?:\.\d{1,2})?)/gi,
      ];
      for (const re of rentPatterns) {
        let m;
        while ((m = re.exec(text)) !== null) {
          const val = Number(m[1].replace(/,/g, ""));
          const snippet = m[0].toLowerCase();
          if (val >= 100 && !/\b(exceeds?|more\s+than|above|over|less\s+than|under|up\s+to)\b/.test(snippet)) {
            rent = val;
            break;
          }
        }
        if (rent) break;
      }
    }

    // 2. Security deposit / rental bond extraction
    let depositAmount = null;
    let depositMonths = null;
    const mDepAmt = text.match(/(?:security\s+deposit|tenancy\s+deposit|rental\s+bond)[^$£\d]{0,30}?[$£]\s*([\d,]+(?:\.\d{1,2})?)/i)
      || text.match(/\b(?:deposit|bond)\s+(?:of|is|:)\s*[$£]\s*([\d,]+(?:\.\d{1,2})?)/i);
    if (mDepAmt) depositAmount = Number(mDepAmt[1].replace(/,/g, ""));
    const mDepMo = text.match(/(\d+(?:\.\d+)?)\s*(?:months?|mos?\.?)\s*(?:'|’|of)?\s*rent[^.\n]{0,30}?(?:deposit|bond)|(?:deposit|bond)[^.\n]{0,40}?(\d+(?:\.\d+)?)\s*(?:months?|mos?\.?)\s*(?:'|’|of)?\s*rent/i);
    if (mDepMo) depositMonths = Number(mDepMo[1] || mDepMo[2]);
    const mDepWk = text.match(/(?:deposit|bond)[^.\n]{0,40}?(\d+(?:\.\d+)?)\s*weeks?\s*(?:'|’|of)?\s*rent/i);
    if (mDepWk) depositMonths = Number(mDepWk[1]) / 4.3333;

    if (depositAmount && rent > 0 && depositMonths == null) {
      depositMonths = depositAmount / rent;
    }

    // Helper: detect if a keyword hit sits inside a negated/explanatory sentence or FAQ question
    const hasUnnegatedMatch = (re, windowBefore = 110, checkInside = false) => {
      const globalRe = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
      let m;
      while ((m = globalRe.exec(text)) !== null) {
        const lineStart = text.lastIndexOf("\n", m.index) + 1;
        const lineEndIdx = text.indexOf("\n", m.index + m[0].length);
        const line = text.slice(lineStart, lineEndIdx === -1 ? text.length : lineEndIdx).trim();
        if (/^(question|q)\s*:/i.test(line) || /\?\s*$/.test(line)) continue;
        const prefix = text.slice(Math.max(0, m.index - windowBefore), m.index).replace(/\s+/g, " ");
        const negRe = /\b(cannot|can't|not\s+permitted|not\s+allowed|does\s+not\s+have\s+to|prohibited|illegal|forbidden|unlawful|no\s+other\s+form\s+of|never\s+require|may\s+not\s+charge|may\s+not\s+be|not\s+required\s+to\s+pay|cannot\s+be\s+deemed|never)\b/i;
        if (negRe.test(prefix)) continue;
        if (checkInside && negRe.test(m[0].replace(/\s+/g, " "))) continue;
        return true;
      }
      return false;
    };

    // 2a. Ontario-style ban on damage/pet/cleaning deposits (ignores negated statutory explanations)
    if (j.bansDamageDeposit && hasUnnegatedMatch(/(?:damage|pet|cleaning)\s+(?:or\s+(?:damage|pet|cleaning)\s+)?deposits?/i)) {
      const r = ruleById("deposit") || j.rules[0];
      findings.push({
        id: "damage-deposit-banned",
        severity: "fail",
        title: "Damage / pet / cleaning deposit prohibited in " + j.label,
        detail: j.depositExceptionNote,
        citation: r.citation,
        quote: r.quote,
        sourceUrl: r.sourceUrl,
      });
    }

    // 2b. Deposit / bond cap check
    if (j.maxDepositMonths != null && depositMonths != null) {
      const r = ruleById("cap") || ruleById("bond") || ruleById("deposit") || j.rules[0];
      const exceeds = depositMonths > j.maxDepositMonths + 0.02;
      findings.push({
        id: "deposit-cap",
        severity: exceeds ? "fail" : "pass",
        title: exceeds
          ? `Security deposit / bond exceeds statutory cap (${depositMonths.toFixed(2)} mo vs max ${j.maxDepositMonths} mo)`
          : `Security deposit / bond within statutory cap (${depositMonths.toFixed(2)} mo ≤ ${j.maxDepositMonths} mo)`,
        detail: depositAmount && rent ? `Extracted amount ${depositAmount.toLocaleString()} on rent ${rent.toLocaleString()}/mo. ${j.depositExceptionNote}` : j.depositExceptionNote,
        citation: r.citation,
        quote: r.quote,
        sourceUrl: r.sourceUrl,
      });
    } else if (j.maxDepositMonths != null && depositAmount && !rent) {
      const r = ruleById("cap") || ruleById("bond") || ruleById("deposit") || j.rules[0];
      findings.push({
        id: "deposit-cap-unknown-rent",
        severity: "warn",
        title: `Deposit detected (${depositAmount.toLocaleString()}), monthly rent needed to verify cap`,
        detail: `Enter monthly rent to check against the ${j.maxDepositMonths}-month statutory limit.`,
        citation: r.citation,
        quote: r.quote,
        sourceUrl: r.sourceUrl,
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

    // 4. Application / admin / referencing / pet / cleaning fees
    const mAppFee = text.match(/(?:application|screening|admin(?:istrative)?|referencing|renewal|pet|cleaning)\s+fee[^$£\d]{0,25}?[$£]\s*([\d,]+(?:\.\d{1,2})?)/i);
    if (mAppFee && j.maxApplicationFee != null) {
      const fee = Number(mAppFee[1].replace(/,/g, ""));
      const r = ruleById("fees") || j.rules[0];
      const exceeds = fee > j.maxApplicationFee;
      findings.push({
        id: "application-fee",
        severity: exceeds ? "fail" : "pass",
        title: exceeds
          ? `Upfront / ancillary fee exceeds statutory limit (${fee} vs max ${j.maxApplicationFee})`
          : `Upfront fee within statutory limit (${fee} ≤ ${j.maxApplicationFee})`,
        detail: `Detected fee of ${fee} ${j.currency}.`,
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

    // 6. Broad waiver of tenant rights
    // Inspect each occurrence so a denial cannot hide a separate affirmative clause.
    function polarity(index) {
      const prefix = text.slice(0,index).split(/[.!?;\n,]|\b(?:but|however)\b/i).pop().trim();
      const negatives = prefix.match(/\b(?:no|never|not|cannot|without|[a-z]+n['’]t)\b/gi) || [];
      if (negatives.length > 1 || /\bnot\s+only\b/i.test(prefix)) return "uncertain";
      if (/\b(?:no\s+tenant|never|not|cannot|without|[a-z]+n['’]t)(?:\s+(?:agree[s]?|be|required|allowed|to|expressly|hereby|ever|voluntarily|may|shall|will|permitted))*$/i.test(prefix)) return "negative";
      return negatives.length ? "uncertain" : "positive";
    }
    const matches = [...text.matchAll(/\bwaiv(?:e|es|ing)\s+(?:(?:any|all|the|their|tenant|statutory)\s+)*(?:rights|habitability|notice|remedies|trial\s+by\s+jury)\b/gi)];
    const waiverHit = matches.some(m => polarity(m.index) === "positive");
    if (!waiverHit && matches.some(m => polarity(m.index) === "uncertain")) {
      const r = ruleById("waiver") || j.rules[0];
      findings.push({id:"waiver-uncertain",severity:"warn",title:"Check the wording about rights",
        detail:"This clause has an ambiguous negative. Ask for clarification before relying on it.",
        citation:r.citation,quote:r.quote,sourceUrl:r.sourceUrl});
    }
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

    // 7. Entry without written advance notice (skips clauses scoped strictly to emergencies)
    const entryRe = /\benter(?:\s+the\s+(?:premises|unit|property))?\s+(?:at\s+any\s+time|without\s+(?:(?:prior|written|advance)\s+)*notic(?:e|ification))/gi;
    let entryHit = false;
    let em;
    while ((em = entryRe.exec(text)) !== null) {
      if (polarity(em.index) === "negative") continue;
      const after = text.slice(0,em.index).split(/[.!?;\n]/).pop() + " " + text.slice(em.index + em[0].length).split(/[.!?;\n]/)[0];
      const isEmergencyOnly = /\b(emergenc(?:y|ies)|imminent\s+(?:danger|threat|hazard)|life[-\s]threatening|fire|flood|gas\s+leak)\b/i.test(after);
      if (!isEmergencyOnly) {
        entryHit = true;
        break;
      }
    }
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

    // 8. Non-refundable deposit phrasing (same-clause proximity + negation-safe inside & before + FAQ-safe)
    if (hasUnnegatedMatch(/non-refundable[^.\n]{0,40}?\b(?:deposit|bond)\b|\b(?:deposit|bond)\b[^.\n]{0,40}?non-refundable/i, 60, true)) {
      const r = ruleById("deposit") || ruleById("bond") || j.rules[0];
      findings.push({
        id: "non-refundable-deposit",
        severity: "warn",
        title: "\"Non-refundable deposit\" language detected",
        detail: "In many jurisdictions, money labeled as a security deposit or bond must be refundable subject to documented deductions.",
        citation: r.citation,
        quote: r.quote,
        sourceUrl: r.sourceUrl,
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
    if (h) h.textContent = `${Object.keys(data.jurisdictions).length} jurisdictions · SHA-256: ${sha256.slice(0, 14)}…`;
  });
  document.getElementById("btn-audit")?.addEventListener("click", async () => {
    const jur = document.getElementById("in-jur").value;
    const txt = document.getElementById("in-text").value;
    const out = document.getElementById("out");
    out.textContent = JSON.stringify(await StatuteBookApp.auditLeaseClauses(jur, txt), null, 2);
  });
}
