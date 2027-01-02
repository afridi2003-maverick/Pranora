/**
 * What the assistant knows about Pranora's own services.
 *
 * Each entry answers "can I do X here, and where?" and links to the page that does it.
 * Keep the facts in step with the app: prices, cut-offs and payment methods come from
 * the checkout, booking and payment code, not from this file.
 *
 * Patterns run on lower-cased NFC text, and cover Bangla, English and Bangla typed in
 * Latin letters. The first match wins, so narrow topics come before broad ones.
 */

export interface AssistantLink {
  label: string;
  /** Path without the locale, such as /shop. It exists on web and mobile. */
  path: string;
}

type LinkDef = { bn: string; en: string; path: string };

interface ServiceTopic {
  id: string;
  match: RegExp;
  /** Skips the topic when the words mean something else, such as "lost weight". */
  unless?: RegExp;
  bn: string;
  en: string;
  links: LinkDef[];
  /** Also list nearby clinics under the answer. */
  showClinics?: boolean;
}

const LINK = {
  services: { bn: 'সব সেবা', en: 'All services', path: '/services' },
  clinics: { bn: 'ভেট ক্লিনিক', en: 'Vet clinics', path: '/clinics' },
  map: { bn: 'ম্যাপে দেখুন', en: 'Open the map', path: '/map' },
  consult: { bn: 'অনলাইন পরামর্শ', en: 'Online consultation', path: '/online-consult' },
  homeVisit: { bn: 'হোম ভিজিট', en: 'Home visit', path: '/services/home-visit' },
  grooming: { bn: 'গ্রুমিং', en: 'Grooming', path: '/services/grooming' },
  boarding: { bn: 'বোর্ডিং', en: 'Boarding', path: '/services/boarding' },
  sitting: { bn: 'পেট সিটিং', en: 'Pet sitting', path: '/sitting' },
  training: { bn: 'ট্রেনিং', en: 'Training', path: '/training' },
  taxi: { bn: 'পেট ট্যাক্সি', en: 'Pet taxi', path: '/pet-taxi' },
  shop: { bn: 'প্রাণোরা শপ', en: 'Pranora Shop', path: '/shop' },
  orders: { bn: 'আমার অর্ডার', en: 'My orders', path: '/shop/orders' },
  bookings: { bn: 'আমার বুকিং', en: 'My bookings', path: '/bookings' },
  adoption: { bn: 'দত্তক', en: 'Adoption', path: '/adoption' },
  adoptionPost: { bn: 'দত্তকের পোস্ট দিন', en: 'Post for adoption', path: '/adoption/create' },
  adoptionApplications: { bn: 'আমার আবেদন', en: 'My applications', path: '/adoption/applications' },
  rescue: { bn: 'উদ্ধার রিপোর্ট', en: 'Report a rescue', path: '/rescue/report' },
  lostFound: { bn: 'হারানো বিজ্ঞপ্তি', en: 'Lost pet notices', path: '/rescue/lost-found' },
  vaccination: { bn: 'টিকার তালিকা', en: 'Vaccination', path: '/vaccination' },
  reminders: { bn: 'রিমাইন্ডার', en: 'Reminders', path: '/reminders' },
  medical: { bn: 'স্বাস্থ্য রেকর্ড', en: 'Health records', path: '/medical' },
  pets: { bn: 'আমার পোষা প্রাণী', en: 'My pets', path: '/pets' },
  joinProvider: { bn: 'সেবাদাতা নিবন্ধন', en: 'Register as a provider', path: '/provider/onboarding' },
  joinShelter: { bn: 'শেল্টার নিবন্ধন', en: 'Register a shelter', path: '/shelter/onboarding' },
} satisfies Record<string, LinkDef>;

/** An animal without an owner: the rescue team is needed as well as a vet. */
export const STRAY_ANIMAL =
  /রাস্তা|উদ্ধার|রেসকিউ|পথকুকুর|বেওয়ারিশ|\bstray|\bstreet\b|roadside|\brescue|rasta|uddhar/;

