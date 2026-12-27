// Holds the server-verified session token strictly in JS memory (never localStorage/sessionStorage).
let currentToken: string | null = null;

export function setAuthToken(token: string | null): void {
  currentToken = token && token.trim() ? token : null;
}

export function getAuthToken(): string | null {
  return currentToken;
}

export function clearAuthToken(): void {
  currentToken = null;
}
