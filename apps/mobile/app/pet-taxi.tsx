import { Redirect } from 'expo-router';

/** Pet taxi is closed until someone receives the requests. PetTaxiScreen is kept for then. */
export default function PetTaxiRoute() {
  return <Redirect href="/services" />;
}
