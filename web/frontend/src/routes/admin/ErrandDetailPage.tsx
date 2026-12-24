import { EgenSotningArende } from "@/components/egensotning/EgenSotningArende";
import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Divider,
  Paper,
  Stack,
  Typography,
} from "@mui/material";
import {
  ArrowBack,
  CheckCircleOutline,
  CancelOutlined,
  DownloadOutlined,
  AssignmentIndOutlined,
} from "@mui/icons-material";
import { adminAttachmentDownloadUrl } from "@/api/api-service";
import { useAdminErrand, useAssignErrand } from "@/api/queries";
import { useAuth } from "@/auth/AuthContext";
import { Wrapper } from "@/components/Wrapper";
import { ErrandStatusChip, statusLabel } from "@/components/ErrandStatusChip";
import { StatusStepper } from "@/components/StatusStepper";
import { DecisionDialog } from "@/components/DecisionDialog";
import { DecisionPdfCard } from "@/components/DecisionPdfCard";
import { DecisionValidityInfo } from "@/components/DecisionValidityInfo";
import { RevokeDecisionDialog } from "@/components/RevokeDecisionDialog";
import { ServiceError } from "@/components/ServiceError";
import { TillstandArende } from "@/components/tillstand/TillstandArende";
import { TillsynArende } from "@/components/tillsyn/TillsynArende";
import { ArendePanel } from "@/components/ArendePanel";
import { SekretessArende, Sparr } from "@/components/Sekretess";
import { AndringArende } from "@/components/arenden/AndringArende";
import { OverklaganArende } from "@/components/arenden/OverklaganArende";
import { DokumentationArende, RemissArende, TipsArende } from "@/components/arenden/OvrigaArenden";
import { NastaSteg } from "@/components/tillstand/NastaSteg";
import { arTillstand } from "@/utils/modules";
import { markSeen } from "@/utils/seenErrands";
import { apiErrorMessage } from "@/utils/apiError";
import {
  applicantName,
  attachmentCategoryLabel,
  outcomeMessage,
} from "@/utils/egensotning";

const gridSx = {
  display: "grid",
  gridTemplateColumns: { xs: "1fr 1fr", sm: "1fr 1fr 1fr" },
  gap: 2,
} as const;

// Two-column detail layout: main content (~75%) + process sidebar (~25%).
const detailLayoutSx = {
  display: "grid",
  gridTemplateColumns: { xs: "1fr", md: "minmax(0, 3fr) minmax(0, 1fr)" },
  gap: 2,
  alignItems: "start",
} as const;

const fmt = (s?: string) => (s ? new Date(s).toLocaleString("sv-SE") : "—");

function Field({ label, value }: { label: string; value?: string | null }) {
  return (
    <Box>
      <Typography variant='caption' color='text.secondary'>
        {label}
      </Typography>
      <Typography>{value || "—"}</Typography>
    </Box>
  );
}

interface AuditItem {
  at?: string;
  actor: string;
  text: string;
}

