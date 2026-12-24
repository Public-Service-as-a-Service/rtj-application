import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Link, Paper, Stack, Table, TableBody, TableCell,
  TableHead, TableRow, TextField, Tooltip, Typography,
} from '@mui/material';
import { OpenInNewOutlined, DownloadOutlined, InfoOutlined } from '@mui/icons-material';
import { apiService, citizenAttachmentDownloadUrl, citizenDecisionPdfUrl, hamtaMinaBeslut, overklagaBeslut, type MittBeslut } from '@/api/api-service';
import { useCitizenConfig } from '@/api/queries';
import { useAuth } from '@/auth/AuthContext';
import { Wrapper } from '@/components/Wrapper';
import { ErrandStatusChip } from '@/components/ErrandStatusChip';
import { ServiceError } from '@/components/ServiceError';
import { FilVal } from '@/components/tillstand/FilVal';
import { apiErrorMessage } from '@/utils/apiError';

/**
 * Mina beslut: alla den sökandes beslut, oavsett ärendetyp. Varje beslut kan visas, laddas ner och
 * överklagas härifrån. Det är beslutet som överklagas, inte ärendet.
 */
const fmtDate = (s?: string | null) => (s ? new Date(s).toLocaleDateString('sv-SE') : '—');
const TYP: Record<string, string> = {
  EGENSOTNING: 'Egen sotning', EXPLOSIV_VARA: 'Tillstånd, explosiv vara', BRANDFARLIG_VARA: 'Tillstånd, brandfarlig vara', TILLSYN: 'Tillsyn', ANDRING: 'Anmälan',
};
const MS_PER_DAY = 24 * 60 * 60 * 1000;

function giltighet(b: MittBeslut, warningDays: number | null) {
  const g = b.giltighet;
  if (!g) return '—';
  if (g.aterkallad) return 'Återkallat';
  if (!g.fran && !g.till) return '—';
  const kvar = g.till ? Math.ceil((new Date(g.till).getTime() - Date.now()) / MS_PER_DAY) : null;
  return (
    <Stack direction="row" spacing={0.5} alignItems="center">
      <span>{fmtDate(g.fran)} – {fmtDate(g.till)}</span>
      {kvar !== null && kvar < 0 ? <Typography variant="caption" color="error">Har gått ut</Typography>
        : kvar !== null && warningDays !== null && kvar <= warningDays ? <Tooltip title={`Om ${kvar} dagar går giltighetstiden ut.`}><InfoOutlined fontSize="small" color="warning" /></Tooltip> : null}
    </Stack>
  );
}

