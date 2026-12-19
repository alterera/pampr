'use client';

import type { CompanionCard } from '@pampr/contracts';
import { useEffect, useState } from 'react';
import { useApp } from './providers';

/** Every active companion. There are a handful, so filtering happens in the browser. */
export function useCompanions() {
  const { call, handleError } = useApp();
  const [list, setList] = useState<CompanionCard[] | null>(null);
  useEffect(() => {
    call<CompanionCard[]>('/companions').then(setList).catch(handleError);
  }, [call, handleError]);
  return list;
}
