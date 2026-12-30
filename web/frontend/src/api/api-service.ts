import axios from 'axios';

/**
 * Axios instance pointed at the BFF. withCredentials so the session cookie
 * is sent with every request.
 */
export const apiService = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '/api',
  withCredentials: true,
});

export interface CitizenInfo {
  givenname?: string | null;
  lastname?: string | null;
  gender?: string | null;
  address?: string | null;
  postalCode?: string | null;
  city?: string | null;
  municipality?: string | null;
  realEstateDescription?: string | null;
}

export interface PortalPersonData {
  personid?: string;
  givenname?: string | null;
  lastname?: string | null;
  fullname?: string | null;
  address?: string | null;
  postalCode?: string | null;
  city?: string | null;
  workPhone?: string | null;
  mobilePhone?: string | null;
  extraMobilePhone?: string | null;
  aboutMe?: string | null;
  email?: string | null;
  mailNickname?: string | null;
  company?: string | null;
  companyId?: number;
  orgTree?: string | null;
  referenceNumber?: string | null;
  isManager?: boolean;
  loginName?: string | null;
  fullOrgTree?: string | null;
}

export interface Me {
  type: 'citizen' | 'admin';
  name: string;
  /** When the session expires (ISO) — drives the inactivity-warning snackbar. */
  sessionExpiresAt?: string;
  maskedPersonNumber?: string;
  // Admin (SAML / Test SSO) fields
  username?: string;
  email?: string;
  groups?: string[];
  /** Authorization role: 'editor' (full) or 'viewer' (read-only). */
  role?: 'editor' | 'viewer';
  // Admin: full employee record from Employee 2.0
  employee?: PortalPersonData | null;
  // Citizen (Citizen 3.0) fields
  citizen: CitizenInfo | null;
}

/** Förbundet som installationen tillhör, från forbund/<förbund>.yml. */
export interface Forbund {
  namn: string;
  formelltNamn: string;
  inloggningsknapp: string;
  kommuner: string[];
  /** Utvecklingsmiljön, med påhittade uppgifter. */
  demo: boolean;
  /** Har förbundet en egen logotyp? */
  logotyp: boolean;
  sotningsfrister: {
    kalla?: { text: string; adress: string };
    grupper: { rubrik: string; objekt: { namn: string; frist: string }[] }[];
  };
}

export async function fetchForbund(): Promise<Forbund> {
  return (await apiService.get<Forbund>('/forbund')).data;
}

export async function fetchMe(): Promise<Me> {
  const { data } = await apiService.get<Me>('/me');
  return data;
}

/** Renew the session ("stanna kvar"); returns the new expiry (ISO). */
export async function sessionKeepAlive(): Promise<{ sessionExpiresAt?: string }> {
  const { data } = await apiService.post<{ sessionExpiresAt?: string }>('/session/keepalive');
  return data;
}

// ---- Test SSO (mocked admin login) ----

export interface TestSsoUser {
  id: number;
  name: string;
  role: 'editor' | 'viewer';
}

/** Whether the admin login should offer the Test-SSO button. */
export async function fetchTestSsoConfig(): Promise<{ enabled: boolean; passwordRequired?: boolean }> {
  const { data } = await apiService.get<{ enabled: boolean; passwordRequired?: boolean }>('/admin/test-login/config');
  return data;
}

/** The selectable mock handläggare. */
export async function fetchTestSsoUsers(): Promise<TestSsoUser[]> {
  const { data } = await apiService.get<{ users: TestSsoUser[] }>('/admin/test-login/options');
  return data.users;
}

/** Log in as a mock handläggare with the shared password. */
export async function testSsoLogin(userId: number, password: string): Promise<void> {
  await apiService.post('/admin/test-login', { userId, password });
}

// ---- Engagements (firmatecknare / egen firma) ----

export interface Engagement {
  organizationNumber: string;
  name: string;
  isAuthorizedSignatory: boolean;
  isSoleTrader: boolean;
}

export async function fetchEngagements(): Promise<Engagement[]> {
  const { data } = await apiService.get<Engagement[]>('/citizen/engagements');
  return data;
}

// ---- Errands (egensotning v2.2) ----

export interface Errand {
  id?: string;
  errandNumber?: string;
  typeSlug?: string;
  title?: string;
  status?: string;
  description?: string;
  priority?: string;
  reporterUserId?: string;
  assignedUserId?: string;
  applicantEmail?: string;
  created?: string;
  modified?: string;
  touched?: string;
  // Egensotning validity window — only populated for decided errands in the
  // citizen errand list (used by "Mina beslut").
  validFrom?: string;
  validUntil?: string;
  revokedAt?: string;
}

export interface ContactChannel {
  key?: string;
  value?: string;
}

export interface Stakeholder {
  id?: string;
  externalId?: string;
  externalIdType?: string;
  role?: string;
  firstName?: string;
  lastName?: string;
  organizationName?: string;
  address?: string;
  zipCode?: string;
  city?: string;
  country?: string;
  contactChannels?: ContactChannel[];
}

export interface Sotningsobjekt {
  id?: string;
  typ?: string;
  fabrikat?: string;
  tillverkningsar?: number;
  bransleslag?: string;
  branslemangd?: string;
  sotningsintervallVeckor?: number;
}

export interface EgensotningDetails {
  bilagaPresent?: boolean;
  registeredAtProperty?: boolean;
  reapplicationOk?: boolean;
  lastOutcome?: string;
  manualReviewReason?: string;
  lastVerifiedAt?: string;
  supplementNeeds?: string[];
  // Eneo (LLM) document validation (on the AUTO_APPROVE branch). The detail is
  // handläggare-only (the BFF strips it from citizen responses).
  documentsValid?: boolean;
  documentValidationDetail?: string;
  documentValidatedAt?: string;
  personnummer?: string;
  fastighetsbeteckning?: string;
  propertyAddress?: string;
  // Ownership declaration carried over from the application.
  ownsProperty?: boolean;
  ownershipMotivation?: string;
  appliesForOtherProperty?: boolean;
  motivering?: string;
  // Validity window of a granted egensotning + revocation bookkeeping.
  validFrom?: string;
  validUntil?: string;
  reminderSentAt?: string;
  revokedAt?: string;
  revocationReason?: string;
}

