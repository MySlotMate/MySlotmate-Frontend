/**
 * API service – axios-based, typed envelopes.
 * Every endpoint follows: { success, data, message, error }
 */
import type { PaymentMode } from "~/lib/upi";
import axios, { type AxiosError } from "axios";
import { env } from "~/env";
import { clearStoredAuth, getStoredUserId } from "~/lib/auth-storage";
import type { Utm } from "~/lib/utm";

const BASE: string = env.NEXT_PUBLIC_API_URL;

export interface Envelope<T> {
  success: boolean;
  data: T;
  message?: string;
  error?: string;
}

const api = axios.create({
  baseURL: BASE,
  headers: { "Content-Type": "application/json" },
});

export async function apiFetch<T>(
  path: string,
  config?: Parameters<typeof api.request>[0],
  retried = false,
): Promise<Envelope<T>> {
  try {
    // Always send the caller's token when there is one; an explicit header wins.
    const headers = {
      ...(await currentAuthHeader()),
      ...(config?.headers ?? {}),
    };
    const res = await api.request<Envelope<T>>({
      url: path,
      ...config,
      headers,
    });
    return res.data;
  } catch (err) {
    const axErr = err as AxiosError<Envelope<T>>;
    const data = axErr.response?.data;
    // Prefer the readable message: most errors repeat it in `error`, but some
    // (e.g. host application checks) put a code there instead.
    let msg = data?.message ?? data?.error ?? axErr.message;
    if (axErr.response?.status === 401 && SESSION_DEAD.has(msg)) {
      // A Firebase token can lapse mid-session; refresh once before giving up.
      // Drop any caller-supplied Authorization: it is usually a token cached
      // in component state (useIdToken), and resending it would fail again.
      if (!retried && (await refreshFirebaseToken())) {
        const headers = { ...(config?.headers as Record<string, string>) };
        delete headers.Authorization;
        return apiFetch<T>(path, { ...config, headers }, true);
      }
      msg = await endDeadSession(msg);
    }
    const error = new Error(msg);
    (error as Error & { status: number; data?: Envelope<T> }).status =
      axErr.response?.status ?? 500;
    // Preserve response data for error cases (e.g., 409 conflict may still contain user data)
    if (data) {
      (error as Error & { status: number; data?: Envelope<T> }).data = data;
    }
    throw error;
  }
}

// Only a token the server actively rejects ends the session. A missing or
// malformed header means this client failed to attach one (e.g. Firebase not
// restored yet), which must not log the user out. Other 401s (e.g. a wrong
// event password) are not about the session either.
const SESSION_DEAD = new Set(["invalid or expired token"]);

/** Force-refresh the Firebase ID token; false if there is no Firebase user. */
async function refreshFirebaseToken(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  try {
    const { auth } = await import("~/utils/firebase");
    await auth.authStateReady();
    if (!auth.currentUser) return false;
    await auth.currentUser.getIdToken(true);
    return true;
  } catch {
    return false;
  }
}

/** A signed-in UI whose token the server rejects: log out instead of looping on errors. */
async function endDeadSession(msg: string): Promise<string> {
  if (typeof window === "undefined" || !getStoredUserId()) return msg;
  // Firebase first, then our ids: the other order lets useStoredAuth restore
  // the id from the still-live Firebase session (see lib/signOut.ts).
  const { signOutEverywhere } = await import("~/lib/signOut");
  await signOutEverywhere({ redirect: false });
  return "Your session has expired. Please log in again.";
}

/**
 * Authorization header for the endpoints that now require a signed-in host.
 *
 * Read the token lazily and client-side only: firebase is imported dynamically
 * so this module stays importable during SSR, and the phone-login flow (which
 * has no firebase user) falls back to the token it stored.
 */
export async function currentAuthHeader(): Promise<Record<string, string>> {
  if (typeof window === "undefined") return {};
  try {
    const { auth } = await import("~/utils/firebase");
    // On a fresh page load currentUser is null until Firebase restores the
    // saved session; reading it early sends the request with no token.
    await auth.authStateReady();
    const user = auth.currentUser;
    if (user) return { Authorization: `Bearer ${await user.getIdToken()}` };
  } catch {
    // firebase unavailable — fall through to the stored token
  }
  const stored = localStorage.getItem("msm_auth_token");
  return stored ? { Authorization: `Bearer ${stored}` } : {};
}

/** apiFetch already attaches the caller's token; kept as the name existing helpers use. */
const authedFetch = apiFetch;

/* ------------------------------------------------------------------ */
/*  Auth                                                               */
/* ------------------------------------------------------------------ */

