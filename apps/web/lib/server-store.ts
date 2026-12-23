import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

export type StoreRole = 'user' | 'admin';
export type AccountStatus = 'active' | 'suspended' | 'blocked';

export interface StoredUser {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  passwordHash: string;
  emailVerified: boolean;
  role: StoreRole;
  extraRoles: Array<{ role: string; status: string }>;
  status: AccountStatus;
  suspendedReason: string | null;
  blockedAt: string | null;
  lastActiveAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StoredPasswordReset {
  id: string;
  userId: string;
  email: string;
  codeHash: string;
  attempts: number;
  maxAttempts: number;
  expiresAtMs: number;
  createdAtMs: number;
}

export interface StoredContentItem {
  id: string;
  type: 'providers' | 'adoption_listings' | 'products' | 'animal_reports';
  title: string;
  subtitle: string;
  status: string;
  ownerName: string;
  price?: number;
  location?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StoredModerationReport {
  id: string;
  reporter_id: string;
  target_type: 'adoption_listing' | 'provider' | 'lost_found_post' | 'comment';
  target_id: string;
  reason: string;
  details: string | null;
  evidence_urls: string[];
  status: 'open' | 'in_review' | 'resolved' | 'dismissed';
  moderator_id: string | null;
  moderator_notes: string | null;
  action_taken: string;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
  reporter_name: string | null;
  reporter_phone: string | null;
  target_title: string | null;
}

export interface StoredAnnouncement {
  id: string;
  titleBn: string;
  titleEn: string;
  bodyBn: string;
  bodyEn: string;
  audience: string;
  sentCount: number;
  createdBy: string | null;
  createdByName: string | null;
  createdAt: string;
}

export interface StoredSetting {
  key: string;
  labelBn: string;
  labelEn: string;
  descriptionEn: string;
  value: boolean | string | number;
  updatedAt: string;
}

export interface StoredAuditLog {
  id: number;
  actor_id: string | null;
  actor_name: string | null;
  actor_phone: string | null;
  action: string;
  table_name: string;
  record_id: string | null;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  ip_address: string | null;
  created_at: string;
}

export interface ServerStoreData {
  nextAuditId: number;
  users: StoredUser[];
  passwordResets: StoredPasswordReset[];
  content: StoredContentItem[];
  reports: StoredModerationReport[];
  announcements: StoredAnnouncement[];
  settings: StoredSetting[];
  auditLogs: StoredAuditLog[];
}

function resolveStoreFilePath(): string {
  const custom = process.env.PRANORA_AUTH_STORE_FILE?.trim();
  if (custom) return custom;
  const cwd = process.cwd();
  const rootDir = fs.existsSync(path.join(cwd, 'apps', 'web'))
    ? cwd
    : path.resolve(cwd, '..', '..');
  return path.join(rootDir, '.pranora-data', 'store.json');
}

function createInitialStore(): ServerStoreData {
  const now = new Date();
  const iso = (minsAgo: number) => new Date(now.getTime() - minsAgo * 60_000).toISOString();

  return {
    nextAuditId: 4,
    users: [],
    passwordResets: [],
    content: [
      {
        id: 'prov-dhaka-pet',
        type: 'providers',
        title: 'Dhaka Pet Clinic & Hospital',
        subtitle: 'Dhanmondi 27 • 24/7 Vet & Surgery',
        status: 'verified',
        ownerName: 'Dr. Nadia Akter',
        location: 'Dhanmondi, Dhaka',
        createdAt: iso(4200),
        updatedAt: iso(300),
      },
      {
        id: 'prov-chittagong-care',
        type: 'providers',
        title: 'Animal Care Center Chittagong',
        subtitle: 'GEC Circle • Vaccination & Grooming',
        status: 'pending',
        ownerName: 'Dr. Tanvir Rahman',
        location: 'Chittagong',
        createdAt: iso(1440),
        updatedAt: iso(240),
      },
      {
        id: 'adp-deshi-kitten',
        type: 'adoption_listings',
        title: 'Vaccinated Deshi Kitten (3 Months)',
        subtitle: 'Cat • Mirpur DOHS',
        status: 'available',
        ownerName: 'Prani Shelter BD',
        location: 'Mirpur, Dhaka',
        createdAt: iso(960),
        updatedAt: iso(120),
      },
      {
        id: 'adp-rescue-pup',
        type: 'adoption_listings',
        title: 'Rescued Puppy Seeking Forever Home',
        subtitle: 'Dog • Banani',
        status: 'pending',
        ownerName: 'Kamal Hossain',
        location: 'Banani, Dhaka',
        createdAt: iso(480),
        updatedAt: iso(90),
      },
      {
        id: 'prod-royal-canin',
        type: 'products',
        title: 'Royal Canin Adult Cat Food (2kg)',
        subtitle: 'Pet Food • In stock (18)',
        status: 'active',
        ownerName: 'Paws & Claws BD',
        price: 2450,
        createdAt: iso(2880),
        updatedAt: iso(60),
      },
      {
        id: 'rsc-urgent-mirpur',
        type: 'animal_reports',
        title: 'Injured Street Dog near Mirpur-10',
        subtitle: 'Rescue Case • Critical Urgency',
        status: 'submitted',
        ownerName: 'Sabbir Ahmed',
        location: 'Mirpur-10, Dhaka',
        createdAt: iso(35),
        updatedAt: iso(35),
      },
    ],
    reports: [
      {
        id: 'rep-001',
        reporter_id: 'usr-reporter-1',
        target_type: 'adoption_listing',
        target_id: 'adp-771',
        reason: 'fake',
        details: 'Uses stock photos and asks for advance bKash payment before meeting.',
        evidence_urls: [],
        status: 'open',
        moderator_id: null,
        moderator_notes: null,
        action_taken: 'none',
        resolved_at: null,
        created_at: iso(45),
        updated_at: iso(45),
        reporter_name: 'Tanvir Hasan',
        reporter_phone: '+8801712345678',
        target_title: 'Pure Persian Kitten for Free Adoption',
      },
      {
        id: 'rep-002',
        reporter_id: 'usr-reporter-2',
        target_type: 'provider',
        target_id: 'prov-330',
        reason: 'inaccurate_info',
        details: 'Clinic moved from Gulshan-2 to Dhanmondi but old phone is still listed.',
        evidence_urls: [],
        status: 'in_review',
        moderator_id: null,
        moderator_notes: 'Calling clinic owner for updated address.',
        action_taken: 'none',
        resolved_at: null,
        created_at: iso(180),
        updated_at: iso(90),
        reporter_name: 'Dr. Farhana Kabir',
        reporter_phone: '+8801819283746',
        target_title: 'Central Pet Care & Vet Hospital',
      },
    ],
    announcements: [
      {
        id: 'ann-initial-1',
        titleBn: 'প্রাণোরায় স্বাগতম',
        titleEn: 'Welcome to Pranora Platform',
        bodyBn: 'সব ভেরিফায়েড ক্লিনিক এখন ২৪/৭ জরুরি সেবা দিচ্ছে।',
        bodyEn: 'Verified partner clinics now provide 24/7 emergency assistance.',
        audience: 'all',
        sentCount: 1,
        createdBy: null,
        createdByName: 'System',
        createdAt: iso(1440),
      },
    ],
    settings: [
      {
        key: 'system.maintenance_mode',
        labelBn: 'মেইনটেন্যান্স মোড',
        labelEn: 'Maintenance Mode',
        descriptionEn: 'Temporarily pause non-admin operations during system upgrades.',
        value: false,
        updatedAt: iso(1440),
      },
      {
        key: 'feature.registration_enabled',
        labelBn: 'নতুন রেজিস্ট্রেশন চালু',
        labelEn: 'Allow New Registrations',
        descriptionEn: 'Enable or disable new user sign-ups across Web & Mobile.',
        value: true,
        updatedAt: iso(1440),
      },
      {
        key: 'feature.payments_online',
        labelBn: 'অনলাইন পেমেন্ট',
        labelEn: 'Online Payments (SSLCommerz)',
        descriptionEn: 'Allow online checkout payments in bookings and shop.',
        value: true,
        updatedAt: iso(1440),
      },
      {
        key: 'feature.ai_chat',
        labelBn: 'AI ভেট সহায়ক',
        labelEn: 'AI Vet Assistant',
        descriptionEn: 'Enable AI triage and chat assistant.',
        value: true,
        updatedAt: iso(1440),
      },
      {
        key: 'feature.calls',
        labelBn: 'অডিও/ভিডিও কল',
        labelEn: 'Telehealth Audio/Video Calls',
        descriptionEn: 'Enable online vet video and audio consultation rooms.',
        value: true,
        updatedAt: iso(1440),
      },
      {
        key: 'feature.shop',
        labelBn: 'পেট শপ',
        labelEn: 'Pet Shop Marketplace',
        descriptionEn: 'Enable product browsing and shop ordering.',
        value: true,
        updatedAt: iso(1440),
      },
    ],
    auditLogs: [
      {
        id: 1,
        actor_id: null,
        actor_name: 'System',
        actor_phone: null,
        action: 'INIT',
        table_name: 'app_config',
        record_id: null,
        old_data: null,
        new_data: { maintenance_mode: false, registration_enabled: true },
        ip_address: '127.0.0.1',
        created_at: iso(1440),
      },
    ],
  };
}

let cachedStore: ServerStoreData | null = null;
let seededAdminChecked = false;

function readStoreFromDisk(): ServerStoreData {
  const filePath = resolveStoreFilePath();
  if (!fs.existsSync(filePath)) {
    const initial = createInitialStore();
    writeStoreToDisk(initial);
    return initial;
  }

  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as ServerStoreData;
    return parsed;
  } catch {
    const initial = createInitialStore();
    writeStoreToDisk(initial);
    return initial;
  }
}

function writeStoreToDisk(store: ServerStoreData): void {
  const filePath = resolveStoreFilePath();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(store, null, 2), 'utf8');
}