export interface Decision {
  id?: string;
  decisionType?: string;
  value?: string;
  description?: string;
  createdBy?: string;
  created?: string;
}

export interface StatusHistoryEntry {
  id?: string;
  fromStatus?: string;
  toStatus?: string;
  changedBy?: string;
  changedAt?: string;
}

export interface Note {
  id?: string;
  body?: string;
  author?: string;
  created?: string;
}

export type AttachmentCategory =
  | 'DELEGATION'
  | 'COMPETENCE'
  | 'BRANDSKYDDSKONTROLL'
  | 'UTBILDNINGSINTYG'
  | 'DECISION'
  | 'OTHER';

export interface Attachment {
  id?: string;
  fileName?: string;
  mimeType?: string;
  fileSize?: number;
  category?: AttachmentCategory;
  created?: string;
}

/** Tillstånd för brandfarlig eller explosiv vara: typens uppgifter och varor. */
export interface TillstandDetails {
  typAvHantering?: string;
  verksamhetstyp?: string;
  anlaggningTyp?: string;
  isProxy?: boolean;
  proxy?: boolean;
  fastighetsbeteckning?: string;
  handlingLocationAddress?: string;
  handlingLocationZipCode?: string;
  handlingLocationCity?: string;
}
export interface TillstandVara {
  id?: string;
  hazardClass?: string;
  category?: string;
  productName?: string;
  quantity?: number;
  quantityUnit?: string;
  storageType?: string;
  storageLocation?: string;
  flashPoint?: number;
}

export interface TillstandHandelse {
  typ: string;
  tid: string;
  av?: string;
  avNamn?: string;
  datum?: string;
  text?: string;
  utfall?: string;
  utfallKod?: string;
  villkor?: string;
  motivering?: string;
  godkand?: boolean;
  personId?: string;
  personNamn?: string;
  roll?: string;
  avsynKravs?: boolean;
  referens?: string;
  granskare?: string;
  bilagor?: TillstandHandling[];
  sistaDatum?: string;
  avsynUtfall?: "INGA_BRISTER" | "BRISTER" | "ALLVARLIGA";
  paverkarInte?: boolean;
}
export interface TillstandTillagg {
  subtyp?: string;
  koordinater?: { n: string; e: string };
  forvaring?: string;
  varor?: { productName: string; typ?: string; pyrokategori?: string; nettovikt?: number; samhanteringsgrupp?: string }[];
}
export interface TillstandRad {
  id?: string;
  errandId?: string;
  errandNumber?: string;
  typeSlug?: string;
  foretag?: string;
  organisationsnummer?: string;
  validFrom?: string;
  validUntil?: string;
  conditions?: string;
  status?: string;
  dagarKvar?: number | null;
}
export async function hamtaTillstand(roll: 'admin' | 'citizen'): Promise<TillstandRad[]> {
  const { data } = await apiService.get<TillstandRad[]>(roll === 'admin' ? '/admin/tillstand' : '/citizen/tillstand');
  return data ?? [];
}
export interface TillstandHandling {
  id: string;
  namn: string;
}
export interface TillstandRemiss {
  bilagor?: TillstandHandling[];
  svarBilagor?: TillstandHandling[];
  id?: string;
  instans?: string;
  recipient?: string;
  sentAt?: string;
  dueAt?: string;
  responseText?: string;
  status?: string;
  /** Om remissen har lämnat tjänsten. SIMULERAD: kopplingen till mottagaren är simulerad och inget har skickats. */
  utskick?: "REGISTRERAD" | "SIMULERAD" | "SKICKAD";
}
export interface TillstandPermit {
  id?: string;
  permitType?: string;
  validFrom?: string;
  validUntil?: string;
  conditions?: string;
  status?: string;
}
export interface TillstandLage {
  fullstandigDatum: string | null;
  forlangning: { datum: string; text: string } | null;
  forelaggandeKomplettering: { text: string; sistaDatum: string; passerat: boolean } | null;
  anlaggning: "NY" | "BEFINTLIG";
  koppladTillsyn: { id: string; nummer?: string; status?: string; beslutad?: boolean; protokoll?: boolean; utfall?: string } | null;
  tillsynUndantag: string | null;
  beslutsdokument: Record<string, TillstandHandling>;
  fristDatum: string | null;
  dagarKvar: number | null;
  kompletteringBegard: boolean;
  remisser: TillstandRemiss[];
  platsbesok: { bokat: string | null; genomfort: boolean; text?: string; bilagor: TillstandHandling[] };
  komplettering: { text: string; begard: string } | null;
  kompletteringInkom: string | null;
  handlingar: Record<string, { sammanhang: string; typ?: string; remissId?: string }>;
  tillagg: TillstandTillagg | null;
  provningar: Record<string, TillstandHandelse>;
  beslut: TillstandHandelse | null;
  uppfoljning: { avsynKravs: boolean; avsyning: TillstandHandelse | null; natev: TillstandHandelse | null };
  kraverGranskningVid: string[];
  forslag: TillstandHandelse | null;
  senasteGranskning: TillstandHandelse | null;
  tillstand: TillstandPermit[];
  /** Vad som måste vara klart innan bifall kan beslutas. */
  saknasForBifall: string[];
  beslutad: boolean;
  handelser: TillstandHandelse[];
}

/** Ett handläggningssteg för ett tillstånd (Nytt i tjänsten). */
export async function tillstandSteg(errandId: string, steg: string, body: Record<string, unknown> = {}): Promise<void> {
  await apiService.post(`/admin/tillstand/${errandId}/${steg}`, body);
}

