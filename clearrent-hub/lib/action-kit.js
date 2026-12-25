// action-kit.js — Practical "Before You Sign" Action Kit for real renters.
// Pure deterministic functions (zero dependencies, browser + Node.js 22+):
//   1. computeOvercharges(): exact dollar/pound savings above statutory caps
//   2. buildRedlines(): plain-English compliant replacement clauses for every red flag
//   3. draftNegotiationEmail(): polite Landlord Request OR Legal-Aid Summary (zero PII!)
//   4. buildMoveInChecklist(): tailored checklist combining statute rules + live hazards

const CURRENCY_SYM = { USD: "$", GBP: "£", CAD: "CA$", AUD: "A$" };

export function formatMoney(amount, currency = "USD") {
  const sym = CURRENCY_SYM[currency] || "$";
  return `${sym}${Math.round(amount).toLocaleString("en-US")}`;
}

// Compute exact upfront overcharges strictly from verified extracted values + statutory caps.
export function computeOvercharges(lawResult, jurisdictionMeta) {
  const items = [];
  if (!lawResult || !jurisdictionMeta) return { items, totalUsdEquiv: 0, total: 0, currency: "USD" };

  const currency = lawResult.currency || jurisdictionMeta.currency || "USD";
  const rent = Number(lawResult.extractedRent || 0);
  const depAmt = Number(lawResult.extractedDepositAmount || 0);
  const depMo = Number(lawResult.extractedDepositMonths || 0);

  // 1. Security deposit / rental bond overcharge
  if (jurisdictionMeta.maxDepositMonths != null && rent > 0) {
    const legalCap = Math.round(rent * jurisdictionMeta.maxDepositMonths);
    const actualDep = depAmt > 0 ? depAmt : (depMo > 0 ? Math.round(rent * depMo) : 0);
    if (actualDep > legalCap + 1) {
      items.push({
        id: "deposit-overcharge",
        label: "Excess security deposit / bond",
        asked: actualDep,
        legalMax: legalCap,
        savings: actualDep - legalCap,
        citation: (lawResult.findings.find((f) => f.id === "deposit-cap") || {}).citation || "",
      });
    }
  }

  // 2. Application / referencing / admin / pet / cleaning fee overcharge
  const feeFinding = (lawResult.findings || []).find((f) => f.id === "application-fee" && f.severity === "fail");
  if (feeFinding && jurisdictionMeta.maxApplicationFee != null) {
    const m = String(feeFinding.detail || "").match(/(\d+(?:\.\d+)?)/);
    const askedFee = m ? Number(m[1]) : 0;
    const maxFee = Number(jurisdictionMeta.maxApplicationFee);
    if (askedFee > maxFee) {
      items.push({
        id: "fee-overcharge",
        label: maxFee === 0 ? "Prohibited upfront fee" : "Excess application / screening fee",
        asked: askedFee,
        legalMax: maxFee,
        savings: askedFee - maxFee,
        citation: feeFinding.citation,
      });
    }
  }

  // 3. Ontario-style banned damage deposit
  const dmgFinding = (lawResult.findings || []).find((f) => f.id === "damage-deposit-banned" && f.severity === "fail");
  if (dmgFinding) {
    items.push({
      id: "damage-deposit-banned",
      label: "Prohibited damage / pet / cleaning deposit",
      asked: depAmt > 0 ? depAmt : null,
      legalMax: 0,
      savings: depAmt > 0 ? depAmt : 0,
      citation: dmgFinding.citation,
    });
  }

  const total = items.reduce((sum, x) => sum + (Number(x.savings) || 0), 0);
  return { items, total, currency };
}