export async function getStore(): Promise<ServerStoreData> {
  if (!cachedStore) {
    cachedStore = readStoreFromDisk();
  }

  if (!seededAdminChecked) {
    seededAdminChecked = true;
    await ensureSeedAdminFromEnv(cachedStore);
  }

  return cachedStore;
}

export function resetCachedStoreForTests(): void {
  cachedStore = null;
  seededAdminChecked = false;
}

export function saveStore(store: ServerStoreData): void {
  cachedStore = store;
  writeStoreToDisk(store);
}

export function appendAuditLog(
  store: ServerStoreData,
  entry: {
    actorId: string | null;
    actorName?: string | null;
    actorPhone?: string | null;
    action: string;
    tableName: string;
    recordId?: string | null;
    oldData?: Record<string, unknown> | null;
    newData?: Record<string, unknown> | null;
    ipAddress?: string | null;
  }
): void {
  const log: StoredAuditLog = {
    id: store.nextAuditId++,
    actor_id: entry.actorId,
    actor_name: entry.actorName ?? null,
    actor_phone: entry.actorPhone ?? null,
    action: entry.action,
    table_name: entry.tableName,
    record_id: entry.recordId ?? null,
    old_data: entry.oldData ?? null,
    new_data: entry.newData ?? null,
    ip_address: entry.ipAddress ?? null,
    created_at: new Date().toISOString(),
  };
  store.auditLogs.unshift(log);
  if (store.auditLogs.length > 500) {
    store.auditLogs.length = 500;
  }
}

