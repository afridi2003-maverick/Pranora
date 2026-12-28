'use client';

import React, { Suspense } from 'react';
import { NearbyMap } from '../../../features/map/NearbyMap';

export default function MapPage() {
  return (
    <Suspense>
      <NearbyMap />
    </Suspense>
  );
}
