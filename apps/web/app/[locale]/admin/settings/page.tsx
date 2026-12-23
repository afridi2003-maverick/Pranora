import { redirect } from 'next/navigation';

/** Moved to the super admin area; keeps old links working. */
export default async function MovedSettingsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  redirect(`/${locale}/superadmin/settings`);
}