const TOPICS: ServiceTopic[] = [
  {
    id: 'cancel',
    match: /বাতিল|ক্যান্?সেল|রিশিডিউল|(বুকিং|অ্যাপয়েন্টমেন্ট).{0,20}(বদল|পরিবর্তন)|\bcancel|reschedul|\bbatil\b/,
    bn: 'বুকিং বাতিল বা সময় বদলাতে "আমার বুকিং" পাতায় যান। প্রতিটি সেবাদাতা নিজে সময়সীমা ঠিক করেন, সাধারণত সেবার ২ ঘণ্টা আগে পর্যন্ত। সময়সীমা পার হয়ে গেলে সরাসরি সেবাদাতাকে ফোন করুন।\n\nশপ অর্ডারটি তৈরি শুরু করার আগে পর্যন্ত "আমার অর্ডার" পাতা থেকে বাতিল করা যায়।',
    en: 'To cancel or move a booking, open "My bookings". Each provider sets the deadline, usually 2 hours before the visit. After that, please phone the provider.\n\nYou can cancel a shop order from "My orders" until the shop starts preparing it.',
    links: [LINK.bookings, LINK.orders],
  },
  {
    id: 'refund',
    match: /রিফান্ড|টাকা.{0,12}ফেরত|ফেরত.{0,12}টাকা|refund|money\s*back|taka.{0,12}fer[ao]t/,
    bn: 'অনলাইনে টাকা দেওয়া বুকিং বা অর্ডার বাতিল হলে রিফান্ডের অনুরোধ নিজে থেকেই তৈরি হয়, তারপর প্রাণোরা টিম তা দেখে সিদ্ধান্ত নেয়। আগে বুকিং বা অর্ডারটি বাতিল করুন। কত দিন লাগবে, তা আমি বলতে পারছি না।',
    en: 'When a booking or order you paid for online is cancelled, a refund request is created automatically and the Pranora team reviews it. Cancel the booking or order first. I cannot tell you how long it will take.',
    links: [LINK.bookings, LINK.orders],
  },
  {
    id: 'order-status',
    match: /অর্ডার.{0,25}(কোথায়|কবে|স্ট্যাটাস|ট্র্যাক|দেখ|অবস্থা)|(where|track|status|when).{0,25}\border|\bmy\s+orders?\b|order.{0,20}(status|kothay|kobe)/,
    bn: 'আপনার সব অর্ডার ও সেগুলোর বর্তমান অবস্থা "আমার অর্ডার" পাতায় দেখতে পাবেন।',
    en: 'You can see all your orders and their current status under "My orders".',
    links: [LINK.orders],
  },
  {
    id: 'delivery',
    match: /ডেলিভারি.{0,25}(চার্জ|খরচ|ফি|কত|দিন|সময়|কবে)|(কত|খরচ).{0,20}ডেলিভারি|(delivery|shipping).{0,25}(charge|fee|cost|time|days?|long|koto)|(cost|long|much).{0,25}(delivery|shipping|deliver)/,
    unless: /বাচ্চা|গর্ভ|প্রসব|গাভী|pregnan|birth|kitten|pupp|calv|labou?r|bacch?a/,
    bn: 'প্রাণোরা শপের ডেলিভারি চার্জ:\n• ঢাকার ভেতরে ৳৬০, সময় ১–২ দিন\n• ঢাকার বাইরে ৳১২০, সময় ২–৪ দিন\n\nচেকআউটে এলাকা বেছে নিলে মোট খরচ দেখা যাবে।',
    en: 'Pranora Shop delivery:\n• Inside Dhaka: ৳60, 1–2 days\n• Outside Dhaka: ৳120, 2–4 days\n\nChoose your area at checkout to see the total.',
    links: [LINK.shop],
  },
  {
    id: 'payment',
    match: /পেমেন্ট|বিকাশ|নগদ|রকেট|কার্ডে|কার্ড\s*দিয়ে|ক্যাশ|মূল্য\s*পরিশোধ|payment|\bpay\b|bkash|b-kash|nagad|sslcommerz|credit\s*card|\bcash\b|\bcod\b/,
    bn: 'টাকা দেওয়ার উপায়:\n• ক্লিনিক, গ্রুমিং, বোর্ডিং ও শপ: নগদ, অথবা চালু থাকলে অনলাইনে SSLCommerz দিয়ে (বিকাশ, নগদ, রকেট, কার্ড)\n• অনলাইন ভেট পরামর্শ: আগে অনলাইনে টাকা দিতে হয়\n• পেট সিটিং ও ট্রেনিং: নগদ\n\nকারও সঙ্গে পিন, ওটিপি বা কার্ডের তথ্য শেয়ার করবেন না। এই চ্যাটেও লিখবেন না।',
    en: 'Ways to pay:\n• Clinics, grooming, boarding and shop: cash, or online through SSLCommerz where available (bKash, Nagad, Rocket, cards)\n• Online vet consultation: paid online in advance\n• Pet sitting and training: cash\n\nNever share your PIN, OTP or card details with anyone, or type them in this chat.',
    links: [LINK.bookings, LINK.shop],
  },
  {
    id: 'join-shelter',
    match: /(শেল্টার|আশ্রয়কেন্দ্র|shelter).{0,30}(যোগ|যুক্ত|নিবন্ধন|রেজিস্ট|register|join|sign\s*up|add)|(register|join|add|sign\s*up).{0,30}shelter/,
    bn: 'আপনার শেল্টার প্রাণোরায় নিবন্ধন করতে পারেন। তথ্য জমা দিলে আমাদের টিম যাচাই করে, তারপর শেল্টারটি চালু হয়।',
    en: 'You can register your shelter on Pranora. Our team checks the details you submit before the shelter goes live.',
    links: [LINK.joinShelter],
  },
  {
    id: 'join-provider',
    match: /(ভেট|ডাক্তার|চিকিৎসক|ক্লিনিক|দোকান|শপ|গ্রুমার|সেবাদাতা|ব্যবসা).{0,30}(যোগ\s*দ|যুক্ত\s*(হ|কর)|নিবন্ধন|রেজিস্ট)|\b(vet|doctor|clinic|shop|groomer|provider|business)\b.{0,30}\b(join|register|sign\s*up|jog\s*d)|\b(join|register|sign\s*up|list|become)\b.{0,30}\b(vet|doctor|clinic|shop|groomer|provider|business)\b/,
    bn: 'ভেট, ক্লিনিক, গ্রুমার, বোর্ডিং বা পেট শপ হিসেবে প্রাণোরায় যোগ দিতে পারেন। নিবন্ধন ফর্মে তথ্য ও কাগজপত্র জমা দিন। আমাদের টিম যাচাই করার পর আপনার প্রোফাইল সবাই দেখতে পাবে।',
    en: 'You can join Pranora as a vet, clinic, groomer, boarding house or pet shop. Fill in the registration form with your details and documents. Your profile becomes public once our team has verified it.',
    links: [LINK.joinProvider],
  },
  {
    id: 'lost-found',
    match: /হারিয়ে|হারানো|হারাইছে|খুঁজে\s*পাচ্ছি\s*না|কুড়িয়ে\s*পে|\blost\b|\bmissing\b|found\s+(a|an|this)\s+(dog|cat|pet|puppy|kitten|bird)|hariye|haraise/,
    unless: /ওজন|রুচি|লোম|ক্ষুধা|দাঁত|জ্ঞান|weight|appetite|\bhair|\bfur\b|interest|tooth|teeth|vision|balance|password|vaccin|dose/,
    bn: 'পোষা প্রাণী হারালে মালিক হিসেবে "হারানোর রিপোর্ট করুন" থেকে জানান। ছবি, শেষ কোথায় দেখা গেছে আর চেনার চিহ্ন লিখুন। "হারানো বিজ্ঞপ্তি" পাতায় অন্যদের খবরও দেখুন। কোনো প্রাণী কুড়িয়ে পেলে উদ্ধার রিপোর্ট দিন।',
    en: 'If you own the pet, tell people with "Report a lost pet". Add a photo, where it was last seen and any marks that identify it. Look through "Lost pet notices" too. If you found an animal, send a rescue report.',
    links: [LINK.lostFound, LINK.rescue],
  },
  {
    id: 'adoption',
    match: /দত্তক|(অ্যা|এ)ডপ্ট|(অ্যা|এ)ডপশন|\badopt|rehom|dott[ao]k/,
    bn: 'দত্তক নিতে "দত্তক" পাতায় প্রাণীদের দেখুন, পছন্দ হলে আবেদন ফর্ম পূরণ করুন। আবেদন একজন মানুষ যাচাই করেন, আমি বা কোনো AI সিদ্ধান্ত নেয় না। আবেদনের অবস্থা "আমার আবেদন" পাতায় দেখা যায়।\n\nপ্রাণীর জন্য নতুন ঘর খুঁজলে আপনি নিজেও পোস্ট দিতে পারেন।',
    en: 'To adopt, browse the animals on the "Adoption" page and fill in the application form for the one you like. A person reviews every application; neither I nor any AI decides. Follow it under "My applications".\n\nLooking for a new home for an animal? You can post it yourself.',
    links: [LINK.adoption, LINK.adoptionApplications, LINK.adoptionPost],
  },
  {
    id: 'rescue',
    match: STRAY_ANIMAL,
    bn: 'বিপদে পড়া প্রাণীর জন্য "উদ্ধার রিপোর্ট" দিন। ছবি, জায়গা আর প্রাণীটির অবস্থা লিখুন। জরুরি রিপোর্টে কাছের যাচাইকৃত উদ্ধারকারীদের জানানো হয়।',
    en: 'Send a rescue report for an animal in trouble. Add a photo, the place and its condition. Nearby verified rescuers are alerted about urgent reports.',
    links: [LINK.rescue, LINK.map],
  },
  {
    id: 'home-visit',
    match: /হোম\s*ভিজিট|(বাসায়|বাড়িতে|ঘরে).{0,25}(ভেট|ডাক্তার|চিকিৎসক)|(ভেট|ডাক্তার|চিকিৎসক).{0,25}(বাসায়|বাড়িতে)|home\s*visit|house\s*call|(vet|doctor).{0,25}\b(home|house|basay|barite)\b|(basay|barite).{0,25}(vet|daktar)/,
    bn: 'হ্যাঁ, ভেট আপনার বাসায় এসে প্রাণী দেখতে পারেন। "হোম ভিজিট" পাতায় এই সেবা দেওয়া সেবাদাতা, দাম ও খালি সময় দেখে বুক করুন।',
    en: 'Yes, a vet can visit your home. Open "Home visit" to see who offers it, the price and the free times, then book.',
    links: [LINK.homeVisit],
  },
  {
    id: 'online-consult',
    match: /অনলাইন.{0,25}(ভেট|ডাক্তার|চিকিৎসক|পরামর্শ|কল)|(ভিডিও|অডিও)\s*কল|video\s*(call|consult)|audio\s*call|online.{0,25}(vet|consult|doctor|daktar)|telemedicine|tele-?vet/,
    bn: 'যাচাইকৃত ভেটের সঙ্গে অডিও বা ভিডিও কলে কথা বলা যায়। "অনলাইন পরামর্শ" পাতায় ভেট ও সময় বেছে নিয়ে অনলাইনে টাকা দিন। টাকা নিশ্চিত হলে নির্ধারিত সময়ে সেখান থেকেই কলে যোগ দেবেন।\n\nজরুরি অবস্থায় অনলাইন কলের অপেক্ষা না করে সরাসরি কাছের ক্লিনিকে যান।',
    en: 'You can talk to a verified vet by audio or video call. On "Online consultation", choose a vet and a time and pay online. Once the payment is confirmed, join the call from the same page at that time.\n\nIn an emergency, do not wait for a call. Go straight to the nearest clinic.',
    links: [LINK.consult, LINK.clinics],
  },
  {
    id: 'pet-taxi',
    match: /ট্যাক্সি|\btaxi\b|pet\s*transport|পরিবহন/,
    bn: 'পেট ট্যাক্সি আপনার প্রাণীকে ক্লিনিক, গ্রুমার বা বাসায় পৌঁছে দেয়। কোথা থেকে কোথায় যাবেন আর কোন গাড়ি লাগবে তা বেছে নিলে বুক করার আগেই আনুমানিক ভাড়া দেখা যাবে। চাইলে ক্যারিয়ার ও ফিরতি যাত্রাও নেওয়া যায়।',
    en: 'Pet taxi takes your animal to a clinic, a groomer or home. Choose the pickup, drop-off and vehicle to see the estimated fare before you book. You can add a carrier or a return trip.',
    links: [LINK.taxi],
  },
  {
    id: 'grooming',
    match: /গ্রুমিং|গ্রুমার|groomer|(book|need|want|have|offer|near|find|price|cost|where).{0,25}groom|groom\w*.{0,25}(service|salon|price|cost|near|book|lagbe|ache)/,
    unless: /কত\s*দিন|কতদিন|কতবার|how\s*often|how\s*many\s*times/,
    bn: 'হ্যাঁ, গ্রুমিং বুক করা যায়। "গ্রুমিং" পাতায় কাছের গ্রুমার, তাদের দাম ও খালি সময় দেখে বুক করুন।',
    en: 'Yes, you can book grooming. Open "Grooming" to see groomers near you, their prices and free times.',
    links: [LINK.grooming],
  },
  {
    id: 'boarding',
    match: /বোর্ডিং|হোস্টেল|\bboarding\b|\bkennel|pet\s*hotel|day\s*care/,
    bn: 'আপনি বাইরে থাকলে প্রাণীকে বোর্ডিংয়ে রাখতে পারেন। "বোর্ডিং" পাতায় সেবাদাতা, দাম ও তারিখ দেখে বুক করুন। সাধারণত টিকা হালনাগাদ থাকতে হয়, তাই টিকার রেকর্ড সঙ্গে রাখুন।',
    en: 'Your pet can stay at a boarding house while you are away. Open "Boarding" to see providers, prices and dates. Vaccines usually need to be up to date, so keep the record with you.',
    links: [LINK.boarding, LINK.vaccination],
  },
  {
    id: 'sitting',
    match: /সিটার|সিটিং|ওয়াকার|ওয়াকিং|\bsitter|\b(pet|dog|cat)[\s-]*sitting\b|dog\s*walk(er|ing)/,
    bn: 'পেট সিটার বা কুকুর হাঁটানোর লোক পাওয়া যায়। "পেট সিটিং" পাতায় একজনকে বেছে নিয়ে তারিখ দিয়ে বুক করুন। টাকা নগদে দিতে হয়।',
    en: 'You can book a pet sitter or dog walker. Choose one on "Pet sitting" and pick your dates. Payment is in cash.',
    links: [LINK.sitting],
  },
  {
    id: 'training',
    match: /ট্রেনিং|ট্রেইনিং|ট্রেইনার|প্রশিক্ষ|\btraining\b|\btrainer/,
    unless: /লিটার|টয়লেট|প্রস্রাব|litter|potty|toilet/,
    bn: 'প্রাণীর ট্রেনিং বুক করা যায়। "ট্রেনিং" পাতায় ট্রেইনার, প্রোগ্রাম ও দাম দেখুন। টাকা নগদে দিতে হয়।',
    en: 'You can book training for your pet. See trainers, programmes and prices on "Training". Payment is in cash.',
    links: [LINK.training],
  },
  {
    id: 'livestock',
    match: /গরু|গাভী|বাছুর|ছাগল|মহিষ|ভেড়া|হাঁস|মুরগি|গবাদি|খামার|লাইভস্টক|\bcows?\b|cattle|\bgoats?\b|buffalo|\bsheep\b|poultry|livestock|khamar|\bgoru|chagol/,
    unless: /কুকুর|বিড়াল|মাংস|দুধ|খাওয়া|\bdogs?\b|\bcats?\b|kitten|pupp|\bmilk\b|\bmeat\b|kukur|biral/,
    bn: 'গরু, ছাগল, হাঁস-মুরগিসহ খামারের প্রাণীর চিকিৎসা ও টিকার জন্য "ভেট ক্লিনিক" পাতায় যাচাইকৃত ভেট খুঁজুন। যাওয়ার আগে ফোন করে জেনে নিন তারা আপনার প্রাণীটি দেখেন কি না। খামারে ভেট ডাকতে চাইলে "হোম ভিজিট" দেখুন।',
    en: 'For treatment and vaccines for cattle, goats, poultry and other farm animals, find a verified vet under "Vet clinics". Phone first to check that they treat your animal. To ask a vet to come to the farm, see "Home visit".',
    links: [LINK.clinics, LINK.homeVisit],
    showClinics: true,
  },
  {
    id: 'reminders',
    match: /রিমাইন্ডার|মনে\s*করিয়ে|reminder|remind\s*me/,
    bn: '"রিমাইন্ডার" পাতায় টিকা ও যত্নের তারিখ সেট করা যায়। কোন টিকা কবে দেওয়া হয়েছে তা "টিকার তালিকা" পাতায় রাখুন।',
    en: 'Set dates for vaccines and care on "Reminders". Keep the vaccines already given on "Vaccination".',
    links: [LINK.reminders, LINK.vaccination],
  },
  {
    id: 'vaccine-place',
    match: /(টিকা|ভ্যাকসিন).{0,25}(কোথায়|রেকর্ড|কার্ড|দিতে\s*চাই|দেওয়াতে)|কোথায়.{0,25}(টিকা|ভ্যাকসিন)|vaccin\w*.{0,25}(record|card|where)|where.{0,30}vaccin|tika.{0,25}(kothay|dite)/,
    bn: 'টিকা দিতে "ভেট ক্লিনিক" পাতা থেকে একটি ক্লিনিকে সময় বুক করুন। প্রাণীর টিকার রেকর্ড ও পরের তারিখ "টিকার তালিকা" পাতায় থাকে।',
    en: 'To get a vaccine, book a time with a clinic under "Vet clinics". Your pet\'s vaccine record and next dates are on "Vaccination".',
    links: [LINK.clinics, LINK.vaccination],
    showClinics: true,
  },
  {
    id: 'records',
    match: /(মেডিকেল|স্বাস্থ্য|চিকিৎসার)\s*রেকর্ড|(medical|health)\s*records?/,
    bn: 'ভেটের লেখা চিকিৎসার তথ্য "স্বাস্থ্য রেকর্ড" পাতায় থাকে। শুধু ভেট এই রেকর্ড লিখতে পারেন।',
    en: 'What your vet writes about a visit is kept under "Health records". Only vets can write these records.',
    links: [LINK.medical],
  },
  {
    id: 'pet-profile',
    match: /প্রোফাইল|(add|register)\s+(my|a)\s+(pet|dog|cat)|pet\s*profile/,
    bn: '"আমার পোষা প্রাণী" পাতায় প্রাণীর নাম, বয়স, ওজন ও অ্যালার্জি যোগ করুন। আপনি অনুমতি দিলে তবেই আমি উত্তরে এসব তথ্য ব্যবহার করি।',
    en: 'Add your pet\'s name, age, weight and allergies under "My pets". I use these details in answers only if you allow it.',
    links: [LINK.pets],
  },
  {
    id: 'shop',
    match: /পেট\s*শপ|দোকান|কিনব|কিনতে|কেনা|\bshops?\b|\bbuy\b|purchase|\bstore\b|kinbo|kinte|dokan/,
    bn: 'প্রাণোরা শপে খাবার, ক্যাট লিটার, গ্রুমিংয়ের জিনিস ও অন্যান্য সামগ্রী অর্ডার করা যায়। কাছের দোকান ম্যাপে দেখা যায়।\n\nডেলিভারি ঢাকায় ৳৬০, ঢাকার বাইরে ৳১২০।',
    en: 'Order food, cat litter, grooming items and other supplies from Pranora Shop. Shops near you are on the map.\n\nDelivery is ৳60 in Dhaka and ৳120 outside.',
    links: [LINK.shop, LINK.map],
  },
  {
    id: 'find-clinic',
    match: /(কাছে|কাছাকাছি|নিকটস্থ|আশেপাশে).{0,25}(ক্লিনিক|ভেট|ডাক্তার|হাসপাতাল)|(ক্লিনিক|হাসপাতাল).{0,25}(কোথায়|খুঁজ)|(nearest|nearby|closest|find).{0,25}(clinic|vet|hospital)|(clinic|vet|hospital).{0,25}near|kach(e|er).{0,25}(clinic|vet|daktar)/,
    bn: 'কাছের যাচাইকৃত ক্লিনিক নিচে দেওয়া হলো। সব ক্লিনিক তালিকা ও ম্যাপে দেখতে পাবেন।',
    en: 'Verified clinics near you are below. See them all in the list or on the map.',
    links: [LINK.clinics, LINK.map],
    showClinics: true,
  },
  {
    id: 'overview',
    match: /সেবা|সার্ভিস|প্রাণোরা\s*(কী|কি)(\s|$|\?)|\bservices?\b|what\s*(can|do)\s*you\s*(do|offer|have)|what\s*is\s*pranora|(pranora|account).{0,15}free|প্রাণোরা.{0,20}(ফ্রি|বিনামূল্যে)|\bki\s*ki\b.{0,20}(seba|service|koro|koren)/,
    bn: 'প্রাণোরায় যা যা করতে পারেন:\n• ভেট: ক্লিনিক বুকিং, হোম ভিজিট, অনলাইন অডিও ও ভিডিও পরামর্শ\n• যত্ন: গ্রুমিং, বোর্ডিং, পেট সিটিং, ট্রেনিং, পেট ট্যাক্সি\n• স্বাস্থ্য: টিকার রেকর্ড ও রিমাইন্ডার\n• দত্তক, উদ্ধার রিপোর্ট, হারানো বিজ্ঞপ্তি\n• প্রাণোরা শপ\n\nঅ্যাকাউন্ট খোলা ফ্রি। কোনটি নিয়ে জানতে চান?',
    en: 'What you can do on Pranora:\n• Vets: book a clinic, a home visit, or an online audio or video consultation\n• Care: grooming, boarding, pet sitting, training, pet taxi\n• Health: vaccine records and reminders\n• Adoption, rescue reports, lost & found\n• Pranora Shop\n\nAn account is free. Which one would you like to know about?',
    links: [LINK.services, LINK.clinics, LINK.shop, LINK.adoption],
  },
];

