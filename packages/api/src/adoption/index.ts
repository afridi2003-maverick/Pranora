import type { EditAdoptionListingInput } from '@pranora/validation';
import { storePhotos } from '../photos';
import { pickShelter } from '../shelter/ownShelter';
import { ageInMonths } from './age';
import type { TypedSupabaseClient } from '../client';
import type {
  SpeciesType,
  PetGender,
  AdoptionListingStatus,
  AdoptionApplicationStatus,
  HomeType,
} from '@pranora/types';
import type { AdoptionReviewItem } from '@pranora/validation';

export type { AdoptionReviewItem };

// ── Types ───────────────────────────────────────────────────────────────────

export interface AdoptionListingRow {
  id: string;
  pet_id: string;
  posted_by: string;
  shelter_id: string | null;
  species: SpeciesType;
  age_months: number | null;
  gender: PetGender;
  title_bn: string | null;
  title_en: string | null;
  description_bn: string | null;
  description_en: string | null;
  photos: string[];
  is_vaccinated: boolean;
  is_neutered: boolean;
  district_id: number;
  upazila_id: number | null;
  status: AdoptionListingStatus;
  created_at: string;
  updated_at: string;
}

export interface AdoptionApplicationRow {
  id: string;
  listing_id: string;
  applicant_id: string;
  home_type: HomeType;
  has_other_pets: boolean;
  experience: string | null;
  reason: string;
  status: AdoptionApplicationStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  decision_note: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdoptionApplicationWithListing {
  application: AdoptionApplicationRow;
  listing: AdoptionListingRow;
}

export interface AdoptionHandoverRow {
  id: string;
  listing_id: string;
  application_id: string;
  pet_id: string;
  from_user_id: string;
  to_user_id: string;
  giver_confirmed_at: string | null;
  adopter_confirmed_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface AdoptionFollowupRow {
  id: string;
  handover_id: string;
  due_on: string;
  sent_at: string | null;
  answered_at: string | null;
  wellbeing: 'good' | 'okay' | 'needs_help' | null;
  note: string | null;
  photos: string[];
}

export interface CreateListingPayload {
  pet_id: string;
  shelter_id?: string | null;
  species: SpeciesType;
  age_months?: number | null;
  gender?: PetGender;
  title_bn?: string | null;
  title_en?: string | null;
  description_bn?: string | null;
  description_en?: string | null;
  photos?: string[];
  is_vaccinated?: boolean;
  is_neutered?: boolean;
  district_id: number;
  upazila_id?: number | null;
  status?: AdoptionListingStatus;
}

export interface CreateApplicationPayload {
  listing_id: string;
  home_type?: HomeType;
  has_other_pets?: boolean;
  experience?: string | null;
  reason: string;
}

export interface ListerEligibilityResult {
  isEligible: boolean;
  role: 'shelter' | 'adoption_lister' | 'admin' | null;
  status: 'verified' | 'pending' | 'none';
  shelterId?: string | null;
}

export interface EligiblePetItem {
  id: string;
  name: string;
  species: SpeciesType;
  gender: PetGender;
  date_of_birth: string | null;
  age_months: number | null;
  breed_name?: string | null;
  photo_url: string | null;
  is_neutered: boolean | null;
  has_active_listing: boolean;
}

// ── Client Methods ──────────────────────────────────────────────────────────

/** Browse public adoption listings with optional filters */
export async function getPublicAdoptionListings(
  client: TypedSupabaseClient,
  filters?: {
    species?: SpeciesType;
    district_id?: number;
    gender?: PetGender;
    min_age_months?: number;
    max_age_months?: number;
    limit?: number;
    offset?: number;
  }
): Promise<AdoptionListingRow[]> {
  let query = client
    .from('adoption_listings')
    .select('*')
    .in('status', ['available', 'reserved'])
    .order('created_at', { ascending: false });

  if (filters?.species) {
    query = query.eq('species', filters.species);
  }
  if (filters?.district_id) {
    query = query.eq('district_id', filters.district_id);
  }
  if (filters?.gender) {
    query = query.eq('gender', filters.gender);
  }
  if (filters?.min_age_months !== undefined) {
    query = query.gte('age_months', filters.min_age_months);
  }
  if (filters?.max_age_months !== undefined) {
    query = query.lte('age_months', filters.max_age_months);
  }
  if (filters?.limit) {
    query = query.limit(filters.limit);
  }
  if (filters?.offset) {
    query = query.range(
      filters.offset,
      filters.offset + (filters.limit ?? 20) - 1
    );
  }

  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as unknown as AdoptionListingRow[];
}

/** Get a single adoption listing by ID */
export async function getAdoptionListingById(
  client: TypedSupabaseClient,
  listingId: string
): Promise<AdoptionListingRow | null> {
  const { data, error } = await client
    .from('adoption_listings')
    .select('*')
    .eq('id', listingId)
    .maybeSingle();

  if (error) throw error;
  return data as unknown as AdoptionListingRow | null;
}

/** Get listings posted by the user or their shelter */
export async function getMyAdoptionListings(
  client: TypedSupabaseClient,
  userId: string
): Promise<AdoptionListingRow[]> {
  const { data, error } = await client
    .from('adoption_listings')
    .select('*')
    .eq('posted_by', userId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data ?? []) as unknown as AdoptionListingRow[];
}

/**
 * Publishes a draft or takes a listing down. One with an approved applicant stays as it is, because
 * the handover still needs it. The database decides whose listing it is.
 */
export async function changeListingStatus(
  client: TypedSupabaseClient,
  listingId: string,
  status: 'available' | 'withdrawn'
): Promise<void> {
  const { data, error } = await client
    .from('adoption_listings')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', listingId)
    .in('status', status === 'available' ? ['draft'] : ['draft', 'available'])
    .select('id');

  if (error) throw error;
  if (!data?.length) throw new Error('This listing can no longer be changed');
}

/**
 * Check whether a user is an approved adoption lister or verified shelter staff (ADP-2)
 */
export async function checkAdoptionListerEligibility(
  client: TypedSupabaseClient,
  userId: string
): Promise<ListerEligibilityResult> {
  const { data: roles, error } = await client
    .from('user_roles')
    .select('role, status')
    .eq('user_id', userId);

  if (error) throw error;

  const rolesList = roles || [];
  const isAdmin = rolesList.some(
    (r) => (r.role === 'admin' || r.role === 'superadmin') && r.status === 'verified'
  );
  if (isAdmin) {
    return { isEligible: true, role: 'admin', status: 'verified' };
  }

  const shelterRole = rolesList.find((r) => r.role === 'shelter');
  if (shelterRole?.status === 'verified') {
    // Lookup associated shelter provider id
    const { data: shelters, error: sheltersError } = await client
      .from('providers')
      .select('id, verification')
      .eq('owner_user_id', userId)
      .eq('type', 'shelter')
      .order('created_at', { ascending: false });

    if (sheltersError) throw sheltersError;

    return {
      isEligible: true,
      role: 'shelter',
      status: 'verified',
      shelterId: pickShelter(shelters ?? [])?.id ?? null,
    };
  }

  const listerRole = rolesList.find((r) => r.role === 'adoption_lister');
  if (listerRole?.status === 'verified') {
    return { isEligible: true, role: 'adoption_lister', status: 'verified' };
  }

  if (shelterRole?.status === 'pending' || listerRole?.status === 'pending') {
    return {
      isEligible: false,
      role: (shelterRole ? 'shelter' : 'adoption_lister') as any,
      status: 'pending',
    };
  }

  return { isEligible: false, role: null, status: 'none' };
}

/**
 * Fetch pets owned by the user or their shelter, along with their active listing status (ADP-2)
 */
export async function getEligiblePetsForAdoption(
  client: TypedSupabaseClient,
  userId: string,
  shelterId?: string | null
): Promise<EligiblePetItem[]> {
  // Query pets owned by user or shelter
  let query = client
    .from('pets' as any)
    .select('id, name, species, gender, date_of_birth, photo_url, is_neutered, deleted_at')
    .is('deleted_at', null);

  if (shelterId) {
    query = query.or(`owner_id.eq.${userId},shelter_id.eq.${shelterId}`);
  } else {
    query = query.eq('owner_id', userId);
  }

  const { data: petsData, error: petsError } = await query;
  if (petsError) throw petsError;

  const pets = (petsData || []) as any[];
  if (pets.length === 0) return [];

  const petIds = pets.map((p) => p.id);

  // Check active listings
  const { data: activeListings, error: listingsError } = await client
    .from('adoption_listings')
    .select('pet_id')
    .in('pet_id', petIds)
    .in('status', ['draft', 'available', 'reserved']);

  if (listingsError) throw listingsError;

  const activePetIdSet = new Set((activeListings || []).map((l) => l.pet_id));

  return pets.map((p) => {
    return {
      id: p.id,
      name: p.name,
      species: p.species,
      gender: p.gender,
      date_of_birth: p.date_of_birth,
      age_months: p.date_of_birth ? ageInMonths(p.date_of_birth) : null,
      photo_url: p.photo_url,
      is_neutered: p.is_neutered,
      has_active_listing: activePetIdSet.has(p.id),
    };
  });
}

/** Create a new adoption listing */
export async function createAdoptionListing(
  client: TypedSupabaseClient,
  postedBy: string,
  payload: CreateListingPayload
): Promise<AdoptionListingRow> {
  const { data, error } = await client
    .from('adoption_listings')
    .insert({
      posted_by: postedBy,
      pet_id: payload.pet_id,
      shelter_id: payload.shelter_id ?? null,
      species: payload.species,
      age_months: payload.age_months ?? null,
      gender: payload.gender ?? 'unknown',
      title_bn: payload.title_bn ?? null,
      title_en: payload.title_en ?? null,
      description_bn: payload.description_bn ?? null,
      description_en: payload.description_en ?? null,
      photos: await storePhotos(client, payload.photos),
      is_vaccinated: payload.is_vaccinated ?? false,
      is_neutered: payload.is_neutered ?? false,
      district_id: payload.district_id,
      upazila_id: payload.upazila_id ?? null,
      status: payload.status ?? 'draft',
    })
    .select()
    .single();

  if (error) throw error;
  return data as unknown as AdoptionListingRow;
}

/** A post the poster may still change; a reserved, adopted or removed one is closed. */
export const isEditableListing = (status: AdoptionListingStatus) =>
  status === 'draft' || status === 'available' || status === 'withdrawn';

/** Changes only the caller's own post, and only while it may still be changed. */
async function changeMyListing(
  client: TypedSupabaseClient,
  userId: string,
  listingId: string,
  from: AdoptionListingStatus[],
  change: Record<string, unknown>
): Promise<void> {
  const { data, error } = await (client as any)
    .from('adoption_listings')
    .update({ ...change, updated_at: new Date().toISOString() })
    .eq('id', listingId)
    .eq('posted_by', userId)
    .in('status', from)
    .select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('This post can no longer be changed');
}

export async function editAdoptionListing(
  client: TypedSupabaseClient,
  userId: string,
  listingId: string,
  input: EditAdoptionListingInput
): Promise<void> {
  const photos = await storePhotos(client, input.photos);
  await changeMyListing(client, userId, listingId, ['draft', 'available', 'withdrawn'], {
    ...input,
    photos,
  });
}

/** Takes a post down, or publishes a draft or a withdrawn one. */
export async function setAdoptionListingPublished(
  client: TypedSupabaseClient,
  userId: string,
  listingId: string,
  published: boolean
): Promise<void> {
  await changeMyListing(
    client,
    userId,
    listingId,
    published ? ['draft', 'withdrawn'] : ['draft', 'available'],
    { status: published ? 'available' : 'withdrawn' }
  );
}

/** Submit an adoption application */
export async function submitAdoptionApplication(
  client: TypedSupabaseClient,
  applicantId: string,
  payload: CreateApplicationPayload
): Promise<AdoptionApplicationRow> {
  // Check listing availability & prevent applying to own listing
  const { data: listing } = await client
    .from('adoption_listings')
    .select('id, posted_by, status')
    .eq('id', payload.listing_id)
    .maybeSingle();

  if (listing) {
    if ((listing as any).posted_by === applicantId) {
      throw new Error('You cannot apply to your own adoption listing.');
    }
    if ((listing as any).status && !['open', 'available'].includes((listing as any).status)) {
      throw new Error('This pet is no longer available for adoption.');
    }
  }

  // Prevent duplicate active applications from the same applicant
  const { data: existingApp } = await client
    .from('adoption_applications')
    .select('id, status')
    .eq('listing_id', payload.listing_id)
    .eq('applicant_id', applicantId)
    .in('status', ['submitted', 'under_review', 'approved'])
    .maybeSingle();

  if (existingApp) {
    throw new Error('You have already submitted an active application for this pet.');
  }

  const { data, error } = await client
    .from('adoption_applications')
    .insert({
      applicant_id: applicantId,
      listing_id: payload.listing_id,
      home_type: payload.home_type ?? 'own_flat',
      has_other_pets: payload.has_other_pets ?? false,
      experience: payload.experience ?? null,
      reason: payload.reason,
      status: 'submitted',
    })
    .select()
    .single();

  if (error) throw error;
  return data as unknown as AdoptionApplicationRow;
}

/** Get applications submitted by current user */
export async function getMyApplications(
  client: TypedSupabaseClient,
  applicantId: string
): Promise<AdoptionApplicationRow[]> {
  const { data, error } = await client
    .from('adoption_applications')
    .select('*')
    .eq('applicant_id', applicantId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data ?? []) as unknown as AdoptionApplicationRow[];
}

/** Get applications submitted by current user with associated listing details (ADP-4) */
export async function getMyApplicationsWithListings(
  client: TypedSupabaseClient,
  applicantId: string
): Promise<AdoptionApplicationWithListing[]> {
  const { data: apps, error: appsError } = await client
    .from('adoption_applications')
    .select('*')
    .eq('applicant_id', applicantId)
    .order('created_at', { ascending: false });

  if (appsError) throw appsError;
  if (!apps || apps.length === 0) return [];

  const listingIds = apps.map((a: any) => a.listing_id);
  const { data: listings, error: listingsError } = await client
    .from('adoption_listings')
    .select('*')
    .in('id', listingIds);

  if (listingsError) throw listingsError;

  const listingMap = new Map((listings || []).map((l: any) => [l.id, l as unknown as AdoptionListingRow]));

  return apps.map((app: any) => ({
    application: app as unknown as AdoptionApplicationRow,
    // A listing that was adopted by someone else or removed is no longer readable.
    listing: listingMap.get(app.listing_id) ?? ({ id: app.listing_id, photos: [] } as unknown as AdoptionListingRow),
  }));
}

/** Withdraw an un-decided adoption application */
export async function withdrawAdoptionApplication(
  client: TypedSupabaseClient,
  applicationId: string,
  applicantId: string
): Promise<boolean> {
  const { data, error } = await client
    .from('adoption_applications')
    .update({ status: 'withdrawn', updated_at: new Date().toISOString() })
    .eq('id', applicationId)
    .eq('applicant_id', applicantId)
    .in('status', ['submitted', 'under_review'])
    .select('id');

  if (error) throw error;
  if (!data?.length) throw new Error('This application can no longer be withdrawn');
  return true;
}

/** Get applications received for a listing (for poster / shelter review) */
export async function getListingApplications(
  client: TypedSupabaseClient,
  listingId: string
): Promise<AdoptionApplicationRow[]> {
  const { data, error } = await client
    .from('adoption_applications')
    .select('*')
    .eq('listing_id', listingId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data ?? []) as unknown as AdoptionApplicationRow[];
}

/** Fetch handover record for a listing */
export async function getHandoverByListingId(
  client: TypedSupabaseClient,
  listingId: string
): Promise<AdoptionHandoverRow | null> {
  const { data, error } = await client
    .from('adoption_handovers')
    .select('*')
    .eq('listing_id', listingId)
    .maybeSingle();

  if (error) throw error;
  return data as unknown as AdoptionHandoverRow | null;
}

/** Fetch handover record by its ID */
export async function getHandoverById(
  client: TypedSupabaseClient,
  handoverId: string
): Promise<AdoptionHandoverRow | null> {
  const { data, error } = await client
    .from('adoption_handovers')
    .select('*')
    .eq('id', handoverId)
    .maybeSingle();

  if (error) throw error;
  return data as unknown as AdoptionHandoverRow | null;
}

/** Fetch follow-ups for a handover */
export async function getHandoverFollowups(
  client: TypedSupabaseClient,
  handoverId: string
): Promise<AdoptionFollowupRow[]> {
  const { data, error } = await client
    .from('adoption_followups')
    .select('*')
    .eq('handover_id', handoverId)
    .order('due_on', { ascending: true });

  if (error) throw error;
  return (data ?? []) as unknown as AdoptionFollowupRow[];
}

/** Fetch a specific follow-up by ID */
export async function getFollowupById(
  client: TypedSupabaseClient,
  followupId: string
): Promise<AdoptionFollowupRow | null> {
  const { data, error } = await client
    .from('adoption_followups')
    .select('*')
    .eq('id', followupId)
    .maybeSingle();

  if (error) throw error;
  return data as unknown as AdoptionFollowupRow | null;
}

export interface HandoverDetails {
  handover: AdoptionHandoverRow;
  listing: AdoptionListingRow;
  petName: string | null;
  /** Null when the viewer may not read that person's profile. */
  giverName: string | null;
  adopterName: string | null;
}

export interface FollowupDetails {
  followup: AdoptionFollowupRow;
  handover: AdoptionHandoverRow;
  listing: AdoptionListingRow;
  petName: string | null;
}

const HANDOVER_SELECT = `
  *,
  listing:adoption_listings!adoption_handovers_listing_id_fkey(*),
  pet:pets!adoption_handovers_pet_id_fkey(name),
  giver:people!adoption_handovers_from_user_id_fkey(full_name),
  adopter:people!adoption_handovers_to_user_id_fkey(full_name)
`;

/** A handover with its listing and names, found by handover id or listing id. */
export async function getHandoverDetails(
  client: TypedSupabaseClient,
  handoverOrListingId: string
): Promise<HandoverDetails | null> {
  const { data, error } = await (client as any)
    .from('adoption_handovers')
    .select(HANDOVER_SELECT)
    .or(`id.eq.${handoverOrListingId},listing_id.eq.${handoverOrListingId}`)
    .limit(1)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;
  const { listing, pet, giver, adopter, ...handover } = data;
  return {
    handover,
    listing: listing ?? { id: handover.listing_id, photos: [] },
    petName: pet?.name ?? null,
    giverName: giver?.full_name ?? null,
    adopterName: adopter?.full_name ?? null,
  };
}

/** Every follow-up of one adoption, found by follow-up id or handover id. */
export async function getFollowupDetails(
  client: TypedSupabaseClient,
  followupOrHandoverId: string
): Promise<FollowupDetails[]> {
  const single = await getFollowupById(client, followupOrHandoverId);
  const handoverId = single?.handover_id ?? followupOrHandoverId;
  const [details, followups] = await Promise.all([
    getHandoverDetails(client, handoverId),
    getHandoverFollowups(client, handoverId),
  ]);
  if (!details) return [];
  return followups.map((followup) => ({
    followup,
    handover: details.handover,
    listing: details.listing,
    petName: details.petName,
  }));
}

// ── RPC Invocations ─────────────────────────────────────────────────────────

/** Human reviewer approves or rejects an application */
export async function decideAdoptionApplication(
  client: TypedSupabaseClient,
  applicationId: string,
  approve: boolean,
  note?: string | null
): Promise<boolean> {
  const { data, error } = await client.rpc('decide_adoption_application', {
    p_application_id: applicationId,
    p_approve: approve,
    p_note: note ?? null,
  });

  if (error) throw error;
  return Boolean(data);
}

/** Giver or adopter confirms handover */
export async function confirmHandover(
  client: TypedSupabaseClient,
  handoverId: string
): Promise<boolean> {
  const { data, error } = await client.rpc('confirm_handover', {
    p_handover_id: handoverId,
  });

  if (error) throw error;
  return Boolean(data);
}

/** Adopter submits post-adoption follow-up welfare report */
export async function submitAdoptionFollowup(
  client: TypedSupabaseClient,
  followupId: string,
  wellbeing: 'good' | 'okay' | 'needs_help',
  note?: string | null,
  photos: string[] = []
): Promise<boolean> {
  const { data, error } = await client.rpc('submit_adoption_followup', {
    p_followup_id: followupId,
    p_wellbeing: wellbeing,
    p_note: note ?? null,
    p_photos: await storePhotos(client, photos),
  });

  if (error) throw error;
  return Boolean(data);
}

/** Processes due follow-up milestones and notifies adopters */
export async function processDueAdoptionFollowups(
  client: TypedSupabaseClient
): Promise<number> {
  const { data, error } = await client.rpc('process_due_adoption_followups');

  if (error) throw error;
  return Number(data ?? 0);
}

/** Toggle favorite/save on an adoption listing */
export async function toggleAdoptionFavorite(
  client: TypedSupabaseClient,
  listingId: string
): Promise<boolean> {
  const { data, error } = await client.rpc('toggle_adoption_favorite', {
    p_listing_id: listingId,
  });

  if (error) throw error;
  return Boolean(data);
}

/** Fetch list of listing IDs favorited by the current user */
export async function getMyFavoriteListingIds(
  client: TypedSupabaseClient,
  userId: string
): Promise<string[]> {
  const { data, error } = await client
    .from('adoption_favorites')
    .select('listing_id')
    .eq('user_id', userId);

  if (error) throw error;
  return (data ?? []).map((row: { listing_id: string }) => row.listing_id);
}

/** Fetch full adoption listings saved/favorited by the user */
export async function getMySavedListings(
  client: TypedSupabaseClient,
  userId: string
): Promise<AdoptionListingRow[]> {
  const { data, error } = await client
    .from('adoption_favorites')
    .select('listing_id, adoption_listings(*)')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data ?? [])
    .map((row: any) => row.adoption_listings)
    .filter(Boolean) as AdoptionListingRow[];
}

/**
 * ADP-5: Fetch adoption applications available for review by a shelter or poster
 */
export async function getReviewableAdoptionApplications(
  client: TypedSupabaseClient,
  shelterId?: string
): Promise<AdoptionReviewItem[]> {
  let query = client
    .from('adoption_applications')
    .select(`
      id,
      listing_id,
      applicant_id,
      home_type,
      has_other_pets,
      experience,
      reason,
      status,
      reviewed_by,
      reviewed_at,
      decision_note,
      created_at,
      applicant:people!adoption_applications_applicant_id_fkey(full_name, phone, email),
      listing:adoption_listings!adoption_applications_listing_id_fkey(
        title_en,
        title_bn,
        shelter_id,
        photos,
        pet:pets(name, species)
      )
    `);

  // People can also read their own applications; those are not theirs to review.
  const { data: auth } = await client.auth.getUser();
  if (auth.user) query = query.neq('applicant_id', auth.user.id);

  if (shelterId) {
    query = query.eq('listing.shelter_id', shelterId);
  }

  const { data, error } = await query.order('created_at', { ascending: false });

  if (error) throw error;

  return (data ?? []).map((row: any) => ({
    id: row.id,
    listingId: row.listing_id,
    applicantId: row.applicant_id,
    applicantName: row.applicant?.full_name || 'Applicant',
    applicantPhone: row.applicant?.phone || null,
    applicantEmail: row.applicant?.email || null,
    petName: row.listing?.pet?.name || 'Pet',
    petSpecies: row.listing?.pet?.species || 'other',
    petPhotoUrl: row.listing?.photos?.[0] || null,
    listingTitle: row.listing?.title_en || row.listing?.title_bn || '',
    listingTitleBn: row.listing?.title_bn || null,
    homeType: row.home_type,
    hasOtherPets: Boolean(row.has_other_pets),
    experience: row.experience || null,
    reason: row.reason,
    status: row.status,
    reviewedBy: row.reviewed_by || null,
    reviewedAt: row.reviewed_at || null,
    decisionNote: row.decision_note || null,
    createdAt: row.created_at,
  }));
}

export type ListingReportReason =
  | 'fake'
  | 'scam'
  | 'commercial_sale'
  | 'animal_cruelty'
  | 'inaccurate_info'
  | 'other';

export interface ReportAdoptionListingParams {
  listingId: string;
  reason: ListingReportReason;
  details?: string;
  evidenceUrls?: string[];
}

/** Report a fake or fraudulent adoption listing (ADP-8 shared with REV-2/ADM-2) */
export async function reportAdoptionListing(
  client: TypedSupabaseClient,
  params: ReportAdoptionListingParams
): Promise<{ reportId: string; status: 'submitted' }> {
  const { listingId, reason, details, evidenceUrls = [] } = params;

  const { data, error } = await (client as any).rpc('submit_content_report', {
    p_target_type: 'adoption_listing',
    p_target_id: listingId,
    p_reason: reason,
    p_details: details ?? null,
    p_evidence_urls: evidenceUrls,
  });

  if (error) {
    throw new Error(`Failed to report listing: ${error.message}`);
  }

  return {
    reportId: data as string,
    status: 'submitted',
  };
}


// ── ADP-10: Smart Adoption Matching ─────────────────────────────────────────

import type { AdopterPreference, AdoptionMatch } from '@pranora/validation';
export type { AdopterPreference, AdoptionMatch };

/** Upsert adopter preferences for smart matching */
export async function saveAdopterPreferences(
  client: TypedSupabaseClient | null,
  userId: string,
  prefs: AdopterPreference
): Promise<void> {
  if (!client) return;
  const { error } = await (client as any).rpc('upsert_adopter_preferences', {
    p_user_id: userId,
    p_species: prefs.species,
    p_preferred_gender: prefs.preferred_gender,
    p_age_group: prefs.age_group,
    p_district_id: prefs.district_id ?? null,
    p_wants_vaccinated: prefs.wants_vaccinated,
    p_wants_neutered: prefs.wants_neutered,
    p_has_other_pets: prefs.has_other_pets,
    p_home_type: prefs.home_type,
  });

  if (error) throw new Error(`saveAdopterPreferences: ${error.message}`);
}

/** Fetch smart adoption matches for a user */
export async function getAdoptionMatches(
  client: TypedSupabaseClient | null,
  userId: string,
  limit = 10
): Promise<AdoptionMatch[]> {
  if (!client) return MOCK_ADOPTION_MATCHES;
  const { data, error } = await (client as any).rpc('get_adoption_matches', {
    p_user_id: userId,
    p_limit: limit,
  });

  if (error) throw new Error(`getAdoptionMatches: ${error.message}`);
  return (data ?? []) as AdoptionMatch[];
}

/** Fetch the saved adopter preferences for a user (or null if not set) */
export async function getAdopterPreferences(
  client: TypedSupabaseClient | null,
  userId: string
): Promise<AdopterPreference | null> {
  if (!client) return null;
  const { data, error } = await (client as any)
    .from('adopter_preferences')
    .select('species,preferred_gender,age_group,district_id,wants_vaccinated,wants_neutered,has_other_pets,home_type')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) throw new Error(`getAdopterPreferences: ${error.message}`);
  return data as AdopterPreference | null;
}

