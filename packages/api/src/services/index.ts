import type { TypedSupabaseClient } from '../client';
export * from './jobs';
export * from './online-consult';
export * from './pet-taxi';

// ── Types ───────────────────────────────────────────────────────────────────

export interface ServiceCategoryRow {
  id: number;
  slug: string;
  name_bn: string;
  name_en: string;
  icon: string | null;
  sort_order: number;
  is_active: boolean;
}

export interface ServiceRow {
  id: number;
  category_id: number;
  slug: string;
  name_bn: string;
  name_en: string;
  description_bn: string | null;
  description_en: string | null;
  is_mvp: boolean;
  is_active: boolean;
  sort_order: number;
  // joined
  category?: ServiceCategoryRow | null;
}

// ── API Functions ────────────────────────────────────────────────────────────

/**
 * List all active service categories, ordered by sort_order.
 */
export async function listServiceCategories(
  client: TypedSupabaseClient
): Promise<{ data: ServiceCategoryRow[]; error?: string }> {
  const { data, error } = await client
    .from('service_categories' as never)
    .select('*')
    .eq('is_active', true)
    .order('sort_order', { ascending: true });

  if (error) return { data: [], error: error.message };
  return { data: (data ?? []) as unknown as ServiceCategoryRow[] };
}

/**
 * List only MVP services (is_mvp=true), ordered by sort_order.
 */
export async function listMvpServices(
  client: TypedSupabaseClient
): Promise<{ data: ServiceRow[]; error?: string }> {
  const { data, error } = await client
    .from('services' as never)
    .select(`
      *,
      category:service_categories(id, slug, name_bn, name_en, icon, sort_order, is_active)
    `)
    .eq('is_active', true)
    .eq('is_mvp', true)
    .order('sort_order', { ascending: true });

  if (error) return { data: [], error: error.message };
  return { data: (data ?? []) as unknown as ServiceRow[] };
}

/**
 * List all active services for a given category slug.
 */
export async function listServicesByCategory(
  client: TypedSupabaseClient,
  categorySlug: string
): Promise<{ data: ServiceRow[]; error?: string }> {
  const { data, error } = await client
    .from('services' as never)
    .select(`
      *,
      category:service_categories!inner(id, slug, name_bn, name_en, icon, sort_order, is_active)
    `)
    .eq('is_active', true)
    .eq('category.slug', categorySlug)
    .order('sort_order', { ascending: true });

  if (error) return { data: [], error: error.message };
  return { data: (data ?? []) as unknown as ServiceRow[] };
}