// Generate copyable compliant replacement clauses for each FAIL/WARN finding.
export function buildRedlines(lawResult, jurisdictionMeta) {
  const redlines = [];
  if (!lawResult || !jurisdictionMeta) return redlines;
  const currency = lawResult.currency || jurisdictionMeta.currency || "USD";
  const rent = Number(lawResult.extractedRent || 0);

  for (const f of lawResult.findings || []) {
    if (f.severity === "pass") continue;
    let suggested = "";
    let action = "Revise clause";

    if (f.id === "deposit-cap") {
      const capText = (rent > 0 && jurisdictionMeta.maxDepositMonths != null)
        ? `${formatMoney(rent * jurisdictionMeta.maxDepositMonths, currency)} (${jurisdictionMeta.maxDepositMonths} month(s)' rent)`
        : `${jurisdictionMeta.maxDepositMonths} month(s)' rent`;
      suggested = `Security deposit shall not exceed ${capText}, in accordance with ${f.citation}.`;
    } else if (f.id === "deposit-return") {
      const days = jurisdictionMeta.depositReturnDays;
      suggested = `Landlord shall return any remaining security deposit, together with a written itemized statement of any lawful deductions, within ${days} days after the tenant vacates the premises (${f.citation}).`;
    } else if (f.id === "application-fee") {
      const maxFee = jurisdictionMeta.maxApplicationFee;
      if (maxFee === 0) {
        action = "Remove fee";
        suggested = `Remove this upfront fee entirely — prohibited under ${f.citation}.`;
      } else {
        suggested = `Application / screening fee shall not exceed ${formatMoney(maxFee, currency)}, as capped by ${f.citation}.`;
      }
    } else if (f.id === "damage-deposit-banned") {
      action = "Remove deposit";
      suggested = `Remove the separate damage/pet/cleaning deposit. Only a lawful last-month rent deposit (up to 1 month's rent) may be collected (${f.citation}).`;
    } else if (f.id === "late-fee-pct") {
      const cap = jurisdictionMeta.lateFeeCap;
      if (cap && cap.rule === "lesser") {
        suggested = `Late fee shall not exceed ${formatMoney(cap.flatUsd, currency)} or ${cap.percent}% of monthly rent, whichever is less, after the statutory grace period (${f.citation}).`;
      } else if (cap && cap.percent != null) {
        suggested = `Late fee shall not exceed ${cap.percent}% of monthly rent after the statutory grace period (${f.citation}).`;
      } else {
        suggested = `Align late fee with the statutory cap under ${f.citation}.`;
      }
    } else if (f.id === "rights-waiver") {
      action = "Delete clause";
      suggested = `Delete this waiver clause. Statutory tenant rights and habitability protections cannot be waived (${f.citation}).`;
    } else if (f.id === "entry-without-notice") {
      suggested = `Except in an emergency, Landlord shall provide written advance notice (at least 24–48 hours per ${f.citation}) and enter only during reasonable daytime hours.`;
    } else if (f.id === "non-refundable-deposit") {
      suggested = `Replace "non-refundable deposit" with: "Security deposit shall be refundable subject only to documented lawful deductions under ${f.citation}."`;
    } else {
      suggested = `Review and align this clause with ${f.citation}.`;
    }

    redlines.push({
      id: f.id,
      severity: f.severity,
      title: f.title,
      action,
      suggested,
      citation: f.citation,
      sourceUrl: f.sourceUrl,
    });
  }

  return redlines;
}

// Draft either a polite landlord negotiation email OR a legal-aid/tenant-union summary.
// Never includes SSN, email, phone, bank account, or private tenant name!
export function draftNegotiationEmail({ mode = "landlord", lawResult, overcharges, redlines, coarseArea, merkleRoot }) {
  const jur = lawResult?.jurisdictionLabel || "your jurisdiction";
  const cur = overcharges?.currency || lawResult?.currency || "USD";

  if (mode === "legalaid") {
    const subject = `Lease review inquiry — ${jur} (${(lawResult?.failCount || 0)} potential red flags)`;
    const lines = [
      `Hello,`,
      ``,
      `I am reviewing a residential lease in ${coarseArea || jur} and ran an automated statutory check against ${jur} law. I would appreciate a brief review of the items flagged below:`,
      ``,
      ...(redlines || []).map((r, i) => `${i + 1}. [${r.severity.toUpperCase()}] ${r.title}\n   Citation: ${r.citation} (${r.sourceUrl})`),
      ``,
    ];
    if (overcharges && overcharges.total > 0) {
      lines.push(`Estimated upfront amount over statutory caps: ${formatMoney(overcharges.total, cur)}.`, ``);
    }
    if (merkleRoot) {
      lines.push(
        `To protect my privacy, I have attached a selective-disclosure Merkle proof (SD-Lease/v1, root ${merkleRoot.slice(0, 16)}…). It lets you cryptographically verify the exact flagged clauses without my SSN, phone, email, or bank account.`,
        ``
      );
    }
    lines.push(`Thank you for your time,`, `[Your Name]`);
    return { subject, body: lines.join("\n") };
  }

  // Default: calm, polite, professional landlord negotiation email
  const subject = `Quick questions on the draft lease (${coarseArea || jur})`;
  const lines = [
    `Hello,`,
    ``,
    `Thank you for sending over the draft lease! I'm very excited about the apartment and ready to move forward once we clarify a few quick wording items so the agreement matches ${jur} guidelines:`,
    ``,
    ...(redlines || []).map((r, i) => `${i + 1}. ${r.title}\n   Suggested update: "${r.suggested}"\n   Reference: ${r.citation} (${r.sourceUrl})`),
    ``,
  ];
  if (overcharges && overcharges.total > 0) {
    lines.push(
      `Based on the limits above, adjusting the upfront charges would reduce the move-in amount by approximately ${formatMoney(overcharges.total, cur)}.`,
      ``
    );
  }
  lines.push(
    `If an exemption applies (for example, small-landlord rules), please let me know and we can note it right in the lease. Happy to review a revised draft whenever convenient!`,
    ``,
    `Best regards,`,
    `[Your Name]`
  );
  return { subject, body: lines.join("\n") };
}

