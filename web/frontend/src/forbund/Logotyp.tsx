import Symbol from '@/assets/logo-red.svg?react';
import { useForbund } from './ForbundContext';

/** Förbundets logotyp, eller tjänstens vanliga symbol. */
export function Logotyp({ storlek }: { storlek: number }) {
  const { logotyp, namn } = useForbund();
  if (!logotyp) return <Symbol width={storlek} height={storlek} aria-hidden="true" />;
  return <img src="/api/forbund/logotyp" alt={namn} style={{ height: storlek, maxWidth: storlek * 4 }} />;
}
