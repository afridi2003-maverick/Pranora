import type { ImageSourcePropType } from 'react-native';
import {
  Bell,
  BookOpen,
  Footprints,
  GraduationCap,
  HeartHandshake,
  Leaf,
  MapPin,
  PawPrint,
  ShoppingBag,
  Siren,
  Sparkles,
  Stethoscope,
  Syringe,
  Video,
  type LucideIcon,
} from '../../lib/icons';

type GroupTone = 'health' | 'care' | 'community' | 'shopping';

export interface ServiceItem {
  id: string;
  route: string;
  icon: LucideIcon;
  titleBn: string;
  titleEn: string;
  subtitleBn: string;
  subtitleEn: string;
  featured?: boolean;
  badgeBn?: string;
  badgeEn?: string;
  badgeTone?: 'new' | 'urgent';
}

/** Swap image files in apps/mobile/assets/home/ anytime without touching JSX. */
interface ServicePhoto {
  source: ImageSourcePropType;
  altBn: string;
  altEn: string;
}

interface ServiceGroup {
  id: GroupTone;
  headingBn: string;
  headingEn: string;
  descriptionBn: string;
  descriptionEn: string;
  primaryRoute: string;
  image: ServicePhoto;
  heroIcon: LucideIcon;
  items: ServiceItem[];
}

