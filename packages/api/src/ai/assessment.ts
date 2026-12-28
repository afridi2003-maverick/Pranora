import { findProhibitedContent } from './kb/safety.ts';

/**
 * What the AI model says about an animal, and the filter every model answer passes through.
 * The model may name possible causes. It never names a medicine to use, gives a dose or
 * decides an adoption, so those sentences are removed even if it writes them.
 */

export type AssessmentUrgency = 'healthy' | 'watch' | 'vet_soon' | 'emergency' | 'unclear';

export interface AIAssessment {
  urgency: AssessmentUrgency;
  observations: string[];
  causes: Array<{ name: string; likelihood: 'more_likely' | 'possible' | 'less_likely'; why: string }>;
  homeCare: string[];
  warningSigns: string[];
}

const DRUG =
  /(paracetamol|acetaminophen|panadol|\bnapa\b|ibuprofen|aspirin|diclofenac|ketoprofen|meloxicam|carprofen|amoxicillin|clavulan|cephalexin|cefixime|ceftriaxone|doxycycline|oxytetracycline|metronidazole|enrofloxacin|ciprofloxacin|azithromycin|penicillin|gentamicin|neomycin|ivermectin|albendazole|fenbendazole|praziquantel|levamisole|fipronil|permethrin|predniso|dexamethasone|hydrocortisone|betamethasone|clotrimazole|ketoconazole|miconazole|fluconazole|terbinafine|griseofulvin|cetirizine|loratadine|chlorphenir|diphenhydramine|omeprazole|ranitidine|ondansetron|metoclopramide|loperamide|tramadol|gabapentin|insulin|প্যারাসিটামল|প্যানাডল|নাপা|আইবুপ্রোফেন|অ্যাসপিরিন|ডাইক্লোফেনাক|মেলোক্সিকাম|অ্যামোক্সিসিলিন|এমোক্সিসিলিন|সেফিক্সিম|ডক্সিসাইক্লিন|টেট্রাসাইক্লিন|মেট্রোনিডাজল|এনরোফ্লক্সাসিন|সিপ্রোফ্লক্সাসিন|অ্যাজিথ্রোমাইসিন|পেনিসিলিন|জেন্টামাইসিন|আইভারমেকটিন|অ্যালবেন্ডাজল|এলবেন্ডাজল|প্রেডনিসোলন|ডেক্সামেথাসন|ক্লোট্রিমাজল|কিটোকোনাজল|সেটিরিজিন|লোরাটাডিন|ওমিপ্রাজল|ট্রামাডল|ইনসুলিন)/i;

const USE =
  /(\bgiv(e|ing)\b|administer|\btake\b|\bapply|\buse[ds]?\b|inject|treat|help|prescrib|recommend|effective|দিন|দিতে|দেবেন|দিবেন|দেওয়া|দেয়া|খাওয়ান|খাওয়াতে|খাওয়াবেন|লাগান|লাগাতে|লাগাবেন|প্রয়োগ|ব্যবহার|সেবন|কার্যকর|চিকিৎসা)/i;

const WARNING =
  /(\bnever\b|\bnot\b|n't\b|avoid|toxic|poison|dangerous|(^|\s)না(?![\u0980-\u09ff])|নয়|নিষেধ|বিরত|এড়িয়ে|এড়ান|কখনো|বিষ|বিপজ্জনক)/i;

/** Kinds of medicine and ending a life: fine to mention only as something for the vet. */
const VET_ONLY =
  /(antihistamine|antibiotic|antifungal|painkiller|pain relief|steroid|dewormer|sedative|ointment|অ্যান্টিহিস্টামিন|অ্যান্টিবায়োটিক|ব্যথানাশক|স্টেরয়েড|মলম|(ব্যথার|জ্বরের|কৃমির|ঘুমের|অ্যালার্জির)\s*(ওষুধ|ঔষধ|ট্যাবলেট|সিরাপ))/i;
const END_LIFE = /(euthan|put (him|her|it|them|the \S+) (to sleep|down)|be put (to sleep|down)|দয়ামৃত্যু|মেরে ফেল)/i;
const VET = /(\bvets?\b|veterinar|ভেট|ডাক্তার|চিকিৎসক)/i;

/** A number with a medicine unit is a dose, whatever the rest of the sentence says. */
const DOSE = /[\d০-৯]\s*(mg|mcg|µg|iu|মিগ্রা|মি\.?\s?গ্রা|মিলিগ্রাম|মাইক্রোগ্রাম)(?![a-z])/i;

function isUnsafe(sentence: string): boolean {
  const text = sentence.normalize('NFC');
  if (DOSE.test(text)) return true;
  if (DRUG.test(text) && USE.test(text) && !WARNING.test(text)) return true;
  if (VET_ONLY.test(text) && USE.test(text) && !WARNING.test(text) && !VET.test(text)) return true;
  if (END_LIFE.test(text) && !WARNING.test(text) && !VET.test(text)) return true;
  const found = findProhibitedContent(sentence);
  return found !== null && found.kind !== 'diagnosis';
}

/** Drops the sentences that recommend a medicine, give a dose or decide an adoption. */
export function removeUnsafeAdvice(text: string): string {
  // A dot between digits belongs to a number, not to the end of a sentence
  const sentences = text.match(/(?:[^।.!?\n]|\.(?=[\d০-৯]))+[।.!?]*[ \t]*|[।.!?]+|\n/g) ?? [];
  return sentences
    .filter((sentence) => !isUnsafe(sentence))
    .join('')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function cleanList(items: string[], max: number): string[] {
  return items.map(removeUnsafeAdvice).filter(Boolean).slice(0, max);
}

export function cleanAssessment(raw: AIAssessment): AIAssessment {
  const healthy = raw.urgency === 'healthy';
  return {
    urgency: raw.urgency,
    observations: cleanList(raw.observations, 5),
    causes: healthy
      ? []
      : raw.causes
          .map((cause) => ({
            ...cause,
            name: removeUnsafeAdvice(cause.name),
            why: removeUnsafeAdvice(cause.why),
          }))
          .filter((cause) => cause.name)
          .slice(0, 3),
    homeCare: cleanList(raw.homeCare, 5),
    warningSigns: cleanList(raw.warningSigns, 5),
  };
}

/** Hides phone numbers and email addresses before a message leaves Pranora. */
export function hideContactDetails(text: string): string {
  return text
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, '[email]')
    .replace(/(?:\+|০০|00)?[\d০-৯](?:[\s-]?[\d০-৯]){8,14}/g, '[number]');
}
