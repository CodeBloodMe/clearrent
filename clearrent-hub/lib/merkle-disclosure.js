// merkle-disclosure.js — Salted Merkle-Tree Selective Disclosure (SD-Lease/v1)
//
// Combines two proven cryptographic standards in zero-dependency Web Crypto (Browser + Node 22+):
//   1. IETF RFC 9901 (SD-JWT) pattern: per-clause 128-bit CSPRNG random salt prevents
//      brute-force / dictionary guessing of redacted PII (e.g., SSNs, names, bank numbers).
//   2. RFC 6962-style domain separation: 0x00 prefix for leaf hashes, 0x01 prefix for internal
//      Merkle nodes prevents second-preimage / leaf-as-node forgery attacks.
//
// Lets a renter prove to a lawyer, housing regulator, or peer agent that specific clauses
// appeared verbatim in their original lease — WITHOUT revealing any redacted/hidden lines.

const enc = new TextEncoder();

function toHex(buf) {
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function fromHex(hex) {
  if (typeof hex !== "string" || hex.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(hex)) {
    throw new Error("Invalid hex string.");
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

async function sha256Bytes(bytes) {
  return new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", bytes));
}

function concatBytes(...arrays) {
  const total = arrays.reduce((n, a) => n + a.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) { out.set(a, offset); offset += a.length; }
  return out;
}

// RFC 6962-style domain-separated leaf hash with RFC 9901-style 128-bit salt.
export async function hashLeaf(index, saltHex, text) {
  const payload = enc.encode(`SD-LEASE-V1|${index}|${saltHex}|${text}`);
  return toHex(await sha256Bytes(concatBytes(new Uint8Array([0x00]), payload)));
}

// RFC 6962-style domain-separated internal node hash.
export async function hashNode(leftHex, rightHex) {
  return toHex(await sha256Bytes(concatBytes(new Uint8Array([0x01]), fromHex(leftHex), fromHex(rightHex))));
}

export function randomSaltHex(byteLen = 16) {
  const bytes = new Uint8Array(byteLen);
  globalThis.crypto.getRandomValues(bytes);
  return toHex(bytes);
}

// Splits a lease into non-empty line-level clauses while preserving exact wording.
export function splitClauses(rawText) {
  return String(rawText || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

// Builds a salted binary SHA-256 Merkle tree over all lease clauses and signs the root with ECDSA P-256.
// Keep `commitment.privateSalts` strictly local — NEVER share it except for disclosed clauses!
export async function createLeaseCommitment(rawText, deterministicSalts = null) {
  const clauses = splitClauses(rawText);
  if (clauses.length === 0) throw new Error("Cannot create Merkle commitment for empty document.");

  const leaves = [];
  const salts = [];
  for (let i = 0; i < clauses.length; i++) {
    const salt = (deterministicSalts && deterministicSalts[i]) || randomSaltHex(16);
    salts.push(salt);
    leaves.push(await hashLeaf(i, salt, clauses[i]));
  }

  // Build full tree levels bottom-up; duplicate odd last node at each level
  const levels = [leaves];
  while (levels[levels.length - 1].length > 1) {
    const prev = levels[levels.length - 1];
    const next = [];
    for (let i = 0; i < prev.length; i += 2) {
      const left = prev[i];
      const right = i + 1 < prev.length ? prev[i + 1] : prev[i];
      next.push(await hashNode(left, right));
    }
    levels.push(next);
  }

  const merkleRoot = levels[levels.length - 1][0];
  const createdAt = new Date().toISOString();

  const header = {
    schema: "sd-lease-merkle/v1",
    hashAlg: "SHA-256",
    domainSeparation: "RFC6962-0x00/0x01",
    saltBits: 128,
    leafCount: clauses.length,
    merkleRoot,
    createdAt,
  };

  const subtle = globalThis.crypto.subtle;
  const kp = await subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const sigBuf = await subtle.sign({ name: "ECDSA", hash: "SHA-256" }, kp.privateKey, enc.encode(JSON.stringify(header)));
  const publicKeyJwk = await subtle.exportKey("jwk", kp.publicKey);

  return {
    header,
    signatureHex: toHex(sigBuf),
    publicKeyJwk,
    // Browser-local private state (never leaves unless explicitly disclosed per index):
    privateState: { clauses, salts, levels },
  };
}

// Computes the minimal Merkle inclusion audit path for a single leaf index.
export function buildAuditPath(levels, leafIndex) {
  const path = [];
  let idx = leafIndex;
  for (let lvl = 0; lvl < levels.length - 1; lvl++) {
    const row = levels[lvl];
    const isRight = idx % 2 === 1;
    const siblingIdx = isRight ? idx - 1 : (idx + 1 < row.length ? idx + 1 : idx);
    path.push({ position: isRight ? "left" : "right", hash: row[siblingIdx] });
    idx = Math.floor(idx / 2);
  }
  return path;
}

// Generates a shareable Selective-Disclosure Proof containing ONLY the chosen clause indices.
// All hidden clauses remain completely omitted (protected by 128-bit salts).
export function createSelectiveDisclosureProof(commitment, discloseIndices) {
  const { clauses, salts, levels } = commitment.privateState;
  const validIndices = [...new Set(discloseIndices)].filter((i) => Number.isInteger(i) && i >= 0 && i < clauses.length).sort((a, b) => a - b);

  const disclosures = validIndices.map((index) => ({
    index,
    text: clauses[index],
    saltHex: salts[index],
    auditPath: buildAuditPath(levels, index),
  }));

  return {
    header: commitment.header,
    signatureHex: commitment.signatureHex,
    publicKeyJwk: commitment.publicKeyJwk,
    disclosedCount: disclosures.length,
    hiddenCount: clauses.length - disclosures.length,
    disclosures,
  };
}

// Independent offline verifier — needs ZERO access to the original lease or hidden lines!
export async function verifySelectiveDisclosureProof(proof) {
  if (!proof || !proof.header || !proof.signatureHex || !proof.publicKeyJwk || !Array.isArray(proof.disclosures)) {
    return { valid: false, reason: "Malformed proof packet." };
  }

  try {
    const subtle = globalThis.crypto.subtle;
    const pubKey = await subtle.importKey("jwk", proof.publicKeyJwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    const sigValid = await subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      pubKey,
      fromHex(proof.signatureHex),
      enc.encode(JSON.stringify(proof.header))
    );
    if (!sigValid) {
      return { valid: false, signatureValid: false, reason: "ECDSA P-256 signature on Merkle root is invalid." };
    }

    const expectedRoot = proof.header.merkleRoot;
    const leafResults = [];
    for (const d of proof.disclosures) {
      let current = await hashLeaf(d.index, d.saltHex, d.text);
      for (const step of d.auditPath) {
        if (step.position === "left") current = await hashNode(step.hash, current);
        else if (step.position === "right") current = await hashNode(current, step.hash);
        else return { valid: false, reason: `Invalid auditPath position at leaf ${d.index}.` };
      }
      const match = current === expectedRoot;
      leafResults.push({ index: d.index, computedRoot: current, valid: match });
      if (!match) {
        return {
          valid: false,
          signatureValid: true,
          failedLeafIndex: d.index,
          leafResults,
          reason: `Clause #${d.index + 1} does not match the signed Merkle root (text, salt, or proof path was tampered).`,
        };
      }
    }

    return {
      valid: true,
      signatureValid: true,
      merkleRoot: expectedRoot,
      disclosedCount: proof.disclosures.length,
      hiddenCount: proof.header.leafCount - proof.disclosures.length,
      leafResults,
    };
  } catch (err) {
    return { valid: false, reason: "Verification error: " + err.message };
  }
}

// Helper: auto-selects non-PII legal clauses (hiding lines containing PII tags after scrubbing).
export function suggestSafeDisclosures(clauses, scrubFn, customTerms = []) {
  const safe = [];
  for (let i = 0; i < clauses.length; i++) {
    const res = scrubFn(clauses[i], customTerms);
    if (res.totalRedactions === 0 && clauses[i].length >= 15) {
      safe.push(i);
    }
  }
  return safe;
}