/**
 * Bootstrap the initial admin account strictly from env variables (no hardcoded passwords).
 */
export async function ensureSeedAdminFromEnv(
  store?: ServerStoreData
): Promise<{ created: boolean; email?: string; reason?: string }> {
  const targetStore = store ?? (cachedStore ?? readStoreFromDisk());
  const seedEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const seedPassword = process.env.SEED_ADMIN_PASSWORD?.trim();
  const seedName = process.env.SEED_ADMIN_NAME?.trim() || 'Pranora Admin';

  if (!seedEmail || !seedPassword) {
    return {
      created: false,
      reason: 'SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD env vars are not set',
    };
  }

  const existing = targetStore.users.find((u) => u.email === seedEmail);
  const passwordHash = await bcrypt.hash(seedPassword, 10);
  const now = new Date().toISOString();

  if (existing) {
    let changed = false;
    if (existing.role !== 'admin') {
      existing.role = 'admin';
      changed = true;
    }
    if (!existing.extraRoles.some((r) => r.role === 'admin' && r.status === 'verified')) {
      existing.extraRoles = [
        ...existing.extraRoles.filter((r) => r.role !== 'admin'),
        { role: 'admin', status: 'verified' },
      ];
      changed = true;
    }
    if (existing.status !== 'active') {
      existing.status = 'active';
      changed = true;
    }
    existing.passwordHash = passwordHash;
    existing.updatedAt = now;
    if (changed) {
      appendAuditLog(targetStore, {
        actorId: existing.id,
        actorName: existing.fullName,
        action: 'SEED_ADMIN_PROMOTE',
        tableName: 'user_roles',
        recordId: existing.id,
        newData: { email: seedEmail, role: 'admin' },
      });
    }
    saveStore(targetStore);
    return { created: false, email: seedEmail };
  }

  const adminUser: StoredUser = {
    id: crypto.randomUUID(),
    fullName: seedName,
    email: seedEmail,
    phone: null,
    passwordHash,
    emailVerified: true,
    role: 'admin',
    extraRoles: [
      { role: 'owner', status: 'verified' },
      { role: 'admin', status: 'verified' },
    ],
    status: 'active',
    suspendedReason: null,
    blockedAt: null,
    lastActiveAt: now,
    createdAt: now,
    updatedAt: now,
  };

  targetStore.users.push(adminUser);
  appendAuditLog(targetStore, {
    actorId: adminUser.id,
    actorName: adminUser.fullName,
    action: 'SEED_ADMIN_CREATE',
    tableName: 'profiles',
    recordId: adminUser.id,
    newData: { email: seedEmail, role: 'admin' },
  });
  saveStore(targetStore);
  return { created: true, email: seedEmail };
}

export function toPublicUser(user: StoredUser) {
  const roleList = new Set<string>([
    'owner',
    user.role === 'admin' ? 'admin' : 'owner',
    ...user.extraRoles.filter((r) => r.status === 'verified').map((r) => r.role),
  ]);

  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    emailVerified: user.emailVerified,
    role: user.role,
    roles: Array.from(roleList),
    extraRoles: user.extraRoles,
    status: user.status,
    suspendedReason: user.suspendedReason,
    blockedAt: user.blockedAt,
    lastActiveAt: user.lastActiveAt,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}
