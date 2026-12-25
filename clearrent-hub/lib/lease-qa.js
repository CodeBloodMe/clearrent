// lease-qa.js — Grounded, zero-key local Q&A over verified ClearRent rules.json,
// live peer check results, Action Kit calculations, and SD-Lease/v1 proofs.
// Pure deterministic functions (zero LLM calls, zero fabricated answers).

import {
  formatMoney,
  computeOvercharges,
  buildRedlines,
  draftNegotiationEmail,
  buildMoveInChecklist,
} from "./action-kit.js";

const JURISDICTION_ALIASES = [
  { code: "US-CA", terms: ["california", "cal.", "san francisco", "los angeles", "san diego", "oakland", "us-ca"] },
  { code: "US-NY", terms: ["new york", "nyc", "manhattan", "brooklyn", "queens", "astoria", "us-ny"] },
  { code: "US-MA", terms: ["massachusetts", "boston", "cambridge", "us-ma"] },
  { code: "US-NJ", terms: ["new jersey", "jersey city", "hoboken", "newark", "us-nj"] },
  { code: "US-IL", terms: ["illinois", "chicago", "us-il"] },
  { code: "US-FL", terms: ["florida", "miami", "orlando", "tampa", "us-fl"] },
  { code: "US-CO", terms: ["colorado", "denver", "boulder", "us-co"] },
  { code: "US-TX", terms: ["texas", "austin", "dallas", "houston", "us-tx"] },
  { code: "US-WA", terms: ["washington", "seattle", "tacoma", "us-wa"] },
  { code: "GB-ENG", terms: ["england", "london", "manchester", "bristol", "uk", "united kingdom", "britain", "gb-eng"] },
  { code: "CA-ON", terms: ["ontario", "toronto", "ottawa", "canada", "ca-on"] },
  { code: "AU-NSW", terms: ["nsw", "new south wales", "sydney", "australia", "au-nsw"] },
];

export function detectJurisdictionFromQuery(query, rulesData, fallbackCode = "US-CA") {
  const q = ` ${String(query || "").toLowerCase()} `;
  // Check longer multi-word names first
  for (const entry of JURISDICTION_ALIASES) {
    for (const term of entry.terms) {
      if (term.includes(" ") && q.includes(term) && rulesData?.jurisdictions?.[entry.code]) {
        return entry.code;
      }
    }
  }
  // Word-boundary check for short tokens (e.g., "ny", "ca", "uk", "tx")
  const shortMap = {
    ca: "US-CA", ny: "US-NY", ma: "US-MA", nj: "US-NJ",
    il: "US-IL", fl: "US-FL", co: "US-CO", tx: "US-TX",
    wa: "US-WA", uk: "GB-ENG", on: "CA-ON", nsw: "AU-NSW",
  };
  for (const [abbr, code] of Object.entries(shortMap)) {
    const re = new RegExp(`\\b${abbr}\\b`, "i");
    if (re.test(q) && rulesData?.jurisdictions?.[code]) {
      return code;
    }
  }
  for (const entry of JURISDICTION_ALIASES) {
    for (const term of entry.terms) {
      const re = new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
      if (re.test(q) && rulesData?.jurisdictions?.[entry.code]) {
        return entry.code;
      }
    }
  }
  return fallbackCode;
}

function ruleCitations(jurMeta, topicFilter = null) {
  const rules = jurMeta?.rules || [];
  const filtered = topicFilter
    ? rules.filter((r) => topicFilter.some((k) => `${r.id} ${r.topic}`.toLowerCase().includes(k)))
    : rules;
  return (filtered.length ? filtered : rules).map((r) => ({
    label: r.citation,
    url: r.sourceUrl,
  }));
}