export function MyDecisionsPage() {
  const navigate = useNavigate();
  const { user, clear } = useAuth();
  const { data: config } = useCitizenConfig();
  const warningDays = config?.validityWarningDays ?? null;
  const { data: beslut = [], isLoading, isError, error, refetch, isFetching } = useQuery({ queryKey: ['mina-beslut'], queryFn: hamtaMinaBeslut });
  const [valt, setValt] = useState<MittBeslut | null>(null);
  const [text, setText] = useState('');
  const [filer, setFiler] = useState<File[]>([]);
  const [skickar, setSkickar] = useState(false);
  const [fel, setFel] = useState<string | null>(null);

  async function logout() {
    await apiService.post('/citizen/logout');
    clear();
    navigate('/', { replace: true });
  }
  const idag = new Date().toISOString().slice(0, 10);

  return (
    <Wrapper title="Räddningstjänsten Medelpad - Mina beslut" logout={logout} color="primary" user={user} showNav navType="citizen">
      <>
      <Box>
        <Typography variant="h4" component="h1" sx={{ mb: 1 }}>Mina beslut</Typography>
        <Typography variant="body2" sx={{ mb: 2 }}>
          Alla beslut i dina ärenden. Är du inte nöjd med ett beslut kan du överklaga det. Överklagandet ska ha kommit in inom tre veckor från att du fick beslutet.
        </Typography>
        <Paper sx={{ p: 2, overflowX: 'auto' }}>
          {isLoading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}><CircularProgress /></Box>
          ) : isError ? (
            <ServiceError error={error} onRetry={() => refetch()} isRetrying={isFetching} />
          ) : beslut.length === 0 ? (
            <Typography color="text.secondary" sx={{ p: 2 }}>Du har inga beslut ännu.</Typography>
          ) : (
            <Table>
              <caption style={{ captionSide: 'top', textAlign: 'left', padding: '0 0 8px' }}>{beslut.length} beslut, det senaste först</caption>
              <TableHead>
                <TableRow>
                  <TableCell scope="col">Beslut</TableCell>
                  <TableCell scope="col">Utfall</TableCell>
                  <TableCell scope="col">Datum</TableCell>
                  <TableCell scope="col">Giltighet</TableCell>
                  <TableCell scope="col">Överklagan</TableCell>
                  <TableCell scope="col" align="right">Beslutet</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {beslut.map((b) => {
                  const forSent = !!b.sistaDagOverklagan && b.sistaDagOverklagan < idag;
                  return (
                    <TableRow key={b.beslutId ?? b.errandId} hover>
                      <TableCell>
                        <Link component="button" onClick={() => navigate(`/errands/${b.errandId}`)} sx={{ textAlign: 'left' }}>{b.title}</Link>
                        <Typography variant="caption" sx={{ display: 'block' }} color="text.secondary">{TYP[b.typeSlug ?? ''] ?? b.typeSlug} · {b.errandNumber}</Typography>
                      </TableCell>
                      <TableCell>{b.utfall}</TableCell>
                      <TableCell>{fmtDate(b.beslutsdatum)}</TableCell>
                      <TableCell>{giltighet(b, warningDays)}</TableCell>
                      <TableCell>
                        {b.overklaganden.length > 0 ? (
                          <Stack spacing={0.5}>
                            {b.overklaganden.map((o) => (
                              <Stack key={o.id} direction="row" spacing={1} alignItems="center">
                                <Link component="button" onClick={() => navigate(`/errands/${o.id}`)}>Överklagat {o.errandNumber}</Link>
                                {o.status && <ErrandStatusChip status={o.status} audience="citizen" />}
                              </Stack>
                            ))}
                          </Stack>
                        ) : b.kanOverklagas ? (
                          <Stack spacing={0.5} alignItems="flex-start">
                            <Button size="small" variant="outlined" onClick={() => { setValt(b); setText(''); setFiler([]); setFel(null); }}>Överklaga</Button>
                            <Typography variant="caption" color={forSent ? 'error' : 'text.secondary'}>
                              {forSent ? `Sista dag var ${fmtDate(b.sistaDagOverklagan)}` : `Senast ${fmtDate(b.sistaDagOverklagan)}`}
                            </Typography>
                          </Stack>
                        ) : b.ejOverklagbart ? (
                          <Tooltip title={b.ejOverklagbart}><Typography variant="body2" color="text.secondary" tabIndex={0}>Kan inte överklagas</Typography></Tooltip>
                        ) : <Typography variant="body2" color="text.secondary">—</Typography>}
                      </TableCell>
                      <TableCell align="right">
                        <Stack direction="row" spacing={1} justifyContent="flex-end">
                          <Button size="small" component="a" href={b.pdfBilaga ? citizenAttachmentDownloadUrl(b.errandId, b.pdfBilaga.id) : citizenDecisionPdfUrl(b.errandId)} target="_blank" rel="noopener" startIcon={<OpenInNewOutlined />}>Visa</Button>
                          <Button size="small" component="a" href={b.pdfBilaga ? citizenAttachmentDownloadUrl(b.errandId, b.pdfBilaga.id) : citizenDecisionPdfUrl(b.errandId)} download startIcon={<DownloadOutlined />}>Ladda ner</Button>
                        </Stack>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </Paper>
      </Box>

      <Dialog open={!!valt} onClose={() => !skickar && setValt(null)} fullWidth maxWidth="sm">
        <DialogTitle>Överklaga beslutet</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Typography variant="body2"><strong>{valt?.title}</strong> ({valt?.errandNumber}): {valt?.utfall}, {fmtDate(valt?.beslutsdatum)}.</Typography>
            {valt?.sistaDagOverklagan && valt.sistaDagOverklagan < idag && (
              <Alert severity="warning">Sista dag att överklaga var {fmtDate(valt.sistaDagOverklagan)}. Du kan ändå skicka in överklagandet, men det kan avvisas för att det kom in för sent.</Alert>
            )}
            <Typography variant="body2">Räddningstjänsten prövar först om beslutet ska ändras. Ändras det inte skickas överklagandet till Länsstyrelsen Västernorrland.</Typography>
            {fel && <Alert severity="error" role="status">{fel}</Alert>}
            <TextField required multiline minRows={4} label="Vad vill du ändra i beslutet, och varför?" value={text} onChange={(e) => setText(e.target.value)} />
            <FilVal filer={filer} setFiler={setFiler} etikett="Bifoga handlingar" disabled={skickar} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setValt(null)} disabled={skickar}>Avbryt</Button>
          <Button variant="contained" disabled={skickar || !text.trim()} onClick={async () => {
            setSkickar(true); setFel(null);
            try { const id = await overklagaBeslut(valt!.errandId, text, filer, valt!.beslutId); navigate(`/errands/${id}`); }
            catch (e) { setFel(apiErrorMessage(e, 'Överklagandet kunde inte skickas.')); } finally { setSkickar(false); }
          }}>Skicka överklagandet</Button>
        </DialogActions>
      </Dialog>
      </>
    </Wrapper>
  );
}

