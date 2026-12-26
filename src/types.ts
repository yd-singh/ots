export interface SecretStatus {
  id: string;
  expiresAt: number | null;
  error?: string;
}

export interface RevealResponse {
  content?: string;
  error?: string;
}

export interface CreateSecretPayload {
  content: string;
  validityMs: number; // 0 means no expiry
}

export interface CreateSecretResponse {
  id: string;
  error?: string;
}
