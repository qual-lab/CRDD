/** Gitホストの設定エラーと固定診断コードを結び付ける。 @trace ARCH-000012 */
type GitHostConfigurationFailureCode =
  | "git_hosts_configuration_required"
  | "git_hosts_configuration_invalid"
  | "git_host_connection_configuration_invalid"
  | "git_host_connection_requires_client_login"
  | "git_host_monitor_configuration_invalid";

class GitHostConfigurationFailure extends Error {
  readonly code: GitHostConfigurationFailureCode;

  constructor(code: GitHostConfigurationFailureCode) {
    super(code);
    this.code = code;
  }
}

export function gitHostConfigurationFailure(
  code: GitHostConfigurationFailureCode,
): Error {
  return new GitHostConfigurationFailure(code);
}

export function readGitHostConfigurationFailure(
  cause: unknown,
): GitHostConfigurationFailureCode | undefined {
  return cause instanceof GitHostConfigurationFailure ? cause.code : undefined;
}
