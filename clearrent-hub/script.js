import {showDraft,forgetDraft} from "./lib/revision-view.js";
// ClearRent Hub — Real Open Agentic Web ActionBridgeClient orchestrator,
// browser-local sly_data PII firewall, and ECDSA P-256 signed verification dossier.
// Wired 1:1 into StitchMCP's Architectural Ledger design system.

import { review } from "./lib/review.js";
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

import { PEERS } from "./lib/peers.js";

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

import { SAMPLE_LEASES } from "./lib/samples.js";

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
    if (!Object.hasOwn(PEERS,id)) return;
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
    if (peer.id !== "mendby" && document.getElementById("in-auto-consent")?.checked) {
      ClearRentApp.log(`Consent auto-approved → ${peer.name}`, "Consent", `Bridge action: ${actionName}`, "consent");
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      const bg = document.getElementById("consent-bg");
      document.getElementById("consent-title").textContent = ({ plan_inspection: "Let GeoGuard prioritize your inspection?", plan_visit: "Let WalkScope plan the visit?" })[actionName] || `Share with ${peer.name}?`;
      document.getElementById("consent-desc").textContent = peer.origin;
      document.getElementById("wire").open = false;
      document.getElementById("wire-action").textContent = actionName;
      const labels = { address:"NYC building", jurisdiction: "Jurisdiction", monthly_rent: "Monthly rent", redacted_text: "Redacted lease",
        entry: "Entry notice", deposit: "Deposit", waiver: "Rights waiver", heat: "Heat", air: "Air quality",
        seismic: "Seismic activity", priority: "Inspection priority", transit: "Transit stops",
        grocery: "Grocery stores", area: "Area", lat: "Latitude", lon: "Longitude" };
      const view = document.getElementById("consent-view");
      view.replaceChildren();
      for (const [key, value] of Object.entries(payload)) {
        const row = document.createElement("div");
        const name = document.createElement("span");
        const field = document.createElement("strong");
        name.textContent = labels[key] || key;
        if (key === "redacted_text") row.className = "lease-excerpt";
        const unknown = ["transit", "grocery"].includes(key) && value === -1;
        field.textContent = unknown ? "Unavailable" : typeof value === "boolean" ? (value ? "Flagged" : "No flag") : String(value);
        row.append(name, field);
        view.append(row);
      }
      view.scrollTop = 0;
      document.getElementById("consent-payload").textContent = JSON.stringify(payload, null, 2);
      document.getElementById("consent-blocked").textContent =
        actionName === "open_violations" ? "Only this address goes to Mendby. Remove apartment numbers, names and any other details." :
        actionName === "plan_visit" ? "Only the priority and amenity counts are shared. Missing counts are marked as unavailable." :
        actionName === "plan_inspection" ? "Only these flags are shared. Skipped area checks also appear as “No flag”." :
        `Detected ${blockedCount} private items. Check for missed details before sharing.`;
      const yes = document.getElementById("consent-yes");
      const no = document.getElementById("consent-no");
      const done = (ok) => {
        bg.classList.remove("open");
        document.querySelectorAll("body > header, body > main, body > footer").forEach(el => el.inert = false);
        bg.removeEventListener("keydown", dismiss);
        yes.removeEventListener("click", onYes);
        no.removeEventListener("click", onNo);
        resolve(ok);
      };
      const onYes = () => { ClearRentApp.log(`Approved → ${peer.name}`, "Consent", `${peer.origin} (${actionName})`, "consent"); done(true); };
      const onNo = () => { ClearRentApp.log(`Denied → ${peer.name}`, "Blocked", `No bridge call sent to ${peer.origin}`, "blocked"); done(false); };
      const dismiss = event => { if (event.key === "Escape") onNo(); };
      bg.addEventListener("keydown", dismiss);
      document.querySelectorAll("body > header, body > main, body > footer").forEach(el => el.inert = true);
      yes.addEventListener("click", onYes);
      no.addEventListener("click", onNo);
      bg.classList.add("open");
      no.focus({preventScroll:true});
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
      if (!exposed.includes(actionName)) throw new Error("Desk does not offer " + actionName);
      const result = await client.request("execute", {
        name: actionName,
        args,
        requestId: crypto.randomUUID(),
        slyData: {},
      });
      ClearRentApp.log(`Bridge executed ← ${peer.name}`, "Result", `${actionName} completed via MessageChannel`, "ok");
      return result;
    } catch (err) {
      if(peer.id!=="mendby") ClearRentApp.setDot(peer.id, "err");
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
        if(peer.id!=="mendby") ClearRentApp.setDot(peer.id, "live");
        out[peer.id] = { ok: true, actions: catalog.map((c) => c.name), origin: peer.origin };
        ClearRentApp.log(`Bridge Ping OK ← ${peer.name}`, "Live Bridge", `Actions: ${catalog.map((c) => c.name).join(", ")}`, "bridge");
      } catch (err) {
        if(peer.id!=="mendby") ClearRentApp.setDot(peer.id, "err");
        out[peer.id] = { ok: false, error: err.message, origin: peer.origin };
        ClearRentApp.log(`Bridge Ping Failed ← ${peer.name}`, "Offline", err.message, "blocked");
      } finally {
        client.dispose();
      }
    }
    return out;
  }

  static resetReview() {
    const st = ClearRentApp.state;
    document.getElementById("changes").replaceChildren();
    document.getElementById("next-questions").replaceChildren();
    Object.assign(st, { results: null, dossier: null, merkleCommitment: null, jurisdictionMeta: null, merkleSelected: new Set() });
    document.getElementById("results-section").style.display = "none";
    document.getElementById("merkle-summary-pill").textContent = "Run a new review";
    document.getElementById("merkle-clause-list").textContent = "";
    document.getElementById("dossier-box").textContent = "No current report.";
    document.getElementById("sig-status").textContent = "";
    document.getElementById("check-status").textContent = "";
    for (const id of ["verify", "export", "tamper", "merkle-download", "merkle-copy", "merkle-tamper"]) {
      document.getElementById("btn-" + id).disabled = true;
    }
  }

  static async runFullCheck() {
    if (ClearRentApp.running) return { ok: false, reason: "A review is already running." };
    ClearRentApp.running = true;
    ClearRentApp.resetReview();
    const status = document.getElementById("check-status");
    const controls = document.querySelectorAll("#discard-base, #pane-check input, #pane-check textarea, #pane-check select, .sample-btn, #demo, .chat-sample-btn");
    controls.forEach(el => el.disabled = true);
    const area = document.getElementById("include-area").checked ? ClearRentApp.state.area.trim() : "";
    document.querySelector('[data-tab="check"]').click();
    const btn = document.getElementById("btn-run");
    const textSpan = btn?.querySelector("span:first-child");
    if (btn) btn.disabled = true;
    if (textSpan) textSpan.textContent = "Checking…";

    try {
      const scrubbed = ClearRentApp.getScrubbed();
      if (document.getElementById("include-area").checked && !area) throw new Error("Enter a city or turn off neighborhood checks.");
      if (scrubbed.redactedText.trim().length < 5) throw new Error("Paste a lease clause or try a sample.");
      if (!assertNoPiiLeak(scrubbed.redactedText, [ClearRentApp.state.tenantName]).clean) {
        throw new Error("Private details detected. Edit the lease and check the preview.");
      }
      const { lawResult, hazardResult, walkResult, inspection, visit, meta, receipt } = await review(
        { ...ClearRentApp.state, area, scrubbed, collaborate: document.getElementById("collaborate").checked }, PEERS,
        (peer, action, args) => ClearRentApp.askConsent(peer, action, args, scrubbed.totalRedactions),
        (peer, action, args) => {
          status.textContent = "Checking with " + peer.name + "…";
          return ClearRentApp.callPeerBridge(peer, action, args);
        }
      );
      ClearRentApp.state.jurisdictionMeta = meta;
      ClearRentApp.state.results = { lawResult, hazardResult, walkResult, inspection, visit, scrubbed, receipt };
      const body = {
        schema: "clearrent-dossier/v1",
        issuedAt: new Date().toISOString(),
        jurisdiction: ClearRentApp.state.jurisdiction,
        coarseArea: hazardResult.skipped && walkResult.skipped ? null : area,
        receipt, inspection, visit,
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
      showDraft(ClearRentApp);
      ClearRentApp.renderMerkleBuilder();
      ClearRentApp.renderActionKit();
      ClearRentApp.renderChatContext();
      status.textContent = "";
      document.querySelector('[data-res-tab="issues"]').click();
      const section = document.getElementById("results-section");
      section.focus({ preventScroll: true });
      requestAnimationFrame(() => section.scrollIntoView({ block: "start" }));
      return { ok: true, findings: lawResult.findings.map(({ title, severity, citation, sourceUrl }) => ({ title, severity, citation, sourceUrl })), results: body, integrity: ClearRentApp.state.dossier.integrity };
    } catch (err) {
      ClearRentApp.resetReview();
      status.textContent = err.message;
      status.scrollIntoView({ block: "center" });
      ClearRentApp.log("Check Failed", "Error", err.message, "blocked");
      return { ok: false, reason: err.message };
    } finally {
      ClearRentApp.running = false;
      controls.forEach(el => el.disabled = false);
      if(!document.getElementById("draft-banner").hidden) document.getElementById("in-jur").disabled=true;
      document.getElementById("in-auto-consent").checked = false;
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
    document.querySelector(".privacy").classList.toggle("has-text", Boolean(ClearRentApp.state.rawLease.trim()));
    if (!ClearRentApp.state.rawLease.trim()) {
      preview.replaceChildren();
      if (sz) sz.textContent = "0.0 KB";
      if (breakdown) breakdown.innerHTML = "";
      if (injWarn) injWarn.classList.add("hidden");
      badge.className = "text-xs font-medium text-on-surface-variant";
      badge.textContent = "Local only";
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

    document.getElementById("receipt-summary").textContent =
      r.scrubbed.totalRedactions + " redactions · " + r.receipt.length + " bridge requests · See what was shared";
    document.getElementById("receipt").innerHTML = r.receipt.map(item =>
      `<div><strong>${esc(item.desk)} · ${esc(item.status)}</strong><p>${esc(item.action)} (${esc(item.fields.join(", "))})</p></div>`
    ).join("");
    const plan = document.getElementById("handoff");
    plan.hidden = !r.receipt.some(item => item.action === "plan_inspection");
    const issues = r.lawResult.findings.filter(f => ["warn", "fail"].includes(f.severity));
    const stages = [
      ["1 · StatuteBook", issues.length ? issues.map(f => f.title) : ["No flagged clauses in the checks performed."]],
      ["2 · GeoGuard", r.inspection.tasks || [r.inspection.reason]],
      ["3 · WalkScope", r.visit.steps || [r.visit.reason]]
    ];
    document.getElementById("plan-steps").innerHTML = stages.map(([title, lines]) =>
      '<div><strong class="text-surface-tint">' + esc(title) + '</strong><ul class="mt-2 space-y-2">' +
      lines.map(line => '<li>' + esc(line) + '</li>').join("") + '</ul></div>').join("");
    document.getElementById("model-evidence").hidden = !r.visit.steps;
    const law = r.lawResult;
    const haz = r.hazardResult;
    const walk = r.walkResult;

    const lawEl = document.getElementById("v-law");
    lawEl.textContent = issues.length ? issues.length + (issues.length===1?" concern":" concerns") : "None detected";
    lawEl.className = "font-serif text-[32px] leading-tight " + (law.failCount > 0 ? "text-error" : law.warnCount > 0 ? "text-secondary" : "text-primary");
    document.getElementById("v-law-sub").textContent = `${law.jurisdictionLabel} · ${law.findings.length} checks`;
    document.getElementById("v-law-meta").textContent = `${law.failCount} FAIL · ${law.warnCount} WARN`;

    const aqiVal = haz.air?.usAqi;
    document.getElementById("v-haz").textContent = haz.air?.available ? `AQI ${aqiVal} · ${haz.air.band}` : haz.skipped ? "Skipped" : "Unavailable";
    document.getElementById("v-haz-sub").textContent = haz.skipped ? "No area shared with GeoGuard" : `${haz.seismic?.countPastYearM25Plus ?? "—"} quakes/yr · Peak ${haz.weather?.peakHighC ?? "—"}°C`;
    document.getElementById("v-aqi-ratio").textContent = aqiVal != null ? `${aqiVal} / 500` : "—";
    document.getElementById("v-aqi-bar").style.width = aqiVal != null ? `${Math.min(100, Math.max(4, Math.round((aqiVal / 300) * 100)))}%` : "0%";

    document.getElementById("v-walk").textContent = walk.available ? `${walk.walkScore} / 100` : walk.skipped ? "Skipped" : "Unavailable";
    document.getElementById("v-walk-sub").textContent = walk.available
      ? `${walk.band} · ${walk.counts.transit} transit, ${walk.counts.grocery} grocers`
      : walk.reason || "Try again later";

    document.getElementById("haz-label").textContent = haz.skipped ? "Personal details" : "Air & Quakes";
    document.getElementById("walk-label").textContent = walk.skipped ? "Collaboration" : "Walkability";
    if (haz.skipped) {
      document.getElementById("v-haz").textContent = r.scrubbed.totalRedactions + " hidden";
      document.getElementById("v-haz-sub").textContent = "Redacted in your browser";
    }
    if (walk.skipped) {
      const count = new Set(r.receipt.filter(item => item.status === "Returned").map(item => item.desk)).size;
      document.getElementById("v-walk").textContent = count + (count === 1 ? " desk" : " desks");
      document.getElementById("v-walk-sub").textContent = "Responded to your review";
    }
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
        <td class="px-5 py-3.5 text-right"><span class="inline-block font-mono text-[11px] font-semibold px-2 py-0.5 rounded ${walk.available ? "bg-primary-fixed text-on-primary-fixed" : "bg-secondary-container text-on-secondary-fixed"}">${walk.available ? esc(walk.band) : walk.skipped ? "Skipped" : "Unavailable"}</span></td>
      </tr>`;

    if (haz.skipped && walk.skipped) document.getElementById("env-table").innerHTML = '<tr><td colspan="4" class="p-4">Neighborhood checks skipped.</td></tr>';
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
      coarseArea: ClearRentApp.state.dossier?.body.coarseArea,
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
        ? "Difference if standard limits apply"
        : "No difference detected";
    }
    if (overcharges.total > 0) {
      obBadge.classList.remove("hidden");
      obBadge.textContent = `Amount to question: ${formatMoney(overcharges.total, overcharges.currency)}`;
      obList.classList.remove("hidden");
      obList.innerHTML = overcharges.items.map((item) => `
        <div class="flex flex-wrap items-center justify-between gap-2 bg-surface-container-low border border-outline-variant rounded-lg px-3.5 py-2.5 text-xs">
          <div>
            <strong class="text-primary">${esc(item.label)}</strong>
            <span class="text-on-surface-variant ml-1.5 font-mono">(${item.asked != null ? formatMoney(item.asked, overcharges.currency) : "—"} vs cap ${formatMoney(item.legalMax, overcharges.currency)} · ${esc(item.citation)})</span>
          </div>
          <span class="font-mono font-semibold text-surface-tint">Difference ${formatMoney(item.savings, overcharges.currency)}</span>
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
    if (ClearRentApp.running) return;
    ClearRentApp.resetReview();
    forgetDraft();
    const s = SAMPLE_LEASES[jur] || SAMPLE_LEASES["US-CA"];
    document.getElementById("in-auto-consent").checked = false;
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
    const urls = ["./rules.json", "../clearrent-tenantlaw/rules.json"];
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
        ${overcharges && overcharges.total > 0 ? `<div class="flex justify-between gap-2"><dt class="text-on-surface-variant">Amount to question</dt><dd class="font-mono font-semibold text-surface-tint">${formatMoney(overcharges.total, overcharges.currency)}</dd></div>` : ""}
      </dl>
      ${!r ? `<button id="btn-chat-run-check" class="mt-2 w-full bg-primary-container text-on-primary text-xs font-semibold py-2 rounded-md hover:bg-primary transition" type="button">Run Check My Lease Now</button>` : ""}`;
    document.getElementById("btn-chat-run-check")?.addEventListener("click", async () => {
      await ClearRentApp.runFullCheck();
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
      area: st.dossier?.body.coarseArea,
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
        coarseArea: ClearRentApp.state.dossier?.body.coarseArea || null,
        monthlyRent: ClearRentApp.state.monthlyRent,
        hasLease: Boolean(scrubbed.redactedText.trim()),
        redactionCounts: scrubbed.counts,
        peerStatus: { ...ClearRentApp.state.peerStatus },
        walkthrough: ClearRentApp.state.results?.visit?.steps || [],
        inspection: ClearRentApp.state.results?.inspection?.tasks || [],
        flaggedChecks: ClearRentApp.state.results?.lawResult.findings.filter(f => f.severity === "fail").map(f => ({ id: f.id, citation: f.citation })) || [],
        hasSignedDossier: Boolean(ClearRentApp.state.dossier),
        dossierSha256: ClearRentApp.state.dossier?.integrity.sha256 || null,
        peers: Object.values(PEERS).map((p) => ({ name: p.name, origin: p.origin, networkUrl: p.networkUrl })),
      };
    },
    scrubSample(text) { return scrubPii(text, [ClearRentApp.state.tenantName]); },
    async runPeerCheck() { return ClearRentApp.runFullCheck(); },
    async verifyDossier() { return ClearRentApp.verifyCurrent(); },
  };

  static bindUI() {
    document.querySelector('label[for="in-file"]').onkeydown = event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        document.getElementById("in-file").click();
      }
    };
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        const t = btn.getAttribute("data-tab");
        document.querySelectorAll(".nav-item").forEach((b) => {
          const active = b === btn;
          b.setAttribute("aria-pressed", String(active));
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

    document.getElementById("include-area").onchange = () => {
      ClearRentApp.resetReview();
      document.getElementById("in-auto-consent").checked = false;
      const plan = document.getElementById("collaborate").checked;
      const area = document.getElementById("include-area").checked;
      document.getElementById("options-note").textContent = plan && area ? "Walkthrough and area" : plan ? "Walkthrough included" : area ? "Area included" : "Lease only";
    };
    document.getElementById("collaborate").onchange = document.getElementById("include-area").onchange;
    document.getElementById("demo").onclick = () => {
      if (ClearRentApp.state.rawLease.trim() && !confirm("Replace your current text with the fictional California example?")) return;
      ClearRentApp.loadSample("US-CA", "btn-sample-ca");
      document.getElementById("include-area").checked = false;
      document.getElementById("collaborate").checked = true;
      document.getElementById("include-area").onchange();
      document.getElementById("in-auto-consent").checked = false;
      ClearRentApp.runFullCheck();
    };
    document.getElementById("go-fix").onclick = () => {
      document.querySelector('[data-res-tab="fix"]').click();
      document.getElementById("res-pane-fix").scrollIntoView({ block: "start" });
    };
    const sync = () => {
      ClearRentApp.resetReview();
      document.getElementById("in-auto-consent").checked = false;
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
      document.getElementById("in-auto-consent").checked = false;
      ClearRentApp.resetReview();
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
          if (ClearRentApp.running) throw new Error("Wait for the current review to finish, then reload the file.");
          ClearRentApp.resetReview();
          document.getElementById("in-auto-consent").checked = false;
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
  }
}

if (typeof document !== "undefined") {
  ClearRentApp.bindUI();
}
