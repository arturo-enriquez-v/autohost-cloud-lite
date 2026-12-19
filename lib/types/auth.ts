export interface LoginRequest {
  email: string;
  password: string;
  remember?: boolean;
}

export interface RegisterRequest {
  email: string;
  password: string;
  name?: string;
}

export interface AuthResponse {
  access_token: string;
  refresh_token?: string;
}

export interface User {
  uid: string;
  email: string;
  name?: string;
  avatar_url?: string | null;
  /** Global platform role ("admin" has full access). */
  role?: "admin" | "member";
  is_admin?: boolean;
  is_active?: boolean;
  projects?: import("@/lib/features/users/interfaces/user").ProjectMembership[];
  node_permissions?: import("@/lib/features/users/interfaces/user").NodePermissionGrant[];
}

/** Sign-up and sign-in options of the server (GET /v1/auth/setup-status). */
export interface SetupStatus {
  needs_setup: boolean;
  allow_registration: boolean;
  google_oauth_enabled: boolean;
  email_verification?: boolean;
  password_reset?: boolean;
}