/** Ett handläggningssteg med filer: fälten skickas som text, filerna som `files`. */
export async function tillstandStegMedFiler(errandId: string, steg: string, falt: Record<string, string>, filer: File[]): Promise<void> {
  const form = new FormData();
  for (const [k, v] of Object.entries(falt)) form.append(k, v);
  for (const f of filer) form.append('files', f);
  await apiService.post(`/admin/tillstand/${errandId}/${steg}`, form);
}

/** Handläggaren lägger till handlingar i ärendet, med typ av handling. */
export async function laggTillHandlingar(errandId: string, typ: string, filer: File[]): Promise<void> {
  const form = new FormData();
  form.append('typ', typ);
  for (const f of filer) form.append('files', f);
  await apiService.post(`/admin/errands/${errandId}/handlingar`, form);
}

/** En notis eller bevakning, med ärendets nummer och rubrik. */
export interface Notis {
  id?: string;
  errandId?: string;
  description?: string;
  created?: string;
  acknowledged?: boolean;
  bevakning?: boolean;
  errandNumber?: string;
  errandTitle?: string;
  typeSlug?: string;
}
export async function hamtaNotiser(roll: 'admin' | 'citizen'): Promise<Notis[]> {
  const { data } = await apiService.get<Notis[]>(roll === 'admin' ? '/admin/notifications' : '/citizen/notifications');
  return data ?? [];
}
export async function kvitteraNotiser(roll: 'admin' | 'citizen', errandId: string): Promise<void> {
  await apiService.put(roll === 'admin' ? `/admin/notifications/${errandId}/kvittera` : `/citizen/errands/${errandId}/notifications/acknowledged`);
}

export interface Remissregler {
  polisensEpost: string;
  /** Regeln i anläggningens kommun. Saknas när kommunen är okänd. */
  kommun?: { mottagare: string; allaArenden: boolean; kopiaAvBeslut: boolean; anvisning: string };
}

export interface ErrandDetail {
  /** Länsstyrelsen som ärendets beslut överklagas till. */
  lansstyrelse: string;
  sekretess?: Sekretess | null;
  arendefunktioner?: Arendefunktioner;
  overklaganden?: { id?: string; errandNumber?: string }[];
  anlaggningNu?: Record<string, unknown> | null;
  handelser?: (TillsynHandelse & Record<string, unknown>)[];
  tillsynLage?: TillsynLage | null;
  tillsynSamrad?: { foreslas: boolean; remisser: TillstandRemiss[] };
  anlaggning?: { id: string; namn: string; kommun?: string } | null;
  tillstand?: { details: TillstandDetails | null; goods: TillstandVara[] } | null;
  tillstandLage?: TillstandLage | null;
  /** Vart remisser skickas (bara till handläggare). */
  remissregler?: Remissregler;
  tillstandBeslut?: TillstandPermit[];
  tillstandKomplettering?: { text: string; begard: string } | null;
  tillstandTillagg?: TillstandTillagg | null;
  tillstandDokument?: { id?: string; fileName?: string; typ: string; datum: string | null }[];
  tillstandBeslutSenast?: string | null;
  errand: Errand;
  details: EgensotningDetails | null;
  sotningsobjekt: Sotningsobjekt[];
  stakeholders: Stakeholder[];
  attachments: Attachment[];
  statusHistory: StatusHistoryEntry[];
  decisions: Decision[];
  notes: Note[];
}

export interface PagingMeta {
  page?: number;
  limit?: number;
  count?: number;
  totalRecords?: number;
  totalPages?: number;
}

export interface FindErrandsResponse {
  errands?: Errand[];
  _meta?: PagingMeta;
}

export interface SotningsobjektInput {
  id?: string; // present when editing an existing object
  typ: string;
  fabrikat?: string;
  tillverkningsar?: number;
  bransleslag?: string;
  branslemangd?: string;
  sotningsintervallVeckor?: number;
}

export interface EgensotningApplicationInput {
  applicantEmail: string;
  fastighetsbeteckning: string;
  sotningsobjekt: SotningsobjektInput[];
  propertyAddress?: string;
  ownsProperty?: boolean;
  ownershipMotivation?: string;
  appliesForOtherProperty?: boolean;
  applicantFirstName?: string;
  applicantLastName?: string;
  applicantAddress?: string;
  applicantZipCode?: string;
  applicantCity?: string;
  applicantCountry?: string;
  applicantPhone?: string;
  description?: string;
}

/** The two typed attachments an egensotning application must include. */
export interface ApplicationAttachments {
  brandskyddskontroll: File;
  utbildningsintyg: File;
}

/**
 * Single-call submission: the JSON `application` part + the two typed file parts
 * `brandskyddskontroll` and `utbildningsintyg` (the server tags each with its
 * matching category). `application` is sent as a plain text field so the BFF
 * reads it via @BodyParam.
 */
export async function submitApplication(
  application: EgensotningApplicationInput,
  attachments: ApplicationAttachments,
): Promise<{ id: string }> {
  const form = new FormData();
  form.append('application', JSON.stringify(application));
  form.append('brandskyddskontroll', attachments.brandskyddskontroll);
  form.append('utbildningsintyg', attachments.utbildningsintyg);
  const { data } = await apiService.post<{ id: string }>('/citizen/applications', form);
  return data;
}

/** Server-side filter/search params for the errand lists (built from the filter bar). */
export interface ErrandListParams {
  status?: string; // CSV of raw statuses
  title?: string;
  applicant?: string;
  from?: string; // YYYY-MM-DD
  to?: string; // YYYY-MM-DD
  typeSlug?: string;
}

export async function fetchMyErrands(params: ErrandListParams = {}): Promise<Errand[]> {
  const { data } = await apiService.get<Errand[]>('/citizen/errands', { params });
  return data;
}

