/** 外部ログイン・管理者設定の失敗を固定コードで搬送する。 @trace ARCH-000012 */
type LoginFailureCode =
  | "login_configuration_invalid"
  | "login_provider_unavailable"
  | "host_login_origin_invalid"
  | "host_administrator_unavailable"
  | "host_initialization_unavailable";

class LoginFailure extends Error {
  readonly code: LoginFailureCode;

  constructor(code: LoginFailureCode) {
    super(code);
    this.code = code;
  }
}

export function loginFailure(code: LoginFailureCode): Error {
  return new LoginFailure(code);
}

export function readLoginFailure(cause: unknown): LoginFailureCode | undefined {
  return cause instanceof LoginFailure ? cause.code : undefined;
}