const GREETING =
  /^(হাই|হ্যালো|হেলো|হ্যাল্লো|সালাম|আসসালামু\s*আলাইকুম|আস-?সালামু\s*আলাইকুম|নমস্কার|শুভ\s*(সকাল|সন্ধ্যা)|hi+|hello+|hey+|salam|assalamu\s*alaikum|good\s*(morning|evening|afternoon))[\s!.,।?]*$/;
const THANKS = /^(অনেক\s*)?(ধন্যবাদ|থ্যাংকস|থ্যাঙ্কস|thanks?(\s*you)?(\s*(so|very)\s*much)?|dhonn?obad)[\s!.,।]*$/;

export interface ServiceAnswer {
  id: string;
  content: string;
  links: AssistantLink[];
  showClinics: boolean;
}

function localize(links: LinkDef[], locale: 'bn' | 'en'): AssistantLink[] {
  return links.map((l) => ({ label: l[locale], path: l.path }));
}

/** Links offered when the assistant does not know the answer. */
export function getDefaultServiceLinks(locale: 'bn' | 'en'): AssistantLink[] {
  return localize([LINK.services, LINK.clinics, LINK.consult], locale);
}

export function getRescueLink(locale: 'bn' | 'en'): AssistantLink[] {
  return localize([LINK.rescue], locale);
}

