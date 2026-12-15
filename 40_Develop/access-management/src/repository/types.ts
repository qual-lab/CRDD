/**
 * Repositoryの接続・公開操作・認可済み集合の型を定義する。
 * @packageDocumentation
 * @responsibility 既存の操作・認可・保存境界を維持し、この責務の実装を集約する。
 * @trace ARCH-000013
 */

/** 共有内容への認可で照会する外部ホストの安定した対象ID。Git履歴・Path・資格は含めない。 */
export type GitHostRepositoryReference = Readonly<{
  provider: string;
  host: string;
  repositoryId: string;
  providerData: Readonly<Record<string, string>>;
}>;

/** 外部ホストで権限を確認するための現在の登録候補。世代は対象の差替えの判定にだけ使う。 */
export type SharedRepositoryCandidate = Readonly<{
  repositoryId: string;
  repositoryBindingId: string;
  repositoryRegistrationId: string;
  hostedRepository: GitHostRepositoryReference;
}>;

/**
 * 呼出し側が読んだRepository Manifestのうち、登録との照合に使う値。
 * @responsibility 宣言されたRepository IDだけを照合の入力として表す。
 * @trace ARCH-000013
 * @shape repositoryIdと、呼出し側が保持する任意の宣言値。
 * @invariant 読取り・Schema検査は呼出し側が行う。ここでは登録のIDとの一致だけを確認する。
 * @boundary 呼出し側の設定読取りとAMの登録照合。
 * @security Path・生本文・例外を含めない。
 * @compatibility 設定モデルのManifest宣言をそのまま渡せる。
 */
export type RepositoryManifestIdentity = Readonly<{ repositoryId: string }>;

/**
 * 同じ要求で許可されたリポジトリの対象を保持する。
 * @responsibility リポジトリ・登録と実ディレクトリを結び付ける。
 * @trace ARCH-000013
 * @shape リポジトリID、登録世代、呼出し側が読んだmanifest、rootと外部ホストの識別子。
 * @invariant 管理改訂は集合側で保持し、本文の版と混同しない。
 * @boundary 信頼した同Processの今回要求だけ。
 * @security 保存・cache・TransportへのRoot公開を禁止する。
 * @compatibility 次要求では現在認可を再評価する。
 */
export type AuthorizedRepository<
  Manifest extends RepositoryManifestIdentity = RepositoryManifestIdentity,
> = Readonly<{
  repositoryId: string;
  repositoryBindingId: string;
  repositoryRegistrationId: string;
  manifest: Manifest;
  root: string;
  hostedRepository: GitHostRepositoryReference;
}>;

/**
 * 登録・認可済み集合の読取りで、本人の失効と観測不能・検査後の変化を区別する。
 * @responsibility 読取り関数の結果を完了・失効・取得不能の三形へそろえる。
 * @trace ARCH-000013
 * @shape completedはvalue、revokedは本人・紐付けの失効または管理状態の未初期化、unavailableは固定reason。
 * @invariant 部分観測・例外を完了へ変えない。changedは事前確認後に管理改訂・登録・Manifestの宣言が変わったこと、observation_unknownは保存途中・欠測・読取り不能、lock_unavailableは排他の取得不能、release_unknownは排他の解放未確認を表す。
 * @boundary AM内部Consumer向け。外部応答DTOではない。
 * @security 失敗時はRoot・対象一覧・資格情報を返さない。
 * @compatibility 同じ要求だけで使う短命値であり失効機構ではない。保存しない。
 */
export type RepositoryReadResult<T> =
  | Readonly<{ status: "completed"; value: T }>
  | Readonly<{ status: "revoked" }>
  | Readonly<{
      status: "unavailable";
      reason:
        | "repository_access_changed"
        | "repository_access_lock_unavailable"
        | "repository_access_observation_unknown"
        | "repository_access_release_unknown";
    }>;

/**
 * 同改訂の許可集合と取得不能を区別する。
 * @responsibility 認証済み空集合だけを成功とし、部分観測を成功にしない。
 * @trace ARCH-000013
 * @shape RepositoryReadResultのvalueにmanagementRevisionとrepositoriesを持つ。
 * @invariant managementRevisionはContext本文の版ではない。
 * @boundary AM内部Consumer向け。外部応答DTOではない。
 * @security 失敗時はRoot・対象一覧・資格情報を返さない。
 * @compatibility 同じ要求だけで使う短命値であり失効機構ではない。
 */
export type RepositoryAccessCollectionResult<
  Manifest extends RepositoryManifestIdentity = RepositoryManifestIdentity,
> = RepositoryReadResult<
  Readonly<{
    managementRevision: number;
    repositories: readonly AuthorizedRepository<Manifest>[];
  }>
>;

/**
 * 登録／公開管理の非秘密な保存結果。
 * @responsibility 認可前拒否と認可後の既知出版を分離する。
 * @trace ARCH-000013
 * @shape 完了、固定拒否、認可後未完了の閉じた共用体。
 * @invariant 先行操作を今回の出版へ帰属しない。
 * @boundary AM保存と内部Consumer。
 * @security 全Snapshot・秘密・内部Pathを含めない。
 * @compatibility Transport公開の採用ではない。
 */
export type RepositoryManagementResult =
  | Readonly<{
      status: "completed";
      operationId: string;
      expectedRevision: number;
      revision: number;
      repositoryId: string;
      publication: "confirmed";
      cleanupConfirmed: true;
    }>
  | Readonly<{ status: "unavailable"; reason: "management_operation_rejected" }>
  | Readonly<{
      status: "unavailable";
      reason: "management_operation_unavailable";
      primaryFailure: string;
      operationId: string;
      expectedRevision: number;
      observedRevision: number | null;
      publication: "not_attempted" | "unconfirmed" | "confirmed";
      cleanupConfirmed: boolean;
    }>;
