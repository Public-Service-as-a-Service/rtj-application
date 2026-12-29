import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Alert, Container } from '@mui/material';
import { fetchForbund, type Forbund } from '@/api/api-service';
import { Vantar } from '@/auth/Laddar';
import { medOmstart } from '@/utils/omstart';

const ForbundContext = createContext<Forbund | undefined>(undefined);

/** Hämtar förbundets uppgifter innan någon sida visas, så att ingen sida behöver ett förval. */
export function ForbundProvider({ children }: { children: ReactNode }) {
  const [forbund, setForbund] = useState<Forbund>();
  const [omstart, setOmstart] = useState(false);
  const [fel, setFel] = useState(false);

  useEffect(() => {
    medOmstart(fetchForbund, () => setOmstart(true)).then(setForbund, () => setFel(true));
  }, []);

  if (fel) {
    return (
      <Container maxWidth="sm" sx={{ mt: 8 }}>
        <Alert severity="error">Sidan kunde inte visas. Ladda om den eller försök igen senare.</Alert>
      </Container>
    );
  }
  if (!forbund) return <Vantar omstart={omstart} />;
  return <ForbundContext.Provider value={forbund}>{children}</ForbundContext.Provider>;
}

export function useForbund(): Forbund {
  const forbund = useContext(ForbundContext);
  if (!forbund) throw new Error('useForbund must be used within a ForbundProvider');
  return forbund;
}
