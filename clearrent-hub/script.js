// ClearRent Hub — Real Open Agentic Web ActionBridgeClient orchestrator,
// browser-local sly_data PII firewall, and ECDSA P-256 signed verification dossier.
// Wired 1:1 into StitchMCP's Architectural Ledger design system.

import { ActionBridgeClient } from "./runtime/action-transport.js";
import { scrubPii, assertNoPiiLeak, detectPromptInjection, signDossier, verifyDossier } from "./lib/clearrent-scrub.js";
import {
  createLeaseCommitment,
  createSelectiveDisclosureProof,
  verifySelectiveDisclosureProof,
  suggestSafeDisclosures,
} from "./lib/merkle-disclosure.js";
import {
  formatMoney,
  computeOvercharges,
  buildRedlines,
  draftNegotiationEmail,
  buildMoveInChecklist,
} from "./lib/action-kit.js";
import { answerLeaseQuestion } from "./lib/lease-qa.js";

const IS_LOCAL = typeof location !== "undefined" && ["127.0.0.1", "localhost"].includes(location.hostname);
const PEERS = IS_LOCAL ? {
  tenantlaw: {
    id: "tenantlaw",
    name: "StatuteBook Tenant Law Desk",
    origin: "http://127.0.0.1:8203",
    bridgeUrl: "http://127.0.0.1:8203/bridge/action-bridge.html",
    manifestUrl: "http://127.0.0.1:8203/agent-manifest.json",
    networkUrl: "http://127.0.0.1:8203/statutebook_tenantlaw",
  },
  hazards: {
    id: "hazards",
    name: "GeoGuard Hazard Desk",
    origin: "http://127.0.0.1:8201",
    bridgeUrl: "http://127.0.0.1:8201/bridge/action-bridge.html",
    manifestUrl: "http://127.0.0.1:8201/agent-manifest.json",
    networkUrl: "http://127.0.0.1:8201/geoguard_hazards",
  },
  livability: {
    id: "livability",
    name: "WalkScope Neighborhood Desk",
    origin: "http://127.0.0.1:8202",
    bridgeUrl: "http://127.0.0.1:8202/bridge/action-bridge.html",
    manifestUrl: "http://127.0.0.1:8202/agent-manifest.json",
    networkUrl: "http://127.0.0.1:8202/walkscope_livability",
  },
} : {
  tenantlaw: {
    id: "tenantlaw",
    name: "StatuteBook Tenant Law Desk",
    origin: "https://codebloodme.github.io",
    bridgeUrl: "https://codebloodme.github.io/clearrent/clearrent-tenantlaw/bridge/action-bridge.html",
    manifestUrl: "https://codebloodme.github.io/clearrent/clearrent-tenantlaw/agent-manifest.json",
    networkUrl: "https://codebloodme.github.io/clearrent/clearrent-tenantlaw/statutebook_tenantlaw",
  },
  hazards: {
    id: "hazards",
    name: "GeoGuard Hazard Desk",
    origin: "https://codebloodme.github.io",
    bridgeUrl: "https://codebloodme.github.io/clearrent/clearrent-hazards/bridge/action-bridge.html",
    manifestUrl: "https://codebloodme.github.io/clearrent/clearrent-hazards/agent-manifest.json",
    networkUrl: "https://codebloodme.github.io/clearrent/clearrent-hazards/geoguard_hazards",
  },
  livability: {
    id: "livability",
    name: "WalkScope Neighborhood Desk",
    origin: "https://codebloodme.github.io",
    bridgeUrl: "https://codebloodme.github.io/clearrent/clearrent-livability/bridge/action-bridge.html",
    manifestUrl: "https://codebloodme.github.io/clearrent/clearrent-livability/agent-manifest.json",
    networkUrl: "https://codebloodme.github.io/clearrent/clearrent-livability/walkscope_livability",
  },
};

const CITIES_BY_JURISDICTION = {
  "US-CA": [
    "Mission District, San Francisco, CA",
    "San Francisco, CA",
    "Los Angeles, CA",
    "San Diego, CA",
    "San Jose, CA",
    "Oakland, CA",
    "Sacramento, CA",
  ],
  "US-NY": [
    "Astoria, Queens, New York, NY",
    "Manhattan, New York, NY",
    "Brooklyn, New York, NY",
    "Buffalo, NY",
    "Albany, NY",
    "Rochester, NY",
  ],
  "US-MA": ["Boston, MA", "Cambridge, MA", "Somerville, MA", "Worcester, MA", "Springfield, MA"],
  "US-NJ": ["Jersey City, NJ", "Hoboken, NJ", "Newark, NJ", "Princeton, NJ", "Trenton, NJ"],
  "US-IL": ["Chicago, IL", "Evanston, IL", "Naperville, IL", "Springfield, IL", "Aurora, IL"],
  "US-FL": ["Miami, FL", "Orlando, FL", "Tampa, FL", "Jacksonville, FL", "Fort Lauderdale, FL"],
  "US-CO": ["Denver, CO", "Boulder, CO", "Colorado Springs, CO", "Fort Collins, CO", "Aurora, CO"],
  "US-TX": ["Austin, TX", "Dallas, TX", "Houston, TX", "San Antonio, TX", "Fort Worth, TX"],
  "US-WA": ["Seattle, WA", "Bellevue, WA", "Tacoma, WA", "Spokane, WA", "Olympia, WA"],
  "GB-ENG": [
    "Camden Town, London, UK",
    "London, UK",
    "Manchester, UK",
    "Birmingham, UK",
    "Bristol, UK",
    "Leeds, UK",
    "Oxford, UK",
  ],
  "CA-ON": ["Toronto, ON", "Ottawa, ON", "Mississauga, ON", "Hamilton, ON", "Waterloo, ON"],
  "AU-NSW": ["Sydney, NSW", "Newcastle, NSW", "Wollongong, NSW", "Parramatta, NSW", "Byron Bay, NSW"],
};

const SAMPLE_LEASES = {
  "US-CA": {
    area: "Mission District, San Francisco, CA",
    rent: 3200,
    tenantName: "Maya Chen",
    text: `RESIDENTIAL LEASE AGREEMENT — CALIFORNIA
Tenant: Maya Chen | Email: maya.chen@example.com | Phone: (415) 555-0192 | SSN: 123-45-6789
Premises: 742 Evergreen Terrace, Apt 4B, San Francisco, CA
Bank Account: 994821004455 | Routing Number: 121000358

1. RENT: Monthly rent is $3,200 due on the 1st of each month.
2. SECURITY DEPOSIT: Tenant shall pay a non-refundable security deposit of $6,400 (2 months' rent). Deposit refund statement will be returned within 45 days after move-out.
3. ENTRY: Landlord may enter the unit at any time without notice for inspections.
4. WAIVER: Tenant agrees to waive all statutory rights and habitability remedies.`,
  },
  "US-NY": {
    area: "Astoria, Queens, New York, NY",
    rent: 2800,
    tenantName: "David Okafor",
    text: `RESIDENTIAL LEASE AGREEMENT — NEW YORK
Tenant: David Okafor | Email: david.o@example.com | Phone: (212) 555-0148 | Passport: P9842104
Premises: 3110 Broadway Ave, Apt 6C, Astoria, NY

1. Monthly rent is $2,800.
2. Application fee is $95 (non-refundable).
3. Security deposit is $5,600, refunded within 30 days after vacation.
4. Late fee of 10% applies immediately after the 1st.`,
  },
  "GB-ENG": {
    area: "Camden Town, London, UK",
    rent: 2200,
    tenantName: "Priya Patel",
    text: `ASSURED SHORTHOLD TENANCY — ENGLAND
Tenant: Priya Patel | Email: priya.patel@example.co.uk | Phone: 020 7946 0958
Premises: 14 Camden Road, Flat 2, London

1. Monthly rent is £2,200.
2. Tenancy deposit is 8 weeks' rent (£4,061).
3. Administrative referencing fee is £250 payable prior to move-in.`,
  },
};

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

