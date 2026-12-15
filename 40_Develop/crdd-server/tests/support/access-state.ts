/**
 * Serverの試験が使うアクセス管理の保存状態を、固定値と公開操作で準備する。
 * @packageDocumentation
 * @responsibility Host保存先の管理状態Fileの形と登録Bindingの式を試験側の写しとして持ち、三Roleの主体・登録済みRepository・合成Gitホスト対象を公開操作で準備する。
 * @trace ARCH-000013
 * @trace RFD-IT-021
 * @level IT
 * @scope Serverの共有アクセス・管理・実行定義の複合試験。
 * @boundary アクセス管理の公開入口だけを呼ぶ。保存形式の検査規則はアクセス管理自身の試験が所有し、ここでは現行の形を写す。
 */
import assert from "node:assert/strict";
import crypto, { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { TestContext } from "node:test";
import {
  type AccountAccessPrincipal,
  type GitHostRepositoryReference,
  readManagementState,
  registerRepository,
} from "@qual-lab/crdd-access-management";
import { prepareAccessStore } from "./access-store.ts";
import { createRepositoryTestDirectory } from "./repository-test-directory.ts";

/** アクセス管理の役割。保存形式の写し。 */
type AccessRole = "administrator" | "manager" | "developer";

/**
 * 単一改訂の管理状態の写し。
 * @trace ARCH-000013
 * @boundary 試験が保存Fileを直接読み書きする箇所の型。保存形式の正本はアクセス管理。
 */
export type AccessManagementState = {
  contract: "crdd-access-management/state";
  revision: number;
  operationId: string;
  users: {
    userId: string;
    username: string;
    role: AccessRole;
    accountLinks?: {
      issuer: string;
      subject: string;
      accountBindingId: string;
      gitHubAccounts?: { accountId: string; gitHubBindingId: string }[];
    }[];
    invitation?: { email: string; digest: string; expiresAt: number };
  }[];
  registeredRepositories: {
    repositoryId: string;
    repositoryRoot: string;
    repositoryBindingId: string;
    repositoryRegistrationId: string;
    hostedRepository: GitHostRepositoryReference;
    workObservationBinding?: string;
  }[];
  initialization: {
    stage: "completed";
    attemptId: string;
    initialUserId: string;
    connection: "account_confirmed";
  };
};

// 合成登録で使うGitホストの対象。
const FIXTURE_HOSTED_REPOSITORY: GitHostRepositoryReference = Object.freeze({
  provider: "github",
  host: "github.com",
  repositoryId: "92",
  providerData: Object.freeze({ installationId: "24" }),
});

/**
 * Repository IDとRootから登録Bindingの識別子を計算する（アクセス管理の式の写し）。
 * @trace ARCH-000013
 * @input repositoryId: 検査済みID。repositoryRoot: 絶対Root。
 * @returns binding識別子。
 */
export function deriveRepositoryBindingId(
  repositoryId: string,
  repositoryRoot: string,
): string {
  const normalizedRoot = path.resolve(repositoryRoot).replace(/[\\/]+$/u, "");
  const bindingRoot =
    process.platform === "win32"
      ? normalizedRoot.toLowerCase()
      : normalizedRoot;
  return `binding-${createHash("sha256").update(`${repositoryId}\n${bindingRoot}`, "utf8").digest("hex").slice(0, 32)}`;
}

/**
 * 非秘密の管理状態を、キーを整列した固定byteへ変換する。
 * @trace ARCH-000013
 */
export function stateBytes(value: unknown): Buffer {
  return Buffer.from(
    `${JSON.stringify(value, (_key, item: unknown) =>
      item !== null && typeof item === "object" && !Array.isArray(item)
        ? Object.fromEntries(
            Object.entries(item).sort(([a], [b]) =>
              a < b ? -1 : a > b ? 1 : 0,
            ),
          )
        : item,
    )}\n`,
  );
}

/**
 * 三Roleの確認済み主体と、登録済みの自己生成Repositoryを持つ保存先を準備する。
 * @trace RFD-IT-021
 * @input t: 生成物の清掃を所有する試験。
 * @returns 保存先Root・保存Directory・登録前の状態・主体・登録対象。
 */
export function contentFixture(t: TestContext) {
  const f = managementFixture(t),
    target = repositoryFixture(t);
  assert.equal(
    registerRepository(
      f.root,
      f.principals.manager,
      f.state.revision,
      crypto.randomUUID(),
      target.manifest.repositoryId,
      target.directory,
      observeFixtureDirectory,
      readFixtureManifest,
    ).status,
    "completed",
  );
  return { ...f, target };
}

/**
 * 登録済みの対象と開発者に、合成の外部IDとGitホスト対象を結び付ける。
 * @trace RFD-IT-021
 * @input t: 生成物の清掃を所有する試験。
 * @returns contentFixtureの結果と、現在の状態・開発者の主体・共有候補・状態Fileの所在。
 */
export function hostedContentFixture(t: TestContext) {
  const f = contentFixture(t);
  const currentPath = path.join(f.directory, "access-management.json");
  const state = JSON.parse(
    fs.readFileSync(currentPath, "utf8"),
  ) as AccessManagementState;
  const user = state.users.find(({ role }) => role === "developer");
  const registration = state.registeredRepositories[0];
  assert.ok(user && registration);
  const accountBindingId = crypto.randomUUID();
  user.accountLinks = [
    {
      issuer: "https://accounts.google.com",
      subject: "hosted-fixture",
      accountBindingId,
    },
  ];
  registration.hostedRepository = FIXTURE_HOSTED_REPOSITORY;
  fs.writeFileSync(currentPath, stateBytes(state));
  assert.equal(
    readManagementState(f.root, f.principals.administrator, "users").status,
    "completed",
  );
  const principal = {
    kind: "account" as const,
    userId: user.userId,
    accountBindingId,
    expiresAt: Date.now() + 120_000,
  };
  const candidate = {
    repositoryId: registration.repositoryId,
    repositoryBindingId: registration.repositoryBindingId,
    repositoryRegistrationId: registration.repositoryRegistrationId,
    hostedRepository: FIXTURE_HOSTED_REPOSITORY,
  };
  return { ...f, state, principal, candidate, currentPath };
}

/** 三Roleの確認済み主体を持つ管理状態を、試験所有のHost保存先へ書く。 */
function managementFixture(t: TestContext) {
  const owned = createRepositoryTestDirectory("crdd-server-access-store-");
  t.after(() => owned.cleanup());
  const store = prepareAccessStore(owned.path);
  const state: AccessManagementState = {
    contract: "crdd-access-management/state",
    revision: 2,
    operationId: "00000000-0000-4000-8000-000000000002",
    users: [],
    registeredRepositories: [],
    initialization: {
      stage: "completed",
      attemptId: "00000000-0000-4000-8000-000000000001",
      initialUserId: "00000000-0000-4000-8000-000000000003",
      connection: "account_confirmed",
    },
  };
  const principals = {} as Record<AccessRole, AccountAccessPrincipal>;
  for (const [index, role] of (
    ["administrator", "manager", "developer"] as const
  ).entries()) {
    const userId = `00000000-0000-4000-8000-${String(index + 3).padStart(12, "0")}`;
    const accountBindingId = crypto.randomUUID();
    state.users.push({
      userId,
      username: index === 0 ? "模擬管理者" : role,
      role,
      accountLinks: [
        {
          issuer: "https://fixture-identity.example.test",
          subject: index === 0 ? "initial-administrator" : userId,
          accountBindingId,
        },
      ],
    });
    principals[role] = {
      kind: "account",
      userId,
      accountBindingId,
      expiresAt: Date.now() + 300_000,
    };
  }
  fs.writeFileSync(
    path.join(store.directory, "access-management.json"),
    stateBytes(state),
  );
  assert.equal(
    readManagementState(store.root, principals.administrator, "users").status,
    "completed",
  );
  return { root: store.root, directory: store.directory, state, principals };
}

/** Manifestと現在投影を持つ自己生成の登録対象を用意する。 */
function repositoryFixture(t: TestContext) {
  const owned = createRepositoryTestDirectory("crdd-server-access-target-");
  t.after(() => owned.cleanup());
  const directory = owned.path;
  const manifest = {
    projectId: "project.fixture",
    repositoryId: "repository.fixture",
    repositoryRole: "development",
  };
  fs.mkdirSync(path.join(directory, ".crdd", "config"), { recursive: true });
  const manifestPath = path.join(
    directory,
    ".crdd",
    "config",
    "repository-manifest.json",
  );
  fs.writeFileSync(manifestPath, JSON.stringify(manifest));
  const headings = [
    "今どうなっているか",
    "何が危ない、または止まっているか",
    "今、人間が決めることは何か",
    "なぜこの状態・判断になったか",
    "次に何をすべきか",
  ];
  const context =
    "# Project Context\n\nProject ID: project.fixture\nRepository ID: repository.fixture\nRepository Role: development\n" +
    headings
      .map(
        (heading, i) =>
          `\n## ${i + 1}. ${heading}\n\n### 結論\n\n自己生成試験。\n\n| 項目 | 内容 |\n|---|---|\n| 試験 | 固定 |\n`,
      )
      .join("");
  fs.writeFileSync(path.join(directory, "PROJECT_CONTEXT.md"), context);
  return { directory, manifest, manifestPath, context };
}

/** 登録の呼出し側として、自己所有ディレクトリを渡す。 */
function observeFixtureDirectory(directory: string) {
  return {
    directory,
    isCurrent: () => true,
    hostedRepository: FIXTURE_HOSTED_REPOSITORY,
  };
}

/** 登録の呼出し側として、固定ManifestのRepository IDだけを読む。読めない・不正ならnull。 */
function readFixtureManifest(directory: string) {
  try {
    const value: unknown = JSON.parse(
      fs.readFileSync(
        path.join(directory, ".crdd", "config", "repository-manifest.json"),
        "utf8",
      ),
    );
    const declared = (value as { repositoryId?: unknown } | null)?.repositoryId;
    return typeof declared === "string" ? { repositoryId: declared } : null;
  } catch {
    return null;
  }
}
