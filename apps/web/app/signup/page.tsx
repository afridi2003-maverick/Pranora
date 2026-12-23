import { redirect } from 'next/navigation';
import { DEFAULT_LOCALE } from '@pranora/i18n';

export default function SignupRedirectPage() {
  redirect(`/${DEFAULT_LOCALE}/signup`);
}