/** Mock matches for local dev / no-auth fallback */
export const MOCK_ADOPTION_MATCHES: AdoptionMatch[] = [
  {
    listing_id: 'a1000000-0000-0000-0000-000000000001',
    score: 95,
    species: 'dog',
    gender: 'male',
    age_months: 10,
    title_bn: 'সুস্থ, টিকাদানকৃত কুকুরছানা দত্তক দেওয়া হবে',
    title_en: 'Healthy vaccinated puppy for adoption',
    description_bn: 'বাড়িতে জন্মানো মিষ্টি কুকুরছানা, সব টিকা দেওয়া আছে।',
    description_en: 'Home-raised sweet puppy, fully vaccinated.',
    photos: ['https://images.unsplash.com/photo-1587300003388-59208cc962cb?w=500&auto=format&fit=crop&q=60'],
    is_vaccinated: true,
    is_neutered: false,
    district_id: 1,
    status: 'available',
    created_at: new Date(Date.now() - 86400000 * 2).toISOString(),
  },
  {
    listing_id: 'a1000000-0000-0000-0000-000000000002',
    score: 85,
    species: 'cat',
    gender: 'female',
    age_months: 18,
    title_bn: 'বিনামূল্যে দত্তক: ভ্যাকসিনেটেড মেয়ে বিড়াল',
    title_en: 'Free adoption: vaccinated female cat',
    description_bn: 'শান্ত স্বভাবের প্রাপ্তবয়স্ক মেয়ে বিড়াল, ইনডোর পরিবেশে অভ্যস্ত।',
    description_en: 'Calm adult female cat, accustomed to indoor living.',
    photos: ['https://images.unsplash.com/photo-1543466835-00a7907e9de1?w=500&auto=format&fit=crop&q=60'],
    is_vaccinated: true,
    is_neutered: true,
    district_id: 2,
    status: 'available',
    created_at: new Date(Date.now() - 86400000 * 5).toISOString(),
  },
  {
    listing_id: 'a1000000-0000-0000-0000-000000000003',
    score: 75,
    species: 'dog',
    gender: 'female',
    age_months: 36,
    title_bn: 'প্রশিক্ষিত প্রাপ্তবয়স্ক কুকুর দত্তক দেওয়া হবে',
    title_en: 'Trained adult dog for adoption',
    description_bn: 'বাড়িতে থাকতে পারে, পরিষ্কার ও বাধ্য।',
    description_en: 'House-trained, clean and obedient.',
    photos: ['https://images.unsplash.com/photo-1561037404-61cd46aa615b?w=500&auto=format&fit=crop&q=60'],
    is_vaccinated: true,
    is_neutered: true,
    district_id: 1,
    status: 'available',
    created_at: new Date(Date.now() - 86400000 * 7).toISOString(),
  },
];