/** Links for the service ids the AI model chose. Unknown ids are ignored. */
export function getServiceLinks(ids: string[], locale: 'bn' | 'en'): AssistantLink[] {
  const links = TOPICS.filter((t) => ids.includes(t.id)).flatMap((t) => t.links);
  return localize([...new Set(links)].slice(0, 3), locale);
}

/** Answers a question about using Pranora, or null when it is about something else. */
export function answerServiceQuestion(prompt: string, locale: 'bn' | 'en'): ServiceAnswer | null {
  const text = prompt.normalize('NFC').toLowerCase().trim();

  if (GREETING.test(text)) {
    return {
      id: 'greeting',
      content:
        locale === 'bn'
          ? 'হ্যালো! আমি প্রাণোরার AI সহকারী। ভেট বুকিং, প্রাণোরা শপ, দত্তক, উদ্ধার বা প্রাণীর যত্ন নিয়ে প্রশ্ন করতে পারেন।'
          : 'Hello! I am the Pranora AI assistant. Ask me about booking a vet, Pranora Shop, adoption, rescue or caring for your pet.',
      links: getDefaultServiceLinks(locale),
      showClinics: false,
    };
  }
  if (THANKS.test(text)) {
    return {
      id: 'thanks',
      content: locale === 'bn' ? 'স্বাগতম! আর কিছু জানতে চাইলে লিখুন।' : 'You are welcome! Ask me if you need anything else.',
      links: [],
      showClinics: false,
    };
  }

  const topic = TOPICS.find((t) => t.match.test(text) && !t.unless?.test(text));
  if (!topic) return null;
  return {
    id: topic.id,
    content: topic[locale],
    links: localize(topic.links, locale),
    showClinics: topic.showClinics ?? false,
  };
}

/** Every answer in both languages, for the safety and link tests. */
export function listServiceAnswers(): Array<{ id: string; bn: string; en: string; paths: string[] }> {
  return TOPICS.map((t) => ({ id: t.id, bn: t.bn, en: t.en, paths: t.links.map((l) => l.path) }));
}
