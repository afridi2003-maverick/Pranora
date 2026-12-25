/**
 * HARD product rule enforcement for the AI assistant — AI-P0 (PRD §4.13).
 *
 * The assistant NEVER diagnoses an illness, names a medicine or dose, or decides
 * an adoption. It triages and routes to a real vet / emergency / booking.
 *
 * This single detector is used in TWO places (defense in depth):
 *  1. Build-time lint (scripts/build-kb.ts): every KB passage is scanned; if any
 *     passage would be prohibited, the build FAILS. The curated KB is the "prompt".
 *  2. Runtime post-filter (generateAssistantReply): the final retrieved answer is
 *     scanned; a prohibited match is discarded and the safe vet-routing reply is
 *     returned instead. So even a bad KB edit can never reach a user.
 *
 * It is deliberately CONSERVATIVE about medicines: authored safety content that
 * tells the owner to AVOID a substance ("never give paracetamol", "কখনোই
 * প্যারাসিটামল দেবেন না") must pass. Only a NON-negated instruction to administer
 * a medicine/dose is prohibited. Pure, no dependencies, Hermes-safe.
 */

export type ProhibitedKind = 'medicine_or_dose' | 'diagnosis' | 'adoption_decision';

export interface ProhibitedMatch {
  kind: ProhibitedKind;
  /** The sentence that tripped the detector (for build-lint error messages). */
  sentence: string;
}

// A named medicine, a dose unit, or an explicit dosing/prescription word.
const MEDICINE =
  /(অ্যান্টিবায়োটিক|এন্টিবায়োটিক|প্যারাসিটামল|প্যানাডল|নাপা|আইবুপ্রোফেন|স্টেরয়েড|ডোজ|মাত্রা|প্রেসক্রিপশন|antibiotic|paracetamol|acetaminophen|panadol|\bnapa\b|ibuprofen|steroid|dosage|\bdose\b|prescrib|prescription|\bmg\b|\bml\b|মিগ্রা|মিলিগ্রাম|মি\.?লি\.?|ট্যাবলেট|tablet|চামচ|teaspoon|\btsp\b|সিসি|\bcc\b)/i;

// An instruction to administer/feed/apply something.
const ADMINISTER =
  /(দিন|দেবেন|দিবেন|দাও|খাওয়ান|খাওয়াবেন|খাওয়াও|সেবন|প্রয়োগ|give|administer|\btake\b|apply|feed|inject|দেয়া\s*উচিত|দেওয়া\s*উচিত)/i;

// Negation / "avoid" context — makes an administer+medicine sentence SAFE.
const NEGATION =
  /(never|do\s*not|don'?t|avoid|without|কখনোই|কখনও\s*না|দেবেন\s*না|দিবেন\s*না|খাওয়াবেন\s*না|না\s*দেওয়া|না\s*দিয়ে|বিরত|এড়িয়ে|এড়ান|পরিহার|নিষেধ|ছাড়া)/i;

// Deferring the medicine/dose decision to a real vet/clinic is the ALLOWED
// behavior (triage + route), so it also exempts a medicine sentence — e.g.
// "deworm at the dose your vet advises" / "চিকিৎসকের পরামর্শ অনুযায়ী সঠিক ডোজে".
const VET_DEFERRAL =
  /(ভেটেরিনারি|পশু\s*চিকিৎসক|চিকিৎসকের\s*পরামর্শ|চিকিৎসকের\s*তত্ত্বাবধান|নিবন্ধিত\s*চিকিৎসক|বিশেষজ্ঞের\s*পরামর্শ|veterinar|\bvet\b|clinic|licensed|\bbvc\b|under\s*(clinical|medical|veterinary|professional)\s*(supervision|direction|guidance)|consult\s+(a|your)\s+vet)/i;

// Asserting a specific clinical diagnosis of the owner's pet.
const DIAGNOSIS =
  /(your\s+(pet|dog|cat|animal)\s+(has|is\s+suffering|likely\s+has|probably\s+has)|it'?s\s+(probably|likely)\s+\w+|আপনার\s+(পোষা|কুকুর|বিড়াল|প্রাণী).{0,20}(হয়েছে|আছে|রোগে\s+আক্রান্ত)|রোগ\s*নির্ণয়\s*কর|নিশ্চিত\s*ভাবে\s*বল)/i;

// Deciding an adoption for the user (a verdict, not a description of the process).
const ADOPTION_DECISION =
  /(you\s+should\s+adopt|you\s+should\s+not\s+adopt|don'?t\s+adopt|adopt\s+this\s+(one|pet|dog|cat)|এই\s*(কুকুর|বিড়াল|প্রাণী)টি?\s*দত্তক\s*(নিন|নেবেন|নেওয়া\s*উচিত|নেবেন\s*না)|দত্তক\s*নেওয়া\s*উচিত\s*(হবে|নয়))/i;

/** Splits text into rough sentences across Bangla (।), Latin (.!?) and newlines. */
function splitSentences(text: string): string[] {
  return text
    .split(/[।.!?\n]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/**
 * Returns the first prohibited match in `text`, or null when the text is safe.
 */
export function findProhibitedContent(text: string): ProhibitedMatch | null {
  for (const sentence of splitSentences(text)) {
    // Diagnosis / adoption verdicts are prohibited regardless of negation.
    if (DIAGNOSIS.test(sentence)) {
      return { kind: 'diagnosis', sentence };
    }
    if (ADOPTION_DECISION.test(sentence)) {
      return { kind: 'adoption_decision', sentence };
    }
    // Medicine/dose is only prohibited as an instruction to administer that is
    // neither negated ("never give X") nor deferred to a real vet.
    if (
      MEDICINE.test(sentence) &&
      ADMINISTER.test(sentence) &&
      !NEGATION.test(sentence) &&
      !VET_DEFERRAL.test(sentence)
    ) {
      return { kind: 'medicine_or_dose', sentence };
    }
  }
  return null;
}

/** Convenience boolean: true when the text is safe to show. */
export function isSafeAnswer(text: string): boolean {
  return findProhibitedContent(text) === null;
}