/** Citizen UI config (e.g. how many days before expiry to warn). */
export async function fetchCitizenConfig(): Promise<{ validityWarningDays: number }> {
  const { data } = await apiService.get<{ validityWarningDays: number }>('/citizen/config');
  return data;
}

export async function fetchAdminErrands(
  page = 0,
  size = 200,
  params: ErrandListParams = {},
): Promise<FindErrandsResponse> {
  const { data } = await apiService.get<FindErrandsResponse>('/admin/errands', {
    params: { page, size, ...params },
  });
  return data;
}

// ---- Statistics (admin workflow overview) ----

export interface StatusCount {
  status?: string;
  count?: number;
}

export interface HandlaggareCount {
  handlaggare?: string;
  count?: number;
}

export interface Statistics {
  total?: number;
  byStatus?: StatusCount[];
  byHandlaggare?: HandlaggareCount[];
  unassigned?: number;
  decidedCount?: number;
  averageHandlaggningstidSeconds?: number;
}

/** Workflow statistics for one errand type (defaults to egensotning), optional date range. */
export async function fetchAdminStatistics(
  typeSlug?: string,
  from?: string,
  to?: string,
): Promise<Statistics> {
  const { data } = await apiService.get<Statistics>('/admin/statistics', {
    params: { typeSlug, from, to },
  });
  return data;
}

export async function fetchCitizenErrand(id: string): Promise<ErrandDetail> {
  const { data } = await apiService.get<ErrandDetail>(`/citizen/errands/${id}`);
  return data;
}

/** Citizen supplements an errand awaiting completion: upload file(s) + re-verify. */
export async function supplementErrand(id: string, files: File[]): Promise<void> {
  const form = new FormData();
  for (const file of files) form.append('files', file);
  await apiService.post(`/citizen/errands/${id}/supplement`, form);
}

export async function fetchAdminErrand(id: string): Promise<ErrandDetail> {
  const { data } = await apiService.get<ErrandDetail>(`/admin/errands/${id}`);
  return data;
}

/** Admin approves/rejects an errand in manual review, with optional decision text. */
export async function adminDecision(id: string, approved: boolean, decisionText?: string): Promise<void> {
  await apiService.post(`/admin/errands/${id}/decision`, { approved, decisionText });
}

/** Render the decision document as HTML for the confirmation dialog preview. */
export async function decisionPreview(
  id: string,
  approved: boolean,
  decisionText?: string,
): Promise<{ html: string }> {
  const { data } = await apiService.post<{ html: string }>(`/admin/errands/${id}/decision/preview`, {
    approved,
    decisionText,
  });
  return data;
}

/** Admin assigns themselves as handläggare for an errand. */
export async function assignErrand(id: string): Promise<void> {
  await apiService.post(`/admin/errands/${id}/assign`, {});
}

/** Admin (editor) revokes a granted egensotning, with a required reason. */
export async function revokeDecision(id: string, reason: string): Promise<void> {
  await apiService.post(`/admin/errands/${id}/decision/revoke`, { reason });
}

const baseUrl = () => apiService.defaults.baseURL ?? '/api';

/** Ansökan om tillstånd för explosiv eller brandfarlig vara, med bilagor. Returnerar ärendets id. */
export async function submitTillstand(
  slag: 'explosiv-vara' | 'brandfarlig-vara',
  application: Record<string, unknown>,
  files: File[],
): Promise<string> {
  const form = new FormData();
  form.append('application', JSON.stringify(application));
  for (const f of files) form.append('files', f);
  const { data } = await apiService.post<{ id: string }>(`/citizen/applications/${slag}`, form);
  return data.id;
}

export function citizenAttachmentDownloadUrl(errandId: string, attachmentId: string): string {
  return `${baseUrl()}/citizen/errands/${errandId}/attachments/${attachmentId}/file`;
}

export function adminAttachmentDownloadUrl(errandId: string, attachmentId: string): string {
  return `${baseUrl()}/admin/errands/${errandId}/attachments/${attachmentId}/file`;
}

export function citizenDecisionPdfUrl(errandId: string): string {
  return `${baseUrl()}/citizen/errands/${errandId}/decision/pdf`;
}

export function adminDecisionPdfUrl(errandId: string): string {
  return `${baseUrl()}/admin/errands/${errandId}/decision/pdf`;
}

// ---- Anläggningsregistret och kundbilden (Nytt i tjänsten) ----

export interface AnlaggningRad {
  id: string;
  namn: string;
  tidigareNamn: string[];
  typ: string;
  adress: string;
  fastighet: string;
  kommun: string;
  lagar: string[];
  klass: string;
  grund: string;
  nyttjanderattshavare: string;
  orgnr: string;
  fastighetsagare: string;
  senasteTillsyn: string | null;
  frist: string;
  skal: string;
  nastaTillsyn: string | null;
  passerad: boolean;
  status: string;
}
export interface Verksamhetstyp { namn: string; intervall: number | null }
export interface AnlaggningLista {
  anlaggningar: AnlaggningRad[];
  antalPerKlass: { klass: string; antal: number }[];
  kommuner: string[];
  typer: Verksamhetstyp[];
}
export interface AnlaggningPart {
  id: string; roll: string; rollText: string; namn: string; idnr: string; typ: 'PERSON' | 'ORG'; fran: string; till?: string | null; lage: 'NUVARANDE' | 'KOMMANDE' | 'TIDIGARE';
}
export interface AnlaggningDetalj {
  id: string;
  namn: string;
  tidigareNamn: { namn: string; till: string }[];
  typ: string;
  lagar: string[];
  kommun: string;
  adress: string;
  fastigheter: { beteckning: string; byggnader: string[] }[];
  byggar?: number | null;
  koordinater?: { n: string; e: string } | null;
  senasteTillsyn: string | null;
  status: string;
  grund: { bilaga: number[]; lokal?: string; farlig?: string };
  grundText: string;
  klass: string;
  frist: { ar: number | null; text: string; avviker: boolean; skal: string; kraverSkal: boolean; nasta: string | null; passerad: boolean };
  parter: AnlaggningPart[];
  sotningsobjekt: { id: string; beskrivning: string; fastighet: string; byggnad?: string }[];
  arenden: { id: string; errandNumber?: string; title?: string; typeSlug?: string; status?: string; created?: string }[];
  tillstand: (TillstandPermit & { errandId?: string; errandNumber?: string; typeSlug?: string })[];
  andraSystem: { system: string; arende: string; text: string }[];
  logg: { tid: string; av: string; handelse: string; falt?: string; fore?: string; efter?: string; arende?: string }[];
  bilagan: Record<string, string>;
  chef: boolean;
  avvikandeFrist?: { ar: number | null; skal: string } | null;
  sekretess?: { niva: number; skal: string; av: string; avNamn?: string; tid: string } | null;
  pagaendeAndringar: { id: string; errandNumber?: string; title?: string }[];
}
export const hamtaAnlaggningar = async (f: Record<string, string>) =>
  (await apiService.get<AnlaggningLista>('/admin/anlaggningar', { params: Object.fromEntries(Object.entries(f).filter(([, v]) => v)) })).data;
