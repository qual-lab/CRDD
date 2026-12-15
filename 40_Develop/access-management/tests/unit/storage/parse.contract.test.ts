/**
 * 現行の管理保存形式と初期化の整合を確認する。
 * @responsibility 保存レコードの未知の項目、不正な初期状態、不正なUTF-8を拒否することを確認する。
 * @trace RFD-UT-028
 * @level UT
 */
import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { deriveRepositoryBindingId } from "../../../src/repository/binding.ts";
import { parseAccessManagementState } from "../../../src/storage/parse.ts";
import type { AccessManagementState } from "../../../src/storage/types.ts";

const initial = "00000000-0000-4000-8000-000000000001";
const userId = "00000000-0000-4000-8000-000000000002";
const accountBindingId = "00000000-0000-4000-8000-000000000003";
function fresh(): AccessManagementState {
  return {
    contract: "crdd-access-management/state",
    revision: 1,
    operationId: initial,
    users: [
      {
        userId,
        username: "管理者",
        role: "administrator",
        accountLinks: [
          {
            issuer: "https://login.example.test",
            subject: "fixture",
            accountBindingId,
          },
        ],
      },
    ],
    registeredRepositories: [],
    initialization: {
      stage: "completed",
      attemptId: initial,
      initialUserId: userId,
      connection: "account_confirmed",
    },
  };
}
const parse = (value: unknown) =>
  parseAccessManagementState(Buffer.from(JSON.stringify(value)));

test("現行の管理保存形式は未知の項目と不正な初回状態を拒否する", () => {
  const value = fresh();
  assert.deepEqual(parse(value), { status: "parsed", state: value });
  assert.equal(parse({ ...value, unknownField: [] }).status, "invalid");
  assert.equal(parse({ ...value, schemaRevision: 5 }).status, "invalid");
  for (const initialization of [
    { ...value.initialization, stage: "unknown" },
    { ...value.initialization, connection: "unknown" },
    { ...value.initialization, initialUserId: accountBindingId },
  ])
    assert.equal(parse({ ...value, initialization }).status, "invalid");
  assert.equal(
    parse({ ...value, operationId: accountBindingId }).status,
    "invalid",
  );
  assert.equal(
    parse({ ...value, users: [{ ...value.users[0], accountLinks: [] }] })
      .status,
    "invalid",
  );
  assert.equal(
    parse({ ...value, users: [{ ...value.users[0], role: "manager" }] }).status,
    "invalid",
  );
});

test("現在の利用者・本人紐付け・登録参照を閉形式で保つ", () => {
  const value = fresh();
  value.revision = 2;
  value.operationId = accountBindingId;
  const repositoryRoot = path.resolve("fixture");
  const repositoryId = "repository.fixture";
  value.registeredRepositories = [
    {
      repositoryId,
      repositoryRoot,
      repositoryRegistrationId: "00000000-0000-4000-8000-000000000004",
      repositoryBindingId: deriveRepositoryBindingId(
        repositoryId,
        repositoryRoot,
      ),
      hostedRepository: {
        provider: "github",
        host: "github.com",
        repositoryId: "92",
        providerData: { installationId: "24" },
      },
    },
  ];
  assert.equal(parse(value).status, "parsed");
  const user = value.users[0];
  const link = user?.accountLinks?.[0];
  const repository = value.registeredRepositories[0];
  assert.ok(user && link && repository);
  const { accountBindingId: accountId, ...identity } = link;
  const { repositoryBindingId: repositoryIdBinding, ...registration } =
    repository;
  const withoutRegistration = { ...repository };
  Reflect.deleteProperty(withoutRegistration, "repositoryRegistrationId");
  assert.equal(
    parse({ ...value, registeredRepositories: [withoutRegistration] }).status,
    "invalid",
    "登録世代を持たない旧登録は、保存先の結合が正しくても読まない",
  );
  for (const invalid of [
    {
      ...value,
      users: [
        { ...user, accountLinks: [{ ...identity, bindingId: accountId }] },
      ],
    },
    {
      ...value,
      registeredRepositories: [
        { ...registration, bindingId: repositoryIdBinding },
      ],
    },
    {
      ...value,
      users: [
        {
          ...user,
          accountLinks: [
            { ...identity, accountBindingId: repositoryIdBinding },
          ],
        },
      ],
    },
    {
      ...value,
      registeredRepositories: [
        { ...registration, repositoryBindingId: accountId },
      ],
    },
  ])
    assert.equal(parse(invalid).status, "invalid");
  const duplicate = structuredClone(value);
  const duplicateUser = duplicate.users[0];
  assert.ok(duplicateUser);
  duplicate.users.push({ ...duplicateUser, userId: initial });
  assert.equal(parse(duplicate).status, "invalid");
  const wrong = structuredClone(value);
  const wrongRegistration = wrong.registeredRepositories[0];
  assert.ok(wrongRegistration);
  wrongRegistration.repositoryBindingId = "binding-invalid";
  assert.equal(parse(wrong).status, "invalid");
  const unknownHostField = structuredClone(value);
  const host = unknownHostField.registeredRepositories[0]?.hostedRepository;
  assert.ok(host);
  Object.assign(host, {
    installationId: "24",
  });
  assert.equal(parse(unknownHostField).status, "invalid");
});

test("不正UTF-8を拒否し、旧容量上限を超える正規JSONを受け付ける", () => {
  assert.equal(
    parseAccessManagementState(Uint8Array.from([0xc3, 0x28])).status,
    "invalid",
  );
  const text = JSON.stringify(fresh()) + " ".repeat(17 * 1024 * 1024);
  assert.equal(parseAccessManagementState(Buffer.from(text)).status, "parsed");
});
