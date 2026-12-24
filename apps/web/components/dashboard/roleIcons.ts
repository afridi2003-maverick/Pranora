import {
  Hotel,
  HousePlus,
  LifeBuoy,
  PawPrint,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Stethoscope,
  type LucideIcon,
} from '@pranora/ui';
import type { DashboardKey } from '../../lib/dashboardRoles';

export const ROLE_ICONS: Record<DashboardKey, LucideIcon> = {
  consumer: PawPrint,
  doctor: Stethoscope,
  vendor: ShoppingBag,
  rescuer: LifeBuoy,
  admin: ShieldCheck,
  superadmin: Settings,
  provider: Hotel,
  shelter: HousePlus,
};