export const anlaggningExportUrl = (f: Record<string, string>) =>
  `${baseUrl()}/admin/anlaggningar/export?${new URLSearchParams(Object.fromEntries(Object.entries(f).filter(([, v]) => v))).toString()}`;
export const hamtaAnlaggning = async (id: string) => (await apiService.get<AnlaggningDetalj>(`/admin/anlaggningar/${id}`)).data;
export const andraAnlaggningsstatus = async (id: string, body: { status: string; motivering: string; nyttNamn?: string }) =>
  apiService.post(`/admin/anlaggningar/${id}/status`, body);
export const raderaAnlaggning = async (id: string) => apiService.delete(`/admin/anlaggningar/${id}`);
export const hamtaVerksamhetstyper = async () => (await apiService.get<{ typer: Verksamhetstyp[]; chef: boolean }>('/admin/verksamhetstyper')).data;
export const andraIntervall = async (namn: string, intervall: number | null) =>
  (await apiService.put<{ antal: number }>(`/admin/verksamhetstyper/${encodeURIComponent(namn)}`, { intervall })).data;
export const jamforLagfarnaAgare = async (id: string) =>
  (await apiService.get<{ beteckning: string; lagfarna: { namn: string; idnr: string }[]; iRegistret: { namn: string; idnr: string }[]; stammer: boolean }[]>(`/admin/anlaggningar/${id}/lagfarna-agare`)).data;
export const sokFastighet = async (q: string) => (await apiService.get<{ beteckning: string }[]>('/admin/fastigheter/sok', { params: { q } })).data;
export const hamtaOrganisation = async (idnr: string) =>
  (await apiService.get<{
    idnr: string; namn: string;
    bolag: { name?: string; address?: string; form?: string; sniText?: string } | null;
    anlaggningar: { id: string; namn: string; typ: string; kommun: string; status: string; roller: { roll: string; fran: string; till?: string | null; lage: string }[] }[];
  }>(`/admin/organisationer/${encodeURIComponent(idnr)}`)).data;

// ---- Tillsyn (Nytt i tjänsten) ----

export interface TillsynBrist { punktId?: string; id: string; beskrivning: string; omrade?: string; lagrum?: string; bilagor?: TillstandHandling[]; tid: string; av?: string }
export interface TillsynHandelse {
  typ: string; tid: string; av?: string; avNamn?: string; datum?: string; text?: string; lagar?: string[]; subtyp?: string; anlaggningId?: string;
  punkter?: { id: string; resultat: 'OK' | 'BRIST' | 'EJ_AKTUELLT'; anteckning?: string }[]; narvarande?: string; frist?: string;
  bilagor?: TillstandHandling[]; utfallKod?: string; motivering?: string; krav?: { bristId: string; krav: string; atgardstid: string }[]; godkand?: boolean; granskare?: string;
  belopp?: string; bristId?: string; utanKommunicering?: string; stod?: string; sammanhang?: string;
}
export interface TillsynUppfoljning {
  bristId: string; krav?: string; atgardstid?: string; passerad: boolean; lage: 'OPPEN' | 'INSKICKAD' | 'GODKAND' | 'EJ_GODTAGEN';
  atgard?: TillsynHandelse | null; bedomning?: TillsynHandelse | null;
}
export interface TillsynLage {
  start: TillsynHandelse | null;
  lagar: string[];
  platsbesok: { bokat: string | null; utanBesok: string | null };
  protokoll: TillsynHandelse | null;
  brister: TillsynBrist[];
  kommunicering: TillsynHandelse | null;
  yttranden: TillsynHandelse[];
  forslag: TillsynHandelse | null;
  senasteGranskning: TillsynHandelse | null;
  beslut: TillsynHandelse | null;
  uppfoljning: TillsynUppfoljning[];
  vitesforslag: TillsynHandelse | null;
  avslut: TillsynHandelse | null;
  kommuniceringPasserad: boolean;
  okommunicerade: string[];
  /** Vad som hindrar föreläggande, förbud och återkallelse. */
  beslutshinder: string | null;
  utskick: TillsynHandelse | null;
  checklista: { omrade: string; punkter: { id: string; text: string; slag: string }[] }[];
  utfall: Record<string, { text: string; granskas: boolean; uppfoljning: boolean; baraLbe?: boolean }>;
}
export async function startaTillsyn(anlId: string, body: { lagar: string[]; subtyp: string; planerat?: string; anledning?: string }): Promise<string> {
  const { data } = await apiService.post<{ id: string }>(`/admin/anlaggningar/${anlId}/tillsyn`, body);
  return data.id;
}
export async function tillsynSteg(id: string, steg: string, body: Record<string, unknown> = {}): Promise<void> {
  await apiService.post(`/admin/tillsyn/${id}/${steg}`, body);
}
export async function tillsynBrist(id: string, falt: Record<string, string>, filer: File[]): Promise<void> {
  const form = new FormData();
  for (const [k, v] of Object.entries(falt)) form.append(k, v);
  for (const f of filer) form.append('files', f);
  await apiService.post(`/admin/tillsyn/${id}/brister`, form);
}
export async function tillsynBristFoto(id: string, bristId: string, filer: File[]): Promise<void> {
  const form = new FormData();
  for (const f of filer) form.append('files', f);
  await apiService.post(`/admin/tillsyn/${id}/brister/${bristId}/foto`, form);
}
export async function tillsynAtgard(id: string, bristId: string, text: string, filer: File[]): Promise<void> {
  const form = new FormData();
  form.append('text', text);
  for (const f of filer) form.append('files', f);
  await apiService.post(`/citizen/tillsyn/${id}/atgard/${bristId}`, form);
}
export async function tillsynYttrande(id: string, text: string, filer: File[]): Promise<void> {
  const form = new FormData();
  form.append('text', text);
  for (const f of filer) form.append('files', f);
  await apiService.post(`/citizen/tillsyn/${id}/yttrande`, form);
}

