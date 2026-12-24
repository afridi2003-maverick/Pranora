import { redirect } from 'next/navigation';

/** Old address. A call now opens from its own consultation or booking. */
export default async function OldCallPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  redirect(`/${locale}/online-consult`);
}