export interface UserDTO {
  id: string;
  auth_uid: string;
  name: string;
  phn_number: string;
  email: string;
  avatar_url: string | null;
  city: string | null;
  account_id: string | null;
  is_verified: boolean;
  is_phone_verified?: boolean;
  verified_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SignUpPayload {
  auth_uid: string;
  email: string;
  name: string;
  phn_number: string;
  avatar_url?: string | null;
}

/** POST /auth/signup — 201 = created, 409 = already exists */
export function signUp(body: SignUpPayload) {
  return apiFetch<UserDTO>("/auth/signup", { method: "POST", data: body });
}

/** GET /users/me?user_id=<uuid> */
export function getMyProfile(userId: string) {
  return apiFetch<UserDTO>("/users/me", { params: { user_id: userId } });
}

/* ── Aadhaar Verification ──────────────────────────────────────── */

export interface InitiateAadharPayload {
  user_id: string;
  aadhar_number: string;
}

export interface AadharInitResponse {
  transaction_id: string;
  message: string;
}

/** POST /auth/verify-aadhar/init */
export function initiateAadhar(body: InitiateAadharPayload) {
  return apiFetch<AadharInitResponse>("/auth/verify-aadhar/init", {
    method: "POST",
    data: body,
  });
}

export interface CompleteAadharPayload {
  user_id: string;
  transaction_id: string;
  otp: string;
}

/** POST /auth/verify-aadhar/complete */
export function completeAadhar(body: CompleteAadharPayload) {
  return apiFetch<{ message: string }>("/auth/verify-aadhar/complete", {
    method: "POST",
    data: body,
  });
}

/** POST /auth/otp/send */
export function sendPhoneOTP(userId: string) {
  return apiFetch<{ message: string }>("/auth/otp/send", {
    method: "POST",
    data: { user_id: userId },
  });
}

/** POST /auth/otp/verify */
export function verifyPhoneOTP(userId: string, otp: string) {
  return apiFetch<{ message: string }>("/auth/otp/verify", {
    method: "POST",
    data: { user_id: userId, otp },
  });
}

export interface PhoneLoginSendResponse {
  session_id: string;
  message: string;
}

export interface PhoneLoginVerifyResponse {
  user: UserDTO;
  token: string;
  firebase_custom_token?: string;
}

/** POST /auth/otp/login/send */
export function sendLoginOTP(phone: string) {
  return apiFetch<PhoneLoginSendResponse>("/auth/otp/login/send", {
    method: "POST",
    data: { phone },
  });
}

/** POST /auth/otp/login/verify */
export function verifyLoginOTP(
  phone: string,
  sessionID: string,
  otp: string,
  /** Optional details (guest checkout); they only fill an account's empty fields. */
  profile?: { name?: string; email?: string },
) {
  return apiFetch<PhoneLoginVerifyResponse>("/auth/otp/login/verify", {
    method: "POST",
    data: { phone, session_id: sessionID, otp, ...profile },
  });
}

/** POST /auth/otp/email/send — email a one-time login code (no phone needed). */
export function sendEmailLoginOTP(email: string) {
  return apiFetch<PhoneLoginSendResponse>("/auth/otp/email/send", {
    method: "POST",
    data: { email },
  });
}

/** POST /auth/otp/email/verify — signs in, or creates an email-only account. */
export function verifyEmailLoginOTP(
  email: string,
  sessionID: string,
  otp: string,
) {
  return apiFetch<PhoneLoginVerifyResponse>("/auth/otp/email/verify", {
    method: "POST",
    data: { email, session_id: sessionID, otp },
  });
}

/**
 * Add a second way to log in to the signed-in account: an email or a phone,
 * saved only after the one-time code sent to it is entered. 409 = it is
 * already on another account.
 */
export function sendAddContactOTP(kind: "email" | "phone", value: string) {
  return apiFetch<PhoneLoginSendResponse>(`/users/me/${kind}/send`, {
    method: "POST",
    data: { [kind]: value },
  });
}

export function verifyAddContactOTP(
  kind: "email" | "phone",
  value: string,
  sessionID: string,
  otp: string,
) {
  return apiFetch<UserDTO>(`/users/me/${kind}/verify`, {
    method: "POST",
    data: { [kind]: value, session_id: sessionID, otp },
  });
}

/* ── User Profile ──────────────────────────────────────────────── */

export interface UserProfileUpdatePayload {
  name?: string | null;
  avatar_url?: string | null;
  city?: string | null;
}

/** PUT /users/me?user_id=<uuid> */
export function updateUserProfile(
  userId: string,
  body: UserProfileUpdatePayload,
) {
  return apiFetch<UserDTO>("/users/me", {
    method: "PUT",
    params: { user_id: userId },
    data: body,
  });
}

/* ------------------------------------------------------------------ */
/*  Attendee profile (reusable per-user attendee details)              */
/* ------------------------------------------------------------------ */

export interface AttendeeProfileDTO {
  user_id: string;
  name: string | null;
  age: number | null;
  gender: string | null;
  qualification: string | null;
  occupation: string | null;
  marital_status: string | null;
  contact_number: string | null;
  whatsapp_number: string | null;
  registration_type: string | null;
  govt_id_url: string | null;
  travel: boolean | null;
  social_link: string | null;
}

export interface AttendeeProfileUpdatePayload {
  user_id: string;
  name?: string | null;
  age?: number | null;
  gender?: string | null;
  qualification?: string | null;
  occupation?: string | null;
  marital_status?: string | null;
  contact_number?: string | null;
  whatsapp_number?: string | null;
  registration_type?: string | null;
  govt_id_url?: string | null;
  travel?: boolean | null;
  social_link?: string | null;
}

/** GET /users/attendee-profile?user_id=<uuid> — null when none saved yet. */
export function getAttendeeProfile(userId: string) {
  return apiFetch<AttendeeProfileDTO | null>("/users/attendee-profile", {
    params: { user_id: userId },
  });
}

/** PUT /users/attendee-profile — upsert the user's attendee details. */
export function updateAttendeeProfile(body: AttendeeProfileUpdatePayload) {
  return apiFetch<AttendeeProfileDTO>("/users/attendee-profile", {
    method: "PUT",
    data: body,
  });
}

/* ------------------------------------------------------------------ */
/*  Upload                                                             */
/* ------------------------------------------------------------------ */

export interface UploadResult {
  file_name: string;
  url: string;
  size: number;
}

export interface UploadFilesPayload {
  files: File[];
  folder?: UploadFolder;
}

export type UploadFolder =
  | "general"
  | "users/albums"
  | "blogs/covers"
  | "events/covers"
  | "events/gallery"
  | "hosts/avatars"
  | "hosts/government-ids"
  | "support/evidence"
  | "attendees/id-proofs";

/**
 * POST /upload/?folder=<prefix>
 * Uploads files to S3. Returns URLs.
 */
export async function uploadFiles(
  files: File[],
  folder: UploadFolder = "general",
) {
  const formData = new FormData();
  files.forEach((f) => formData.append("files", f));
  try {
    const res = await api.post<Envelope<UploadResult[]>>("/upload/", formData, {
      params: { folder },
      headers: {
        ...(await currentAuthHeader()),
        "Content-Type": "multipart/form-data",
      },
    });
    return res.data;
  } catch (err) {
    const axErr = err as AxiosError<Envelope<UploadResult[]>>;
    const data = axErr.response?.data;
    const msg = data?.message ?? data?.error ?? axErr.message;
    const error = new Error(msg);
    (error as Error & { status: number }).status =
      axErr.response?.status ?? 500;
    throw error;
  }
}

export async function uploadBlogCover(file: File) {
  const response = await uploadFiles([file], "blogs/covers");
  return response.data[0] ?? null;
}

/* ------------------------------------------------------------------ */
/*  Hosts                                                              */
/* ------------------------------------------------------------------ */

export interface HostDTO {
  id: string;
  /** Clean, URL-safe identifier for public links (/host/{slug}). */
  slug: string;
  user_id: string;
  account_id: string | null;
  first_name: string;
  last_name: string;
  phn_number: string;
  city: string;
  avatar_url: string | null;
  avatar_from_instagram: boolean;
  tagline: string | null;
  bio: string | null;
  application_status:
    | "draft"
    | "pending"
    | "under_review"
    | "approved"
    | "rejected";
  experience_desc: string | null;
  moods: string[];
  description: string | null;
  preferred_days: string[];
  group_size: number | null;
  government_id_url: string | null;
  submitted_at: string | null;
  approved_at: string | null;
  rejected_at: string | null;
  is_identity_verified: boolean;
  is_email_verified: boolean;
  is_phone_verified: boolean;
  is_super_host: boolean;
  is_community_champ: boolean;
  is_professional: boolean;
  expertise_tags: string[];
  social_instagram: string | null;
  social_linkedin: string | null;
  social_website: string | null;
  /** Up to 4 recent Instagram post photos scraped once at application time (re-hosted on S3) */
  gallery_urls: string[];
  instagram_scraped_at: string | null;
  avg_rating: number | null;
  total_reviews: number;
  /**
   * Admin-set overrides for the three headline stats on the host profile. When
   * non-null these replace the derived values (experiences hosted and people
   * met counted from the host's events, rating averaged from reviews).
   */
  events_hosted_override: number | null;
  people_met_override: number | null;
  avg_rating_override: number | null;
  created_at: string;
  updated_at: string;
}

export interface HostApplicationDTO {
  status: HostDTO;
}
export interface HostApplicationPayload {
  user_id: string;
  first_name: string;
  last_name: string;
  city: string;
  phn_number: string;
  experience_desc?: string;
  moods?: string[];
  description?: string;
  preferred_days?: string[];
  group_size?: number;
  government_id_url?: string;
  avatar_url?: string;
  tagline?: string;
  bio?: string;
  social_instagram?: string | null;
  social_linkedin?: string | null;
  social_website?: string | null;
  is_professional?: boolean;
  // Two-path answers (backend-spec-host-application.md). Files are URLs from
  // the private "hosts/government-ids" upload folder.
  host_type?: "community" | "professional";
  selfie_url?: string;
  community_name?: string;
  community_category?: string;
  years_experience?: string;
  events_hosted?: string;
  portfolio_url?: string;
  portfolio_photo_urls?: string[];
  profession?: string;
  certificate_url?: string;
  degree_url?: string;
  license_number?: string;
  professional_body?: string;
  specialization?: string;
  work_history?: string;
  languages?: string[];
  achievements?: string;
  testimonial_url?: string;
}

/** POST /hosts/apply — submit host application (status → pending) */
export function submitHostApplication(body: HostApplicationPayload) {
  return apiFetch<HostDTO>("/hosts/apply", { method: "POST", data: body });
}

/** POST /hosts/apply/draft — save host application as draft */
export function saveHostDraft(body: HostApplicationPayload) {
  return apiFetch<HostDTO>("/hosts/apply/draft", {
    method: "POST",
    data: body,
  });
}

export interface ApplicationStatusResponse {
  status?: {
    id: string;
    application_status:
      | "draft"
      | "pending"
      | "under_review"
      | "approved"
      | "rejected";
    /** Which form they filled in. */
    host_type?: "community" | "professional";
    /** Why the team turned the application down, when they said. */
    rejection_reason?: string | null;
  };
}

/** GET /hosts/application-status?user_id=<uuid> */
export function getApplicationStatus(userId: string) {
  return apiFetch<ApplicationStatusResponse>("/hosts/application-status", {
    params: { user_id: userId },
  });
}

/** GET /hosts/me?user_id=<uuid> */
export function getMyHost(userId: string) {
  return apiFetch<HostDTO>("/hosts/me", { params: { user_id: userId } });
}

export interface HostProfileUpdatePayload {
  tagline?: string | null;
  bio?: string | null;
  avatar_url?: string | null;
  city?: string | null;
  expertise_tags?: string[];
  social_instagram?: string | null;
  social_linkedin?: string | null;
  social_website?: string | null;
}

/** PUT /hosts/me?host_id=<uuid> */
export function updateHostProfile(
  hostId: string,
  body: HostProfileUpdatePayload,
) {
  return apiFetch<HostDTO>("/hosts/me", {
    method: "PUT",
    params: { host_id: hostId },
    data: body,
  });
}

/** PUT /hosts/me/social — Connect a social media account */
export function connectSocialMedia(
  userId: string,
  platform: "instagram" | "linkedin" | "website" | "youtube" | "twitter",
  url: string,
) {
  return apiFetch<HostDTO>("/hosts/me/social", {
    method: "PUT",
    data: { user_id: userId, platform, url },
  });
}

/** DELETE /hosts/me/social/{platform} — Disconnect a social media account */
export function disconnectSocialMedia(
  userId: string,
  platform: "instagram" | "linkedin" | "website" | "youtube" | "twitter",
) {
  return apiFetch<HostDTO>(`/hosts/me/social/${platform}`, {
    method: "DELETE",
    params: { user_id: userId },
  });
}

/** Public-facing host profile (no sensitive fields like phn_number, government_id_url, etc.) */
export interface PublicHostProfileDTO {
  id: string;
  /** Clean, URL-safe identifier for public links (/host/{slug}). */
  slug: string;
  first_name: string;
  last_name: string;
  city: string;
  avatar_url: string | null;
  /** true when avatar_url was pulled from the host's Instagram profile (shows an IG badge) */
  avatar_from_instagram: boolean;
  tagline: string | null;
  bio: string | null;
  is_identity_verified: boolean;
  is_super_host: boolean;
  is_community_champ: boolean;
  is_professional: boolean;
  /**
   * Hosting tier, once the backend sends it. "unverified" = a free host who
   * hasn't been approved; Myslotmate labels their events as community events.
   */
  host_tier?: "unverified" | "community" | "professional" | null;
  expertise_tags: string[];
  social_instagram: string | null;
  social_linkedin: string | null;
  social_website: string | null;
  /** Up to 4 recent Instagram post photos scraped once at application time (re-hosted on S3) */
  gallery_urls: string[];
  avg_rating: number | null;
  total_reviews: number;
  /**
   * Admin-set overrides for the three headline profile stats. When non-null
   * these replace the derived values.
   */
  events_hosted_override: number | null;
  people_met_override: number | null;
  avg_rating_override: number | null;
  /** How many people have connected with this host. */
  connections_count?: number;
}

/** GET /hosts — list all approved hosts (public) */
export function listHosts() {
  return apiFetch<PublicHostProfileDTO[]>("/hosts");
}

/** GET /hosts/{hostID} — view a host's public profile */
export function getPublicHostProfile(hostId: string) {
  return apiFetch<PublicHostProfileDTO>(`/hosts/${hostId}`);
}

/**
 * GET /hosts/{hostID}/events — a host's published events, past included
 * (no drafts, private or cancelled ones). Public.
 * Accepts the host id or slug.
 */
export function getPublicHostEvents(hostId: string) {
  return apiFetch<EventDTO[]>(`/hosts/${hostId}/events`);
}

/** A photo inside a profile album. */
export interface AlbumPhotoDTO {
  id: string;
  album_id: string;
  url: string;
  caption: string | null;
  /** Pixel size, so the grid can lay out before images load. */
  width: number | null;
  height: number | null;
  /** Lower comes first. */
  position: number;
  created_at: string;
}

/**
 * A named group of photos on someone's profile: past events, credentials,
 * behind the scenes — whatever they make it. Owned by a user (hosts are users).
 */
export interface ProfileAlbumDTO {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  position: number;
  /** Optional cover; defaults to the first photo. */
  cover_photo_id: string | null;
  photo_count: number;
  photos: AlbumPhotoDTO[];
  created_at: string;
  updated_at: string;
}

export interface AlbumPayload {
  title?: string;
  description?: string | null;
  position?: number;
  cover_photo_id?: string | null;
}

export interface AlbumPhotoPayload {
  url: string;
  caption?: string | null;
  width?: number | null;
  height?: number | null;
}

/**
 * Profile albums (see the backend PRD). Albums belong to users; hosts are
 * looked up through their user. Limits: 30 albums, 50 photos each.
 */
export function getUserAlbums(userId: string) {
  return apiFetch<ProfileAlbumDTO[]>(`/users/${userId}/albums`);
}
/** Same albums, looked up from a host profile (hosts are users too). */
export function getHostAlbums(hostIdOrSlug: string) {
  return apiFetch<ProfileAlbumDTO[]>(`/hosts/${hostIdOrSlug}/albums`);
}
export function createAlbum(body: AlbumPayload & { title: string }) {
  return authedFetch<ProfileAlbumDTO>("/users/me/albums", {
    method: "POST",
    data: body,
  });
}
export function updateAlbum(albumId: string, body: AlbumPayload) {
  return authedFetch<ProfileAlbumDTO>(`/users/me/albums/${albumId}`, {
    method: "PATCH",
    data: body,
  });
}
export function deleteAlbum(albumId: string) {
  return authedFetch<null>(`/users/me/albums/${albumId}`, {
    method: "DELETE",
  });
}
export function addAlbumPhotos(albumId: string, items: AlbumPhotoPayload[]) {
  return authedFetch<AlbumPhotoDTO[]>(`/users/me/albums/${albumId}/photos`, {
    method: "POST",
    data: { items },
  });
}
export function deleteAlbumPhoto(albumId: string, photoId: string) {
  return authedFetch<null>(`/users/me/albums/${albumId}/photos/${photoId}`, {
    method: "DELETE",
  });
}

/* ------------------------------------------------------------------ */
/*  Connections (phase 1: people connect with hosts)                   */
/* ------------------------------------------------------------------ */

export interface ConnectionDTO {
  host_id: string;
  created_at: string;
}

/** GET /users/me/connections — hosts the signed-in user is connected with. */
export function getMyConnections() {
  return authedFetch<ConnectionDTO[]>("/users/me/connections");
}
/** PUT /users/me/connections/{hostId} — connect (idempotent). */
export function connectHost(hostId: string) {
  return authedFetch<unknown>(`/users/me/connections/${hostId}`, {
    method: "PUT",
  });
}
/** DELETE /users/me/connections/{hostId} — disconnect (idempotent). */
export function disconnectHost(hostId: string) {
  return authedFetch<unknown>(`/users/me/connections/${hostId}`, {
    method: "DELETE",
  });
}

/* ------------------------------------------------------------------ */
/*  Admin                                                              */
/* ------------------------------------------------------------------ */

function getAuthHeader(idToken: string) {
  return { Authorization: `Bearer ${idToken}` };
}

/** GET /admin/hosts/applications — list all pending host applications */
export function listPendingHostApplications(idToken: string) {
  return apiFetch<HostDTO[]>("/admin/hosts/applications", {
    headers: getAuthHeader(idToken),
  });
}

/** POST /admin/hosts/{hostID}/approve — approve host application */
export function approveHostApplication(hostId: string, idToken: string) {
  return apiFetch<HostDTO>(`/admin/hosts/${hostId}/approve`, {
    method: "POST",
    headers: getAuthHeader(idToken),
  });
}

/** POST /admin/hosts/{hostID}/reject — reject host application */
export function rejectHostApplication(
  hostId: string,
  idToken: string,
  reason?: string,
) {
  return apiFetch<HostDTO>(`/admin/hosts/${hostId}/reject`, {
    method: "POST",
    headers: getAuthHeader(idToken),
    data: reason ? { reason } : {},
  });
}

/** GET /admin/platform/balance — get platform account balance and fee collection */
export interface PlatformBalanceDTO {
  account_id: string;
  balance_cents: number;
  collected_from_bookings: number;
}

export function getPlatformBalance(idToken: string) {
  return apiFetch<PlatformBalanceDTO>("/admin/platform/balance", {
    headers: getAuthHeader(idToken),
  });
}

/** GET /admin/platform/payout-methods — list all payout methods for platform account */
export function getPlatformPayoutMethods(idToken: string) {
  return apiFetch<PayoutMethodDTO[]>("/admin/platform/payout-methods", {
    headers: getAuthHeader(idToken),
  });
}

/** Platform payout method payload (no host_id required) */
export interface PlatformAddPayoutMethodPayload {
  type: "bank" | "upi";
  bank_name?: string;
  account_type?: string;
  account_number?: string;
  ifsc?: string;
  beneficiary_name?: string;
  upi_id?: string;
}

/** POST /admin/platform/payout-methods — add a payout method for platform account */
export function addPlatformPayoutMethod(
  body: PlatformAddPayoutMethodPayload,
  idToken: string,
) {
  return apiFetch<PayoutMethodDTO>("/admin/platform/payout-methods", {
    method: "POST",
    headers: getAuthHeader(idToken),
    data: body,
  });
}

/** PUT /admin/platform/payout-methods/{methodID}/primary — set primary for platform */
export function setPlatformPrimaryPayoutMethod(
  methodId: string,
  idToken: string,
) {
  return apiFetch<{ message: string }>(
    `/admin/platform/payout-methods/${methodId}/primary`,
    {
      method: "PUT",
      headers: getAuthHeader(idToken),
    },
  );
}

/** DELETE /admin/platform/payout-methods/{methodID} — delete payout method from platform */
export function deletePlatformPayoutMethod(methodId: string, idToken: string) {
  return apiFetch<{ message: string }>(
    `/admin/platform/payout-methods/${methodId}`,
    {
      method: "DELETE",
      headers: getAuthHeader(idToken),
    },
  );
}

/** POST /admin/platform/withdraw — withdraw platform fees to admin's bank/UPI */
export function withdrawPlatformFees(
  body: {
    amount_cents: number;
    idempotency_key?: string;
  },
  idToken: string,
) {
  return apiFetch<PaymentDTO>("/admin/platform/withdraw", {
    method: "POST",
    headers: getAuthHeader(idToken),
    data: body,
  });
}

/* ------------------------------------------------------------------ */
/*  Blogs                                                              */
/* ------------------------------------------------------------------ */

export interface BlogDTO {
  id: string;
  /** Clean, URL-safe identifier for public links (/blogs/{slug}). */
  slug: string;
  title: string | null;
  description: string | null;
  category: string | null;
  content: string | null;
  cover_image_url: string | null;
  author_id: string | null;
  author_name: string | null;
  read_time_minutes: number | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface BlogPaginationParams {
  limit?: number;
  offset?: number;
}

export interface BlogCreatePayload {
  title: string;
  /** Optional custom URL slug; defaults to a slugified title on the server. */
  slug?: string;
  description: string;
  category: string;
  content: string;
  cover_image_url?: string | null;
  read_time_minutes: number;
}

export interface BlogUpdatePayload {
  title?: string;
  /** Optional custom URL slug; when changed, updates the blog's public URL. */
  slug?: string;
  description?: string;
  category?: string;
  content?: string;
  cover_image_url?: string | null;
  read_time_minutes?: number;
}

/** GET /blogs — list all published blogs */
export function listBlogs(pagination?: BlogPaginationParams) {
  return apiFetch<BlogDTO[]>("/blogs", { params: pagination });
}

/** GET /blogs/admin — list every blog incl. drafts (admin only) */
export function listAdminBlogs(
  idToken: string,
  pagination?: BlogPaginationParams,
) {
  return apiFetch<BlogDTO[]>("/blogs/admin", {
    headers: getAuthHeader(idToken),
    params: pagination,
  });
}

/** GET /blogs/{blogID} — get a single blog by ID.
 *  Pass idToken so admins can fetch their own unpublished drafts. */
export function getBlog(blogId: string, idToken?: string) {
  return apiFetch<BlogDTO>(`/blogs/${blogId}`, {
    headers: idToken ? getAuthHeader(idToken) : undefined,
  });
}

/** GET /blogs/category/{category} — get published blogs filtered by category */
export function listBlogsByCategory(
  category: string,
  pagination?: BlogPaginationParams,
) {
  return apiFetch<BlogDTO[]>(
    `/blogs/category/${encodeURIComponent(category)}`,
    {
      params: pagination,
    },
  );
}

/** POST /blogs — create a new blog post (admin only) */
export function createBlog(body: BlogCreatePayload, idToken: string) {
  return apiFetch<BlogDTO>("/blogs", {
    method: "POST",
    headers: getAuthHeader(idToken),
    data: body,
  });
}

/** PUT /blogs/{blogID} — update a blog post (admin only) */
export function updateBlog(
  blogId: string,
  body: BlogUpdatePayload,
  idToken: string,
) {
  return apiFetch<BlogDTO>(`/blogs/${blogId}`, {
    method: "PUT",
    headers: getAuthHeader(idToken),
    data: body,
  });
}

/** DELETE /blogs/{blogID} — delete a blog post (admin only) */
export function deleteBlog(blogId: string, idToken: string) {
  return apiFetch<{ message: string }>(`/blogs/${blogId}`, {
    method: "DELETE",
    headers: getAuthHeader(idToken),
  });
}

/** POST /blogs/{blogID}/publish — publish a blog post (admin only) */
export function publishBlog(blogId: string, idToken: string) {
  return apiFetch<BlogDTO>(`/blogs/${blogId}/publish`, {
    method: "POST",
    headers: getAuthHeader(idToken),
  });
}

/** POST /blogs/{blogID}/unpublish — unpublish a blog post (admin only) */
export function unpublishBlog(blogId: string, idToken: string) {
  return apiFetch<BlogDTO>(`/blogs/${blogId}/unpublish`, {
    method: "POST",
    headers: getAuthHeader(idToken),
  });
}

/* ------------------------------------------------------------------ */
/*  Host Dashboard                                                     */
/* ------------------------------------------------------------------ */

export interface HostEarningsDTO {
  // Live numbers computed from the bookings table (see backend
  // GetHostEarningsBreakdown). Always satisfy:
  //   total_earnings_cents = pending_clearance_cents + available_balance_cents + in_flight_payouts_cents
  //   current_balance_cents = total_earnings_cents - in_flight_payouts_cents
  //                         = pending_clearance_cents + available_balance_cents