// ---- Remissyttrande, tips och dokumentation (Nytt i tjänsten) ----

const formular = (falt: Record<string, string>, filer: File[]) => {
  const form = new FormData();
  for (const [k, v] of Object.entries(falt)) form.append(k, v);
  for (const f of filer) form.append('files', f);
  return form;
};
export async function registreraRemiss(anlId: string, falt: Record<string, string>, filer: File[]): Promise<string> {
  return (await apiService.post<{ id: string }>(`/admin/anlaggningar/${anlId}/remiss`, formular(falt, filer))).data.id;
}
export async function hamtaAotRemiss(anlId: string): Promise<string> {
  return (await apiService.post<{ id: string }>(`/admin/anlaggningar/${anlId}/remiss-aot`, {})).data.id;
}
export async function dokumenteraHandelse(anlId: string, falt: Record<string, string>, filer: File[]): Promise<string> {
  return (await apiService.post<{ id: string }>(`/admin/anlaggningar/${anlId}/handelse`, formular(falt, filer))).data.id;
}
export async function remissPlatsbesok(id: string, falt: Record<string, string>, filer: File[]): Promise<void> {
  await apiService.post(`/admin/remiss/${id}/platsbesok`, formular(falt, filer));
}
export async function remissYttrande(id: string, body: { utfall: string; villkor?: string; motivering: string }): Promise<void> {
  await apiService.post(`/admin/remiss/${id}/yttrande`, body);
}
export async function tipsBedomning(id: string, body: { utfall: string; motivering: string; lagar?: string[] }): Promise<{ tillsynId?: string }> {
  return (await apiService.post<{ tillsynId?: string }>(`/admin/tips/${id}/bedomning`, body)).data;
}
export async function avslutaDokumentation(id: string): Promise<void> {
  await apiService.post(`/admin/dokumentation/${id}/avsluta`, {});
}
export interface Insatsrapport { nummer: string; datum: string; handelse: string; plats: string; forlopp: string; iakttagelser: string; insatsledare: string }
export async function hamtaInsatsrapport(nr: string): Promise<Insatsrapport> {
  return (await apiService.get<Insatsrapport>(`/admin/insatsrapporter/${encodeURIComponent(nr)}`)).data;
}

// ---- Nollställ demodata (bara i prototypen) ----
export async function demoInfo(): Promise<{ kanNollstalla: boolean }> {
  return (await apiService.get<{ kanNollstalla: boolean }>('/admin/demo')).data;
}
export async function nollstallDemodata(): Promise<{ borttagna: number; misslyckade: number }> {
  return (await apiService.post<{ borttagna: number; misslyckade: number }>('/admin/demo/nollstall', {})).data;
}

// ---- Ändringsärende och anmälningar (Nytt i tjänsten) ----
export interface AnmaldPerson { roll: string; namn: string; pnr: string; befintlig?: boolean }
export async function anmalAndring(anlId: string, body: { subtyp: string; anmalare: string; inkomVia: string; text: string; personer?: AnmaldPerson[] }): Promise<string> {
  return (await apiService.post<{ id: string }>(`/admin/anlaggningar/${anlId}/andring`, body)).data.id;
}
export async function anmalanFranMinaSidor(body: { tillstandErrandId: string; personer: AnmaldPerson[]; text?: string }): Promise<string> {
  return (await apiService.post<{ id: string }>('/citizen/anmalan', body)).data.id;
}
export async function andringSteg(id: string, steg: string, body: Record<string, unknown>): Promise<void> {
  await apiService.post(`/admin/andring/${id}/${steg}`, body);
}

// ---- Överklagan (Nytt i tjänsten) ----
const overklagForm = (falt: Record<string, string>, filer: File[]) => {
  const form = new FormData();
  for (const [k, v] of Object.entries(falt)) form.append(k, v);
  for (const f of filer) form.append('files', f);
  return form;
};
export async function overklagaBeslut(errandId: string, text: string, filer: File[], beslutId?: string): Promise<string> {
  return (await apiService.post<{ id: string }>(`/citizen/errands/${errandId}/overklaga`, overklagForm(beslutId ? { text, beslutId } : { text }, filer))).data.id;
}
export async function registreraOverklagande(errandId: string, falt: Record<string, string>, filer: File[]): Promise<string> {
  return (await apiService.post<{ id: string }>(`/admin/errands/${errandId}/overklagande`, overklagForm(falt, filer))).data.id;
}
export async function hamtaGranskare(): Promise<{ username: string; namn: string }[]> {
  return (await apiService.get<{ username: string; namn: string }[]>(`/admin/overklagan-granskare`)).data;
}
export async function overklaganSteg(id: string, steg: string, body: Record<string, unknown>): Promise<void> {
  await apiService.post(`/admin/overklagan/${id}/${steg}`, body);
}
export async function registreraDom(id: string, falt: Record<string, string>, filer: File[]): Promise<void> {
  await apiService.post(`/admin/overklagan/${id}/dom`, overklagForm(falt, filer));
}

