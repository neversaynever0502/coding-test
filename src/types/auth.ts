export type LoginRequest = {
  email: string
  password: string
}

export type LoginSuccess = {
  email: string
}

export type AuthErrorCode =
  | 'METHOD_NOT_ALLOWED'
  | 'INVALID_JSON'
  | 'INVALID_CREDENTIALS'
  | 'MISSING_FIELDS'
  | 'TOO_MANY_ATTEMPTS'
  | 'NOT_CONFIGURED'
  | 'DB_UNAVAILABLE'
  | 'UNKNOWN'

export type AuthError = {
  code: AuthErrorCode
  message: string
  detail?: string
  retryable: boolean
}

export type AuthResponse<T> = { status: 'success'; data: T } | { status: 'error'; error: AuthError }

export type LoginResponse = AuthResponse<LoginSuccess>

/** GET /api/admin/me 的回應 */
export type SessionResponse = AuthResponse<{ authenticated: boolean; email: string | null }>

/** 前端可以直接用的三種狀態 */
export type LoginState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; data: LoginSuccess }
  | { status: 'error'; error: AuthError }
