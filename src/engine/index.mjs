// Landed cost engine: the contract every eval calls.
// Rules (CLAUDE.md): plain deterministic functions, no LLM, no network.
// Every value carries provenance. Validation flags, never fixes.
// Missing required input means abstain, never a guessed default.
// Starter stubs: every function throws until its slice implements it.

export const PROVENANCE = Object.freeze({
  QUOTE: 'from quote',
  USER: 'user assumption',
  DEFAULT: 'default (illustrative)',
  COMPUTED: 'computed',
});

/** A number with where it came from. */
export function val(value, provenance) {
  return Object.freeze({ value, provenance });
}

class NotImplemented extends Error {
  constructor(fn, slice) { super(`${fn} not implemented yet (slice ${slice})`); this.name = 'NotImplemented'; }
}

/**
 * Slice 2. Check one quote against the RFQ.
 * Returns { ok: true, quote: RankableQuote } or { ok: false, needs: string[], flags: string[] }.
 * A RankableQuote can only come from here, so the ranker can never receive an incomplete quote.
 */
export function validateQuote(quote, rfq, assumptions) { throw new NotImplemented('validateQuote', 2); }

/**
 * Slice 1. Landed cost for one RankableQuote.
 * Returns { orderQty, unitLanded, totalLanded, lines: [{ name, amount, provenance }], memo: [{ name, amount, provenance }], flags: string[] }.
 * Units (spec section 11): amount and totalLanded are integer cents. unitLanded and unitSticker are dollars at 4 decimals,
 * computed with integer math from totalLanded and orderQty. memo lines (Excess MOQ carrying) are outside totalLanded.
 */
export function landedCost(rankableQuote, rfq, assumptions) { throw new NotImplemented('landedCost', 1); }

/**
 * Slices 1 and 2. Compare every quote for one RFQ line.
 * Returns { ranked: [{ id, unitLanded, unitSticker, landedRank, stickerRank }],
 *           abstained: [{ id, needs }], flags: { [quoteId]: string[] }, results: { [quoteId]: landedCost output } }.
 */
export function compare(rfq, quotes, assumptions) { throw new NotImplemented('compare', 1); }

/**
 * Slice 6. Human approval. Only this creates an ApprovedComparison.
 * decision = { reviewer, reasonCode, awardQuoteId, acknowledgedFlags: string[] }
 */
export function approve(comparison, decision) { throw new NotImplemented('approve', 6); }

/** Slice 6. Exits by contract: accepts only an ApprovedComparison, else throws. */
export function exportCsv(approvedComparison) { throw new NotImplemented('exportCsv', 6); }

/** Slice 3. Append-only ledger: append(event) and entries() only; no update, no delete. */
export function createLedger() { throw new NotImplemented('createLedger', 3); }