/** Ett beslut på Mina beslut, med överklagan (Nytt i tjänsten). */
export interface MittBeslut {
  lansstyrelse: string;
  errandId: string;
  beslutId?: string;
  pdfBilaga?: { id: string; namn: string } | null;
  ejOverklagbart?: string | null;
  errandNumber?: string;
  title?: string;
  typeSlug?: string;
  utfall: string;
  beslutsdatum: string;
  giltighet: { fran?: string; till?: string; aterkallad?: boolean } | null;
  sistaDagOverklagan: string | null;
  kanOverklagas: boolean;
  overklaganden: { id?: string; errandNumber?: string; status?: string }[];
}
export async function hamtaMinaBeslut(): Promise<MittBeslut[]> {
  return (await apiService.get<MittBeslut[]>('/citizen/beslut')).data ?? [];
}

// ---- Funktioner i alla ärenden (Nytt i tjänsten) ----
export interface Arendefunktioner {
  svarSenast: string | null;
  tid: { poster: { tid: string; datum?: string; minuter: number; aktivitet?: string; avNamn?: string }[]; totaltMinuter: number; handlaggningsdagar: number; vantedagar: number } | null;
  meddelanden: { tid: string; riktning: 'IN' | 'UT'; text: string; avNamn?: string; bilagor: { id: string; namn: string }[]; sparade: string[] }[];
  logg: { tid: string; vem: string; vad: string }[] | null;
  frist: { datum: string; text: string } | null;
  ny: boolean;
  kanLaggaTillBilagor: boolean;
  aterkallelseForslag: { orsak: string; tid: string } | null;
  debiteringKlar: boolean;
}
export interface ArbetskoRad {
  id: string; errandNumber?: string; title?: string; typeSlug?: string; typ?: string; status?: string; ny: boolean; handlaggare: string | null;
  created?: string; anlaggning: { id: string; namn: string } | null; frist: { datum: string; text: string } | null;
  sekretess?: number | null; dold?: boolean;
}
export async function hamtaArbetsko(f: Record<string, string>): Promise<ArbetskoRad[]> {
  return (await apiService.get<ArbetskoRad[]>('/admin/arbetsko', { params: Object.fromEntries(Object.entries(f).filter(([, v]) => v)) })).data ?? [];
}
export async function sattSvarSenast(id: string, datum: string): Promise<void> {
  await apiService.post(`/admin/errands/${id}/svar-senast`, { datum });
}
export async function registreraTid(id: string, body: { datum: string; minuter: number; aktivitet: string }): Promise<void> {
  await apiService.post(`/admin/errands/${id}/tid`, body);
}
export async function skickaMeddelande(roll: 'admin' | 'citizen', id: string, text: string, filer: File[]): Promise<void> {
  const form = new FormData();
  form.append('text', text);
  for (const f of filer) form.append('files', f);
  await apiService.post(`/${roll}/errands/${id}/meddelanden`, form);
}
export async function sparaMeddelandeBilaga(id: string, bilaga: { id: string; namn: string }): Promise<void> {
  await apiService.post(`/admin/errands/${id}/meddelanden/spara`, { bilaga, typ: 'MEJL' });
}

// ---- Sekretess, behörighet, organisation och hjälp (Nytt i tjänsten) ----
export interface Sekretess { niva: number; skal: string; av: string; avNamn?: string; tid: string; kalla: 'ARENDE' | 'ANLAGGNING' }
export interface MinBehorighet {
  sakomraden: string[]; chef: boolean; alla: Record<string, string>; nivaer: Record<string, string>;
  organisation: { namn: string; kortnamn: string; kommuner: string[]; namnrymd: string; kommunkod: string };
}
export async function hamtaMinBehorighet(): Promise<MinBehorighet> {
  return (await apiService.get<MinBehorighet>('/admin/min-behorighet')).data;
}
export async function sekretessmarkera(typ: 'errands' | 'anlaggningar', id: string, niva: number | null, skal: string): Promise<void> {
  await apiService.post(`/admin/${typ}/${id}/sekretess`, { niva, skal });
}
export interface Behorigheter {
  handlaggare: { username: string; namn: string; chef: boolean; las: boolean; sakomraden: string[]; andrad?: string; av?: string }[];
  sakomraden: Record<string, string>;
  organisation: MinBehorighet['organisation'];
}
export async function hamtaBehorigheter(): Promise<Behorigheter> {
  return (await apiService.get<Behorigheter>('/admin/behorigheter')).data;
}
export async function sattBehorighet(username: string, sakomraden: string[]): Promise<void> {
  await apiService.post(`/admin/behorigheter/${username}`, { sakomraden });
}
export interface Processbeskrivning { rubrik: string; steg: string[]; riktlinjer: string[] }
export async function hamtaProcesser(): Promise<Record<string, Processbeskrivning>> {
  return (await apiService.get<{ processer: Record<string, Processbeskrivning> }>('/admin/hjalp')).data.processer;
}
export async function fragaAssistenten(fraga: string, typ?: string): Promise<{ svar: string; kallor: string[]; simulerad?: boolean }> {
  return (await apiService.post<{ svar: string; kallor: string[]; simulerad?: boolean }>('/admin/hjalp/fraga', { fraga, typ })).data;
}