function summarizeJurisdictionRules(code, jurMeta) {
  const parts = [];
  if (jurMeta.maxDepositMonths != null) {
    const weeks = code === "GB-ENG" ? " (5 weeks' rent if annual rent < £50,000)" : "";
    parts.push(`• Security deposit / bond cap: **${jurMeta.maxDepositMonths} month(s)' rent**${weeks}.`);
  } else if (jurMeta.bansDamageDeposit) {
    parts.push(`• Damage / pet / cleaning deposits: **prohibited** (last month's rent deposit only).`);
  }
  if (jurMeta.depositReturnDays != null) {
    parts.push(`• Deposit return deadline: **${jurMeta.depositReturnDays} days** after move-out.`);
  }
  if (jurMeta.maxApplicationFee != null) {
    parts.push(
      jurMeta.maxApplicationFee === 0
        ? `• Upfront application / referencing fees: **banned (${formatMoney(0, jurMeta.currency)})**.`
        : `• Application / screening fee cap: **${formatMoney(jurMeta.maxApplicationFee, jurMeta.currency)}**.`
    );
  }
  if (jurMeta.depositExceptionNote) {
    parts.push(`• Note: ${jurMeta.depositExceptionNote}`);
  }
  return parts.join("\n");
}

/**
 * Deterministic, grounded Q&A over live ClearRent workspace state and official statutes.
 * Never invents legal advice or data — returns exact numbers, quotes, and source URLs.
 */
