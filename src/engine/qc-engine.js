// Layer 0 deterministic verification engine: public entrypoint.
// Modularized across normalize.js, quote-extraction.js, aho-corasick.js, checks.js, and document-verifier.js.

export {
  VALID_KEYS,
  normalizeText,
  normalizeCitationText,
  normalizeOptionForEquality,
} from './normalize.js';

export {
  findExternalAssetReferences,
  findExternalAssetReference,
  findPlaceholderLeak,
  extractQuotedSpans,
} from './quote-extraction.js';

export {
  verifyCitationMatch,
} from './aho-corasick.js';

export {
  extractAssertedOptionLetters,
  extractNegatedOptionLetters,
  runDeterministicAudit,
  analyzePoolDiversity,
} from './checks.js';

export {
  DOCUMENT_VERIFIER_PRESETS,
  verifyDocumentClaims,
} from './document-verifier.js';
