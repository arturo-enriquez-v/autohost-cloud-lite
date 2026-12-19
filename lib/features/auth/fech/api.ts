import { API_ENDPOINTS } from "@/config/constants";
import { backendFetch } from "@/lib/api";
import type { LoginRequest, RegisterRequest, AuthResponse } from "@/lib/types";

/**
 * Realiza login en el backend
 */
export async function loginBackend(data: LoginRequest, headers: Record<string, string> = {}) {
  return backendFetch(API_ENDPOINTS.AUTH.LOGIN, {
    method: "POST",
    headers,
    body: JSON.stringify(data),
  });
}

/**
 * Realiza registro en el backend
 */
export async function registerBackend(data: RegisterRequest, headers: Record<string, string> = {}) {
  return backendFetch(API_ENDPOINTS.AUTH.REGISTER, {
    method: "POST",
    headers,
    body: JSON.stringify(data),
  });
}

/**
 * Consumes an email verification link; signs in on success
 */
export async function verifyEmailBackend(token: string, headers: Record<string, string> = {}) {
  return backendFetch(API_ENDPOINTS.AUTH.VERIFY_EMAIL, {
    method: "POST",
    headers,
    body: JSON.stringify({ token }),
  });
}

/**
 * Sends a new verification link to an unverified account
 */
export async function resendVerificationBackend(email: string, headers: Record<string, string> = {}) {
  return backendFetch(API_ENDPOINTS.AUTH.RESEND_VERIFICATION, {
    method: "POST",
    headers,
    body: JSON.stringify({ email }),
  });
}

/**
 * Cierra sesión en el backend — envía el refresh_token para revocación
 */
export async function logoutBackend(accessToken: string, refreshToken?: string) {
  return backendFetch(API_ENDPOINTS.AUTH.LOGOUT, {
    method: "POST",
    body: JSON.stringify({ refresh_token: refreshToken ?? "" }),
  }, accessToken);
}

/**
 * Obtiene información del usuario actual
 */
export async function getMeBackend(accessToken: string) {
  return backendFetch(API_ENDPOINTS.AUTH.ME, {
    method: "GET",
  }, accessToken);
}

/**
 * Refresca el access token
 */
export async function refreshTokenBackend() {
  return backendFetch(API_ENDPOINTS.AUTH.REFRESH, {
    method: "POST",
  });
}

/**
 * Emails a password reset link
 */
export async function forgotPasswordBackend(email: string, headers: Record<string, string> = {}) {
  return backendFetch(API_ENDPOINTS.AUTH.FORGOT_PASSWORD, {
    method: "POST",
    headers,
    body: JSON.stringify({ email }),
  });
}

/**
 * Sets a new password with a reset link; signs in on success
 */
export async function resetPasswordBackend(token: string, password: string, headers: Record<string, string> = {}) {
  return backendFetch(API_ENDPOINTS.AUTH.RESET_PASSWORD, {
    method: "POST",
    headers,
    body: JSON.stringify({ token, password }),
  });
}

/**
 * Sign-up and sign-in options of this server
 */
export async function setupStatusBackend() {
  return backendFetch(API_ENDPOINTS.AUTH.SETUP_STATUS, { method: "GET" });
}
