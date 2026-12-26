import { useLocalSearchParams } from 'expo-router';
import { BookingDetailsScreen } from '../../features/booking';

export default function BookingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <BookingDetailsScreen bookingId={id ?? ''} />;
}