export function ErrandDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data, isLoading: loading, isError, error, refetch, isFetching } = useAdminErrand(id);
  const assign = useAssignErrand(id ?? "");
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  // null = dialog closed; true = approving; false = rejecting.
  const [decisionApproved, setDecisionApproved] = useState<boolean | null>(null);
  const [revokeOpen, setRevokeOpen] = useState(false);
  // True from when a decision is confirmed until rtj-management has moved the
  // errand to its terminal status (the decision PDF, status stepper and log only
  // appear once the async process completes).
  const [decisionPending, setDecisionPending] = useState(false);

  // Clear the "updated" badge whenever fresh data arrives (incl. polling).
  useEffect(() => {
    if (data) markSeen(data.errand.id, data.errand.modified);
  }, [data]);

  function logout() {
    window.location.href = "/api/saml/logout";
  }

  async function assignSelf() {
    setActionMsg(null);
    try {
      await assign.mutateAsync();
      setActionMsg("Du tilldelades som handläggare.");
    } catch (e) {
      setActionMsg(apiErrorMessage(e, "Tilldelningen misslyckades."));
    }
  }

  // Viewers (Raddningstjansten-AVD-VIEWER) get read-only access: no assign/decide.
  const readOnly = user?.role === "viewer";
  const assignedToMe =
    !!data?.errand.assignedUserId &&
    data.errand.assignedUserId === user?.username;
  const status = data?.errand.status;
  const isDecided = status === "DECIDED" || status === "REJECTED";

  // While a decision propagates, poll faster than the default interval and clear
  // the pending state once the errand reaches its terminal status (60s safety cap).
  useEffect(() => {
    if (!decisionPending) return;
    if (isDecided) {
      setDecisionPending(false);
      return;
    }
    const poll = setInterval(() => refetch(), 1500);
    const cap = setTimeout(() => setDecisionPending(false), 60000);
    return () => {
      clearInterval(poll);
      clearTimeout(cap);
    };
  }, [decisionPending, isDecided, refetch]);

  // outcomeMessage is now status-driven (returns null once decided), so it can be
  // shown whenever present.
  const outcome = data ? outcomeMessage(data.details, data.errand.status, "admin") : null;
  // A decision can only be made once a handläggare has taken the errand on
  // (assigned + status "Pågående").
  const canDecide = !!data?.errand.assignedUserId && status === "ONGOING";
  const showOutcome = !!outcome;

  const audit: AuditItem[] = data
    ? [
        ...data.statusHistory.map((h) => ({
          at: h.changedAt,
          actor: h.changedBy || "System",
          text: `Status: ${statusLabel(h.fromStatus)} → ${statusLabel(h.toStatus)}`,
        })),
        ...data.decisions.map((d) => ({
          at: d.created,
          actor: d.createdBy || "System",
          text: `Beslut: ${d.value ?? d.decisionType ?? ""}${d.description ? ` – ${d.description}` : ""}`,
        })),
        ...data.notes.map((n) => ({
          at: n.created,
          actor: n.author || "System",
          text: n.body ?? "",
        })),
      ].sort((a, b) => (a.at ?? "").localeCompare(b.at ?? ""))
    : [];

  return (
    <Wrapper
      title='Räddningstjänsten Medelpad - Ärende'
      logout={logout}
      color='secondary'
      user={user}
      showNav
      navType='admin'
    >
      <>
        <Box>
        <Button
          startIcon={<ArrowBack />}
          onClick={() => (window.history.length > 1 ? navigate(-1) : navigate("/admin/arbetsko"))}
          sx={{ mb: 2 }}
        >
          Tillbaka
        </Button>

        {data && <SekretessArende errandId={data.errand.id!} sekretess={data.sekretess} onAndrad={() => refetch()} />}
        {data && <ArendePanel data={data} roll='admin' onAndrad={() => refetch()} />}

        {loading ? (
          <Box sx={{ display: "flex", justifyContent: "center", p: 4 }}>
            <CircularProgress />
          </Box>
        ) : isError && (error as { response?: { status?: number } })?.response?.status === 403 ? (
          <Sparr meddelande={apiErrorMessage(error, "Du har inte behörighet till ärendet.")} />
        ) : isError ? (
          <ServiceError error={error} onRetry={() => refetch()} isRetrying={isFetching} />
        ) : !data ? (
          <Typography>Ärendet kunde inte hämtas.</Typography>
        ) : data.errand.typeSlug === "REMISSYTTRANDE" ? (
          <RemissArende data={data} onAndrad={() => refetch()} />
        ) : data.errand.typeSlug === "TIPS" ? (
          <TipsArende data={data} onAndrad={() => refetch()} />
        ) : data.errand.typeSlug === "DOKUMENTATION" ? (
          <DokumentationArende data={data} onAndrad={() => refetch()} />
        ) : data.errand.typeSlug === "EGENSOTNING" ? (
          <EgenSotningArende data={data} roll='admin' onAndrad={() => refetch()} />
        ) : data.errand.typeSlug === "OVERKLAGAN" ? (
          <OverklaganArende data={data} roll='admin' onAndrad={() => refetch()} />
        ) : data.errand.typeSlug === "ANDRING" ? (
          <AndringArende data={data} roll='admin' onAndrad={() => refetch()} />
        ) : data.errand.typeSlug === "TILLSYN" ? (
          <TillsynArende data={data} roll='admin' onAndrad={() => refetch()} />
        ) : arTillstand(data.errand.typeSlug) ? (
          <TillstandArende data={data} roll='admin' onAndrad={() => refetch()} extra={<NastaSteg data={data} onAndrad={() => refetch()} />} />
        ) : (
          <Box sx={detailLayoutSx}>
            <Stack spacing={2}>
              <Paper sx={{ p: 3 }}>
                <Stack
                  direction='row'
                  justifyContent='space-between'
                  alignItems='center'
                  sx={{ mb: 1 }}
                >
                  <Typography variant='h5'>{data.errand.title}</Typography>
                  <ErrandStatusChip
                    status={data.errand.status}
                    assigned={!!data.errand.assignedUserId}
                  />
                </Stack>

                {showOutcome && outcome && (
                  <Alert severity={outcome.severity} sx={{ my: 1 }}>
                    {outcome.text}
                  </Alert>
                )}
                <Divider sx={{ my: 2 }} />
                <Box sx={gridSx}>
                  {applicantName(data.stakeholders) && (
                    <Field
                      label='Sökandes namn'
                      value={applicantName(data.stakeholders)}
                    />
                  )}
                  <Field
                    label='Sökandes e-post'
                    value={data.errand.applicantEmail}
                  />
                  {data.errand.reporterUserId && (
                    <Field
                      label='Rapportör'
                      value={data.errand.reporterUserId}
                    />
                  )}
                  <Field
                    label='Handläggare'
                    value={data.errand.assignedUserId}
                  />
                  <Field
                    label='Fastighetsbeteckning'
                    value={data.details?.fastighetsbeteckning}
                  />
                  <Field
                    label='Fastighetsadress'
                    value={data.details?.propertyAddress}
                  />
                  <Field label='Inskickat' value={fmt(data.errand.created)} />
                </Box>

                {canDecide && !decisionPending && (
                  <>
                    <Divider sx={{ my: 2 }} />
                    <Typography variant='subtitle2' gutterBottom>
                      Manuell granskning — fatta beslut
                    </Typography>
                    {actionMsg && (
                      <Alert severity='info' sx={{ mb: 1 }}>
                        {actionMsg}
                      </Alert>
                    )}
                    {readOnly ? (
                      <Alert severity='info'>
                        Du har endast läsbehörighet och kan inte fatta beslut.
                      </Alert>
                    ) : (
                      <Stack direction='row' spacing={2}>
                        <Button
                          variant='contained'
                          color='success'
                          startIcon={<CheckCircleOutline />}
                          onClick={() => setDecisionApproved(true)}
                        >
                          Godkänn
                        </Button>
                        <Button
                          variant='outlined'
                          color='error'
                          startIcon={<CancelOutlined />}
                          onClick={() => setDecisionApproved(false)}
                        >
                          Avslå
                        </Button>
                      </Stack>
                    )}
                  </>
                )}
              </Paper>

              {decisionPending && !isDecided && (
                <Paper
                  sx={{ p: 3, display: "flex", alignItems: "center", gap: 2 }}
                >
                  <CircularProgress size={28} />
                  <Box>
                    <Typography>Beslutet behandlas…</Typography>
                    <Typography variant='body2' color='text.secondary'>
                      Beslutsdokument, handläggningsprocess och händelselogg
                      uppdateras strax.
                    </Typography>
                  </Box>
                </Paper>
              )}

              {isDecided && id && (
                <>
                  <DecisionPdfCard errandId={id} role='admin' />
                  <DecisionValidityInfo details={data.details} />
                  {status === "DECIDED" && !readOnly && !data.details?.revokedAt && (
                    <Box>
                      <Button
                        variant='outlined'
                        color='error'
                        startIcon={<CancelOutlined />}
                        onClick={() => setRevokeOpen(true)}
                      >
                        Återkalla beslut
                      </Button>
                    </Box>
                  )}
                </>
              )}

              <Typography variant='h6'>Sotningsobjekt</Typography>
              {data.sotningsobjekt.length === 0 ? (
                <Typography color='text.secondary'>Inga objekt.</Typography>
              ) : (
                data.sotningsobjekt.map((o) => (
                  <Card key={o.id} variant='outlined'>
                    <CardContent>
                      <Typography variant='subtitle1'>{o.typ}</Typography>
                      <Typography variant='body2' color='text.secondary'>
                        {[
                          o.fabrikat,
                          o.tillverkningsar,
                          o.bransleslag,
                          o.branslemangd,
                          o.sotningsintervallVeckor
                            ? `var ${o.sotningsintervallVeckor}:e vecka`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </Typography>
                    </CardContent>
                  </Card>
                ))
              )}

              <Typography variant='h6'>Händelselogg</Typography>
              <Paper sx={{ p: 2 }}>
                {audit.length === 0 ? (
                  <Typography color='text.secondary'>
                    Inga händelser ännu.
                  </Typography>
                ) : (
                  <Stack spacing={1.5}>
                    {audit.map((a, i) => (
                      <Box
                        key={i}
                        sx={{
                          borderLeft: "3px solid",
                          borderColor: "divider",
                          pl: 1.5,
                        }}
                      >
                        <Typography variant='body2'>{a.text}</Typography>
                        <Typography variant='caption' color='text.secondary'>
                          {fmt(a.at)} · {a.actor}
                        </Typography>
                      </Box>
                    ))}
                  </Stack>
                )}
              </Paper>

              <Typography variant='h6'>Intressenter</Typography>
              {data.stakeholders.length === 0 ? (
                <Typography color='text.secondary'>
                  Inga intressenter.
                </Typography>
              ) : (
                data.stakeholders.map((s) => (
                  <Card key={s.id} variant='outlined'>
                    <CardContent>
                      <Typography variant='subtitle1'>
                        {s.organizationName ||
                          `${s.firstName ?? ""} ${s.lastName ?? ""}`.trim() ||
                          "—"}
                      </Typography>
                      <Typography variant='caption' color='text.secondary'>
                        {s.role} · {s.externalIdType}
                      </Typography>
                      <Box sx={{ ...gridSx, mt: 0.5 }}>
                        <Field label='Adress' value={s.address} />
                        <Field label='Postnr' value={s.zipCode} />
                        <Field label='Ort' value={s.city} />
                        {s.contactChannels?.map((c, i) => (
                          <Field
                            key={i}
                            label={c.key ?? "Kontakt"}
                            value={c.value}
                          />
                        ))}
                      </Box>
                    </CardContent>
                  </Card>
                ))
              )}

              <Typography variant='h6'>Bilagor</Typography>
              {data.attachments.length === 0 ? (
                <Typography color='text.secondary'>Inga bilagor.</Typography>
              ) : (
                <Stack spacing={1}>
                  {data.attachments.map((a) => (
                    <Card key={a.id} variant='outlined'>
                      <CardContent
                        sx={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 2,
                          "&:last-child": { pb: 2 },
                        }}
                      >
                        <Box sx={{ minWidth: 0 }}>
                          {attachmentCategoryLabel(a.category) && (
                            <Chip
                              label={attachmentCategoryLabel(a.category)}
                              size='small'
                              color='primary'
                              variant='outlined'
                              sx={{ mb: 0.5 }}
                            />
                          )}
                          <Typography noWrap>{a.fileName ?? a.id}</Typography>
                          <Typography variant='caption' color='text.secondary'>
                            {[
                              a.mimeType,
                              a.fileSize
                                ? `${Math.round(a.fileSize / 1024)} kB`
                                : null,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </Typography>
                        </Box>
                        <Button
                          href={adminAttachmentDownloadUrl(id!, a.id!)}
                          download
                          startIcon={<DownloadOutlined />}
                          sx={{ flexShrink: 0 }}
                        >
                          Ladda ner
                        </Button>
                      </CardContent>
                    </Card>
                  ))}
                </Stack>
              )}
            </Stack>

            <Stack spacing={2}>
              <Paper sx={{ p: 2 }}>
                <Typography variant='h6' sx={{ pb: 1 }}>
                  Handläggare
                </Typography>
                {isDecided && !data.errand.assignedUserId ? (
                  // Decided without a handläggare = the process handled it itself.
                  <>
                    <Typography variant='caption' color='text.secondary'>
                      Automatiserad
                    </Typography>
                    <Typography>
                      {status === "DECIDED"
                        ? "Automatiskt godkänd"
                        : "Automatiskt avslagen"}
                    </Typography>
                  </>
                ) : (
                  <>
                    <Field
                      label='Tilldelad'
                      value={
                        assignedToMe
                          ? `${data.errand.assignedUserId} (du)`
                          : data.errand.assignedUserId
                      }
                    />
                    {!assignedToMe && !isDecided && !readOnly && (
                      <Button
                        variant='contained'
                        color='secondary'
                        fullWidth
                        startIcon={<AssignmentIndOutlined />}
                        disabled={assign.isPending}
                        onClick={assignSelf}
                        sx={{ mt: 1.5 }}
                      >
                        {data.errand.assignedUserId
                          ? "Ta över ärendet"
                          : "Tilldela mig själv"}
                      </Button>
                    )}
                  </>
                )}
              </Paper>

              <Paper sx={{ p: 2 }}>
                <Typography variant='h6' sx={{ pb: 2 }}>
                  Handläggningsprocess
                </Typography>
                <StatusStepper
                  statusHistory={data.statusHistory}
                  createdAt={data.errand.created}
                />
              </Paper>
            </Stack>
          </Box>
        )}
        </Box>

        {id && (
          <DecisionDialog
            errandId={id}
            approved={decisionApproved}
            onClose={() => setDecisionApproved(null)}
            onConfirmed={() => {
              setActionMsg(
                decisionApproved ? "Ärendet godkändes." : "Ärendet avslogs.",
              );
              setDecisionPending(true);
            }}
          />
        )}

        {id && (
          <RevokeDecisionDialog
            errandId={id}
            open={revokeOpen}
            onClose={() => setRevokeOpen(false)}
            onRevoked={() => setActionMsg("Beslutet återkallades.")}
          />
        )}
      </>
    </Wrapper>
  );
}
