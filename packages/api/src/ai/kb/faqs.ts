/**
 * Canonical Pranora FAQ knowledge — AI-P0.
 *
 * Relocated from apps/web/lib/seo.ts into the shared layer so BOTH the web SEO
 * FAQ markup and the on-device assistant (web + Expo) draw from one source.
 * apps/web/lib/seo.ts now re-imports `PRANORA_CORE_FAQS` and `FaqEntry` from here.
 */

export interface FaqEntry {
  questionBn: string;
  questionEn: string;
  answerBn: string;
  answerEn: string;
  category: 'khamari' | 'vet' | 'pet_care' | 'shop' | 'adoption';
}

export const PRANORA_CORE_FAQS: FaqEntry[] = [
  {
    category: 'khamari',
    questionBn: 'খামারি ও গবাদি পশুর জরুরি চিকিৎসা ও টিকা কীভাবে পাব?',
    questionEn: 'How do khamaris get emergency veterinary care and vaccines for cattle, goats, and poultry?',
    answerBn:
      'প্রাণোরার লাইভস্টক ও খামারি সেবা পেজ (/bn/services/livestock) থেকে গরু, মহিষ, ছাগল, ভেড়া ও হাঁস-মুরগির (রানীক্ষেত, গামবোরো, FMD, তড়কা/BQ/HS) DLS টিকা সিডিউল এবং নিকটস্থ লাইভস্টক ভেট ডাকতে পারবেন।',
    answerEn:
      'Through Pranora Livestock & Khamari Services (/en/services/livestock), dairy and poultry farmers can access DLS-aligned vaccine schedules (FMD, BQ, HS, Anthrax, Newcastle/Ranikhet, Gumboro) and request verified livestock vets for calving emergencies or herd treatment.',
  },
  {
    category: 'vet',
    questionBn: 'পোষা প্রাণী ও খামারের পশুর জন্য কি অনলাইন ভেট কল (অডিও/ভিডিও) করা যায়?',
    questionEn: 'Can I consult a verified veterinarian online via audio or video call on Pranora?',
    answerBn:
      'হ্যাঁ। অনলাইন পরামর্শ (/bn/online-consult) থেকে যাচাইকৃত ভেট নির্বাচন করে অডিও বা ভিডিও কলের মাধ্যমে প্রাথমিক পরামর্শ ও ডিজিটাল প্রেসক্রিপশন নিতে পারবেন। গুরুতর জরুরি অবস্থায় সরাসরি ২৪/৭ ইমার্জেন্সি ভেট ম্যাপ ব্যবহার করুন।',
    answerEn:
      'Yes. You can book a verified vet on Online Consultation (/en/online-consult) for live audio or video calls and receive a digital prescription. For life-threatening emergencies, use the 24/7 Emergency Vet locator immediately.',
  },
  {
    category: 'pet_care',
    questionBn: 'বাংলাদেশে বিড়াল ও কুকুরের মূল টিকা (Vaccine) কখন দিতে হয়?',
    questionEn: 'What is the recommended core vaccination schedule for cats and dogs in Bangladesh?',
    answerBn:
      'সাধারণত ৬–৮ সপ্তাহ বয়সে প্রথম কোর টিকা (বিড়ালের FVRCP ও কুকুরের DHPPi) শুরু হয়, ৩–৪ সপ্তাহ পরপর বুস্টার এবং ১২–১৬ সপ্তাহে জলাতঙ্ক (Rabies) টিকা দেওয়া হয়। প্রাণোরার টিকা ট্র্যাকারে স্বয়ংক্রিয় রিমাইন্ডার সেট করা যায়।',
    answerEn:
      'Core vaccines typically start at 6–8 weeks of age (FVRCP for cats, DHPPi for dogs) with boosters every 3–4 weeks, followed by Rabies at 12–16 weeks. Pranora Vaccination & Reminders automatically tracks due dates.',
  },
  {
    category: 'shop',
    questionBn: 'প্রাণোরা শপে পোষা প্রাণীর খাবার, লিটার ও আনুষঙ্গিক কী কী পাওয়া যায়?',
    questionEn: 'What pet food, litter, and supplies are available in Pranora Shop?',
    answerBn:
      'প্রাণোরা শপে (/bn/shop) বিড়াল ও কুকুরের ড্রাই ও ওয়েট ফুড, বেন্টোনাইট/টোফু ক্যাট লিটার, গ্রুমিং সামগ্রী, ক্যারিয়ার এবং স্বাস্থ্য সাপ্লিমেন্ট পাওয়া যায়—bKash, Nagad, Rocket, কার্ড (SSLCommerz) ও ক্যাশ অন ডেলিভারিতে অর্ডার করা যায়। ডেলিভারি চার্জ ঢাকায় ৳৬০, ঢাকার বাইরে ৳১২০।',
    answerEn:
      'Pranora Shop (/en/shop) carries cat and dog dry/wet food, bentonite/tofu cat litter, grooming supplies, carriers, and supplements with SSLCommerz (bKash, Nagad, Rocket, cards) and Cash on Delivery. Delivery is ৳60 in Dhaka and ৳120 outside.',
  },
  {
    category: 'adoption',
    questionBn: 'প্রাণোরায় দত্তক ও উদ্ধার প্রক্রিয়া কীভাবে নিরাপদ রাখা হয়?',
    questionEn: 'How does Pranora keep pet adoption and rescue reporting safe in Bangladesh?',
    answerBn:
      'প্রতিটি দত্তক আবেদন অনুমোদিত শেল্টার বা উদ্ধারকারী মানুষের হাতে যাচাই করেন—কোনো স্বয়ংক্রিয় AI সিদ্ধান্ত নেওয়া হয় না। জরুরি উদ্ধার রিপোর্ট দ্রুত নিকটস্থ উদ্ধারকারীদের কাছে পাঠানো হয়।',
    answerEn:
      'Every adoption application is reviewed manually by verified shelter staff or rescue guardians (never automated AI), followed by a two-sided handover. Urgent rescue reports alert nearby verified rescuers.',
  },
];
