import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Typography,
  List,
  ListItem,
  ListItemText,
  Link,
  Divider,
} from '@mui/material';
import { useForbund } from '@/forbund/ForbundContext';

/** Explains what a sotningsobjekt is, with the sweeping intervals per object type. */
export function ObjektInfoDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { formelltNamn, sotningsfrister } = useForbund();
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth scroll="paper">
      <DialogTitle>Vad är ett objekt?</DialogTitle>
      <DialogContent dividers>
        <Typography gutterBottom>
          Ett objekt är en eldstad, panna eller imkanal som behöver sotas (rengöras). Hur ofta ett
          objekt behöver sotas beror på typ och hur mycket du eldar. Nedan är de vanligaste
          objekttyperna och deras sotningsfrister enligt {formelltNamn}.
        </Typography>

        {sotningsfrister.grupper.map((g, gi) => (
          <div key={g.rubrik}>
            {gi > 0 && <Divider sx={{ my: 1 }} />}
            <Typography variant="subtitle2" sx={{ mt: 1 }}>
              {g.rubrik}
            </Typography>
            <List dense disablePadding>
              {g.objekt.map(it => (
                <ListItem key={it.namn} disableGutters>
                  <ListItemText primary={it.namn} secondary={it.frist} />
                </ListItem>
              ))}
            </List>
          </div>
        ))}

        {sotningsfrister.kalla && (
          <Typography variant="body2" sx={{ mt: 2 }}>
            Källa:{' '}
            <Link href={sotningsfrister.kalla.adress} target="_blank" rel="noopener noreferrer">
              {sotningsfrister.kalla.text}
            </Link>
          </Typography>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Stäng</Button>
      </DialogActions>
    </Dialog>
  );
}
