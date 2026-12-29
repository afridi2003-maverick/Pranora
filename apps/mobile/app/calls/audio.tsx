import { Redirect } from 'expo-router';

/** An old address. A call is opened from its consultation. */
export default function AudioCallRoute() {
  return <Redirect href={'/online-consult' as never} />;
}