// Tailored "Before You Sign" checklist combining jurisdiction rules + real live hazards.
export function buildMoveInChecklist({ jurisdiction, hazardResult, walkResult, lawResult }) {
  const items = [
    { group: "Documentation", text: "Take timestamped photos and a short video walkthrough of every room, appliance, and scratch before moving in." },
    { group: "Documentation", text: "Keep copies of the signed lease, all payment receipts, and written move-in inspection notes." },
  ];

  // Jurisdiction-specific protections
  if (jurisdiction === "US-CA") {
    items.push({ group: "California Law", text: "If the landlord asks for >1 month's deposit, request written confirmation that they qualify for the small-landlord AB 12 exception." });
  } else if (jurisdiction === "US-MA") {
    items.push({ group: "Massachusetts Law", text: "Confirm you receive a signed bank receipt within 30 days showing the interest-bearing account holding your deposit." });
  } else if (jurisdiction === "US-WA") {
    items.push({ group: "Washington Law", text: "Do not pay a security deposit without a signed written move-in condition checklist (required under RCW 59.18)." });
  } else if (jurisdiction === "CA-ON") {
    items.push({ group: "Ontario Law", text: "Confirm any upfront deposit is labeled strictly as 'last month's rent' (damage/pet/cleaning deposits are prohibited)." });
  } else if (jurisdiction === "AU-NSW") {
    items.push({ group: "NSW Law", text: "Lodge your rental bond directly through NSW Rental Bonds Online — never pay an extra 'pet bond' above 4 weeks' rent." });
  } else if (jurisdiction === "GB-ENG") {
    items.push({ group: "England Law", text: "Verify your deposit will be protected in a government-approved tenancy deposit scheme within 30 days." });
  } else if (jurisdiction === "US-NY") {
    items.push({ group: "New York Law", text: "Confirm any credit/background check fee does not exceed $20 (or ask for a receipt of actual cost)." });
  }

  // Flag-specific reminders
  if ((lawResult?.failCount || 0) > 0) {
    items.push({ group: "Negotiation", text: `Send the drafted revisions covering the ${lawResult.failCount} flagged clause(s) and get all updates in writing before paying.` });
  }

  // Live hazard-aware checks
  if (hazardResult?.seismic?.available && hazardResult.seismic.riskLevel === "Elevated") {
    items.push({ group: "Seismic Safety", text: `Ask if the building is seismically retrofitted (${hazardResult.seismic.countPastYearM25Plus} M2.5+ quakes recorded nearby in the past year).` });
  }
  if (hazardResult?.air?.available && hazardResult.air.usAqi != null && hazardResult.air.usAqi > 100) {
    items.push({ group: "Air Quality", text: `Check window seals and HVAC/air-filter condition (current live AQI is ${hazardResult.air.usAqi} — ${hazardResult.air.band}).` });
  }
  if (hazardResult?.weather?.available && hazardResult.weather.peakHighC != null && hazardResult.weather.peakHighC >= 32) {
    items.push({ group: "Heat", text: `Confirm working A/C and cooling provisions (7-day forecast high reaches ${hazardResult.weather.peakHighC}°C).` });
  }
  if (hazardResult?.weather?.available && hazardResult.weather.sevenDayRainMm != null && hazardResult.weather.sevenDayRainMm >= 60) {
    items.push({ group: "Drainage & Leaks", text: `Inspect ceilings, windows, and basements for moisture/drainage (7-day rainfall forecast is ${hazardResult.weather.sevenDayRainMm} mm).` });
  }
  if (walkResult?.available && walkResult.walkScore < 50) {
    items.push({ group: "Commute & Parking", text: `Verify parking availability and transit routes (800m walkability score is ${walkResult.walkScore}/100 — car-dependent).` });
  }

  return items;
}