// ---- Sprintens restlista för egen sotning (Nytt i tjänsten) ----
export async function laggTillBilagor(id: string, filer: File[]): Promise<void> {
  const form = new FormData();
  for (const f of filer) form.append('files', f);
  await apiService.post(`/citizen/errands/${id}/bilagor`, form);
}
export async function simuleraBevakning(id: string, handelse: 'FLYTT' | 'BSK_UNDERKAND'): Promise<void> {
  await apiService.post(`/admin/egensotning/${id}/bevakning`, { handelse });
}
export async function beslutaAterkallelse(id: string, bekrafta: boolean, motivering: string): Promise<void> {
  await apiService.post(`/admin/egensotning/${id}/bevakning/beslut`, { bekrafta, motivering });
}

// ---- Fakturering (Nytt i tjänsten, efter MEX-draken) ----
export interface FKontering { costCenter: string; subaccount: string; department: string; activity: string; project?: string; article?: string; counterpart?: string; amount?: number }
export interface FTjanst { id: string; namn: string; beskrivning: string; enhet: 'timme' | 'st'; aPris: number; fastPris: boolean; momskod: string; kontering: FKontering }
export interface FMottagare { namn: string; organizationName?: string; firstName?: string; lastName?: string; legalId?: string; partyId?: string; roll: string; addressDetails: { street: string; postalCode: string; city: string } }
export interface FRad { tjanstId: string; descriptions: string[]; detailedDescriptions: string[]; quantity: number; costPerUnit: number; totalAmount: number; vatCode: string; accountInformation: FKontering[] }
export interface Fakturapost {
  id: string; status: 'NEW' | 'APPROVED' | 'INVOICED' | 'REJECTED'; approvedBy?: string; approved?: string; transferDate: string; recipient: FMottagare;
  invoice: { customerId: string; customerReference: string; ourReference: string; description: string; date: string; totalAmount: number; invoiceRows: FRad[] };
  extraParameters: { errandId: string; errandNumber: string; typeSlug: string; anlaggningId?: string; kommun?: string };
  created: string; modified: string; createdBy: string; rejectionReason?: string; raindance?: { batch: string; datum: string };
}
export interface FaktureringArende { poster: Fakturapost[]; mottagare: FMottagare[]; tjanster: FTjanst[]; via: { part: string; namn: string }[]; ingenDebitering: { motivering: string; av: string; tid: string } | null; klar: boolean; beslutat: boolean }
export interface FakturaFormular {
  mottagare: FMottagare;
  rader: { tjanstId: string; antal: number; aPris?: number; beskrivning?: string; utokad?: string[]; kontering?: Partial<FKontering> }[];
  varReferens: string; kundensReferens?: string; aviseringsdatum: string; avitext: string;
}
export async function hamtaFakturering(id: string): Promise<FaktureringArende> {
  return (await apiService.get<FaktureringArende>(`/admin/errands/${id}/fakturering`)).data;
}
export async function sparaFaktura(errandId: string, f: FakturaFormular, fakturaId?: string): Promise<void> {
  if (fakturaId) await apiService.put(`/admin/fakturor/${fakturaId}`, f);
  else await apiService.post(`/admin/errands/${errandId}/fakturor`, f);
}
export async function fakturaAtgard(fakturaId: string, atgard: 'godkann' | 'avsla' | 'ta-bort', motivering?: string): Promise<void> {
  if (atgard === 'ta-bort') await apiService.delete(`/admin/fakturor/${fakturaId}`);
  else await apiService.post(`/admin/fakturor/${fakturaId}/${atgard}`, { motivering });
}
export async function sattIngenDebitering(id: string, motivering: string | null): Promise<void> {
  await apiService.post(`/admin/errands/${id}/ingen-debitering`, { motivering });
}
export interface FaktureringOversikt { poster: Fakturapost[]; summor: Record<string, number>; batcher: { id: string; datum: string; av: string; antal: number; summa: number }[] }
export async function hamtaFaktureringOversikt(f: Record<string, string>): Promise<FaktureringOversikt> {
  return (await apiService.get<FaktureringOversikt>('/admin/fakturering', { params: Object.fromEntries(Object.entries(f).filter(([, v]) => v)) })).data;
}
export async function skapaRaindance(tom?: string): Promise<{ id: string; antal: number; summa: number }> {
  return (await apiService.post<{ id: string; antal: number; summa: number }>('/admin/fakturering/raindance', { tom })).data;
}
export const raindanceFilUrl = (id: string) => `${baseUrl()}/admin/fakturering/raindance/${id}/fil`;

// ---- Statistik och uppföljning (Nytt i tjänsten) ----
export interface Statistik {
  period: { fran: string; till: string };
  nyckeltal: { oppna: number; inkomna: number; beslut: number; andelInom90: number | null; fakturerat: number };
  tillsyner: { totalt: number; medForelaggande: number; kommuner: string[]; perManad: ({ manad: string } & Record<string, number | string>)[] };
  tillstand: { typ: string; namn: string; inkomna: number; beviljade: number; avslag: number; pagaende: number }[];
  beslutstyper: { namn: string; antal: number }[];
  frist90: { inom: number; utanfor: number; riskerar: { id: string; errandNumber?: string; title?: string; frist: string; dagarKvar: number; handlaggare?: string }[] };
  perHandlaggare: { handlaggare: string; oppna: number; beslut: number; timmar: number; snittDagar: number | null }[] | null;
  fakturerat: { perKommun: { namn: string; fakturerat: number; godkant: number }[]; perBolag: { namn: string; fakturerat: number; godkant: number }[] };
}
export async function hamtaStatistik(f: Record<string, string>): Promise<Statistik> {
  return (await apiService.get<Statistik>('/admin/statistik', { params: Object.fromEntries(Object.entries(f).filter(([, v]) => v)) })).data;
}
export const statistikCsvUrl = (kommun?: string) => `${baseUrl()}/admin/statistik/underlag.csv${kommun ? `?kommun=${encodeURIComponent(kommun)}` : ''}`;