export const SERVICE_GROUPS: ServiceGroup[] = [
  {
    id: 'health',
    headingBn: 'স্বাস্থ্য',
    headingEn: 'Health',
    descriptionBn: 'যাচাইকৃত ভেট, টিকা রেকর্ড, অনলাইন পরামর্শ ও তাৎক্ষণিক AI সহায়ক।',
    descriptionEn: 'Verified vets, vaccine records, online consults, and instant AI guidance.',
    primaryRoute: '/clinics',
    image: {
      source: require('../../assets/home/health-cow.jpg'),
      altBn: 'সবুজ মাঠে গরুর স্বাস্থ্য পরীক্ষা করছেন পশু চিকিৎসক',
      altEn: 'Veterinarian checking the health of a cow in a green pasture',
    },
    heroIcon: Stethoscope,
    items: [
      {
        id: 'ai-vet',
        route: '/assistant',
        icon: Sparkles,
        titleBn: 'AI ভেট সহায়ক',
        titleEn: 'AI Vet Assistant',
        subtitleBn: 'তাৎক্ষণিক প্রাথমিক পরামর্শ',
        subtitleEn: 'Instant primary pet care guidance',
        featured: true,
        badgeBn: 'নতুন',
        badgeEn: 'New',
        badgeTone: 'new',
      },
      {
        id: 'vet-clinic',
        route: '/clinics',
        icon: Stethoscope,
        titleBn: 'ভেট ক্লিনিক',
        titleEn: 'Vet Clinics',
        subtitleBn: 'কাছের হাসপাতাল ও অ্যাপয়েন্টমেন্ট',
        subtitleEn: 'Nearby hospitals & appointments',
      },
      {
        id: 'vaccination',
        route: '/vaccination',
        icon: Syringe,
        titleBn: 'টিকা ও চিকিৎসা',
        titleEn: 'Vaccines & Health',
        subtitleBn: 'টিকার সময়সূচি ও রেকর্ড',
        subtitleEn: 'Vaccine schedules & records',
      },
      {
        id: 'online-consult',
        route: '/online-consult',
        icon: Video,
        titleBn: 'অনলাইন পরামর্শ',
        titleEn: 'Online Consult',
        subtitleBn: 'ভিডিও ও অডিও ভেট পরামর্শ',
        subtitleEn: 'Video & audio vet consultation',
      },
      {
        id: 'livestock',
        route: '/services/livestock',
        icon: Leaf,
        titleBn: 'গবাদিপশু সেবা',
        titleEn: 'Livestock Care',
        subtitleBn: 'গরু, ছাগল, হাঁস ও মুরগির চিকিৎসা',
        subtitleEn: 'Vet care for cattle, goats, ducks and chickens',
      },
      {
        id: 'home-visit',
        route: '/services/home-visit',
        icon: MapPin,
        titleBn: 'হোম ভিজিট',
        titleEn: 'Home Visit',
        subtitleBn: 'বাসায় গিয়ে ভেট চেকআপ',
        subtitleEn: 'At-home veterinary checkup',
      },
    ],
  },
  {
    id: 'care',
    headingBn: 'যত্ন',
    headingEn: 'Care',
    descriptionBn: 'পোষা প্রাণীর প্রোফাইল, রিমাইন্ডার, ট্রেনিং এবং সিটিং ও ওয়াকিং।',
    descriptionEn: 'Pet profiles, daily reminders, training, sitting, and walking.',
    primaryRoute: '/pets',
    image: {
      source: require('../../assets/home/care-goats.jpg'),
      altBn: 'ধানখেতের আইল ধরে ছাগল ও ভেড়া নিয়ে হাঁটছেন কৃষক',
      altEn: 'Farmer leading a goat and a sheep along a path beside a rice field',
    },
    heroIcon: PawPrint,
    items: [
      {
        id: 'my-pets',
        route: '/pets',
        icon: PawPrint,
        titleBn: 'আমার পোষা প্রাণী',
        titleEn: 'My Pets',
        subtitleBn: 'প্রোফাইল, QR ও মালিকানা',
        subtitleEn: 'Profiles, QR & ownership',
      },
      {
        id: 'reminders',
        route: '/reminders',
        icon: Bell,
        titleBn: 'রিমাইন্ডার',
        titleEn: 'Reminders',
        subtitleBn: 'ওষুধ, খাবার ও টিকার অ্যালার্ট',
        subtitleEn: 'Meds, feeding & vaccine alerts',
      },
      {
        id: 'care-tips',
        route: '/tips',
        icon: BookOpen,
        titleBn: 'যত্ন ও পরামর্শ',
        titleEn: 'Care Tips',
        subtitleBn: 'খাদ্য, আবহাওয়া ও স্বাস্থ্য গাইড',
        subtitleEn: 'Nutrition, weather & health guides',
      },
      {
        id: 'pet-training',
        route: '/training',
        icon: GraduationCap,
        titleBn: 'পেট ট্রেনিং',
        titleEn: 'Pet Training',
        subtitleBn: 'ওবিডিয়েন্স ও আচরণ শিক্ষা',
        subtitleEn: 'Obedience & behavior training',
      },
      {
        id: 'pet-sitting',
        route: '/sitting',
        icon: Footprints,
        titleBn: 'সিটিং ও ওয়াকিং',
        titleEn: 'Sitting & Walking',
        subtitleBn: 'যাচাইকৃত পেট সিটার ও ওয়াকার',
        subtitleEn: 'Verified pet sitters & walkers',
      },
      {
        id: 'grooming',
        route: '/services/grooming',
        icon: Sparkles,
        titleBn: 'গ্রুমিং',
        titleEn: 'Grooming',
        subtitleBn: 'গোসল, লোম ছাঁটা ও নখ কাটা',
        subtitleEn: 'Bath, trim & hygiene care',
      },
      {
        id: 'boarding',
        route: '/services/boarding',
        icon: PawPrint,
        titleBn: 'পেট বোর্ডিং',
        titleEn: 'Pet Boarding',
        subtitleBn: 'নিরাপদ পেট হোস্টেল ও ডে-কেয়ার',
        subtitleEn: 'Trusted pet hostel & daycare',
      },
      {
        id: 'pet-taxi',
        route: '/pet-taxi',
        icon: MapPin,
        titleBn: 'পেট ট্যাক্সি',
        titleEn: 'Pet Taxi',
        subtitleBn: 'ক্লিনিক বা বাসায় নিরাপদ যাতায়াত',
        subtitleEn: 'Safe pet transport to clinics',
      },
    ],
  },
  {
    id: 'community',
    headingBn: 'কমিউনিটি',
    headingEn: 'Community',
    descriptionBn: 'আহত প্রাণীর দ্রুত উদ্ধার রিপোর্ট ও যাচাইকৃত দত্তক পোর্টাল।',
    descriptionEn: 'Rapid injured-animal rescue reporting and verified pet adoption.',
    primaryRoute: '/adoption',
    image: {
      source: require('../../assets/home/rescue-volunteers.jpg'),
      altBn: 'উদ্ধারকৃত কুকুরের চিকিৎসায় একসাথে কাজ করছেন পশু চিকিৎসক ও স্বেচ্ছাসেবকেরা',
      altEn: 'Vet and volunteers caring for a rescued dog during a check-up',
    },
    heroIcon: HeartHandshake,
    items: [
      {
        id: 'rescue-report',
        route: '/rescue/report',
        icon: Siren,
        titleBn: 'উদ্ধার রিপোর্ট',
        titleEn: 'Rescue Report',
        subtitleBn: 'আহত প্রাণীর তথ্য জানান',
        subtitleEn: 'Report an injured animal immediately',
        featured: true,
        badgeBn: 'জরুরি',
        badgeEn: 'Urgent',
        badgeTone: 'urgent',
      },
      {
        id: 'adoption',
        route: '/adoption',
        icon: HeartHandshake,
        titleBn: 'দত্তক পোর্টাল',
        titleEn: 'Adoption Portal',
        subtitleBn: 'যাচাইকৃত প্রাণীদের দত্তক নিন',
        subtitleEn: 'Adopt verified rescued pets',
      },
      {
        id: 'lost-found',
        route: '/rescue/lost-found',
        icon: MapPin,
        titleBn: 'হারানো ও পাওয়া',
        titleEn: 'Lost & Found',
        subtitleBn: 'হারানো পোষা প্রাণী খুঁজুন বা জানান',
        subtitleEn: 'Report or find lost pets nearby',
      },
    ],
  },
  {
    id: 'shopping',
    headingBn: 'শপিং',
    headingEn: 'Shopping',
    descriptionBn: 'প্রাণীর পুষ্টিকর খাবার, ওষুধ ও দৈনন্দিন প্রয়োজনীয় এক্সেসরিজ।',
    descriptionEn: 'Nutritious pet food, medicine, and daily care accessories.',
    primaryRoute: '/shop',
    image: {
      source: require('../../assets/home/animal-shop.jpg'),
      altBn: 'পশুপাখির দোকানে সাজানো খাবার, খাঁচা, খেলনা ও যত্নের সামগ্রী',
      altEn: 'Animal supply shop filled with pet food, cages, toys, and care products',
    },
    heroIcon: ShoppingBag,
    items: [
      {
        id: 'pet-shop',
        route: '/shop',
        icon: ShoppingBag,
        titleBn: 'পেট শপ',
        titleEn: 'Pet Shop',
        subtitleBn: 'খাবার, ওষুধ ও এক্সেসরিজ',
        subtitleEn: 'Food, medicine & accessories',
      },
    ],
  },
];
