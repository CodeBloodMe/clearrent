// Field names are recorded for the signed report. Request values stay out of the receipt.
export async function review({ jurisdiction, monthlyRent, area, scrubbed, collaborate = false }, peers, approve, call) {
  const receipt = [];
  async function invoke(id, action, args) {
    const peer = peers[id];
    const entry = { desk: peer.name, endpoint: peer.bridgeUrl, action, fields: Object.keys(args) };
    receipt.push(entry);
    try {
      const result = await call(peer, action, args);
      if (!result || result.ok === false) throw new Error(result?.reason || "Desk could not complete the check.");
      entry.status = result.available === false ? "Unavailable" : "Returned";
      return result;
    } catch (error) {
      entry.status = "Failed";
      throw error;
    }
  }
  const args = { jurisdiction, monthly_rent: monthlyRent, redacted_text: scrubbed.redactedText };
  if (args.redacted_text.length > 16000) throw new Error("Select a shorter excerpt. StatuteBook accepts up to 16,000 characters after redaction.");
  if (!(await approve(peers.tenantlaw, "audit_lease_clauses + get_rules", args))) {
    throw new Error("Review cancelled. No lease was sent.");
  }
  const lawResult = await invoke("tenantlaw", "audit_lease_clauses", args);
  const meta = await invoke("tenantlaw", "get_rules", { jurisdiction });
  async function optional(id, action, payload) {
    if (!(await approve(peers[id], action, payload))) {
      return { available: false, skipped: true, reason: "Not requested" };
    }
    try {
      return await invoke(id, action, payload);
    } catch {
      return { available: false, reason: "Desk unavailable. Try again later." };
    }
  }
  const skipped = () => ({ available: false, skipped: true, reason: "Not requested" });
  const hazardResult = area ? await optional("hazards", "check_hazards", { area }) : skipped();
  const walkArgs = { area };
  const location = hazardResult.location;
  if (Number.isFinite(location?.lat) && Number.isFinite(location?.lon)) {
    Object.assign(walkArgs, { lat: location.lat, lon: location.lon });
  }
  const walkResult = area ? await optional("livability", "check_livability", walkArgs) : skipped();
  let inspection = skipped(), visit = skipped();
  if (collaborate) {
    const flagged = new Set(lawResult.findings.filter(f => ["warn","fail"].includes(f.severity)).map(f => f.id));
    inspection = await optional("hazards", "plan_inspection", {
      waiver: flagged.has("rights-waiver"), entry: flagged.has("entry-without-notice"),
      deposit: flagged.has("deposit-cap") || flagged.has("non-refundable-deposit"),
      heat: hazardResult.weather?.peakHighC >= 32, air: hazardResult.air?.usAqi > 100,
      seismic: hazardResult.seismic?.riskLevel === "Elevated"
    });
    if (inspection.priority) {
      visit = await optional("livability", "plan_visit", {
        priority: inspection.priority,
        transit: walkResult.counts?.transit ?? -1, grocery: walkResult.counts?.grocery ?? -1
      });
    }
  }
  return { lawResult, meta, hazardResult, walkResult, inspection, visit, receipt };
}
