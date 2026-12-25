import { LifeBuoy, Package, PawPrint, Search, type LucideIcon } from '@pranora/ui';
import type { AnimalReportKind } from '@pranora/validation';

export const KIND_ICONS: Record<AnimalReportKind, LucideIcon> = {
  injured: LifeBuoy,
  lost: Search,
  found: PawPrint,
  abandoned: Package,
};