  /** Lifetime net earnings (refunds / cancellations already deducted). */
  total_earnings_cents: number;
  /** Withdrawable right now: confirmed bookings whose event has happened,
   *  minus payouts in flight or completed. */
  available_balance_cents: number;
  /** Locked because the event has not happened yet. */
  pending_clearance_cents: number;
  /** Still owed to the host = total − paid out. */
  current_balance_cents: number;
  /** Already paid out or in flight (pending / processing / completed payouts). */
  in_flight_payouts_cents: number;
  /** Event Boost commission still owed on bookings the host cancelled; already
   *  taken off the totals above. Absent on older backends. */
  boost_commission_kept_cents?: number;

  estimated_clearance_at: string | null;
  platform_fee?: { host_percentage: number; platform_percentage: number };

  // ── Statutory tax deductions (Payout and tax spec). Optional until the
  // backend ships them; the UI hides tax figures when they are absent.
  /** Lifetime TCS + TDS deducted from this host's payouts. */
  tax_deducted_cents?: number;
  /** GST TCS (Section 52) deducted this financial year. */
  tcs_fy_cents?: number;
  /** Income-tax TDS (Section 194-O) deducted this financial year. */
  tds_fy_cents?: number;
  /** Gross ticket sales this financial year (1 Apr – 31 Mar). */
  fy_gross_cents?: number;
  /** Gross sales an individual/HUF host can make before TDS starts (₹5 lakh). */
  tds_threshold_cents?: number;
}

export interface HostDashboardDTO {
  total_events: number;
  total_bookings: number;
  total_earnings_cents: number;
  avg_rating: number;
  total_reviews: number;
  upcoming_today: number;
  monthly_bookings: number;
}

/** GET /hosts/dashboard?host_id=<uuid>&user_id=<uuid> */
export function getHostDashboard(hostId: string, userId: string) {
  return apiFetch<HostDashboardDTO>("/hosts/dashboard", {
    params: { host_id: hostId, user_id: userId },
  });
}

export interface AttentionItemDTO {
  /** "cancelled_booking" | "pending_review" | "unread_message" | "low_rating" */
  type: string;
  count: number;
  message: string;
  data?: unknown;
}

export interface HostAttentionItemsDTO {
  items: AttentionItemDTO[];
}

/** GET /hosts/attention-items?host_id=<uuid> — get items needing attention */
export function getHostAttentionItems(hostId: string) {
  return apiFetch<HostAttentionItemsDTO>("/hosts/attention-items", {
    params: { host_id: hostId },
  });
}

/**
 * GET /events/today/{hostID} — get today's schedule for a host.
 * Host-scoped on the server, so it must carry the token.
 */
export function getTodaySchedule(hostId: string) {
  return authedFetch<EventDTO[]>(`/events/today/${hostId}`);
}

/* ------------------------------------------------------------------ */
/*  Events                                                             */
/* ------------------------------------------------------------------ */

/** A named ticket tier on an event (e.g. General / VIP). */
export interface PriceTierDTO {
  id: string;
  event_id: string;
  name: string;
  price_cents: number;
  capacity: number | null;
  sort_order: number;
  is_active: boolean;
}

/** Tier payload when creating/updating an event (no id — server assigns). */
export interface PriceTierInput {
  name: string;
  price_cents: number;
  capacity?: number | null;
  sort_order?: number;
}

/**
 * A group experience takes many guests per session; a one-on-one experience is
 * a calendar of single-seat slots (capacity 1) generated from the host's
 * availability windows. Both are stored as ordinary events.
 */
export type SessionType = "group" | "one_on_one";

/**
 * One availability window, in IST wall-clock — matches models.SessionWindow.
 * Either dated (a one-off calendar) or weekly (office hours that repeat), never
 * both: `weekday` set means the windows regenerate server-side each week.
 */
export interface ApiSessionWindow {
  /** "YYYY-MM-DD" — dated windows only. */
  date: string;
  /** "HH:mm" */
  start: string;
  /** "HH:mm" */
  end: string;
  /** 0 = Sunday … 6 = Saturday — weekly windows only. */
  weekday?: number;
}

/**
 * How a private event decides who may book.
 *
 * - `passkey` — the guest types a code at the Book step (the original gate).
 * - `rsvp`    — the guest requests to join, fills in the event's attendee-details
 *               form, and a host or admin approves. Approval unlocks booking;
 *               the guest still books and still pays.
 */
export type PrivateAccessMode = "passkey" | "rsvp";

export interface EventDTO {
  id: string;
  /** Clean, URL-safe identifier for public links (/experience/{slug}). */
  slug: string;
  host_id: string;
  title: string;
  hook_line: string | null;
  mood: string | null;
  description: string | null;
  cover_image_url: string | null;
  gallery_urls: string[];
  time: string;
  end_time: string | null;
  is_online: boolean;
  location: string | null;
  location_lat: number | null;
  location_lng: number | null;
  duration_minutes: number | null;
  capacity: number;
  min_group_size: number | null;
  max_group_size: number | null;
  languages: string[] | null;
  level: string | null;
  price_cents: number | null;
  is_free: boolean;
  is_recurring: boolean;
  recurrence_rule: string | null;
  schedule_type?: "one_time" | "recurring" | "custom_dates";
  custom_dates?: string[] | null;
  /** "group" (default) or "one_on_one" — see src/lib/sessionSlots.ts. */
  session_type?: SessionType;
  /** Gap between consecutive one-on-one sessions, in minutes. */
  break_minutes?: number;
  /** The host's raw availability windows, kept so the edit form can round-trip them. */
  session_windows?: ApiSessionWindow[];
  cancellation_policy: string | null;
  /** When the host is paid for this event; absent means after the event. */
  payout_mode?: PayoutMode | null;
  /** Where guests pay a paid event; absent means through Myslotmate. */
  payment_mode?: PaymentMode;
  ai_suggestion: string | null;
  /** Never sent by the API any more; read it with getEventJoinLink. */
  meeting_link?: string | null;
  google_maps_url: string | null;
  status: string;
  published_at: string | null;
  paused_at: string | null;
  paused_from: string | null;
  paused_dates: string[] | null;
  avg_rating: number | null;
  total_bookings: number;
  total_reviews: number;
  next_available_date: string | null;
  bookings_last_week?: number;
  /** Accepted co-hosts, shown with the owner under "Hosted by". */
  co_host_ids?: string[];
  price_tiers: PriceTierDTO[];
  /** Monthly pass — null price means this experience has no pass. */
  monthly_pass_price_cents?: number | null;
  monthly_pass_session_limit?: number | null;
  monthly_pass_capacity?: number | null;
  requires_attendee_details: boolean;
  attendee_fields: string[];
  /** Per-experience terms, printed on the ticket PDF. */
  terms_and_conditions: string | null;
  /** Private events are listed with a lock; booking needs the passkey. */
  is_private: boolean;
  /** Which gate a private event uses. Never stripped — the booking page needs it. */
  private_access_mode?: PrivateAccessMode;
  /** True when the event's passkey also comps a paid booking to free. */
  passkey_grants_free: boolean;
  /** Only present when fetched with the owning host_id (see getEvent); else null. */
  access_passkey: string | null;
  created_at: string;
  updated_at: string;
}

export interface OccurrenceAvailability {
  date: string;
  total_booked: number;
  capacity: number;
  remaining: number;
  is_fully_booked: boolean;
  is_paused?: boolean;
  /** Seats left per ticket type (tier id → seats), only for types with their own limit. */
  tier_remaining?: Record<string, number>;
}

/** GET /events/host/{hostID} — includes drafts, so host-scoped and authed. */
export function getEventsByHost(hostId: string) {
  return authedFetch<EventDTO[]>(`/events/host/${hostId}`);
}

/** GET /events/ — list all published (live) events (public) */
export function listPublicEvents() {
  return apiFetch<EventDTO[]>("/events/");
}

/** GET /platform-settings/{key} — get a platform setting by key (public) */
export function getPlatformSetting<T = unknown>(key: string) {
  return apiFetch<T>(`/platform-settings/${encodeURIComponent(key)}`);
}

/** GET /events/{eventID}. Pass the owning hostId to also receive the private
 *  event's access_passkey (stripped for everyone else) — used by the host edit
 *  form so the host can view/re-share their passkey. */
export function getEvent(eventId: string, hostId?: string) {
  const qs = hostId ? `?host_id=${encodeURIComponent(hostId)}` : "";
  return apiFetch<EventDTO>(`/events/${eventId}${qs}`);
}

/** GET /events/{eventID}/availability */
export function getEventAvailability(eventId: string) {
  return apiFetch<OccurrenceAvailability[]>(`/events/${eventId}/availability`);
}

/* ------------------------------------------------------------------ */
/*  Host on-spot ("walk-in") booking                                   */
/* ------------------------------------------------------------------ */
// A host books a guest onto their own event and collects payment via Razorpay
// on-screen. Scoped by host_id (ownership verified server-side). Flow:
// initiate → (paid: Razorpay checkout) → complete. Free events confirm on
// initiate (paid === false).

/** Attendee-profile answers collected at booking, without user_id (the guest is
 *  created server-side). Mirrors the customer booking form's upsert payload. */
export type WalkInAttendeeDetails = Omit<
  AttendeeProfileUpdatePayload,
  "user_id"
>;

export interface HostWalkInInitiateBody {
  host_id: string;
  event_id: string;
  guest_name: string;
  guest_phone: string;
  quantity: number;
  occurrence_date?: string; // RFC3339; required for recurring events
  attendee_details?: WalkInAttendeeDetails;
  /** A valid free-booking code comps the walk-in to ₹0 (skips payment). */
  coupon_code?: string;
}

export interface HostWalkInInitiateResponse {
  paid: boolean;
  booking?: unknown;
  guest_user_id: string;
  occurrence_date: string;
  /** Name on the account the booking attached to, and whether that account
   *  already existed for this phone. Lets the UI confirm "booked for <name>"
   *  after the fact — there is no host-side phone lookup by design. */
  guest_name: string;
  guest_existing: boolean;
  // Razorpay checkout fields (paid path only).
  order_id?: string;
  key_id?: string;
  amount_cents?: number;
  currency?: string;
  payment_id?: string;
}

export interface HostWalkInCompleteBody {
  host_id: string;
  event_id: string;
  guest_user_id: string;
  quantity: number;
  occurrence_date?: string;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

export interface WalkInPhoneLookup {
  exists: boolean;
  user_id?: string;
  name?: string;
}

/**
 * GET /host/bookings/walk-in/lookup — does this phone already have an account?
 * Auth-gated (RequireUser) and scoped to an event the caller hosts, so it can't
 * be used as an open phone→name oracle. Sends `Authorization: Bearer <token>`.
 */
export function hostLookupWalkInPhone(
  phone: string,
  eventId: string,
  idToken: string,
) {
  return apiFetch<WalkInPhoneLookup>("/host/bookings/walk-in/lookup", {
    params: { phone, event_id: eventId },
    headers: getAuthHeader(idToken),
  });
}

/** POST /host/bookings/walk-in/initiate */
export function hostInitiateWalkIn(body: HostWalkInInitiateBody) {
  return apiFetch<HostWalkInInitiateResponse>(
    "/host/bookings/walk-in/initiate",
    { method: "POST", data: body },
  );
}

/** POST /host/bookings/walk-in/complete — returns the created booking. */
export function hostCompleteWalkIn(body: HostWalkInCompleteBody) {
  return apiFetch<BookingDTO>("/host/bookings/walk-in/complete", {
    method: "POST",
    data: body,
  });
}

/* ------------------------------------------------------------------ */
/*  Host bulk booking import (Excel)                                   */
/* ------------------------------------------------------------------ */
// A host uploads an .xlsx of guests (Name, Phone, Quantity) and each row is
// booked in the background. Every route derives the host from the auth token,
// so all of these must send `Authorization: Bearer <token>`.
//
// Money: the backend allows imports only where the booking costs ₹0 — a free
// event, or a coupon that comps it — because a bulk upload has no per-row
// checkout. Paid events without such a code are rejected with a 422.

export interface BookingImportJob {
  id: string;
  host_id: string;
  event_id: string;
  occurrence_date: string;
  coupon_code?: string;
  payment_mode: "free" | "coupon" | "offline";
  unit_price_cents: number;
  offline_ack: boolean;
  file_name: string;
  /** pending | processing | completed | failed.
   *  "completed" means the job finished, NOT that every row succeeded —
   *  read success_rows / failed_rows for that. */
  status: "pending" | "processing" | "completed" | "failed";
  error_message?: string;
  total_rows: number;
  processed_rows: number;
  success_rows: number;
  failed_rows: number;
  created_at: string;
  updated_at: string;
  completed_at?: string;
}

export interface BookingImportRow {
  id: string;
  job_id: string;
  /** 1-based line in the host's sheet, header excluded. */
  row_number: number;
  guest_name: string;
  guest_phone: string;
  quantity: number;
  status: "pending" | "success" | "failed";
  error_message?: string;
  booking_id?: string;
}

export interface BookingImportStatus {
  job: BookingImportJob;
  failed_rows: BookingImportRow[];
}

/** Structured detail attached to a 400 when the sheet's headers are wrong, so
 *  the UI can name the missing columns instead of dumping a sentence. */
export interface BookingImportHeaderError {
  missing: string[];
  expected: string[];
  found: string[];
}

/** Pulls the header detail off a thrown apiFetch error, when present. */
export function getImportHeaderError(
  err: unknown,
): BookingImportHeaderError | null {
  const data = (
    err as { data?: Envelope<{ header_error?: BookingImportHeaderError }> }
  )?.data?.data;
  return data?.header_error ?? null;
}

export interface BookingImportValidation {
  importable: true;
  /** How the bookings will be paid for:
   *  - "free"    the event costs nothing
   *  - "coupon"  paid event comped to zero by a host code
   *  - "offline" paid event; the HOST collects the fee themselves. These
   *              bookings are written at zero with no ledger entry and no host
   *              earnings — the platform never sees the money, so it owes the
   *              host nothing for these seats. */
  payment_mode: "free" | "coupon" | "offline";
  unit_price_cents: number;
  /** True for "offline": the host must confirm they collected payment before
   *  the upload is accepted. Enforced server-side, not just here. */
  requires_offline_ack: boolean;
  expected_headers: string[];
  max_rows: number;
}

/**
 * GET /host/bookings/import/validate — can this event be bulk-imported?
 * Call before the host picks a file so paid/tiered/attendee-detail events are
 * refused up front rather than after an upload.
 */
export function validateBookingImportEvent(
  eventId: string,
  idToken: string,
  couponCode?: string,
) {
  return apiFetch<BookingImportValidation>("/host/bookings/import/validate", {
    params: {
      event_id: eventId,
      ...(couponCode ? { coupon_code: couponCode } : {}),
    },
    headers: getAuthHeader(idToken),
  });
}

/**
 * GET /host/bookings/import/template — downloads the .xlsx template.
 * Generated server-side from the same column definitions the upload validator
 * checks, so it can never drift out of sync. Returns a Blob, not an envelope.
 */
export async function downloadBookingImportTemplate(
  idToken: string,
): Promise<Blob> {
  const res = await api.request<Blob>({
    url: "/host/bookings/import/template",
    responseType: "blob",
    headers: getAuthHeader(idToken),
  });
  return res.data;
}

/**
 * POST /host/bookings/import — upload the filled sheet.
 * Returns 202 with a job that is already running; poll getBookingImportJob.
 * Header/parse errors come back as a 400 before any job is created.
 */
export function uploadBookingImport(
  args: {
    file: File;
    eventId: string;
    occurrenceDate?: string; // RFC3339; required for recurring events
    couponCode?: string;
    /** Required when payment_mode is "offline" — the host confirming they have
     *  already collected the fee from these guests. */
    offlineAck?: boolean;
  },
  idToken: string,
) {
  const form = new FormData();
  form.append("file", args.file);
  form.append("event_id", args.eventId);
  if (args.occurrenceDate) form.append("occurrence_date", args.occurrenceDate);
  if (args.couponCode) form.append("coupon_code", args.couponCode);
  if (args.offlineAck) form.append("offline_ack", "true");

  return apiFetch<BookingImportJob>("/host/bookings/import", {
    method: "POST",
    data: form,
    // Must override the axios instance's JSON default or the upload is sent
    // with the wrong content type. Axios fills in the boundary itself when the
    // body is FormData (same pattern as uploadFiles above).
    headers: {
      ...getAuthHeader(idToken),
      "Content-Type": "multipart/form-data",
    },
  });
}

/** GET /host/bookings/import/{jobID} — counters plus the failed rows. */
export function getBookingImportJob(jobId: string, idToken: string) {
  return apiFetch<BookingImportStatus>(`/host/bookings/import/${jobId}`, {
    headers: getAuthHeader(idToken),
  });
}

/**
 * GET /host/bookings/import/{jobID}/rows — the job's rows, optionally filtered.
 * Separate from getBookingImportJob so the 2s poll stays small; fetch this once
 * the job finishes to show the full booked/failed report.
 */
export function listBookingImportRows(
  jobId: string,
  idToken: string,
  status?: "success" | "failed" | "pending",
) {
  return apiFetch<BookingImportRow[]>(`/host/bookings/import/${jobId}/rows`, {
    params: status ? { status } : undefined,
    headers: getAuthHeader(idToken),
  });
}

/**
 * GET /host/bookings/import/{jobID}/report — the finished import as an .xlsx:
 * a Summary sheet plus every row with its outcome and failure reason.
 * Returns a Blob, not an envelope.
 */
export async function downloadBookingImportReport(
  jobId: string,
  idToken: string,
): Promise<Blob> {
  const res = await api.request<Blob>({
    url: `/host/bookings/import/${jobId}/report`,
    responseType: "blob",
    headers: getAuthHeader(idToken),
  });
  return res.data;
}

/** GET /host/bookings/import — the host's recent imports. */
export function listBookingImportJobs(idToken: string, limit = 20) {
  return apiFetch<BookingImportJob[]>("/host/bookings/import", {
    params: { limit },
    headers: getAuthHeader(idToken),
  });
}

export interface ExperienceTemplateDTO {
  id: string;
  mood: string;
  title: string;
  hook_line: string;
  created_at: string;
  updated_at: string;
}

/** GET /experience-templates?mood=<mood> — mood-keyed title/hook_line suggestions */
export function listExperienceTemplates(mood?: string) {
  const qs = mood ? `?mood=${encodeURIComponent(mood)}` : "";
  return apiFetch<ExperienceTemplateDTO[]>(`/experience-templates${qs}`);
}

/** GET /events/{eventID}/occurrences?host_id=… — host pause-management view (includes paused) */
export function getEventOccurrencesForHost(eventId: string, hostId: string) {
  return apiFetch<OccurrenceAvailability[]>(
    `/events/${eventId}/occurrences?host_id=${hostId}`,
  );
}

/* ------------------------------------------------------------------ */
/*  Reviews                                                            */
/* ------------------------------------------------------------------ */

export interface ReviewDTO {
  id: string;
  event_id: string;
  user_id: string;
  rating: number;
  name: string | null;
  description: string;
  photo_urls: string[];
  reply: string[];
  sentiment_score: number | null;
  created_at: string;
  updated_at: string;
}

/** GET /reviews/event/{eventID} */
export function getReviewsByEvent(eventId: string) {
  return apiFetch<ReviewDTO[]>(`/reviews/event/${eventId}`);
}

/** GET /reviews/event/{eventID}/rating */
export function getEventRating(eventId: string) {
  return apiFetch<{ average_rating: number; total_reviews: number }>(
    `/reviews/event/${eventId}/rating`,
  );
}

/* ------------------------------------------------------------------ */
/*  Saved Experiences                                                  */
/* ------------------------------------------------------------------ */

export interface SavedExperienceDTO {
  id: string;
  user_id: string;
  event_id: string;
  saved_at: string;
}

/** POST /users/saved-experiences — save/bookmark an experience */
export function saveExperience(body: { user_id: string; event_id: string }) {
  return apiFetch<SavedExperienceDTO>("/users/saved-experiences", {
    method: "POST",
    data: body,
  });
}

/** GET /users/saved-experiences?user_id=<uuid> */
export function getSavedExperiences(userId: string) {
  return apiFetch<SavedExperienceDTO[]>("/users/saved-experiences", {
    params: { user_id: userId },
  });
}

/** DELETE /users/saved-experiences/{eventID}?user_id=<uuid> */
export function unsaveExperience(eventId: string, userId: string) {
  return apiFetch<{ message: string }>(`/users/saved-experiences/${eventId}`, {
    method: "DELETE",
    params: { user_id: userId },
  });
}

/** GET /users/saved-experiences/{eventID}/check?user_id=<uuid> */
export function isExperienceSaved(eventId: string, userId: string) {
  return apiFetch<{ saved: boolean }>(
    `/users/saved-experiences/${eventId}/check`,
    {
      params: { user_id: userId },
    },
  );
}

/* ------------------------------------------------------------------ */
/*  Events (CRUD, publish/pause/resume, calendar, attendees)           */
/* ------------------------------------------------------------------ */

export interface EventCreatePayload {
  host_id: string;
  title: string;
  hook_line?: string;
  mood?: string;
  description?: string;
  cover_image_url?: string;
  gallery_urls?: string[];
  time: string;
  end_time?: string;
  is_online?: boolean;
  location?: string;
  location_lat?: number;
  location_lng?: number;
  duration_minutes?: number;
  capacity: number;
  min_group_size?: number;
  max_group_size?: number;
  languages?: string[];
  level?: string;
  price_cents?: number;
  is_free?: boolean;
  is_recurring?: boolean;
  recurrence_rule?: string;
  schedule_type?: "one_time" | "recurring" | "custom_dates";
  custom_dates?: string[];
  /** "group" (default) or "one_on_one" — see src/lib/sessionSlots.ts. */
  session_type?: SessionType;
  /** Gap between consecutive one-on-one sessions, in minutes. */
  break_minutes?: number;
  /** The host's raw availability windows, kept so the edit form can round-trip them. */
  session_windows?: ApiSessionWindow[];
  cancellation_policy?: string;
  /** Weekly payouts force cancellation_policy to "no_refund". */
  payout_mode?: PayoutMode;
  payment_mode?: PaymentMode;
  ai_suggestion?: string;
  meeting_link?: string;
  google_maps_url?: string;
  status?: "draft" | "live";
  price_tiers?: PriceTierInput[];
  monthly_pass?: MonthlyPassInput;
  requires_attendee_details?: boolean;
  attendee_fields?: string[];
  /** Private events are listed with a lock; booking needs the passkey. */
  is_private?: boolean;
  private_access_mode?: PrivateAccessMode;
  access_passkey?: string;
  /** When true, the passkey also comps a paid booking to free. */
  passkey_grants_free?: boolean;
}

export interface EventUpdatePayload {
  host_id: string;
  title?: string;
  hook_line?: string;
  mood?: string;
  description?: string;
  cover_image_url?: string;
  gallery_urls?: string[];
  time?: string;
  end_time?: string;
  is_online?: boolean;
  location?: string;
  location_lat?: number;
  location_lng?: number;
  duration_minutes?: number;
  capacity?: number;
  min_group_size?: number;
  max_group_size?: number;
  languages?: string[];
  level?: string;
  price_cents?: number;
  is_free?: boolean;
  is_recurring?: boolean;
  recurrence_rule?: string;
  schedule_type?: "one_time" | "recurring" | "custom_dates";
  custom_dates?: string[];
  /** "group" (default) or "one_on_one" — see src/lib/sessionSlots.ts. */
  session_type?: SessionType;
  /** Gap between consecutive one-on-one sessions, in minutes. */
  break_minutes?: number;
  /** The host's raw availability windows, kept so the edit form can round-trip them. */
  session_windows?: ApiSessionWindow[];
  cancellation_policy?: string;
  /** Weekly payouts force cancellation_policy to "no_refund". */
  payout_mode?: PayoutMode;
  payment_mode?: PaymentMode;
  meeting_link?: string;
  google_maps_url?: string;
  price_tiers?: PriceTierInput[];
  monthly_pass?: MonthlyPassInput;
  requires_attendee_details?: boolean;
  attendee_fields?: string[];
  is_private?: boolean;
  private_access_mode?: PrivateAccessMode;
  /** Omit to keep the current passkey; send a value to replace it. */
  access_passkey?: string;
  passkey_grants_free?: boolean;
}

/** POST /events/ — create a new event */
export function createEvent(body: EventCreatePayload) {
  return authedFetch<EventDTO>("/events/", { method: "POST", data: body });
}

/** PUT /events/{eventID} — update an event */
export function updateEvent(eventId: string, body: EventUpdatePayload) {
  return authedFetch<EventDTO>(`/events/${eventId}`, {
    method: "PUT",
    data: body,
  });
}

/** GET /events/host/{hostID}/filtered */
export function getHostEventsFiltered(
  hostId: string,
  filters?: {
    status?: string;
    mood?: string;
    from?: string;
    to?: string;
    limit?: string;
    offset?: string;
  },
) {
  return authedFetch<EventDTO[]>(`/events/host/${hostId}/filtered`, {
    params: filters,
  });
}

/** GET /events/calendar/{hostID} — calendar view of events. Host-scoped. */
export function getCalendarEvents(hostId: string) {
  return authedFetch<EventDTO[]>(`/events/calendar/${hostId}`);
}

/** POST /events/{eventID}/publish — publish a draft event */
export function publishEvent(eventId: string, hostId: string) {
  return authedFetch<EventDTO>(`/events/${eventId}/publish`, {
    method: "POST",
    data: { host_id: hostId },
  });
}

/** POST /events/{eventID}/pause — pause a live event */
export function pauseEvent(
  eventId: string,
  hostId: string,
  pausedFrom?: string,
  pausedDate?: string,
) {
  return authedFetch<EventDTO>(`/events/${eventId}/pause`, {
    method: "POST",
    data: {
      host_id: hostId,
      paused_from: pausedFrom,
      paused_date: pausedDate,
    },
  });
}

/** POST /events/{eventID}/resume — resume a paused event */
export function resumeEvent(eventId: string, hostId: string) {
  return authedFetch<EventDTO>(`/events/${eventId}/resume`, {
    method: "POST",
    data: { host_id: hostId },
  });
}

/** POST /events/{eventID}/cancel — cancel an event and refund upcoming bookings */
export function cancelEvent(eventId: string, hostId: string) {
  return authedFetch<EventDTO>(`/events/${eventId}/cancel`, {
    method: "POST",
    data: { host_id: hostId },
  });
}

/** DELETE /events/{eventID} — delete an event with no active bookings */
export function deleteEvent(eventId: string, hostId: string) {
  return authedFetch<{ message: string }>(`/events/${eventId}`, {
    method: "DELETE",
    data: { host_id: hostId },
  });
}

/**
 * GET /events/{eventID}/attendees — the roster for one event.
 *
 * Carries guests' contact details and government-ID links, so the server
 * restricts it to the host running the event. Must be authed.
 */
/** One thing about an experience that needs the host's eye. */
export interface EventAttentionItemDTO {
  kind:
    | "join_requests"
    | "code_used_up"
    | "code_near_limit"
    | "code_expiring"
    | "passes_expiring";
  title: string;
  count?: number;
  code?: string;
  due?: string;
}

/** GET /events/{id}/attention — the "Needs attention" list (host or admin). */
export function getEventAttention(eventId: string) {
  return authedFetch<EventAttentionItemDTO[]>(`/events/${eventId}/attention`);
}

/**
 * An online event's join link. The event itself never carries it: the API
 * answers only the host, an admin or a guest with a confirmed booking (403
 * for anyone else).
 */
export function getEventJoinLink(eventId: string) {
  return authedFetch<{ meeting_link: string }>(`/events/${eventId}/join`);
}

export function getEventAttendees(eventId: string, date?: string) {
  let url = `/events/${eventId}/attendees`;
  if (date) url += `?date=${encodeURIComponent(date)}`;
  return authedFetch<BookingDTO[]>(url);
}

/* ------------------------------------------------------------------ */
/*  Bookings                                                           */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/*  Door check-in (host QR scanner)                                    */
/* ------------------------------------------------------------------ */

/** Why a scanned ticket was accepted or turned away. */
export type ScanVerdict =
  | "valid"
  | "not_found"
  | "wrong_event"
  | "wrong_occurrence"
  | "not_confirmed"
  | "already_checked_in"
  | "too_many"
  | "not_your_event";

export interface ScanResultDTO {
  verdict: ScanVerdict;
  /** Ready-to-show explanation — the door screen renders this verbatim. */
  message: string;
  booking_id?: string;
  guest_name?: string;
  guest_email?: string;
  event_title?: string;
  occurrence_date?: string;
  quantity?: number;
  checked_in_count: number;
  remaining: number;
  /** How many guests this particular scan admitted (0 for a plain verify). */
  just_checked_in: number;
}

/** The door session: which host is scanning, for which event and date. */
export interface ScanSession {
  host_id: string;
  event_id: string;
  occurrence_date: string;
}

/** POST /hosts/scan/verify — judge a ticket without admitting anyone. */
export function verifyScannedTicket(session: ScanSession, bookingId: string) {
  return apiFetch<ScanResultDTO>("/hosts/scan/verify", {
    method: "POST",
    data: { ...session, booking_id: bookingId },
  });
}

/** POST /hosts/scan/check-in — admit `count` guests against a ticket. */
export function checkInScannedTicket(
  session: ScanSession,
  bookingId: string,
  count: number,
) {
  return apiFetch<ScanResultDTO>("/hosts/scan/check-in", {
    method: "POST",
    data: { ...session, booking_id: bookingId, count },
  });
}

/**
 * Pull the booking id out of a scanned QR. Tickets encode a confirmation URL
 * (`/experience/{eventId}/confirmation?booking={bookingId}`), so anything else
 * — a random QR at the venue, a website, a bare string — is not a ticket and
 * returns null rather than being sent to the server.
 */
export function parseTicketQr(raw: string): string | null {
  const UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  try {
    const bookingId = new URL(raw.trim()).searchParams.get("booking");
    return bookingId && UUID_RE.test(bookingId) ? bookingId : null;
  } catch {
    return null; // not a URL at all
  }
}

export interface BookingDTO {
  id: string;
  event_id: string;
  user_id: string;
  occurrence_date: string;
  quantity: number;
  status: "pending" | "confirmed" | "cancelled" | "refunded";
  payment_id: string | null;
  idempotency_key: string | null;
  amount_cents: number | null;
  service_fee_cents: number | null;
  net_earning_cents: number | null;
  price_tier_id: string | null;
  unit_price_cents: number | null;
  created_at: string;
  updated_at: string;
  cancelled_at: string | null;
  /** True once a booking confirmation/ticket has gone out over WhatsApp. */
  notification_sent_whatsapp?: boolean;
  // Joined user fields — present only on the host attendees endpoint.
  user_name?: string;
  user_email?: string;
  /** Guest's phone. Present on the host attendees endpoint; backs the
   *  "send ticket over WhatsApp" action. */
  user_phone?: string;
  user_avatar_url?: string | null;
  /** How the booking was made: "online" (guest checkout), "walk_in" (on-spot),
   *  or "bulk_import" (spreadsheet upload). */
  source?: "online" | "walk_in" | "bulk_import";
  import_job_id?: string | null;
  // Submitted attendee details — present on the host attendees endpoint when
  // the guest filled the attendee form.
  attendee_profile?: AttendeeProfileDTO | null;
  /** Set when a monthly pass covered this seat, instead of a wallet charge. */
  pass_id?: string | null;
  /** Set when the guest pays the host's own UPI; amount_cents is then 0, as
   *  none of it reaches Myslotmate. See src/lib/upi.ts. */
  direct_payment?: DirectPaymentDTO | null;
}

/** A booking's payment straight to the host's UPI. */
export interface DirectPaymentDTO {
  status:
    | "waiting" // seat held, not paid yet
    | "claimed" // guest says paid, host hasn't answered
    | "received"
    | "not_received" // host didn't find it; the seat was released
    | "expired" // nobody paid in time
    | "cancelled" // cancelled before paying
    | "refund_due" // cancelled after paying; the host owes it back
    | "refund_sent" // the host says they sent it back
    | "refund_disputed" // host and guest disagree; our team decides
    | "refunded";
  amount_cents: number;
  upi_id: string;
  payee_name: string;
  /** The 12-digit UPI transaction number the guest gave. */
  reference: string | null;
  expires_at: string;
  claimed_at: string | null;
  answered_at: string | null;
  /** The 12-digit number of the host's refund. */
  refund_reference: string | null;
  refund_sent_at: string | null;
  /** Who disagreed about the refund. Kept once our team has decided. */
  dispute_by: "host" | "guest" | null;
}

export interface CreateBookingPayload {
  user_id: string;
  event_id: string;
  quantity: number;
  occurrence_date?: string;
  idempotency_key?: string;
  price_tier_id?: string;
  /** Passkey for a private event (also comps it when the event opts in). */
  passkey?: string;
  /** Comp code that waives the whole booking to free. */
  coupon_code?: string;
  /** Ad tags of the link the guest arrived from (src/lib/utm.ts). */
  utm?: Utm;
  /** Code of the promoter link the guest last opened (lib/promoter). */
  promoter_ref?: string;
  /** This page can show the "pay the host" step. Without it the backend
   *  refuses bookings on direct UPI events. */
  direct_upi?: boolean;
}

/**
 * POST /bookings/ — create a booking.
 *
 * Debits the buyer's wallet, and the buyer is now the signed-in user: the
 * server ignores a body user_id that agrees and refuses one that does not.
 * Must be authed.
 */
export function createBooking(body: CreateBookingPayload) {
  return authedFetch<BookingDTO>("/bookings/", { method: "POST", data: body });
}

/** POST /events/{slugOrId}/unlock — dry-run check of a private event's passkey.
 *  Returns whether the passkey is valid and whether it also comps the booking.
 *  The passkey itself is never returned. Authoritative re-check happens at booking. */
export function unlockEvent(slugOrId: string, passkey: string) {
  return apiFetch<{ valid: boolean; grants_free: boolean }>(
    `/events/${slugOrId}/unlock`,
    { method: "POST", data: { passkey } },
  );
}

/** POST /coupons/validate — dry-run check of a comp code for this event+user. */
export function validateCoupon(eventId: string, userId: string, code: string) {
  return apiFetch<{
    valid: boolean;
    comps_booking: boolean;
    discount_percent?: number | null;
    code: string;
  }>("/coupons/validate", {
    method: "POST",
    data: { event_id: eventId, user_id: userId, code },
  });
}

/** Verify a coupon without a specific guest (walk-in / on-spot). The per-guest
 *  limit is re-checked at booking; comps_booking indicates a free-booking code. */
export function verifyCoupon(eventId: string, code: string) {
  return apiFetch<{
    valid: boolean;
    comps_booking: boolean;
    discount_percent?: number | null;
    code: string;
  }>("/coupons/validate", {
    method: "POST",
    data: { event_id: eventId, code },
  });
}

/* ------------------------------------------------------------------ */
/*  Coupons (access, free-booking, or percentage-discount codes)      */
/* ------------------------------------------------------------------ */

export interface CouponDTO {
  id: string;
  host_id: string;
  event_id: string | null;
  code: string;
  /** true = free-booking code (comp); false = access code (unlocks, guest pays). */
  grants_free: boolean;
  /** Set (1–99) on a percentage-discount code; null otherwise. */
  discount_percent: number | null;
  max_redemptions: number | null;
  times_redeemed: number;
  per_user_limit: number | null;
  valid_from: string | null;
  valid_until: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CouponPayload {
  host_id: string;
  event_id?: string | null;
  code: string;
  /** true = free-booking code (comp); false = access code. Defaults to true. */
  grants_free?: boolean;
  discount_percent?: number | null;
  max_redemptions?: number | null;
  per_user_limit?: number | null;
  valid_from?: string | null;
  valid_until?: string | null;
  is_active?: boolean;
}

/** GET /coupons/host/{hostID} */
export function getHostCoupons(hostId: string) {
  return apiFetch<CouponDTO[]>(`/coupons/host/${hostId}`);
}

/** POST /coupons/ — create a comp code */
export function createCoupon(body: CouponPayload) {
  return apiFetch<CouponDTO>("/coupons/", { method: "POST", data: body });
}

export interface CouponBatchPayload {
  host_id: string;
  event_id?: string | null;
  count: number;
  prefix?: string;
  /** true = free-booking codes (comp); false = access codes. Defaults to true. */
  grants_free?: boolean;
  discount_percent?: number | null;
  /** Defaults to single-use (max_redemptions=1, per_user_limit=1). */
  max_redemptions?: number | null;
  per_user_limit?: number | null;
  valid_from?: string | null;
  valid_until?: string | null;
}

/** POST /coupons/batch — generate `count` unique single-use codes at once */
export function createCouponsBatch(body: CouponBatchPayload) {
  return apiFetch<CouponDTO[]>("/coupons/batch", {
    method: "POST",
    data: body,
  });
}

/** PUT /coupons/{id} — update a comp code (partial; omitted limits are kept) */
export function updateCoupon(couponId: string, body: CouponPayload) {
  return apiFetch<CouponDTO>(`/coupons/${couponId}`, {
    method: "PUT",
    data: body,
  });
}

/** DELETE /coupons/{id}?host_id= */
export function deleteCoupon(couponId: string, hostId: string) {
  return apiFetch<{ deleted: boolean }>(
    `/coupons/${couponId}?host_id=${encodeURIComponent(hostId)}`,
    { method: "DELETE" },
  );
}

/** POST /bookings/{bookingID}/confirm — confirm a pending booking */
export function confirmBooking(bookingId: string) {
  return authedFetch<BookingDTO>(`/bookings/${bookingId}/confirm`, {
    method: "POST",
  });
}

/** POST /bookings/{bookingID}/cancel — cancel a booking.
 *  refundDestination defaults to "wallet" — money goes back to the user's
 *  wallet only. Pass "source" to also chain a Razorpay refund back to the
 *  original card/UPI (best-effort: if no refundable top-up exists or Razorpay
 *  rejects, the wallet refund stands and the booking is still cancelled). */
export function cancelBooking(
  bookingId: string,
  userId: string,
  refundDestination: "wallet" | "source" = "wallet",
) {
  // user_id is kept for older servers; the current one resolves the booking's
  // owner itself and ignores it.
  return authedFetch<BookingDTO>(`/bookings/${bookingId}/cancel`, {
    method: "POST",
    data: { user_id: userId, refund_destination: refundDestination },
  });
}

/** GET /bookings/user/{userID} — list bookings for a user */
export function getBookingsByUser(userId: string) {
  return authedFetch<BookingDTO[]>(`/bookings/user/${userId}`);
}

/** GET /bookings/{bookingID} — get a single booking */
export function getBooking(bookingId: string) {
  return authedFetch<BookingDTO>(`/bookings/${bookingId}`);
}

/* ------------------------------------------------------------------ */
/*  Payouts                                                            */
/* ------------------------------------------------------------------ */

export interface PayoutMethodDTO {
  id: string;
  host_id: string;
  type: "bank" | "upi";
  bank_name: string | null;
  account_type: string | null;
  last_four_digits: string | null;
  ifsc: string | null;
  beneficiary_name: string | null;
  upi_id: string | null;
  is_verified: boolean;
  is_primary: boolean;
  created_at: string;
  updated_at: string;
}

export interface AddPayoutMethodPayload {
  host_id: string;
  type: "bank" | "upi";
  bank_name?: string;
  account_type?: string;
  account_number?: string;
  ifsc?: string;
  beneficiary_name?: string;
  upi_id?: string;
}

export interface PaymentDTO {
  id: string;
  idempotency_key: string;
  account_id: string;
  type: "booking" | "withdrawal" | "refund" | "payout" | "topup";
  reference_id: string | null;
  amount_cents: number;
  status: "pending" | "processing" | "completed" | "failed" | "reversed";
  retry_count: number;
  last_error: string | null;
  payout_method_id: string | null;
  display_reference: string | null;
  gateway_order_id?: string | null; // Razorpay order_xxxxx
  gateway_payment_id?: string | null; // Razorpay pay_xxxxx
  gateway_refund_id?: string | null; // Razorpay rfnd_xxxxx — set on source refunds
  refund_of_payment_id?: string | null; // the top-up this refund went against (source refund)
  /** Host payouts only: how the amount paid was arrived at. */
  breakdown?: PayoutBreakdownDTO | null;
  created_at: string;
  updated_at: string;
}

/** Line items of one host payout. earnings − boost − tcs − tds = paid. */
export interface PayoutBreakdownDTO {
  /** Ticket value earned by the host (excludes the guest's platform fee). */
  earnings_cents: number;
  /** Marketing Boost commission, only for events the host opted in. */
  boost_commission_cents: number;
  /** GST TCS, Section 52 CGST Act — credited to the host's GSTIN. */
  tcs_cents: number;
  /** Income-tax TDS, Section 194-O — credited to the host's PAN. */
  tds_cents: number;
  /** Ad spend repaid after the host cancelled a Boosted event (optional). */
  ad_cost_recovery_cents?: number;
  /** Earlier guest refunds or recoveries netted from this payout (optional). */
  recovery_cents?: number;
  /** Weekly payouts: the share held until the event is over (optional). */
  held_cents?: number;
  /** Amount sent to the host's bank. */
  paid_cents: number;
}

/* ------------------------------------------------------------------ */
/*  Payout timing (PRD: Refunds, cancellations and payout timing)      */
/* ------------------------------------------------------------------ */

/** When a host is paid for one event. Weekly locks the refund policy. */
export type PayoutMode = "after_event" | "weekly";

/** GET /hosts/{hostID}/payout-eligibility — can this host pick weekly
 *  payouts, and what is holding them back. */
export interface PayoutEligibilityDTO {
  weekly_eligible: boolean;
  /** Human-readable reasons when not eligible, e.g. "Complete 3 events". */
  reasons: string[];
  completed_events: number;
  /** Host cancellations in the rolling windows (cancellation strikes). */
  strikes_90d: number;
  strikes_12m: number;
  /** Set while Boost and weekly payouts are paused after a 2nd strike. */
  paused_until: string | null;
  /** True after a 3rd strike in 12 months, until ops clears it. */
  boost_blocked: boolean;
  /** Owed to Myslotmate after a cancellation; blocks Boost and weekly payouts. */
  recovery_balance_cents: number;
  /** Event Boost pilot: only invited hosts can request a Boost. */
  boost_invited?: boolean;
  /** Paid early across all upcoming events vs the backstop cap. */
  early_outstanding_cents: number;
  early_backstop_cents: number;
}

export function getPayoutEligibility(hostId: string, idToken: string) {
  return apiFetch<PayoutEligibilityDTO>(`/hosts/${hostId}/payout-eligibility`, {
    headers: getAuthHeader(idToken),
  });
}

/* ------------------------------------------------------------------ */
/*  Marketing Boost                                                    */
/* ------------------------------------------------------------------ */

export type BoostStatus =
  | "under_review"
  | "quote_ready"
  | "live"
  | "ended"
  | "declined"
  | "cancelled";

export type BoostChannel =
  | "instagram"
  | "facebook"
  | "google"
  | "whatsapp"
  | "influencers";

export interface BoostRateDTO {
  ticket_type_id: string | null;
  ticket_name: string;
  price_cents: number;
  rate_bps: number;
  /** The host guide's rate for this price; differs when the team proposed another. */
  guide_rate_bps?: number;
  /** Why the proposed rate differs from the guide (shown to the host). */
  reason?: string | null;
}

export interface BoostDTO {
  id: string;
  event_id: string;
  status: BoostStatus;
  rates: BoostRateDTO[];
  /** First per-ticket reason (older screens); see rates[].reason. */
  topup_reason: string | null;
  /** The Myslotmate team's note with the proposal. */
  admin_note?: string | null;
  decline_reason: string | null;
  goal_text: string | null;
  channels: BoostChannel[];
  requested_at: string;
  /** Set when the host accepts; status stays quote_ready until ops go live. */
  accepted_at?: string | null;
  live_from: string | null;
  live_until: string | null;
  reach: number;
  clicks: number;
  tickets_sold: number;
  commission_cents: number;
}

export interface BoostRequestPayload {
  goal_text?: string;
  audience_notes?: string;
  channels: BoostChannel[];
}

/** GET /experiences/{id}/boost — the event's current Boost; 404 when none. */
export function getEventBoost(eventId: string, idToken: string) {
  return apiFetch<BoostDTO>(`/experiences/${eventId}/boost`, {
    headers: getAuthHeader(idToken),
  });
}

export function requestBoost(
  eventId: string,
  body: BoostRequestPayload,
  idToken: string,
) {
  return apiFetch<BoostDTO>(`/experiences/${eventId}/boost`, {
    method: "POST",
    data: body,
    headers: getAuthHeader(idToken),
  });
}

export function acceptBoost(boostId: string, idToken: string) {
  return apiFetch<BoostDTO>(`/boosts/${boostId}/accept`, {
    method: "POST",
    headers: getAuthHeader(idToken),
  });
}

/** Declines a quote, cancels a request under review, or stops a live Boost. */
export function stopBoost(boostId: string, idToken: string) {
  return apiFetch<BoostDTO>(`/boosts/${boostId}/stop`, {
    method: "POST",
    headers: getAuthHeader(idToken),
  });
}

/** GET /host/boosts — every Boost this host has requested. */
export function getHostBoosts(idToken: string) {
  return apiFetch<BoostDTO[]>("/host/boosts", {
    headers: getAuthHeader(idToken),
  });
}

/* ------------------------------------------------------------------ */
/*  Host tax profile                                                   */
/* ------------------------------------------------------------------ */

export type HostEntityType =
  | "individual"
  | "huf"
  | "company"
  | "firm"
  | "llp"
  | "other";

/** GET /hosts/{hostID}/tax-profile. The PAN is returned masked. */
export interface HostTaxProfileDTO {
  entity_type: HostEntityType;
  /** e.g. "ABCxxxx34F"; null until the host adds a PAN. */
  pan_masked: string | null;
  pan_name: string | null;
  gstin: string | null;
  gst_state_code: string | null;
  updated_at: string | null;
}

export interface UpdateHostTaxProfilePayload {
  entity_type: HostEntityType;
  pan: string;
  pan_name: string;
  gstin?: string | null;
}

export function getHostTaxProfile(hostId: string, idToken: string) {
  return apiFetch<HostTaxProfileDTO>(`/hosts/${hostId}/tax-profile`, {
    headers: getAuthHeader(idToken),
  });
}

export function updateHostTaxProfile(
  hostId: string,
  body: UpdateHostTaxProfilePayload,
  idToken: string,
) {
  return apiFetch<HostTaxProfileDTO>(`/hosts/${hostId}/tax-profile`, {
    method: "PUT",
    data: body,
    headers: getAuthHeader(idToken),
  });
}

/** GET /users/wallet/transactions — user's wallet payment history.
 *  Returns top-ups, bookings, and refunds (both wallet and source). Newest first. */
export function getWalletTransactions(userId: string, limit = 50, offset = 0) {
  return apiFetch<PaymentDTO[]>(
    `/users/wallet/transactions?user_id=${userId}&limit=${limit}&offset=${offset}`,
  );
}

// NOTE: all /payouts/* endpoints are auth.RequireUser-protected (F6). They
// must send `Authorization: Bearer <firebase-id-token>` or the backend returns
// 401 and React Query falls back to undefined (showing 0/empty everywhere).
// The body/URL `host_id` fields are now redundant — backend derives host from
// the auth token — but kept for backward compat with existing callers.

/** POST /payouts/methods — add a payout method */
export function addPayoutMethod(body: AddPayoutMethodPayload, idToken: string) {
  return apiFetch<PayoutMethodDTO>("/payouts/methods", {
    method: "POST",
    data: body,
    headers: getAuthHeader(idToken),
  });
}

/** GET /payouts/methods/{hostID} — list payout methods */
export function getPayoutMethods(hostId: string, idToken: string) {
  return apiFetch<PayoutMethodDTO[]>(`/payouts/methods/${hostId}`, {
    headers: getAuthHeader(idToken),
  });
}

/** PUT /payouts/methods/{methodID}/primary — set primary payout method */
export function setPrimaryPayoutMethod(
  methodId: string,
  hostId: string,
  idToken: string,
) {
  return apiFetch<{ message: string }>(`/payouts/methods/${methodId}/primary`, {
    method: "PUT",
    data: { host_id: hostId },
    headers: getAuthHeader(idToken),
  });
}

/** DELETE /payouts/methods/{methodID}?host_id=<uuid> */
export function deletePayoutMethod(
  methodId: string,
  hostId: string,
  idToken: string,
) {
  return apiFetch<{ message: string }>(`/payouts/methods/${methodId}`, {
    method: "DELETE",
    params: { host_id: hostId },
    headers: getAuthHeader(idToken),
  });
}

/** POST /payouts/withdraw — request a payout withdrawal */
export function withdraw(
  body: {
    host_id: string;
    amount_cents: number;
    idempotency_key: string;
    payout_method_id?: string;
  },
  idToken: string,
) {
  return apiFetch<PaymentDTO>("/payouts/withdraw", {
    method: "POST",
    data: body,
    headers: getAuthHeader(idToken),
  });
}

/** GET /payouts/earnings/{hostID} — earnings summary */
export function getEarnings(hostId: string, idToken: string) {
  return apiFetch<HostEarningsDTO>(`/payouts/earnings/${hostId}`, {
    headers: getAuthHeader(idToken),
  });
}

/** One row of the host's sales history — a booking made on one of their
 *  events, joined with the buyer and event for display. */
export interface HostSaleDTO {
  BookingID: string;
  EventID: string;
  EventTitle: string;
  BuyerUserID: string;
  BuyerName: string;
  BuyerEmail: string;
  BuyerAvatarURL: string | null;
  OccurrenceDate: string;
  Quantity: number;
  AmountCents: number;
  /** Paid to the host's own UPI: never part of the Myslotmate balance. */
  DirectUPI?: boolean;
  /** That payment's status: "received", or how far its refund is. */
  UPIStatus?: DirectPaymentDTO["status"] | "";
  NetEarningCents: number | null;
  ServiceFeeCents: number | null;
  /** Statutory deductions stamped at confirmation (optional until backend ships). */
  TcsCents?: number | null;
  TdsCents?: number | null;
  BoostCommissionCents?: number | null;
  /** What actually goes to the host's bank for this booking. */
  HostPayoutCents?: number | null;
  Status: "pending" | "confirmed" | "cancelled" | "refunded";
  CreatedAt: string;
  CancelledAt: string | null;
}

/** GET /payouts/sales — list of bookings on this host's events.
 *  `fromDate` is an RFC3339 timestamp; sales created before it are excluded.
 *  Pass undefined for all-time. */
export function getHostSales(
  idToken: string,
  opts?: { limit?: number; offset?: number; fromDate?: string },
) {
  const params: Record<string, string | number> = {};
  if (opts?.limit !== undefined) params.limit = opts.limit;
  if (opts?.offset !== undefined) params.offset = opts.offset;
  if (opts?.fromDate) params.from_date = opts.fromDate;
  return apiFetch<HostSaleDTO[]>("/payouts/sales", {
    params,
    headers: getAuthHeader(idToken),
  });
}

/** GET /payouts/history/{hostID} — paginated payout history */
export function getPayoutHistory(
  hostId: string,
  idToken: string,
  pagination?: { limit?: number; offset?: number },
) {
  return apiFetch<PaymentDTO[]>(`/payouts/history/${hostId}`, {
    params: pagination,
    headers: getAuthHeader(idToken),
  });
}

/* ------------------------------------------------------------------ */
/*  Co-hosting                                                         */
/* ------------------------------------------------------------------ */

/** One co-host of an event, as the owner sees them. */
export interface CoHostDTO {
  id: string;
  event_id: string;
  host_id: string;
  invited_by_host_id: string;
  /** awaiting_signup: invited by email, no host profile yet; becomes
   *  "pending" once they become a host with that email. */
  status: "pending" | "accepted" | "declined" | "revoked" | "awaiting_signup";
  /** Owner-controlled: may this co-host withdraw the event's earnings? */
  can_withdraw: boolean;
  responded_at: string | null;
  created_at: string;
  updated_at: string;
  host_name: string;
  host_email: string;
  host_avatar_url: string | null;
  /** Reserved or already paid out to this co-host from this event. */
  claimed_cents: number;
}

/** One event another host shared with the caller. */
export interface SharedEventDTO {
  cohost_id: string;
  event_id: string;
  event_title: string;
  event_slug: string | null;
  status: "pending" | "accepted" | "declined" | "revoked";
  can_withdraw: boolean;
  owner_name: string;
  /** When the invitation was sent, and when the experience itself runs. */
  invited_at: string;
  event_time: string;
  /** The event's withdrawable pool (sessions that already happened). */
  passed_cents: number;
  /** Taken by co-hosts so far — passed − claimed is what is left. */
  claimed_cents: number;
  available_cents: number;
  my_claimed_cents: number;
}

/** POST /cohosts/invite — invite a host to co-host one event, by email. Someone
 *  who isn't a host yet gets an "awaiting_signup" invite that turns into a
 *  normal one once they become a host. can_withdraw grants earnings access up
 *  front; it can also be flipped later. Gives up after 45 s (a waking server). */
export function inviteCoHost(
  body: { event_id: string; email: string; can_withdraw: boolean },
  idToken: string,
) {
  return apiFetch<CoHostDTO>("/cohosts/invite", {
    method: "POST",
    headers: getAuthHeader(idToken),
    data: body,
    timeout: 45_000,
  });
}

/** GET /cohosts/event/{eventID} — the event's co-host roster. */
export function listEventCoHosts(eventId: string, idToken: string) {
  return apiFetch<CoHostDTO[]>(`/cohosts/event/${eventId}`, {
    headers: getAuthHeader(idToken),
  });
}

/** PATCH /cohosts/{id}/withdraw-permission — flip the withdraw toggle. */
export function setCoHostCanWithdraw(
  cohostId: string,
  canWithdraw: boolean,
  idToken: string,
) {
  return apiFetch<{ can_withdraw: boolean }>(
    `/cohosts/${cohostId}/withdraw-permission`,
    {
      method: "PATCH",
      headers: getAuthHeader(idToken),
      data: { can_withdraw: canWithdraw },
    },
  );
}

/** DELETE /cohosts/{id} — revoke co-hosting. */
export function revokeCoHost(cohostId: string, idToken: string) {
  return apiFetch<{ status: string }>(`/cohosts/${cohostId}`, {
    method: "DELETE",
    headers: getAuthHeader(idToken),
  });
}

/** POST /cohosts/{id}/resend — email a still-pending invitation again. */
export function resendCoHostInvite(cohostId: string, idToken: string) {
  return apiFetch<{ status: string }>(`/cohosts/${cohostId}/resend`, {
    method: "POST",
    headers: getAuthHeader(idToken),
  });
}

/** Whether co-hosting concerns this host at all: invitations they received, and
 *  co-hosts they granted on their own experiences. Drives the dashboard tab. */
export interface CoHostSummaryDTO {
  received: number;
  granted: number;
}

/** GET /cohosts/summary — counts for the signed-in host. */
export function getCoHostSummary(idToken: string) {
  return apiFetch<CoHostSummaryDTO>("/cohosts/summary", {
    headers: getAuthHeader(idToken),
  });
}

/** GET /cohosts/shared — events shared WITH the caller. */
export function listSharedEvents(idToken: string) {
  return apiFetch<SharedEventDTO[]>("/cohosts/shared", {
    headers: getAuthHeader(idToken),
  });
}

/** POST /cohosts/{id}/respond — accept or decline an invitation. */
export function respondToCoHostInvite(
  cohostId: string,
  accept: boolean,
  idToken: string,
) {
  return apiFetch<{ accepted: boolean }>(`/cohosts/${cohostId}/respond`, {
    method: "POST",
    headers: getAuthHeader(idToken),
    data: { accept },
  });
}

/** POST /cohosts/{id}/withdraw — pull this event's earnings to the co-host's
 *  own primary payout method. amount_cents 0 = whatever is left. */
export function requestCoHostWithdrawal(
  cohostId: string,
  body: { amount_cents: number; idempotency_key?: string },
  idToken: string,
) {
  return apiFetch<PaymentDTO>(`/cohosts/${cohostId}/withdraw`, {
    method: "POST",
    headers: getAuthHeader(idToken),
    data: body,
  });
}

/* ------------------------------------------------------------------ */
/*  Reviews (write)                                                    */
/* ------------------------------------------------------------------ */

export interface CreateReviewPayload {
  user_id: string;
  event_id: string;
  rating: number;
  name?: string;
  description: string;
  photo_urls?: string[];
}

/** POST /reviews/ — submit a review */
export function createReview(body: CreateReviewPayload) {
  return apiFetch<ReviewDTO>("/reviews/", { method: "POST", data: body });
}

/** POST /reviews/{reviewId}/reply — host adds a reply to a review */
export function addReplyToReview(reviewId: string, body: { reply: string }) {
  return apiFetch<ReviewDTO>(`/reviews/${reviewId}/reply`, {
    method: "POST",
    data: body,
  });
}

/* ------------------------------------------------------------------ */
/*  Inbox                                                              */
/* ------------------------------------------------------------------ */

export interface InboxMessageDTO {
  id: string;
  event_id: string;
  sender_type: "system" | "host" | "guest";
  sender_id: string | null;
  message: string;
  attachment_url: string | null;
  is_read: boolean;
  created_at: string;
}

/** POST /inbox/send — send a message in an event thread */
export function sendMessage(body: {
  event_id: string;
  host_id: string;
  sender_type: "system" | "host" | "guest";
  sender_id?: string;
  message: string;
  attachment_url?: string;
}) {
  return apiFetch<InboxMessageDTO>("/inbox/send", {
    method: "POST",
    data: body,
  });
}

/** POST /inbox/broadcast — host broadcasts to all event attendees */
export function broadcastMessage(body: {
  host_id: string;
  event_id: string;
  message: string;
}) {
  return apiFetch<InboxMessageDTO>("/inbox/broadcast", {
    method: "POST",
    data: body,
  });
}

/** GET /inbox/event/{eventID} — all messages for an event thread */
export function getEventMessages(eventId: string) {
  return apiFetch<InboxMessageDTO[]>(`/inbox/event/${eventId}`);
}

/** GET /inbox/host/{hostID} — all messages across host's events */
export function getHostMessages(hostId: string) {
  return apiFetch<InboxMessageDTO[]>(`/inbox/host/${hostId}`);
}

/** POST /inbox/{messageID}/read — mark a message as read */
export function markMessageRead(messageId: string) {
  return apiFetch<{ message: string }>(`/inbox/${messageId}/read`, {
    method: "POST",
  });
}

/* ------------------------------------------------------------------ */
/*  Support                                                            */
/* ------------------------------------------------------------------ */

export interface SupportTicketDTO {
  id: string;
  user_id: string;
  category: "report_participant" | "technical_support" | "policy_help";
  reported_user_id: string | null;
  subject: string;
  messages: { sender: string; text: string; created_at: string }[];
  status: "open" | "in_progress" | "resolved" | "closed";
  event_id: string | null;
  session_date: string | null;
  report_reason: string | null;
  evidence_urls: string[];
  is_urgent: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateSupportTicketPayload {
  user_id: string;
  category: "report_participant" | "technical_support" | "policy_help";
  subject: string;
  message: string;
  reported_user_id?: string;
  event_id?: string;
  session_date?: string;
  report_reason?: string;
  evidence_urls?: string[];
  is_urgent?: boolean;
}

/** POST /support/ — create a support ticket */
export function createSupportTicket(body: CreateSupportTicketPayload) {
  return apiFetch<SupportTicketDTO>("/support/", {
    method: "POST",
    data: body,
  });
}

/** GET /support/{ticketID} — get a support ticket by ID */
export function getSupportTicket(ticketId: string) {
  return apiFetch<SupportTicketDTO>(`/support/${ticketId}`);
}

/** GET /support/user/{userID} — list all tickets for a user */
export function getUserTickets(userId: string) {
  return apiFetch<SupportTicketDTO[]>(`/support/user/${userId}`);
}

/** POST /support/{ticketID}/message — add a message to a ticket thread */
export function addSupportMessage(ticketId: string, message: string) {
  return apiFetch<SupportTicketDTO>(`/support/${ticketId}/message`, {
    method: "POST",
    data: { message },
  });
}

/** POST /support/{ticketID}/resolve — mark ticket as resolved */
export function resolveSupportTicket(ticketId: string) {
  return apiFetch<SupportTicketDTO>(`/support/${ticketId}/resolve`, {
    method: "POST",
  });
}

/* ════════════════════════════════════════════════════════════════════════════
   WALLET / TOP-UP
   ══════════════════════════════════════════════════════════════════════════ */

export interface WalletBalanceDTO {
  account_id: string;
  balance_cents: number; // balance in paise (100 paise = ₹1)
}

export interface TopupOrderDTO {
  order_id: string; // Razorpay order ID
  key_id: string; // Razorpay key for frontend
  amount_cents: number;
  currency: string;
}

export interface CreateTopupPayload {
  user_id: string;
  amount_cents: number;
  idempotency_key: string;
}

export interface TopupVerifyPayload {
  user_id: string;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

/** GET /users/wallet/balance — get user's wallet balance */
export function getWalletBalance(userId: string) {
  return apiFetch<WalletBalanceDTO>(`/users/wallet/balance?user_id=${userId}`);
}

/** POST /users/wallet/topup — create a Razorpay order for topping up wallet */
export function createTopupOrder(payload: CreateTopupPayload) {
  return apiFetch<TopupOrderDTO>("/users/wallet/topup", {
    method: "POST",
    data: payload,
  });
}

/** POST /users/wallet/topup/verify — verify Razorpay payment and credit wallet */
export function verifyTopupPayment(payload: TopupVerifyPayload) {
  return apiFetch<WalletBalanceDTO>("/users/wallet/topup/verify", {
    method: "POST",
    data: payload,
  });
}

/* ------------------------------------------------------------------ */
/*  Join requests (RSVP for private events)                            */
/* ------------------------------------------------------------------ */

// An RSVP-gated private event replaces the passkey prompt with "request to
// join": the guest submits the event's attendee-details form plus an optional
// note, and a host or admin approves. Approval only UNLOCKS booking — the guest
// still books and still pays, so nothing here moves money.
//
// Every route derives its identity (guest, host, admin) from the auth token, so
// all of these must send `Authorization: Bearer <token>`.

export type JoinRequestStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "withdrawn";

export interface JoinRequestDTO {
  id: string;
  event_id: string;
  user_id: string;
  /** The session this request is for — approval is per slot, not per event. */
  occurrence_date: string;
  status: JoinRequestStatus;
  message?: string;
  /** The attendee answers as submitted, for the host's review screen. */
  answers_snapshot: Record<string, unknown>;
  reviewed_by_kind?: "host" | "admin";
  reviewed_by_label?: string;
  reviewed_at?: string;
  review_note?: string;
  created_at: string;
  updated_at: string;
  // Joined for the review queues.
  user_name?: string;
  user_email?: string;
  user_phone?: string;
  user_avatar_url?: string | null;
  event_title?: string;
  event_slug?: string;
}

/** The attendee-detail answers, keyed as in the attendee-field catalog. */
export interface JoinRequestAnswers {
  name?: string | null;
  age?: number | null;
  gender?: string | null;
  qualification?: string | null;
  occupation?: string | null;
  marital_status?: string | null;
  contact_number?: string | null;
  whatsapp_number?: string | null;
  registration_type?: string | null;
  govt_id_url?: string | null;
  travel?: boolean | null;
  social_link?: string | null;
}

/**
 * POST /events/{id}/join-requests — ask to join ONE session of a private RSVP
 * event. `occurrence_date` names the slot; omit it only for a single-date
 * event, where the server falls back to the event's own time.
 */
export function submitJoinRequest(
  eventId: string,
  idToken: string,
  body: {
    message?: string;
    answers?: JoinRequestAnswers;
    occurrence_date?: string;
  },
) {
  return apiFetch<JoinRequestDTO>(`/events/${eventId}/join-requests`, {
    method: "POST",
    headers: getAuthHeader(idToken),
    data: body,
  });
}

/**
 * GET /events/{id}/join-requests/me — my request for ONE slot, or null if I
 * never asked about it. A request on another date is a different request.
 */
export function getMyJoinRequest(
  eventId: string,
  idToken: string,
  occurrenceDate?: string,
) {
  const qs = occurrenceDate
    ? `?occurrence_date=${encodeURIComponent(occurrenceDate)}`
    : "";
  return apiFetch<JoinRequestDTO | null>(
    `/events/${eventId}/join-requests/me${qs}`,
    { headers: getAuthHeader(idToken) },
  );
}

/** POST /join-requests/{id}/withdraw — retract my own pending request. */
export function withdrawJoinRequest(requestId: string, idToken: string) {
  return apiFetch<null>(`/join-requests/${requestId}/withdraw`, {
    method: "POST",
    headers: getAuthHeader(idToken),
  });
}

/** GET /join-requests/host — every request across the host's events. */
export function listHostJoinRequests(
  idToken: string,
  params: { status?: JoinRequestStatus; limit?: number; offset?: number } = {},
) {
  const qs = new URLSearchParams();
  if (params.status) qs.set("status", params.status);
  if (params.limit) qs.set("limit", String(params.limit));
  if (params.offset) qs.set("offset", String(params.offset));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiFetch<JoinRequestDTO[]>(`/join-requests/host${suffix}`, {
    headers: getAuthHeader(idToken),
  });
}

/** GET /join-requests/host/pending-count — for the dashboard badge. */
export function getHostPendingJoinRequestCount(idToken: string) {
  return apiFetch<{ pending: number }>("/join-requests/host/pending-count", {
    headers: getAuthHeader(idToken),
  });
}

/** POST /join-requests/{id}/approve — host approves; unlocks booking. */
export function approveJoinRequest(
  requestId: string,
  idToken: string,
  note?: string,
) {
  return apiFetch<JoinRequestDTO>(`/join-requests/${requestId}/approve`, {
    method: "POST",
    headers: getAuthHeader(idToken),
    data: { note },
  });
}

/** POST /join-requests/{id}/reject — host declines. */
export function rejectJoinRequest(
  requestId: string,
  idToken: string,
  note?: string,
) {
  return apiFetch<JoinRequestDTO>(`/join-requests/${requestId}/reject`, {
    method: "POST",
    headers: getAuthHeader(idToken),
    data: { note },
  });
}

/* ------------------------------------------------------------------ */
/*  Monthly passes                                                     */
/* ------------------------------------------------------------------ */

/** Host-side pass settings. price_cents 0 turns the pass off. */
export interface MonthlyPassInput {
  price_cents: number;
  /** Omit for "every session". */
  session_limit?: number | null;
  /** Omit for unlimited passes. */
  capacity?: number | null;
}

export interface UserPassDTO {
  id: string;
  event_id: string;
  user_id: string;
  price_cents: number;
  sessions_included: number | null;
  sessions_used: number;
  valid_from: string;
  valid_until: string;
  status: "active" | "expired" | "refunded";
  created_at: string;
}

export interface PassHolderDTO extends UserPassDTO {
  user_name: string;
  user_email: string;
  user_phone: string;
}

/** GET /passes/event/{eventID} — the caller's live pass + how many are left. */
export function getPassForEvent(eventId: string, idToken: string) {
  return apiFetch<{ pass: UserPassDTO | null; passes_left: number | null }>(
    `/passes/event/${eventId}`,
    { headers: getAuthHeader(idToken) },
  );
}

/** POST /passes/ — buy the event's monthly pass (wallet debit). */
export function purchasePass(
  eventId: string,
  idToken: string,
  idempotencyKey?: string,
  /** Private experiences: the passkey or per-guest access code. */
  passkey?: string,
) {
  return apiFetch<UserPassDTO>("/passes/", {
    method: "POST",
    headers: getAuthHeader(idToken),
    data: {
      event_id: eventId,
      idempotency_key: idempotencyKey,
      passkey: passkey?.trim() ? passkey.trim() : undefined,
    },
  });
}

/**
 * POST /passes/{passID}/reserve — book one session using one session off the
 * pass. tierId picks the ticket type: omitted = the basic ticket the pass
 * covers; a pricier tier charges the difference from the wallet.
 */
export function reservePassSession(
  passId: string,
  occurrenceDate: string,
  idToken: string,
  tierId?: string,
) {
  return apiFetch<BookingDTO>(`/passes/${passId}/reserve`, {
    method: "POST",
    headers: getAuthHeader(idToken),
    data: {
      occurrence_date: occurrenceDate,
      ...(tierId ? { price_tier_id: tierId } : {}),
    },
  });
}

/** POST /passes/{passID}/cancel — refund an unused pass inside the window. */
export function cancelPass(passId: string, idToken: string) {
  return apiFetch<UserPassDTO>(`/passes/${passId}/cancel`, {
    method: "POST",
    headers: getAuthHeader(idToken),
  });
}

/** GET /passes/me — every pass the caller has ever bought, newest first. */
export function getMyPasses(idToken: string) {
  return apiFetch<UserPassDTO[]>("/passes/me", {
    headers: getAuthHeader(idToken),
  });
}

/** GET /passes/host/event/{eventID} — the host's pass-holder roster. */
export function listPassHolders(eventId: string, idToken: string) {
  return apiFetch<PassHolderDTO[]>(`/passes/host/event/${eventId}`, {
    headers: getAuthHeader(idToken),
  });
}

/* ------------------------------------------------------------------ */
/*  Billing: platform fee receipts (invoices) and refund notes         */
/* ------------------------------------------------------------------ */

/** A fee invoice or credit note. Amounts are paise. */
export interface FeeDocumentDTO {
  id: string;
  kind: "invoice" | "credit_note";
  number: string;
  issued_at: string;
  source_type: "booking" | "pass" | "host_commission" | "host_pro";
  source_id: string;
  event_id?: string;
  /** Commission invoices: the month billed, e.g. "2026-11". */
  period?: string;
  event_title: string;
  original_number?: string;
  taxable_cents: number;
  cgst_cents: number;
  sgst_cents: number;
  igst_cents: number;
  total_cents: number;
}

/** GET /billing/documents: one booking's or pass's receipt and refund note. */
export function getFeeDocuments(
  sourceType: "booking" | "pass",
  sourceId: string,
) {
  return apiFetch<FeeDocumentDTO[]>("/billing/documents", {
    params: { source_type: sourceType, source_id: sourceId },
  });
}

/** GET /billing/documents/mine: every receipt and refund note of the signed-in guest. */
export function getMyFeeDocuments() {
  return apiFetch<FeeDocumentDTO[]>("/billing/documents/mine");
}

/** Downloads a receipt or refund note PDF to the device. */
export async function downloadFeeDocument(
  doc: Pick<FeeDocumentDTO, "id" | "number">,
) {
  const res = await api.request<Blob>({
    url: `/billing/documents/${doc.id}/pdf`,
    responseType: "blob",
    headers: await currentAuthHeader(),
  });
  const url = URL.createObjectURL(res.data);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Myslotmate-${doc.number.replaceAll("/", "-")}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Downloads the signed-in host's payout statement PDF for month "2026-11". */
export async function downloadHostStatement(month: string) {
  const res = await api.request<Blob>({
    url: "/billing/host-statement",
    params: { month, format: "pdf" },
    responseType: "blob",
    headers: await currentAuthHeader(),
  });
  const url = URL.createObjectURL(res.data);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Myslotmate-statement-${month}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** GET /billing/host-commission: the signed-in host's Boost commission invoices and credit notes. */
export function getHostCommissionDocuments() {
  return apiFetch<FeeDocumentDTO[]>("/billing/host-commission");
}

// ─── Promoter links (Phase 1) ────────────────────────────────────────────────
// The host gives a promoter a link (/r/CODE) and a matching code; bookings
// from either save the commission the host owes. The host pays outside the
// site and marks it paid. The admin turns it on per host (platform setting "promoters").

export type PromoterCommissionKind = "percent" | "flat";
export type PromoterCommissionStatus =
  | "pending"
  | "earned"
  | "cancelled"
  | "paid";

export interface PromoterDTO {
  id: string;
  host_id: string;
  host_name: string;
  host_slug: string;
  user_id: string;
  user_name: string;
  event_id?: string | null;
  event_title?: string | null;
  event_slug?: string | null;
  code: string;
  commission_kind: PromoterCommissionKind;
  /** Percent (1–50), or paise per ticket for flat. */
  commission_value: number;
  discount_percent: number;
  is_active: boolean;
  created_at: string;
  clicks: number;
  bookings: number;
  tickets: number;
  sales_cents: number;
  pending_cents: number;
  earned_cents: number;
  paid_cents: number;
}

export interface PromoterBookingDTO {
  booking_id: string;
  promoter_id: string;
  event_title: string;
  occurrence_date?: string | null;
  booked_at: string;
  tickets: number;
  source: "link" | "code";
  basis_cents: number;
  commission_cents: number;
  status: PromoterCommissionStatus;
  paid_at?: string | null;
  paid_note?: string | null;
}

export interface PromoterReportDTO {
  promoters: PromoterDTO[];
  bookings: PromoterBookingDTO[];
}

export interface PromoterPayload {
  user_phone?: string;
  user_email?: string;
  code?: string;
  event_id?: string | null;
  all_events?: boolean;
  commission_kind?: PromoterCommissionKind;
  commission_value?: number;
  discount_percent?: number;
  is_active?: boolean;
}

export interface PromoterTarget {
  code: string;
  event_slug?: string;
  host_slug: string;
}

/** GET /promoters/resolve/{code} — where a link goes; counts a click. */
export function resolvePromoterCode(code: string) {
  return apiFetch<PromoterTarget>(
    `/promoters/resolve/${encodeURIComponent(code)}`,
  );
}

/** GET /hosts/me/promoters-access — whether the admin opened Promoters to this host. */
export function getPromotersAccess() {
  return apiFetch<{ enabled: boolean }>(`/hosts/me/promoters-access`);
}

export function listMyPromoters() {
  return apiFetch<PromoterDTO[]>(`/hosts/me/promoters`);
}

export function createPromoter(body: PromoterPayload) {
  return apiFetch<PromoterDTO>(`/hosts/me/promoters`, {
    method: "POST",
    data: body,
  });
}

export function updatePromoter(id: string, body: PromoterPayload) {
  return apiFetch<PromoterDTO>(`/hosts/me/promoters/${id}`, {
    method: "PATCH",
    data: body,
  });
}

export function getPromoterReport(
  params: { promoter_id?: string; from?: string; to?: string } = {},
) {
  return apiFetch<PromoterReportDTO>(`/hosts/me/promoters/report`, { params });
}

export function markPromoterPaid(
  id: string,
  booking_ids: string[],
  note: string,
) {
  return apiFetch<{ marked: number }>(`/hosts/me/promoters/${id}/mark-paid`, {
    method: "POST",
    data: { booking_ids, note },
  });
}

/** GET /me/promoter-links — the signed-in user's own promoter links. */
export function getMyPromoterLinks() {
  return apiFetch<PromoterReportDTO>(`/me/promoter-links`);
}