export function answerLeaseQuestion(rawQuery, ctx = {}) {
  const query = String(rawQuery || "").trim();
  const q = query.toLowerCase();
  const rulesData = ctx.rulesData || null;
  const activeJur = ctx.jurisdiction || "US-CA";
  const matchedJur = detectJurisdictionFromQuery(query, rulesData, activeJur);
  const jurMeta = rulesData?.jurisdictions?.[matchedJur] || ctx.jurisdictionMeta || null;
  const r = ctx.results || null;
  const sourceLabel = "Local Statutory & Live Data Lookup · No LLM key used";

  if (!query) {
    return {
      title: "Ask about your lease or any of 12 jurisdictions",
      body: "Try asking about security deposit caps, return deadlines, fees, overcharges, red flags, local hazards, walkability, or how SD-Lease/v1 proofs hide your PII.",
      citations: [],
      source: sourceLabel,
    };
  }

  // 1. Overcharges / savings
  if (/\b(overpay|overcharg|save|savings|how much|refund back|too much|extra money)\b/.test(q)) {
    if (!r?.lawResult) {
      return {
        title: "Run Check My Lease first to calculate savings",
        body: "Load an example (CA, NY, or UK) or paste your lease on Check Lease, then click **Check My Lease** so ClearRent can extract your deposit and compare it to the statutory cap.",
        citations: jurMeta ? ruleCitations(jurMeta, ["deposit", "fee"]) : [],
        source: sourceLabel,
      };
    }
    const oc = computeOvercharges(r.lawResult, ctx.jurisdictionMeta || jurMeta);
    if (oc.total <= 0) {
      return {
        title: `No upfront overcharges detected (${r.lawResult.jurisdictionLabel})`,
        body: "Based on the extracted amounts, this lease did not exceed the numeric deposit or upfront fee caps for this jurisdiction. Still review any non-monetary WARN/FAIL clauses on the Check Lease tab.",
        citations: r.lawResult.findings.map((f) => ({ label: f.citation, url: f.sourceUrl })).slice(0, 4),
        source: sourceLabel,
      };
    }
    const lines = oc.items.map(
      (x) => `• **${x.label}:** asked ${x.asked != null ? formatMoney(x.asked, oc.currency) : "—"} vs cap ${formatMoney(x.legalMax, oc.currency)} → **Save ${formatMoney(x.savings, oc.currency)}** (${x.citation})`
    );
    return {
      title: `Estimated upfront savings: ${formatMoney(oc.total, oc.currency)}`,
      body: `Comparing your lease strictly against **${r.lawResult.jurisdictionLabel}** statutory caps:\n${lines.join("\n")}\n\nOpen **Fix & Negotiate** on the Check Lease tab for the ready-to-send landlord email and redlines.`,
      citations: r.lawResult.findings.filter((f) => f.severity === "fail").map((f) => ({ label: f.citation, url: f.sourceUrl })).slice(0, 4),
      source: sourceLabel,
    };
  }

  // 2. Email / negotiation draft
  if (/\b(email|letter|reply|respond|negotiate|write to|send to|landlord|legal aid)\b/.test(q)) {
    if (!r?.lawResult) {
      return {
        title: "No checked lease yet to draft a letter",
        body: "Click **Check My Lease** first (or load CA / NY / UK), and I will generate a zero-PII email draft citing the exact official statutes.",
        citations: [],
        source: sourceLabel,
      };
    }
    const mode = /legal aid|lawyer|attorney/.test(q) ? "legalaid" : "landlord";
    const meta = ctx.jurisdictionMeta || jurMeta;
    const overcharges = computeOvercharges(r.lawResult, meta);
    const redlines = buildRedlines(r.lawResult, meta);
    const draft = draftNegotiationEmail({
      mode,
      lawResult: r.lawResult,
      overcharges,
      redlines,
      coarseArea: ctx.area || r.lawResult.jurisdictionLabel,
      merkleRoot: ctx.merkleRoot || null,
    });
    return {
      title: mode === "legalaid" ? "Zero-PII Draft: To Legal Aid" : "Zero-PII Draft: To Landlord",
      body: `Subject: ${draft.subject}\n\n${draft.body}`,
      citations: r.lawResult.findings.filter((f) => f.severity !== "pass").map((f) => ({ label: f.citation, url: f.sourceUrl })).slice(0, 4),
      source: sourceLabel,
      isDraft: true,
    };
  }

  // 3. Redlines / replacement wording
  if (/\b(redline|rewrite|replacement|wording|fix|clause\s*\d|change clause)\b/.test(q)) {
    if (!r?.lawResult) {
      return {
        title: "Run Check My Lease first to generate redlines",
        body: "Once StatuteBook audits your clauses, I can list the exact compliant replacement wording for every flagged item.",
        citations: [],
        source: sourceLabel,
      };
    }
    const redlines = buildRedlines(r.lawResult, ctx.jurisdictionMeta || jurMeta);
    if (!redlines.length) {
      return {
        title: "No clause rewrites needed",
        body: "All audited clauses passed for the selected jurisdiction.",
        citations: [],
        source: sourceLabel,
      };
    }
    const body = redlines
      .map((rl, i) => `${i + 1}. **${rl.action}: ${rl.title}** (${rl.citation})\n   “${rl.suggested}”`)
      .join("\n\n");
    return {
      title: `${redlines.length} suggested clause revision(s)`,
      body,
      citations: redlines.map((rl) => ({ label: rl.citation, url: rl.sourceUrl })).slice(0, 5),
      source: sourceLabel,
    };
  }

  // 4. Privacy / PII / Merkle / SD-Lease proof
  if (/\b(ssn|pii|privacy|redact|scrubber|merkle|proof|sd-lease|verify|tamper|hash|salt)\b/.test(q)) {
    const counts = ctx.redactionCounts || {};
    const countList = Object.entries(counts).map(([k, v]) => `${k}: ${v}`).join(", ");
    const total = Object.values(counts).reduce((a, b) => a + Number(b || 0), 0);
    const rootInfo = ctx.merkleRoot
      ? `\n• Active **SD-Lease/v1** Merkle root: \`${ctx.merkleRoot.slice(0, 20)}…\` (ECDSA P-256 signed).`
      : `\n• Run **Check My Lease** to mint a signed **SD-Lease/v1** Merkle root for selective disclosure.`;
    return {
      title: "How ClearRent keeps your private details off the wire",
      body: `• **Local PII Firewall:** Before any peer desk runs, ClearRent strips names, SSNs, UK NI numbers, emails, phone numbers, unit numbers, street addresses, IBAN/card/account numbers, and flags hidden prompt-injection / BiDi characters directly in your browser.\n• Currently stripped in your editor: **${total} item(s)**${countList ? ` (${countList})` : ""}.\n• **SD-Lease/v1 Selective Disclosure:** Each lease line is hashed with a unique 128-bit CSPRNG salt and RFC 6962 domain separation (\`0x00\` leaf / \`0x01\` internal). You can prove specific clauses to legal aid or a tenant union while replacing private PII lines with salted hashes — brute-force proof!${rootInfo}`,
      citations: [
        { label: "clearrent-scrub.js", url: "lib/clearrent-scrub.js" },
        { label: "merkle-disclosure.js", url: "lib/merkle-disclosure.js" },
      ],
      source: sourceLabel,
    };
  }

  // 5. Hazards / Air Quality / Earthquakes / Weather / Walkability
  if (/\b(hazard|air|aqi|pm2|earthquake|seismic|quake|weather|rain|heat|walk|walkability|transit|grocery|park|neighborhood|neighbourhood|area)\b/.test(q)) {
    if (!r?.hazardResult && !r?.walkResult) {
      return {
        title: "No live neighborhood scan yet",
        body: "Click **Check My Lease** on the first tab so GeoGuard (Open-Meteo + USGS) and WalkScope (OpenStreetMap Overpass) can fetch live data for your city or neighborhood.",
        citations: [],
        source: sourceLabel,
      };
    }
    const h = r.hazardResult || {};
    const w = r.walkResult || {};
    const lines = [];
    if (h.air?.available) {
      lines.push(`• **Air Quality (Open-Meteo):** AQI ${h.air.usAqi} (${h.air.band}), PM2.5 ${h.air.pm25} µg/m³.`);
    }
    if (h.weather?.available) {
      lines.push(`• **7-Day Weather (Open-Meteo):** Peak ${h.weather.peakHighC}°C · ${h.weather.sevenDayRainMm} mm precipitation.`);
    }
    if (h.seismic?.available) {
      lines.push(`• **Seismic Activity (USGS, 150 km / 365 days):** ${h.seismic.countPastYearM25Plus} M2.5+ quakes (Max M${h.seismic.maxMagnitude ?? "—"}, ${h.seismic.riskLevel}).`);
    }
    if (w.available) {
      lines.push(`• **800m Walkability (OpenStreetMap):** ${w.walkScore} / 100 (${w.band}) — ${w.counts.transit} transit, ${w.counts.grocery} groceries, ${w.counts.parks} parks.`);
    } else if (w.reason) {
      lines.push(`• **800m Walkability:** ${w.reason}`);
    }
    return {
      title: `Live neighborhood snapshot${ctx.area ? ` — ${ctx.area}` : ""}`,
      body: lines.join("\n") || "Live peer data was unavailable for this scan.",
      citations: [],
      source: sourceLabel,
    };
  }

  // 6. Checklist
  if (/\b(checklist|before i sign|move.?in|steps|what should i do)\b/.test(q)) {
    if (!r?.lawResult) {
      return {
        title: "Check your lease to get a tailored checklist",
        body: "Once you run **Check My Lease**, I combine your jurisdiction's statutory rules with live neighborhood hazards to generate a specific pre-signature checklist.",
        citations: [],
        source: sourceLabel,
      };
    }
    const items = buildMoveInChecklist({
      jurisdiction: ctx.jurisdiction,
      hazardResult: r.hazardResult,
      walkResult: r.walkResult,
      lawResult: r.lawResult,
    });
    return {
      title: `Before-you-sign checklist (${items.length} items)`,
      body: items.map((i, idx) => `${idx + 1}. **[${i.group}]** ${i.text}`).join("\n"),
      citations: [],
      source: sourceLabel,
    };
  }

  // 7. Summarize red flags on current lease
  if (/\b(red flag|flag|issue|problem|summar|audit|wrong|violation|fail|warn)\b/.test(q)) {
    if (!r?.lawResult) {
      return {
        title: "No lease audited yet",
        body: "Load **CA**, **NY**, or **UK** (or paste your real lease) and click **Check My Lease** so StatuteBook can run its live statutory check.",
        citations: jurMeta ? ruleCitations(jurMeta) : [],
        source: sourceLabel,
      };
    }
    const flagged = r.lawResult.findings.filter((f) => f.severity !== "pass");
    if (!flagged.length) {
      return {
        title: `No red flags found (${r.lawResult.jurisdictionLabel})`,
        body: `All ${r.lawResult.findings.length} statutory checks passed. Educational check only — verify exceptions directly with the official law.`,
        citations: r.lawResult.findings.map((f) => ({ label: f.citation, url: f.sourceUrl })).slice(0, 4),
        source: sourceLabel,
      };
    }
    return {
      title: `${r.lawResult.failCount} red flag(s), ${r.lawResult.warnCount} caution(s) — ${r.lawResult.jurisdictionLabel}`,
      body: flagged.map((f) => `• **[${f.severity.toUpperCase()}] ${f.title}** (${f.citation})\n  ${f.detail}`).join("\n\n"),
      citations: flagged.map((f) => ({ label: f.citation, url: f.sourceUrl })).slice(0, 5),
      source: sourceLabel,
    };
  }

  // 8. Statutory lookup across all 12 verified jurisdictions (deposit cap, return window, fees, entry, waiver)
  if (jurMeta && (/\b(deposit|bond|cap|max|limit|return|refund|days|fee|application|referencing|entry|notice|waiver|law|statute|rule|legal)\b/.test(q) || matchedJur !== activeJur)) {
    const topicKeys = [];
    if (/deposit|bond|cap|max|limit/.test(q)) topicKeys.push("deposit", "bond");
    if (/return|refund|days/.test(q)) topicKeys.push("return");
    if (/fee|application|referencing/.test(q)) topicKeys.push("fee");
    if (/entry|notice/.test(q)) topicKeys.push("entry");
    if (/waiver|rights/.test(q)) topicKeys.push("waiver");
    const matchedRules = topicKeys.length
      ? jurMeta.rules.filter((rule) => topicKeys.some((k) => `${rule.id} ${rule.topic}`.toLowerCase().includes(k)))
      : jurMeta.rules;
    const displayRules = matchedRules.length ? matchedRules : jurMeta.rules;
    const quotes = displayRules
      .slice(0, 3)
      .map((rule) => `> **${rule.citation} (${rule.topic}):** “${rule.quote}”`)
      .join("\n\n");
    return {
      title: `${jurMeta.label} — Verified Statutory Rules`,
      body: `${summarizeJurisdictionRules(matchedJur, jurMeta)}\n\n${quotes}\n\n*Educational statutory lookup only — not legal advice.*`,
      citations: displayRules.slice(0, 4).map((rule) => ({ label: rule.citation, url: rule.sourceUrl })),
      source: sourceLabel,
    };
  }

  // 9. Honest fallback when a question needs open-ended LLM reasoning
  return {
    title: "Best answered by the Federated AI Agent (BYOK) or a specific keyword",
    body: "I run locally with zero API key using verified ClearRent data, so I can answer exact questions about:\n• **Deposit caps, return deadlines & fees** across all 12 jurisdictions (e.g., *“Deposit cap in New York?”*)\n• **Your current lease** (*“How much am I overpaying?”*, *“Summarize red flags”*, *“Draft email to landlord”*, *“Show redlines”*)\n• **Live neighborhood data** (*“Check local hazards & walkability”*)\n• **Privacy & proofs** (*“How do I verify without my SSN?”*)\n\nFor open-ended questions, switch to **Federated AI Agent (BYOK)** above and connect a free Otari, OpenRouter, Google AI Studio, or Groq key.",
    citations: [],
    source: sourceLabel,
  };
}
