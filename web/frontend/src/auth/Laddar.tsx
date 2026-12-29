import { Box, CircularProgress, Typography } from '@mui/material';
import { useAuth } from './AuthContext';

/** Visas medan vi väntar på tjänsten. */
export function Vantar({ omstart }: { omstart: boolean }) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, mt: 8, px: 2 }}>
      <CircularProgress />
      <Typography role="status" align="center">
        {omstart && 'Tjänsten svarar inte just nu. Sidan visas så fort den är igång igen.'}
      </Typography>
    </Box>
  );
}

/** Visas medan vi tar reda på om användaren är inloggad. */
export function Laddar() {
  return <Vantar omstart={useAuth().omstart} />;
}