export class ClearRentApp {
  static state = {
    jurisdiction: "US-CA",
    area: "",
    monthlyRent: 0,
    tenantName: "",
    rawLease: "",
    peerStatus: { tenantlaw: "idle", hazards: "idle", livability: "idle" },
    results: null,
    dossier: null,
    merkleCommitment: null,
    merkleSelected: new Set(),
    emailMode: "landlord",
    jurisdictionMeta: null,
    rulesData: null,
    chatMode: "local",
    trace: [],
  };

  static getScrubbed() {
    return scrubPii(ClearRentApp.state.rawLease, [ClearRentApp.state.tenantName]);
  }

  static log(title, badge, meta, kind = "ok") {
    const time = new Date().toLocaleTimeString([], { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" });
    ClearRentApp.state.trace.unshift({ time, title, badge, meta, kind });
    const cnt = document.getElementById("trace-count");
    if (cnt) cnt.textContent = String(ClearRentApp.state.trace.length);
    const box = document.getElementById("trace-log");
    if (!box) return;
    const badgeCls =
      kind === "blocked" ? "bg-error-container text-on-error-container" :
      kind === "consent" ? "bg-secondary-container text-on-secondary-fixed" :
      kind === "bridge" ? "bg-tertiary-fixed text-on-tertiary-fixed" :
      "bg-primary-fixed text-on-primary-fixed";
    const row = document.createElement("div");
    row.className = "trace-item " + (kind === "ok" ? "" : kind);
    row.innerHTML = `<span class="trace-time">${time}</span><div><strong>${esc(title)}</strong><div class="trace-meta">${esc(meta)}</div></div><span class="font-mono text-[10px] font-semibold uppercase px-2 py-0.5 rounded ${badgeCls}">${esc(badge)}</span>`;
    box.prepend(row);
  }

  static setDot(id, status) {
    ClearRentApp.state.peerStatus[id] = status;
    const el = document.getElementById("dot-" + id);
    if (el) el.className = "dot" + (status === "live" ? " live" : status === "err" ? " err" : "");
    const cnt = document.getElementById("peer-count");
    if (cnt) {
      const live = Object.values(ClearRentApp.state.peerStatus).filter((v) => v === "live").length;
      cnt.textContent = `${live} / 3 desks`;
    }
  }

  static askConsent(peer, actionName, payload, blockedCount) {
    if (document.getElementById("in-auto-consent")?.checked) {
      ClearRentApp.log(`Consent auto-approved → ${peer.name}`, "Consent", `Bridge action: ${actionName}`, "consent");
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      const bg = document.getElementById("consent-bg");
      document.getElementById("consent-title").textContent = `Invoke ${peer.name} via action bridge?`;
      document.getElementById("consent-desc").textContent = `Origin: ${peer.origin} · Sandboxed iframe + MessageChannel · Action: ${actionName}`;
      document.getElementById("consent-payload").textContent = JSON.stringify(payload, null, 2);
      document.getElementById("consent-blocked").textContent =
        `Egress Firewall: ${blockedCount} private PII item(s) + tenant name "${ClearRentApp.state.tenantName}" remain locked inside browser-local sly_data.`;
      const yes = document.getElementById("consent-yes");
      const no = document.getElementById("consent-no");
      const done = (ok) => {
        bg.classList.remove("open");
        yes.removeEventListener("click", onYes);
        no.removeEventListener("click", onNo);
        resolve(ok);
      };
      const onYes = () => { ClearRentApp.log(`Approved → ${peer.name}`, "Consent", `${peer.origin} (${actionName})`, "consent"); done(true); };
      const onNo = () => { ClearRentApp.log(`Denied → ${peer.name}`, "Blocked", `No bridge call sent to ${peer.origin}`, "blocked"); done(false); };
      yes.addEventListener("click", onYes);
      no.addEventListener("click", onNo);
      bg.classList.add("open");
    });
  }

  static async callPeerBridge(peer, actionName, args) {
    const client = new ActionBridgeClient(peer.bridgeUrl, peer.name);
    try {
      ClearRentApp.log(`Opening sandboxed bridge → ${peer.name}`, "Bridge", peer.bridgeUrl, "bridge");
      await client.connect(false);
      const catalog = await client.request("catalog");
      const exposed = Array.isArray(catalog) ? catalog.map((c) => c.name) : [];
      ClearRentApp.setDot(peer.id, "live");
      ClearRentApp.log(`Bridge connected ← ${peer.name}`, "Catalog", `Exposed actions: [${exposed.join(", ")}]`, "bridge");
      const result = await client.request("execute", {
        name: actionName,
        args,
        requestId: crypto.randomUUID(),
        slyData: {},
      });
      ClearRentApp.log(`Bridge executed ← ${peer.name}`, "Result", `${actionName} completed via MessageChannel`, "ok");
      return result;
    } catch (err) {
      ClearRentApp.setDot(peer.id, "err");
      ClearRentApp.log(`Bridge error ← ${peer.name}`, "Failed", err.message, "blocked");
      throw err;
    } finally {
      client.dispose();
    }
  }

  static async pingPeers() {
    const out = {};
    for (const peer of Object.values(PEERS)) {
      const client = new ActionBridgeClient(peer.bridgeUrl, peer.name);
      try {
        await client.connect(false);
        const catalog = await client.request("catalog");
        ClearRentApp.setDot(peer.id, "live");
        out[peer.id] = { ok: true, actions: catalog.map((c) => c.name), origin: peer.origin };
        ClearRentApp.log(`Bridge Ping OK ← ${peer.name}`, "Live Bridge", `Actions: ${catalog.map((c) => c.name).join(", ")}`, "bridge");
      } catch (err) {
        ClearRentApp.setDot(peer.id, "err");
        out[peer.id] = { ok: false, error: err.message, origin: peer.origin };
        ClearRentApp.log(`Bridge Ping Failed ← ${peer.name}`, "Offline", err.message, "blocked");
      } finally {
        client.dispose();
      }
    }
    return out;
  }

  static async runFullCheck(opts = {}) {
    const btn = document.getElementById("btn-run");
    const textSpan = btn?.querySelector("span:first-child");
    if (btn) btn.disabled = true;
    if (textSpan) textSpan.textContent = "Checking…";

    try {
      const scrubbed = ClearRentApp.getScrubbed();
      if (!ClearRentApp.state.area.trim()) {
        alert("Enter a real city or neighborhood (Coarse Area) first — ClearRent does not use fake fallback locations.");
        return { ok: false, reason: "Coarse area is required." };
      }
      if (!scrubbed.redactedText.trim() || scrubbed.redactedText.trim().length < 5) {
        alert("Paste your real lease text (or upload a .txt file) first — or click a clearly labeled Test CA/NY/UK fixture.");
        return { ok: false, reason: "Lease text is required." };
      }
      const leakCheck = assertNoPiiLeak(scrubbed.redactedText, [ClearRentApp.state.tenantName]);
      if (!leakCheck.clean) {
        ClearRentApp.log("Egress Firewall BLOCKED", "PII Leak", `Refused outbound call: ${leakCheck.leaks.join(", ")}`, "blocked");
        return { ok: false, reason: "Egress firewall detected unredacted PII: " + leakCheck.leaks.join(", ") };
      }

      const lawArgs = { jurisdiction: ClearRentApp.state.jurisdiction, redacted_text: scrubbed.redactedText, monthly_rent: ClearRentApp.state.monthlyRent };
      if (!opts.skipModal && !(await ClearRentApp.askConsent(PEERS.tenantlaw, "audit_lease_clauses", lawArgs, scrubbed.totalRedactions))) {
        return { ok: false, reason: "Visitor declined StatuteBook request." };
      }
      const lawResult = await ClearRentApp.callPeerBridge(PEERS.tenantlaw, "audit_lease_clauses", lawArgs);
      // Fetch exact jurisdiction metadata (caps & rules) from StatuteBook bridge for deterministic Action Kit math
      ClearRentApp.state.jurisdictionMeta = await ClearRentApp.callPeerBridge(PEERS.tenantlaw, "get_rules", {
        jurisdiction: ClearRentApp.state.jurisdiction,
      });

      const hazardArgs = { area: ClearRentApp.state.area };
      if (!opts.skipModal && !(await ClearRentApp.askConsent(PEERS.hazards, "check_hazards", hazardArgs, scrubbed.totalRedactions))) {
        return { ok: false, reason: "Visitor declined GeoGuard request." };
      }
      const hazardResult = await ClearRentApp.callPeerBridge(PEERS.hazards, "check_hazards", hazardArgs);

      const walkArgs = { area: ClearRentApp.state.area };
      if (hazardResult.location && typeof hazardResult.location.lat === "number") {
        walkArgs.lat = hazardResult.location.lat;
        walkArgs.lon = hazardResult.location.lon;
      }
      if (!opts.skipModal && !(await ClearRentApp.askConsent(PEERS.livability, "check_livability", walkArgs, scrubbed.totalRedactions))) {
        return { ok: false, reason: "Visitor declined WalkScope request." };
      }
      const walkResult = await ClearRentApp.callPeerBridge(PEERS.livability, "check_livability", walkArgs);

      ClearRentApp.state.results = { lawResult, hazardResult, walkResult, scrubbed };

      const body = {
        schema: "clearrent-dossier/v1",
        issuedAt: new Date().toISOString(),
        jurisdiction: ClearRentApp.state.jurisdiction,
        coarseArea: ClearRentApp.state.area,
        privateFieldsRedacted: scrubbed.totalRedactions,
        redactionBreakdown: scrubbed.counts,
        statuteAudit: { verdict: lawResult.verdict, failCount: lawResult.failCount, warnCount: lawResult.warnCount, rulesSha256: lawResult.rulesSha256 },
        hazards: hazardResult,
        livability: walkResult,
      };
      ClearRentApp.state.dossier = await signDossier(body);
      ClearRentApp.log("Dossier Signed (ECDSA P-256)", "Signed", `SHA-256: ${ClearRentApp.state.dossier.integrity.sha256}`, "bridge");

      // Build RFC 9901-style salted Merkle tree over raw local clauses (salts stay in browser memory!)
      ClearRentApp.state.merkleCommitment = await createLeaseCommitment(ClearRentApp.state.rawLease);
      const safeIdx = suggestSafeDisclosures(
        ClearRentApp.state.merkleCommitment.privateState.clauses,
        scrubPii,
        [ClearRentApp.state.tenantName]
      );
      ClearRentApp.state.merkleSelected = new Set(safeIdx);
      ClearRentApp.log(
        "Salted Merkle Root Signed",
        "SD-Lease",
        `${ClearRentApp.state.merkleCommitment.header.leafCount} clauses committed · ${safeIdx.length} safe clauses pre-selected`,
        "bridge"
      );

      ClearRentApp.renderResults();
      ClearRentApp.renderMerkleBuilder();
      ClearRentApp.renderActionKit();
      ClearRentApp.renderChatContext();
      return { ok: true, results: body, integrity: ClearRentApp.state.dossier.integrity };
    } catch (err) {
      ClearRentApp.log("Check Failed", "Error", err.message, "blocked");
      return { ok: false, reason: err.message };
    } finally {
      if (btn) btn.disabled = false;
      if (textSpan) textSpan.textContent = "Check My Lease";
    }
  }

  static renderRedactionPreview() {
    const preview = document.getElementById("redacted-preview");
    const sz = document.getElementById("payload-size");
    const badge = document.getElementById("scrub-badge");
    const breakdown = document.getElementById("redaction-breakdown");
    const injWarn = document.getElementById("injection-warning");
    if (!ClearRentApp.state.rawLease.trim()) {
      preview.innerHTML = `<span class="text-on-surface-variant">Paste or upload a lease on the left to see private details hidden in real time.</span>`;
      if (sz) sz.textContent = "0.0 KB";
      if (breakdown) breakdown.innerHTML = "";
      if (injWarn) injWarn.classList.add("hidden");
      badge.className = "text-xs font-medium text-on-surface-variant";
      badge.textContent = "Waiting for lease";
      return;
    }
    const scrubbed = ClearRentApp.getScrubbed();
    const inj = detectPromptInjection(ClearRentApp.state.rawLease);
    if (injWarn) {
      if (inj.clean) {
        injWarn.classList.add("hidden");
      } else {
        injWarn.classList.remove("hidden");
        injWarn.textContent = `Prompt-injection guard flagged: ${inj.flags.map((f) => f.label).join(" · ")}`;
      }
    }
    if (breakdown) {
      breakdown.innerHTML = Object.entries(scrubbed.counts)
        .map(([k, n]) => `<span class="font-mono text-[10px] font-semibold px-2 py-0.5 rounded bg-secondary-container text-on-secondary-fixed border border-secondary-fixed-dim">${esc(k)}: ${n}</span>`)
        .join("");
    }
    const PII_LABELS = {
      NAME: "Name hidden",
      SSN: "SSN hidden",
      EMAIL: "Email hidden",
      PHONE: "Phone hidden",
      ADDRESS: "Address hidden",
      UNIT: "Unit hidden",
      ACCOUNT: "Account hidden",
      NI: "NI hidden",
      POSTCODE: "Postcode hidden",
      SORTCODE: "Sort code hidden",
      CARD: "Card hidden",
      IBAN: "IBAN hidden",
      PASSPORT: "Passport hidden",
    };
    const leak = assertNoPiiLeak(scrubbed.redactedText, [ClearRentApp.state.tenantName]);
    const html = esc(scrubbed.redactedText).replace(/\[REDACTED_([A-Z]+)\]/g, (_, kind) => {
      const label = PII_LABELS[kind] || `${kind} hidden`;
      return `<span class="pii-chip" title="[REDACTED_${kind}] on wire">${esc(label)}</span>`;
    });
    preview.innerHTML = html;
    const kb = (new Blob([scrubbed.redactedText]).size / 1024).toFixed(1);
    if (sz) sz.textContent = `${kb} KB`;
    if (leak.clean) {
      badge.className = "text-xs font-medium text-surface-tint";
      badge.textContent = `${scrubbed.totalRedactions} hidden · Ready`;
    } else {
      badge.className = "text-xs font-medium text-error";
      badge.textContent = `Leak: ${leak.leaks.join(", ")}`;
    }
  }

  static renderResults() {
    const r = ClearRentApp.state.results;
    if (!r) return;
    document.getElementById("results-section").style.display = "block";

    const law = r.lawResult;
    const haz = r.hazardResult;
    const walk = r.walkResult;

    const lawEl = document.getElementById("v-law");
    lawEl.textContent = law.failCount > 0 ? `${law.failCount} Red Flag${law.failCount > 1 ? "s" : ""}` : law.warnCount > 0 ? `${law.warnCount} Caution${law.warnCount > 1 ? "s" : ""}` : "Clear";
    lawEl.className = "font-serif text-[32px] leading-tight " + (law.failCount > 0 ? "text-error" : law.warnCount > 0 ? "text-secondary" : "text-primary");
    document.getElementById("v-law-sub").textContent = `${law.jurisdictionLabel} · ${law.findings.length} checks`;
    document.getElementById("v-law-meta").textContent = `${law.failCount} FAIL · ${law.warnCount} WARN`;

    const aqiVal = haz.air?.usAqi;
    document.getElementById("v-haz").textContent = haz.air?.available ? `AQI ${aqiVal} · ${haz.air.band}` : "Unavailable";
    document.getElementById("v-haz-sub").textContent = `${haz.seismic?.countPastYearM25Plus ?? "—"} quakes/yr · Peak ${haz.weather?.peakHighC ?? "—"}°C`;
    document.getElementById("v-aqi-ratio").textContent = aqiVal != null ? `${aqiVal} / 500` : "—";
    document.getElementById("v-aqi-bar").style.width = aqiVal != null ? `${Math.min(100, Math.max(4, Math.round((aqiVal / 300) * 100)))}%` : "0%";

    document.getElementById("v-walk").textContent = walk.available ? `${walk.walkScore} / 100` : "Busy";
    document.getElementById("v-walk-sub").textContent = walk.available
      ? `${walk.band} · ${walk.counts.transit} transit, ${walk.counts.grocery} grocers`
      : "Overpass rate-limited — retry later";

    document.getElementById("findings-count-chip").textContent = `(${law.findings.length})`;

    const fBox = document.getElementById("findings-list");
    fBox.innerHTML = law.findings.map((f) => {
      const dotClr =
        f.severity === "fail" ? "bg-error" :
        f.severity === "warn" ? "bg-secondary" :
        "bg-surface-tint";
      const labelTxt =
        f.severity === "fail" ? "Issue" :
        f.severity === "warn" ? "Caution" :
        "OK";
      return `
        <article class="py-5 space-y-2">
          <div class="flex flex-wrap items-baseline justify-between gap-3">
            <div class="flex items-center gap-2.5">
              <span class="w-2.5 h-2.5 rounded-full ${dotClr} shrink-0" title="${esc(labelTxt)}"></span>
              <h3 class="text-[16px] font-semibold text-primary">${esc(f.title)}</h3>
            </div>
            <a href="${esc(f.sourceUrl)}" target="_blank" rel="noopener" class="text-xs text-on-surface-variant underline hover:text-primary shrink-0">${esc(f.citation)} ↗</a>
          </div>
          <p class="text-[14px] text-on-surface-variant pl-5 leading-relaxed">${esc(f.detail)}</p>
          <details class="pl-5 pt-1">
            <summary class="text-xs font-medium text-primary hover:underline inline-block">Read official law quote</summary>
            <blockquote class="mt-2 border-l-2 border-brass pl-3.5 text-[13px] text-on-surface-variant italic leading-relaxed">“${esc(f.quote)}”</blockquote>
          </details>
        </article>`;
    }).join("");

    document.getElementById("env-table").innerHTML = `
      <tr class="hover:bg-surface-container-low/60">
        <td class="px-5 py-3.5 font-semibold text-primary"><span class="material-symbols-outlined text-[18px] mr-2 text-surface-tint">air</span>Air Quality</td>
        <td class="px-5 py-3.5 font-mono text-[12px]">${haz.air?.available ? `AQI ${haz.air.usAqi} · PM2.5 ${haz.air.pm25} µg/m³` : "Unavailable"}</td>
        <td class="px-5 py-3.5 text-on-surface-variant">Open-Meteo</td>
        <td class="px-5 py-3.5 text-right"><span class="inline-block font-mono text-[11px] font-semibold px-2 py-0.5 rounded bg-primary-fixed text-on-primary-fixed">${haz.air?.available ? esc(haz.air.band) : "N/A"}</span></td>
      </tr>
      <tr class="hover:bg-surface-container-low/60">
        <td class="px-5 py-3.5 font-semibold text-primary"><span class="material-symbols-outlined text-[18px] mr-2 text-secondary">device_thermostat</span>7-Day Heat &amp; Rain</td>
        <td class="px-5 py-3.5 font-mono text-[12px]">${haz.weather?.available ? `Peak ${haz.weather.peakHighC}°C · ${haz.weather.sevenDayRainMm} mm precip` : "Unavailable"}</td>
        <td class="px-5 py-3.5 text-on-surface-variant">Open-Meteo</td>
        <td class="px-5 py-3.5 text-right"><span class="inline-block font-mono text-[11px] font-semibold px-2 py-0.5 rounded bg-tertiary-fixed text-on-tertiary-fixed">${haz.weather?.available ? "Live" : "N/A"}</span></td>
      </tr>
      <tr class="hover:bg-surface-container-low/60">
        <td class="px-5 py-3.5 font-semibold text-primary"><span class="material-symbols-outlined text-[18px] mr-2 text-secondary">show_chart</span>Seismic Activity</td>
        <td class="px-5 py-3.5 font-mono text-[12px]">${haz.seismic?.available ? `${haz.seismic.countPastYearM25Plus} quakes/yr (M2.5+, 150km) · Max M${haz.seismic.maxMagnitude ?? "—"}` : "Unavailable"}</td>
        <td class="px-5 py-3.5 text-on-surface-variant">USGS</td>
        <td class="px-5 py-3.5 text-right"><span class="inline-block font-mono text-[11px] font-semibold px-2 py-0.5 rounded ${haz.seismic?.riskLevel === "Elevated" ? "bg-secondary-container text-on-secondary-fixed" : "bg-primary-fixed text-on-primary-fixed"}">${haz.seismic?.riskLevel || "N/A"}</span></td>
      </tr>
      <tr class="hover:bg-surface-container-low/60">
        <td class="px-5 py-3.5 font-semibold text-primary"><span class="material-symbols-outlined text-[18px] mr-2 text-surface-tint">directions_walk</span>800m Walkability</td>
        <td class="px-5 py-3.5 font-mono text-[12px]">${walk.available ? `${walk.walkScore} / 100 · ${walk.counts.transit} transit, ${walk.counts.grocery} grocers` : esc(walk.reason || "Rate-limited")}</td>
        <td class="px-5 py-3.5 text-on-surface-variant">OpenStreetMap</td>
        <td class="px-5 py-3.5 text-right"><span class="inline-block font-mono text-[11px] font-semibold px-2 py-0.5 rounded ${walk.available ? "bg-primary-fixed text-on-primary-fixed" : "bg-secondary-container text-on-secondary-fixed"}">${walk.available ? esc(walk.band) : "Busy"}</span></td>
      </tr>`;

    ClearRentApp.renderDossier();
    document.getElementById("btn-verify").disabled = false;
    document.getElementById("btn-tamper").disabled = false;
    document.getElementById("btn-export").disabled = false;
    document.getElementById("sig-status").innerHTML = `<span class="text-surface-tint">ECDSA P-256 signature valid · SHA-256 pinned.</span>`;
  }

  static renderDossier() {
    if (!ClearRentApp.state.dossier) return;
    const d = ClearRentApp.state.dossier;
    const sha = d.integrity.sha256;
    document.getElementById("inline-digest").textContent = `sha256:${sha.slice(0, 16)}…${sha.slice(-10)} · ${d.body.privateFieldsRedacted} PII stripped`;
    document.getElementById("dossier-box").textContent = JSON.stringify({
      algorithm: d.integrity.algorithm,
      sha256: sha,
      signaturePrefix: d.integrity.signatureHex.slice(0, 32) + "…",
      privateFieldsRedacted: d.body.privateFieldsRedacted,
      verdict: d.body.statuteAudit.verdict,
      failCount: d.body.statuteAudit.failCount,
      rulesSha256: d.body.statuteAudit.rulesSha256.slice(0, 16) + "…",
    }, null, 2);
  }

  static async verifyCurrent() {
    if (!ClearRentApp.state.dossier) return { ok: false, reason: "No dossier yet." };
    const res = await verifyDossier(ClearRentApp.state.dossier);
    const el = document.getElementById("sig-status");
    const pill = document.getElementById("seal-pill");
    if (res.valid) {
      el.innerHTML = `<span class="text-surface-tint">ECDSA P-256 &amp; SHA-256 VERIFIED — zero tampering detected.</span>`;
      if (pill) { pill.textContent = "VALID"; pill.className = "font-mono text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-primary-fixed text-on-primary-fixed border border-primary-fixed-dim"; }
      ClearRentApp.log("ECDSA Verification PASSED", "Valid", `SHA-256 ${res.computedSha256.slice(0, 16)}…`, "bridge");
    } else {
      el.innerHTML = `<span class="text-error">TAMPER DETECTED — SHA-256 mismatch &amp; ECDSA signature invalid!</span>`;
      if (pill) { pill.textContent = "TAMPERED"; pill.className = "font-mono text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-error text-white"; }
      ClearRentApp.log("ECDSA Verification FAILED", "Tampered", "Signature rejected after modification.", "blocked");
    }
    return { ok: true, ...res };
  }

  static tamperCurrent() {
    if (!ClearRentApp.state.dossier) return;
    ClearRentApp.state.dossier.body.statuteAudit.failCount = 0;
    ClearRentApp.state.dossier.body.statuteAudit.verdict = "Clear";
    ClearRentApp.renderDossier();
    ClearRentApp.verifyCurrent();
  }

  static exportCurrent() {
    if (!ClearRentApp.state.dossier) return;
    const blob = new Blob([JSON.stringify(ClearRentApp.state.dossier, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `clearrent-dossier-${ClearRentApp.state.jurisdiction}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  static renderMerkleBuilder() {
    const c = ClearRentApp.state.merkleCommitment;
    const list = document.getElementById("merkle-clause-list");
    const pill = document.getElementById("merkle-summary-pill");
    if (!c || !list) return;

    const clauses = c.privateState.clauses;
    const disclosedCount = ClearRentApp.state.merkleSelected.size;
    const hiddenCount = clauses.length - disclosedCount;
    if (pill) {
      pill.textContent = `Root ${c.header.merkleRoot.slice(0, 10)}… · ${disclosedCount} revealed · ${hiddenCount} hidden`;
    }

    list.innerHTML = clauses.map((line, i) => {
      const checked = ClearRentApp.state.merkleSelected.has(i);
      const hasPii = scrubPii(line, [ClearRentApp.state.tenantName]).totalRedactions > 0;
      const leafHash = c.privateState.levels[0][i].slice(0, 14) + "…";
      return `
        <label class="flex items-start gap-3 p-2.5 rounded-lg border ${checked ? "border-surface-tint/40 bg-primary-fixed/20" : "border-outline-variant bg-surface-container-low"} cursor-pointer">
          <input type="checkbox" data-merkle-idx="${i}" ${checked ? "checked" : ""} class="mt-0.5 h-4 w-4 rounded border-outline-variant text-primary focus:ring-primary" />
          <div class="flex-1 min-w-0">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="font-mono text-[10px] font-semibold text-on-surface-variant">#${i + 1}</span>
              ${hasPii ? `<span class="font-mono text-[10px] px-1.5 py-0.5 rounded bg-secondary-container text-on-secondary-fixed font-semibold">Contains PII (auto-hidden)</span>` : `<span class="font-mono text-[10px] px-1.5 py-0.5 rounded bg-surface-container text-on-surface-variant">${checked ? "Revealed verbatim" : "Hidden hash only"}</span>`}
              <span class="font-mono text-[10px] text-on-surface-variant ml-auto">${leafHash}</span>
            </div>
            <div class="text-[12px] mt-1 ${checked ? "text-on-surface" : "text-on-surface-variant italic line-clamp-1"}">${checked ? esc(line) : "Hidden — represented only by salted SHA-256 sibling hash"}</div>
          </div>
        </label>`;
    }).join("");

    list.querySelectorAll("input[data-merkle-idx]").forEach((cb) => {
      cb.addEventListener("change", () => {
        const idx = Number(cb.getAttribute("data-merkle-idx"));
        if (cb.checked) ClearRentApp.state.merkleSelected.add(idx);
        else ClearRentApp.state.merkleSelected.delete(idx);
        ClearRentApp.renderMerkleBuilder();
      });
    });

    ["btn-merkle-download", "btn-merkle-copy", "btn-merkle-tamper"].forEach((id) => {
      const b = document.getElementById(id);
      if (b) b.disabled = false;
    });
  }

  static exportMerkleProof() {
    const c = ClearRentApp.state.merkleCommitment;
    if (!c) return;
    const proof = createSelectiveDisclosureProof(c, [...ClearRentApp.state.merkleSelected]);
    const blob = new Blob([JSON.stringify(proof, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `clearrent-sd-lease-proof-${ClearRentApp.state.jurisdiction}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  static copyMerkleToVerifier(tamper = false) {
    const c = ClearRentApp.state.merkleCommitment;
    if (!c) return;
    const proof = createSelectiveDisclosureProof(c, [...ClearRentApp.state.merkleSelected]);
    if (tamper && proof.disclosures.length > 0) {
      const orig = proof.disclosures[0].text;
      proof.disclosures[0].text = orig.replace(/\d/, (d) => (d === "9" ? "8" : String(Number(d) + 1))) || (orig + " ");
      if (proof.disclosures[0].text === orig) proof.disclosures[0].text = orig + " [edited]";
    }
    const ta = document.getElementById("merkle-verify-input");
    if (ta) {
      ta.value = JSON.stringify(proof, null, 2);
      ClearRentApp.verifyMerkleInput();
    }
  }

  static async verifyMerkleInput() {
    const ta = document.getElementById("merkle-verify-input");
    const out = document.getElementById("merkle-verify-result");
    if (!ta || !out) return;
    try {
      const proof = JSON.parse(ta.value);
      const res = await verifySelectiveDisclosureProof(proof);
      if (res.valid) {
        out.innerHTML = `<div class="bg-primary-fixed text-on-primary-fixed border border-primary-fixed-dim rounded-md px-3 py-2"><strong>PROOF VALID ✓</strong> — ECDSA P-256 signature &amp; Merkle audit paths verified for <strong>${res.disclosedCount}</strong> disclosed clause(s). <strong>${res.hiddenCount}</strong> hidden line(s) remain cryptographically private (root ${res.merkleRoot.slice(0, 14)}…).</div>`;
      } else {
        out.innerHTML = `<div class="bg-error-container text-on-error-container border border-error rounded-md px-3 py-2"><strong>PROOF REJECTED ✗</strong> — ${esc(res.reason || "Invalid proof")}</div>`;
      }
    } catch (err) {
      out.innerHTML = `<div class="bg-error-container text-on-error-container border border-error rounded-md px-3 py-2"><strong>INVALID JSON</strong> — ${esc(err.message)}</div>`;
    }
  }

  static renderActionKit() {
    const r = ClearRentApp.state.results;
    const meta = ClearRentApp.state.jurisdictionMeta;
    if (!r || !meta) return;

    const overcharges = computeOvercharges(r.lawResult, meta);
    const redlines = buildRedlines(r.lawResult, meta);
    const merkleRoot = ClearRentApp.state.merkleCommitment?.header?.merkleRoot || null;
    const email = draftNegotiationEmail({
      mode: ClearRentApp.state.emailMode,
      lawResult: r.lawResult,
      overcharges,
      redlines,
      coarseArea: ClearRentApp.state.area,
      merkleRoot,
    });
    const checklist = buildMoveInChecklist({
      jurisdiction: ClearRentApp.state.jurisdiction,
      hazardResult: r.hazardResult,
      walkResult: r.walkResult,
      lawResult: r.lawResult,
    });

    // Overcharge badge, KPI card & breakdown
    const obBadge = document.getElementById("overcharge-badge");
    const obList = document.getElementById("overcharge-list");
    const vSavings = document.getElementById("v-savings");
    const vSavingsSub = document.getElementById("v-savings-sub");
    if (vSavings) {
      vSavings.textContent = overcharges.total > 0
        ? formatMoney(overcharges.total, overcharges.currency)
        : formatMoney(0, overcharges.currency);
      vSavings.className = "font-serif text-[32px] leading-tight tabular-nums " + (overcharges.total > 0 ? "text-surface-tint" : "text-primary");
    }
    if (vSavingsSub) {
      vSavingsSub.textContent = overcharges.total > 0
        ? `${overcharges.items.length} overcharge${overcharges.items.length === 1 ? "" : "s"} flagged`
        : "Within numeric caps";
    }
    if (overcharges.total > 0) {
      obBadge.classList.remove("hidden");
      obBadge.textContent = `Est. savings: ${formatMoney(overcharges.total, overcharges.currency)}`;
      obList.classList.remove("hidden");
      obList.innerHTML = overcharges.items.map((item) => `
        <div class="flex flex-wrap items-center justify-between gap-2 bg-surface-container-low border border-outline-variant rounded-lg px-3.5 py-2.5 text-xs">
          <div>
            <strong class="text-primary">${esc(item.label)}</strong>
            <span class="text-on-surface-variant ml-1.5 font-mono">(${item.asked != null ? formatMoney(item.asked, overcharges.currency) : "—"} vs cap ${formatMoney(item.legalMax, overcharges.currency)} · ${esc(item.citation)})</span>
          </div>
          <span class="font-mono font-semibold text-surface-tint">Save ${formatMoney(item.savings, overcharges.currency)}</span>
        </div>`).join("");
    } else {
      obBadge.classList.add("hidden");
      obList.classList.add("hidden");
      obList.innerHTML = "";
    }

    // Email draft + mailto link
    const ta = document.getElementById("email-draft");
    if (ta) ta.value = `Subject: ${email.subject}\n\n${email.body}`;
    const mailto = document.getElementById("btn-mailto");
    if (mailto) {
      mailto.href = `mailto:?subject=${encodeURIComponent(email.subject)}&body=${encodeURIComponent(email.body)}`;
    }
    ClearRentApp.state.lastEmail = email;

    // Redlines
    const rlCount = document.getElementById("redlines-count");
    const rlBox = document.getElementById("redlines-list");
    if (rlCount) rlCount.textContent = `${redlines.length}`;
    if (rlBox) {
      rlBox.innerHTML = redlines.length === 0
        ? `<div class="text-sm text-on-surface-variant">No clause revisions needed.</div>`
        : redlines.map((rl) => `
          <div class="border-l-2 border-surface-tint pl-3.5 py-1 space-y-1 text-[13px]">
            <div class="font-medium text-primary">${esc(rl.action)}: ${esc(rl.title)}</div>
            <p class="text-xs text-on-surface-variant leading-relaxed">${esc(rl.suggested)}</p>
          </div>`).join("");
    }

    // Move-in checklist
    const clCount = document.getElementById("checklist-count");
    const clBox = document.getElementById("checklist-items");
    if (clCount) clCount.textContent = `${checklist.length}`;
    if (clBox) {
      clBox.innerHTML = checklist.map((c) => `
        <label class="flex items-start gap-2.5 text-[13px] text-on-surface cursor-pointer py-1">
          <input type="checkbox" class="mt-0.5 h-4 w-4 rounded border-outline-variant text-primary focus:ring-primary" />
          <span class="leading-snug">${esc(c.text)}</span>
        </label>`).join("");
    }
  }

  static populateCityDropdown(jur, preferredArea = null) {
    const sel = document.getElementById("in-city-select");
    const customInput = document.getElementById("in-area");
    if (!sel || !customInput) return;
    const cities = CITIES_BY_JURISDICTION[jur] || [];
    sel.innerHTML =
      cities.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("") +
      `<option value="__other__">Other city…</option>`;
    const target = preferredArea != null ? preferredArea : (cities[0] || "");
    if (cities.includes(target)) {
      sel.value = target;
      customInput.value = target;
      customInput.classList.add("hidden");
      ClearRentApp.state.area = target;
    } else if (target) {
      sel.value = "__other__";
      customInput.value = target;
      customInput.classList.remove("hidden");
      ClearRentApp.state.area = target;
    } else {
      sel.value = cities[0] || "__other__";
      customInput.value = cities[0] || "";
      customInput.classList.toggle("hidden", Boolean(cities[0]));
      ClearRentApp.state.area = cities[0] || "";
    }
  }

  static loadSample(jur, activeBtnId) {
    const s = SAMPLE_LEASES[jur] || SAMPLE_LEASES["US-CA"];
    ClearRentApp.state.jurisdiction = jur;
    ClearRentApp.state.area = s.area;
    ClearRentApp.state.monthlyRent = s.rent;
    ClearRentApp.state.tenantName = s.tenantName;
    ClearRentApp.state.rawLease = s.text;
    document.getElementById("in-jur").value = jur;
    ClearRentApp.populateCityDropdown(jur, s.area);
    document.getElementById("in-rent").value = s.rent;
    document.getElementById("in-name").value = s.tenantName;
    document.getElementById("in-lease").value = s.text;
    if (activeBtnId) {
      ["btn-sample-ca", "btn-sample-ny", "btn-sample-uk"].forEach((sid) => {
        const b = document.getElementById(sid);
        if (!b) return;
        b.className = sid === activeBtnId
          ? "sample-btn underline text-primary font-semibold"
          : "sample-btn underline hover:text-primary font-medium";
      });
    }
    ClearRentApp.renderRedactionPreview();
    ClearRentApp.renderChatContext();
  }

  static async ensureRulesLoaded() {
    if (ClearRentApp.state.rulesData) return ClearRentApp.state.rulesData;
    const urls = IS_LOCAL
      ? ["http://127.0.0.1:8203/rules.json", "../clearrent-tenantlaw/rules.json"]
      : ["https://codebloodme.github.io/clearrent/clearrent-tenantlaw/rules.json", "../clearrent-tenantlaw/rules.json"];
    for (const url of urls) {
      try {
        const res = await fetch(url);
        if (res.ok) {
          ClearRentApp.state.rulesData = await res.json();
          return ClearRentApp.state.rulesData;
        }
      } catch {}
    }
    return null;
  }

  static renderSimpleMarkdown(text) {
    return esc(text)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.+?)\*/g, "<em>$1</em>")
      .replace(/`([^`]+)`/g, '<code class="font-mono text-[11px] bg-surface-container px-1 py-0.5 rounded border border-outline-variant">$1</code>')
      .replace(/^&gt; (.+)$/gm, '<span class="block border-l-2 border-brass pl-3 py-1 my-1 text-on-surface-variant italic">$1</span>')
      .replace(/\n/g, "<br>");
  }

  static renderChatContext() {
    const badge = document.getElementById("chat-ctx-badge");
    const body = document.getElementById("chat-ctx-body");
    if (!badge || !body) return;
    const st = ClearRentApp.state;
    const scrubbed = ClearRentApp.getScrubbed();
    if (!st.rawLease.trim()) {
      badge.textContent = "No lease yet";
      badge.className = "font-mono text-[10px] px-2 py-0.5 rounded bg-surface-container border border-outline-variant text-on-surface-variant";
      body.innerHTML = `
        <p>No lease loaded yet. Load a fictional example to test answers across laws, savings, and live neighborhood data:</p>
        <div class="flex flex-wrap gap-2 pt-1">
          <button data-chat-sample="US-CA" class="chat-sample-btn bg-surface border border-outline-variant rounded-md px-2.5 py-1 text-xs font-semibold text-primary hover:bg-surface-container" type="button">Load CA</button>
          <button data-chat-sample="US-NY" class="chat-sample-btn bg-surface border border-outline-variant rounded-md px-2.5 py-1 text-xs font-semibold text-primary hover:bg-surface-container" type="button">Load NY</button>
          <button data-chat-sample="GB-ENG" class="chat-sample-btn bg-surface border border-outline-variant rounded-md px-2.5 py-1 text-xs font-semibold text-primary hover:bg-surface-container" type="button">Load UK</button>
        </div>`;
      body.querySelectorAll(".chat-sample-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          const jur = btn.getAttribute("data-chat-sample");
          ClearRentApp.loadSample(jur, jur === "US-CA" ? "btn-sample-ca" : jur === "US-NY" ? "btn-sample-ny" : "btn-sample-uk");
          ClearRentApp.renderChatContext();
        });
      });
      return;
    }

    const r = st.results;
    const jurLabel = r?.lawResult?.jurisdictionLabel || st.jurisdictionMeta?.label || st.jurisdiction;
    const overcharges = r?.lawResult ? computeOvercharges(r.lawResult, st.jurisdictionMeta) : null;
    badge.textContent = r ? "Checked Live" : "Ready to Check";
    badge.className = r
      ? "font-mono text-[10px] px-2 py-0.5 rounded bg-primary-fixed text-on-primary-fixed border border-primary-fixed-dim"
      : "font-mono text-[10px] px-2 py-0.5 rounded bg-secondary-container text-on-secondary-fixed border border-secondary-fixed-dim";

    body.innerHTML = `
      <dl class="space-y-1.5 text-xs">
        <div class="flex justify-between gap-2"><dt class="text-on-surface-variant">Jurisdiction</dt><dd class="font-semibold text-primary text-right">${esc(jurLabel)}</dd></div>
        <div class="flex justify-between gap-2"><dt class="text-on-surface-variant">Area</dt><dd class="font-medium text-on-surface text-right">${esc(st.area || "—")}</dd></div>
        <div class="flex justify-between gap-2"><dt class="text-on-surface-variant">PII stripped</dt><dd class="font-mono text-surface-tint font-semibold">${scrubbed.totalRedactions} hidden</dd></div>
        ${r?.lawResult ? `<div class="flex justify-between gap-2"><dt class="text-on-surface-variant">Audit result</dt><dd class="font-mono font-semibold ${r.lawResult.failCount > 0 ? "text-error" : "text-primary"}">${r.lawResult.failCount} fail · ${r.lawResult.warnCount} warn</dd></div>` : ""}
        ${overcharges && overcharges.total > 0 ? `<div class="flex justify-between gap-2"><dt class="text-on-surface-variant">Est. savings</dt><dd class="font-mono font-semibold text-surface-tint">${formatMoney(overcharges.total, overcharges.currency)}</dd></div>` : ""}
      </dl>
      ${!r ? `<button id="btn-chat-run-check" class="mt-2 w-full bg-primary-container text-on-primary text-xs font-semibold py-2 rounded-md hover:bg-primary transition" type="button">Run Check My Lease Now</button>` : ""}`;
    document.getElementById("btn-chat-run-check")?.addEventListener("click", async () => {
      await ClearRentApp.runFullCheck({ skipModal: true });
    });
  }

  static setChatMode(mode) {
    ClearRentApp.state.chatMode = mode;
    const localPanel = document.getElementById("chat-panel-local");
    const agentPanel = document.getElementById("chat-panel-agent");
    const btnLocal = document.getElementById("btn-chat-mode-local");
    const btnAgent = document.getElementById("btn-chat-mode-agent");
    const activeCls = "text-xs font-semibold px-3.5 py-1.5 rounded-md bg-white text-primary shadow-sm transition";
    const idleCls = "text-xs font-semibold px-3.5 py-1.5 rounded-md text-on-surface-variant hover:text-primary transition";
    if (localPanel && agentPanel) {
      localPanel.classList.toggle("hidden", mode !== "local");
      agentPanel.classList.toggle("hidden", mode !== "agent");
    }
    if (btnLocal && btnAgent) {
      btnLocal.className = mode === "local" ? activeCls : idleCls;
      btnAgent.className = mode === "agent" ? activeCls : idleCls;
    }
  }

  static appendLocalChatBubble(role, html) {
    const msgs = document.getElementById("local-chat-msgs");
    if (!msgs) return;
    const wrap = document.createElement("div");
    wrap.className = role === "user" ? "flex justify-end" : "flex gap-3";
    if (role === "user") {
      wrap.innerHTML = `<div class="bg-primary-container text-on-primary rounded-xl rounded-tr-sm px-4 py-2.5 text-[13.5px] max-w-[82%] leading-relaxed">${html}</div>`;
    } else {
      wrap.innerHTML = `
        <div class="w-7 h-7 rounded-lg bg-primary-container text-on-primary flex items-center justify-center shrink-0 mt-0.5">
          <span class="material-symbols-outlined text-[15px]">balance</span>
        </div>
        <div class="bg-surface-container-low border border-outline-variant rounded-xl rounded-tl-sm px-4 py-3 text-[13.5px] space-y-2 max-w-[90%]">${html}</div>`;
    }
    msgs.appendChild(wrap);
    msgs.scrollTop = msgs.scrollHeight;
  }

  static async askLocalChat(question) {
    const q = String(question || "").trim();
    if (!q) return;
    ClearRentApp.appendLocalChatBubble("user", esc(q));
    const rulesData = await ClearRentApp.ensureRulesLoaded();
    const st = ClearRentApp.state;
    const scrubbed = ClearRentApp.getScrubbed();
    const answer = answerLeaseQuestion(q, {
      rulesData,
      jurisdiction: st.jurisdiction,
      jurisdictionMeta: st.jurisdictionMeta || rulesData?.jurisdictions?.[st.jurisdiction] || null,
      area: st.area,
      results: st.results,
      redactionCounts: scrubbed.counts,
      merkleRoot: st.merkleCommitment?.header?.rootHex || null,
    });
    const citeHtml = answer.citations?.length
      ? `<div class="flex flex-wrap gap-1.5 pt-1">${answer.citations.map((c) => `<a href="${esc(c.url)}" target="_blank" rel="noopener" class="font-mono text-[10.5px] bg-white border border-outline-variant rounded px-2 py-0.5 text-primary hover:bg-surface-container">${esc(c.label)} ↗</a>`).join("")}</div>`
      : "";
    const draftCls = answer.isDraft
      ? "bg-white border border-outline-variant rounded-lg p-3 font-mono text-[11.5px] leading-relaxed overflow-x-auto"
      : "text-on-surface leading-relaxed";
    ClearRentApp.appendLocalChatBubble(
      "assistant",
      `<div class="font-semibold text-primary text-xs">${esc(answer.title)}</div>
       <div class="${draftCls}">${ClearRentApp.renderSimpleMarkdown(answer.body)}</div>
       ${citeHtml}
       <div class="text-[10.5px] font-mono text-on-surface-variant pt-1">${esc(answer.source)}</div>`
    );
  }

  static page = {
    getState() {
      const scrubbed = ClearRentApp.getScrubbed();
      return {
        jurisdiction: ClearRentApp.state.jurisdiction,
        coarseArea: ClearRentApp.state.area,
        monthlyRent: ClearRentApp.state.monthlyRent,
        redactedText: scrubbed.redactedText,
        redactionCounts: scrubbed.counts,
        peerStatus: { ...ClearRentApp.state.peerStatus },
        hasSignedDossier: Boolean(ClearRentApp.state.dossier),
        dossierSha256: ClearRentApp.state.dossier?.integrity.sha256 || null,
        peers: Object.values(PEERS).map((p) => ({ name: p.name, origin: p.origin, networkUrl: p.networkUrl })),
      };
    },
    scrubSample(text) { return scrubPii(text, [ClearRentApp.state.tenantName]); },
    async runPeerCheck() { return ClearRentApp.runFullCheck({ skipModal: true }); },
    async verifyDossier() { return ClearRentApp.verifyCurrent(); },
  };

  static bindUI() {
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        const t = btn.getAttribute("data-tab");
        document.querySelectorAll(".nav-item").forEach((b) => {
          const active = b === btn;
          b.classList.toggle("font-semibold", active);
          b.classList.toggle("font-medium", !active);
          b.classList.toggle("text-primary", active);
          b.classList.toggle("border-primary", active);
          b.classList.toggle("text-on-surface-variant", !active);
          b.classList.toggle("border-transparent", !active);
        });
        document.querySelectorAll(".pane").forEach((p) => p.classList.toggle("active", p.id === "pane-" + t));
      });
    });

    // Calm sub-tabs inside Results (Issues Found / Fix & Email / Neighborhood & Proof)
    document.querySelectorAll(".res-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        const rt = btn.getAttribute("data-res-tab");
        document.querySelectorAll(".res-tab").forEach((b) => {
          const active = b === btn;
          b.classList.toggle("font-semibold", active);
          b.classList.toggle("font-medium", !active);
          b.classList.toggle("text-primary", active);
          b.classList.toggle("border-primary", active);
          b.classList.toggle("text-on-surface-variant", !active);
          b.classList.toggle("border-transparent", !active);
        });
        document.querySelectorAll(".res-pane").forEach((p) => p.classList.toggle("active", p.id === "res-pane-" + rt));
      });
    });

    const sync = () => {
      ClearRentApp.state.jurisdiction = document.getElementById("in-jur").value;
      ClearRentApp.state.area = document.getElementById("in-area").value;
      ClearRentApp.state.monthlyRent = Number(document.getElementById("in-rent").value || 0);
      ClearRentApp.state.tenantName = document.getElementById("in-name").value;
      ClearRentApp.state.rawLease = document.getElementById("in-lease").value;
      ClearRentApp.renderRedactionPreview();
      ClearRentApp.renderChatContext();
    };
    ["in-jur", "in-area", "in-rent", "in-name", "in-lease"].forEach((id) => {
      document.getElementById(id).addEventListener("input", sync);
    });
    document.getElementById("in-jur").addEventListener("change", (e) => {
      ClearRentApp.state.jurisdiction = e.target.value;
      ClearRentApp.populateCityDropdown(e.target.value);
      ClearRentApp.renderChatContext();
    });
    document.getElementById("in-city-select")?.addEventListener("change", (e) => {
      const customInput = document.getElementById("in-area");
      if (e.target.value === "__other__") {
        if (customInput) {
          customInput.value = "";
          customInput.classList.remove("hidden");
          customInput.focus();
        }
        ClearRentApp.state.area = "";
      } else {
        if (customInput) {
          customInput.value = e.target.value;
          customInput.classList.add("hidden");
        }
        ClearRentApp.state.area = e.target.value;
      }
      ClearRentApp.renderChatContext();
    });
    ClearRentApp.populateCityDropdown(ClearRentApp.state.jurisdiction);

    document.getElementById("btn-sample-ca").addEventListener("click", () => ClearRentApp.loadSample("US-CA", "btn-sample-ca"));
    document.getElementById("btn-sample-ny").addEventListener("click", () => ClearRentApp.loadSample("US-NY", "btn-sample-ny"));
    document.getElementById("btn-sample-uk").addEventListener("click", () => ClearRentApp.loadSample("GB-ENG", "btn-sample-uk"));
    document.getElementById("btn-ping").addEventListener("click", () => ClearRentApp.pingPeers());
    document.getElementById("btn-run").addEventListener("click", () => ClearRentApp.runFullCheck());
    document.getElementById("btn-verify").addEventListener("click", () => ClearRentApp.verifyCurrent());
    document.getElementById("btn-tamper").addEventListener("click", () => ClearRentApp.tamperCurrent());
    document.getElementById("btn-export").addEventListener("click", () => ClearRentApp.exportCurrent());
    document.getElementById("btn-verify-inline").addEventListener("click", () => ClearRentApp.verifyCurrent());
    document.getElementById("btn-tamper-inline").addEventListener("click", () => ClearRentApp.tamperCurrent());
    document.getElementById("btn-export-inline").addEventListener("click", () => ClearRentApp.exportCurrent());
    document.getElementById("btn-open-merkle")?.addEventListener("click", () => {
      document.querySelector('.nav-item[data-tab="proof"]')?.click();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
    document.getElementById("btn-merkle-download")?.addEventListener("click", () => ClearRentApp.exportMerkleProof());
    document.getElementById("btn-merkle-copy")?.addEventListener("click", () => ClearRentApp.copyMerkleToVerifier(false));
    document.getElementById("btn-merkle-tamper")?.addEventListener("click", () => ClearRentApp.copyMerkleToVerifier(true));
    document.getElementById("btn-merkle-verify")?.addEventListener("click", () => ClearRentApp.verifyMerkleInput());
    const setEmailMode = (mode) => {
      ClearRentApp.state.emailMode = mode;
      const l = document.getElementById("btn-email-landlord");
      const a = document.getElementById("btn-email-legalaid");
      if (l && a) {
        l.className = mode === "landlord"
          ? "text-[11px] font-semibold px-2.5 py-1 rounded bg-primary-container text-on-primary"
          : "text-[11px] font-semibold px-2.5 py-1 rounded text-on-surface-variant hover:text-primary";
        a.className = mode === "legalaid"
          ? "text-[11px] font-semibold px-2.5 py-1 rounded bg-primary-container text-on-primary"
          : "text-[11px] font-semibold px-2.5 py-1 rounded text-on-surface-variant hover:text-primary";
      }
      ClearRentApp.renderActionKit();
    };
    document.getElementById("btn-email-landlord")?.addEventListener("click", () => setEmailMode("landlord"));
    document.getElementById("btn-email-legalaid")?.addEventListener("click", () => setEmailMode("legalaid"));
    document.getElementById("btn-copy-email")?.addEventListener("click", async () => {
      const ta = document.getElementById("email-draft");
      const fb = document.getElementById("copy-feedback");
      if (!ta) return;
      try {
        await navigator.clipboard.writeText(ta.value);
        if (fb) { fb.textContent = "Copied!"; setTimeout(() => { fb.textContent = ""; }, 2000); }
      } catch {
        ta.select();
        if (fb) fb.textContent = "Selected — press Ctrl+C";
      }
    });
    document.getElementById("btn-dl-email")?.addEventListener("click", () => {
      const ta = document.getElementById("email-draft");
      if (!ta) return;
      const blob = new Blob([ta.value], { type: "text/plain;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `clearrent-${ClearRentApp.state.emailMode}-letter-${ClearRentApp.state.jurisdiction}.txt`;
      a.click();
      URL.revokeObjectURL(a.href);
    });
    document.getElementById("btn-print-report")?.addEventListener("click", () => window.print());

    const fileInput = document.getElementById("in-file");
    if (fileInput) {
      fileInput.addEventListener("change", async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const badge = document.getElementById("scrub-badge");
        try {
          let text = "";
          if (f.type === "application/pdf" || /\.pdf$/i.test(f.name)) {
            if (badge) badge.textContent = "Reading PDF locally…";
            const pdfjs = await import("https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs");
            pdfjs.GlobalWorkerOptions.workerSrc = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs";
            const buf = await f.arrayBuffer();
            const pdf = await pdfjs.getDocument({ data: buf }).promise;
            const pages = [];
            for (let i = 1; i <= pdf.numPages; i++) {
              const page = await pdf.getPage(i);
              const content = await page.getTextContent();
              pages.push(content.items.map((it) => it.str).join(" "));
            }
            text = pages.join("\n\n");
            ClearRentApp.log("Local PDF extracted", "Local Only", `${f.name} · ${pdf.numPages} page(s) · ${text.length.toLocaleString()} chars — never uploaded`, "ok");
          } else {
            text = await f.text();
            ClearRentApp.log("Local file loaded", "Local Only", `${f.name} (${f.size} bytes) — never uploaded`, "ok");
          }
          ClearRentApp.state.rawLease = text;
          document.getElementById("in-lease").value = ClearRentApp.state.rawLease;
          ClearRentApp.renderRedactionPreview();
          ClearRentApp.renderChatContext();
        } catch (err) {
          if (badge) badge.textContent = "Could not read file";
          ClearRentApp.log("File Read Error", "Error", `${f.name}: ${err.message}`, "blocked");
        }
      });
    }

    // AI Chat workspace controls
    document.getElementById("btn-chat-mode-local")?.addEventListener("click", () => ClearRentApp.setChatMode("local"));
    document.getElementById("btn-chat-mode-agent")?.addEventListener("click", () => ClearRentApp.setChatMode("agent"));
    document.getElementById("btn-back-to-instant")?.addEventListener("click", () => ClearRentApp.setChatMode("local"));
    document.getElementById("local-chat-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const input = document.getElementById("local-chat-input");
      if (!input) return;
      const val = input.value;
      input.value = "";
      await ClearRentApp.askLocalChat(val);
    });
    document.getElementById("btn-chat-clear")?.addEventListener("click", () => {
      const msgs = document.getElementById("local-chat-msgs");
      if (!msgs) return;
      msgs.innerHTML = "";
      ClearRentApp.appendLocalChatBubble(
        "assistant",
        `<div class="font-semibold text-primary text-xs">Chat cleared</div><div class="text-on-surface text-[13.5px]">Ask about any of our 12 jurisdictions, your checked lease, savings, hazards, or SD-Lease/v1 proofs.</div>`
      );
    });
    document.querySelectorAll(".chat-chip").forEach((chip) => {
      chip.addEventListener("click", async () => {
        const q = chip.getAttribute("data-q") || chip.textContent.trim();
        if (ClearRentApp.state.chatMode === "agent") {
          const nsInput = document.querySelector("#agent-app #ns-input");
          if (nsInput) {
            nsInput.value = q;
            nsInput.focus();
            return;
          }
        }
        await ClearRentApp.askLocalChat(q);
      });
    });

    ClearRentApp.renderRedactionPreview();
    ClearRentApp.renderChatContext();
    ClearRentApp.ensureRulesLoaded();
  }
}

if (typeof document !== "undefined") {
  ClearRentApp.bindUI();
}
