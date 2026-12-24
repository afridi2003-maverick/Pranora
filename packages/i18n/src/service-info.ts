/** What each service does, shown on the home page to visitors who have not signed in. Shared by web and mobile. */
export const SERVICE_INFO: Record<string, { bn: string; en: string }> = {
  'ai-vet': {
    bn: 'লক্ষণ লিখে বা বলে জানান, সঙ্গে সঙ্গে প্রাথমিক পরামর্শ পান। এটি চিকিৎসকের বিকল্প নয়।',
    en: 'Describe the symptoms and get first guidance right away. It does not replace a vet.',
  },
  'vet-clinic': {
    bn: 'কাছের ক্লিনিক ও হাসপাতাল খুঁজুন, তথ্য দেখুন এবং অ্যাপয়েন্টমেন্ট নিন।',
    en: 'Find nearby clinics and hospitals, see their details and book a visit.',
  },
  vaccination: {
    bn: 'কোন টিকা কবে দিতে হবে দেখুন এবং দেওয়া টিকার রেকর্ড রাখুন।',
    en: 'See which vaccine is due and when, and keep a record of those given.',
  },
  'online-consult': {
    bn: 'ঘরে বসে ভিডিও বা অডিও কলে পশু চিকিৎসকের সাথে কথা বলুন।',
    en: 'Talk to a vet by video or audio call from home.',
  },
  livestock: {
    bn: 'গরু, ছাগল, হাঁস ও মুরগির চিকিৎসা, টিকা ও খামার ভিজিটের ব্যবস্থা।',
    en: 'Treatment, vaccines and farm visits for cattle, goats, ducks and chickens.',
  },
  'home-visit': {
    bn: 'প্রাণীকে নিয়ে বের হতে না পারলে চিকিৎসককে বাসায় ডাকুন।',
    en: 'Ask a vet to come to you when your animal cannot travel.',
  },
  'my-pets': {
    bn: 'প্রতিটি প্রাণীর প্রোফাইল, QR পরিচয় ও মালিকানার তথ্য এক জায়গায় রাখুন।',
    en: 'Keep a profile, QR identity and ownership details for every animal.',
  },
  reminders: {
    bn: 'ওষুধ, খাবার ও টিকার সময় হলে মনে করিয়ে দেওয়া হয়।',
    en: 'Get reminded when medicine, feeding or a vaccine is due.',
  },
  'care-tips': {
    bn: 'খাদ্য, আবহাওয়া ও সাধারণ রোগ নিয়ে সহজ ভাষার পরামর্শ পড়ুন।',
    en: 'Read plain advice on food, weather and common illnesses.',
  },
  'pet-training': {
    bn: 'নির্দেশ মানা ও ভালো আচরণ শেখানোর প্রশিক্ষক ও কোর্স খুঁজুন।',
    en: 'Find trainers and courses for obedience and good behaviour.',
  },
  'pet-sitting': {
    bn: 'আপনি ব্যস্ত বা বাইরে থাকলে প্রাণীর দেখাশোনা ও হাঁটানোর জন্য লোক নিন।',
    en: 'Book someone to look after or walk your pet when you are away.',
  },
  grooming: {
    bn: 'গোসল, লোম ছাঁটা ও নখ কাটার জন্য সময় বুক করুন।',
    en: 'Book a time for a bath, a trim and nail care.',
  },
  boarding: {
    bn: 'ভ্রমণের সময় প্রাণীকে নিরাপদে রাখার জায়গা খুঁজুন।',
    en: 'Find a safe place for your animal to stay while you travel.',
  },
  'pet-taxi': {
    bn: 'ক্লিনিক, গ্রুমিং বা বাসায় প্রাণীকে নিরাপদে পৌঁছে দেওয়ার গাড়ি নিন।',
    en: 'Book safe transport to a clinic, a groomer or home.',
  },
  'rescue-report': {
    bn: 'আহত প্রাণীর ছবি ও লোকেশন পাঠান, কাছের উদ্ধারকারীরা খবর পাবেন।',
    en: 'Send a photo and location of an injured animal so nearby rescuers are told.',
  },
  adoption: {
    bn: 'দত্তকের জন্য থাকা প্রাণী দেখুন, আবেদন করুন এবং আবেদনের অবস্থা জানুন।',
    en: 'See animals that need a home, apply, and follow your application.',
  },
  'lost-found': {
    bn: 'হারানো বা পাওয়া প্রাণীর খবর দিন এবং অন্যদের পোস্ট দেখুন।',
    en: 'Post about a lost or found animal and see posts from others.',
  },
  'pet-shop': {
    bn: 'খাবার, ওষুধ ও প্রয়োজনীয় জিনিস অর্ডার করুন, পণ্য হাতে পেয়েও দাম দিতে পারবেন।',
    en: 'Order food, medicine and supplies, with cash on delivery available.',
  },
};

/** First aid anyone can read without an account. */
export const FIRST_AID: { bn: string; en: string }[] = [
  {
    bn: 'প্রাণীকে শান্ত রাখুন এবং শ্বাস চলাচলের পথ খোলা রাখুন।',
    en: 'Keep the animal calm and its airway clear.',
  },
  {
    bn: 'রক্তপাত হলে পরিষ্কার কাপড় দিয়ে মৃদু চাপ দিয়ে রাখুন।',
    en: 'For bleeding, press gently with a clean cloth.',
  },
  {
    bn: 'চিকিৎসকের নির্দেশনা ছাড়া ওষুধ দেবেন না বা বমি করানোর চেষ্টা করবেন না।',
    en: 'Do not give medicine or induce vomiting without advice from a vet.',
  },
  {
    bn: 'খিঁচুনি হলে শক্ত বা ধারালো জিনিস সরিয়ে দিন, জোর করে ধরে রাখবেন না।',
    en: 'During a seizure, move hard or sharp objects away and do not hold the animal down.',
  },
];
