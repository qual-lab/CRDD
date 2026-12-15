/**
 * 回帰対象・静的Owner・高負荷試験の実行条件を決める。
 * @responsibility 台帳モデルを入力として保守的な変更影響と明示条件を評価し、試験を起動しない。
 * @trace ARCH-000003
 */
import {
  testCatalogPath,
  type TestCatalog,
  type TestCatalogEntry,
  type TestLevel,
} from "@qual-lab/crdd-document-model";

/**
 * test-catalogで使用するResource Intensive Test Authorityの値契約を定義する。
 *
 * @responsibility Resource Intensive Test AuthorityのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000003
 * @shape ResourceIntensiveTestAuthorityが表すProperty、識別子およびRelationを型として固定する。
 * @invariant ResourceIntensiveTestAuthorityで宣言した値と責務の対応を維持する。
 * @boundary N/A: ResourceIntensiveTestAuthorityの宣言は外部境界を開かない。
 * @security N/A: ResourceIntensiveTestAuthorityはAuthority、秘密値または信頼判断を扱わない。
 * @compatibility ResourceIntensiveTestAuthorityの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
export type ResourceIntensiveTestAuthority = Readonly<{
  authorized: boolean;
  purpose: string | null;
  environment: string | null;
  maximumDurationMinutes: number | null;
  maximumInvocations: number | null;
  maximumCredits: number | null;
  cleanup: string | null;
  stopCondition: string | null;
}>;

/**
 * Resource Intensive Test Authorityを観測する。
 *
 * @responsibility Resource Intensive Test Authorityの観測対象、取得根拠、観測不能結果の境界を所有する。
 * @trace ARCH-000003
 * @input levels: ReadonlySet<TestLevel>、authority: ResourceIntensiveTestAuthority
 * @returns readonly string[]を返す。
 * @precondition 「levels: ReadonlySet<TestLevel>、authority: ResourceIntensiveTestAuthority」がinspectResourceIntensiveTestAuthorityの入力契約を満たす。
 * @postcondition inspectResourceIntensiveTestAuthorityの責務を完了した結果だけを返す。
 * @effect N/A: inspectResourceIntensiveTestAuthorityは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: inspectResourceIntensiveTestAuthorityは独自の失敗分岐を所有しない。
 * @invariant inspectResourceIntensiveTestAuthorityは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: inspectResourceIntensiveTestAuthorityはProcess内の同一Subsystemで完結する。
 * @security inspectResourceIntensiveTestAuthorityはAuthority、秘密値または信頼情報を責務外へ拡張・公開しない。
 * @concurrency N/A: inspectResourceIntensiveTestAuthorityは共有非同期状態を持たない同期処理である。
 */
export function inspectResourceIntensiveTestAuthority(
  levels: ReadonlySet<TestLevel>,
  authority: ResourceIntensiveTestAuthority,
): readonly string[] {
  if (!levels.has("performance") && !levels.has("longevity")) return [];
  const failures: string[] = [];
  if (!authority.authorized) failures.push("authorization_missing");
  if (!authority.purpose) failures.push("purpose_missing");
  if (!authority.environment) failures.push("environment_missing");
  if (
    authority.maximumDurationMinutes === null ||
    authority.maximumDurationMinutes <= 0
  )
    failures.push("duration_cap_missing");
  if (
    authority.maximumInvocations === null ||
    !Number.isInteger(authority.maximumInvocations) ||
    authority.maximumInvocations <= 0
  )
    failures.push("invocation_cap_missing");
  if (authority.maximumCredits === null || authority.maximumCredits < 0)
    failures.push("credit_cap_missing");
  if (!authority.cleanup) failures.push("cleanup_missing");
  if (!authority.stopCondition) failures.push("stop_condition_missing");
  return failures;
}

/**
 * owner For Pathを決定する。
 *
 * @responsibility owner For Pathの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000003
 * @input changedPath: string
 * @returns TestCatalogEntry["owner"] | nullを返す。
 * @precondition 「changedPath: string」がownerForPathの入力契約を満たす。
 * @postcondition ownerForPathの責務を完了した結果だけを返す。
 * @effect N/A: ownerForPathは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: ownerForPathは独自の失敗分岐を所有しない。
 * @invariant ownerForPathは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: ownerForPathはProcess内の同一Subsystemで完結する。
 * @security N/A: ownerForPathはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: ownerForPathは共有非同期状態を持たない同期処理である。
 */
function ownerForPath(
  catalog: TestCatalog,
  changedPath: string,
): string | null {
  let match: TestCatalog["owners"][number] | undefined;
  for (const owner of catalog.owners)
    if (
      (changedPath === owner.root ||
        changedPath.startsWith(`${owner.root}/`)) &&
      (match === undefined || owner.root.length > match.root.length)
    )
      match = owner;
  return match?.id ?? null;
}

function documentationOwners(catalog: TestCatalog): Set<string> {
  return new Set(
    catalog.tests
      .filter((entry) =>
        entry.semanticTags.includes("documentation_validation"),
      )
      .map((entry) => entry.owner),
  );
}

/**
 * Documentation Pathかを判定する。
 *
 * @responsibility Documentation Pathの判定条件とtrue／false境界を所有する。
 * @trace ARCH-000003
 * @input changedPath: string
 * @returns booleanを返す。
 * @precondition 「changedPath: string」がisDocumentationPathの入力契約を満たす。
 * @postcondition isDocumentationPathの責務を完了した結果だけを返す。
 * @effect N/A: isDocumentationPathは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: isDocumentationPathは独自の失敗分岐を所有しない。
 * @invariant isDocumentationPathは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: isDocumentationPathはProcess内の同一Subsystemで完結する。
 * @security N/A: isDocumentationPathはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: isDocumentationPathは共有非同期状態を持たない同期処理である。
 */
function isDocumentationPath(changedPath: string): boolean {
  return changedPath.toLowerCase().endsWith(".md");
}

/**
 * Shared Runtime Pathかを判定する。
 *
 * @responsibility Shared Runtime Pathの判定条件とtrue／false境界を所有する。
 * @trace ARCH-000003
 * @input changedPath: string
 * @returns booleanを返す。
 * @precondition 「changedPath: string」がisSharedRuntimePathの入力契約を満たす。
 * @postcondition isSharedRuntimePathの責務を完了した結果だけを返す。
 * @effect N/A: isSharedRuntimePathは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: isSharedRuntimePathは独自の失敗分岐を所有しない。
 * @invariant isSharedRuntimePathは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: isSharedRuntimePathはProcess内の同一Subsystemで完結する。
 * @security N/A: isSharedRuntimePathはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: isSharedRuntimePathは共有非同期状態を持たない同期処理である。
 */
function isSharedRuntimePath(
  catalog: TestCatalog,
  changedPath: string,
): boolean {
  return (
    changedPath === testCatalogPath ||
    catalog.sharedRuntimePaths.includes(changedPath)
  );
}

/**
 * applicable Consumer Bindingsを決定する。
 *
 * @responsibility applicable Consumer Bindingsの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000003
 * @input catalog: TestCatalog、changedPath: string、producerOwner: TestCatalogEntry["owner"]
 * @returns applicableConsumerBindingsの計算結果を返す。
 * @precondition 「catalog: TestCatalog、changedPath: string、producerOwner: TestCatalogEntry["owner"]」がapplicableConsumerBindingsの入力契約を満たす。
 * @postcondition applicableConsumerBindingsの責務を完了した結果だけを返す。
 * @effect N/A: applicableConsumerBindingsは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: applicableConsumerBindingsは独自の失敗分岐を所有しない。
 * @invariant applicableConsumerBindingsは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: applicableConsumerBindingsはProcess内の同一Subsystemで完結する。
 * @security N/A: applicableConsumerBindingsはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: applicableConsumerBindingsは共有非同期状態を持たない同期処理である。
 */
function applicableConsumerBindings(
  catalog: TestCatalog,
  changedPath: string,
  producerOwner: TestCatalogEntry["owner"],
) {
  const ownerBindings = catalog.consumerBindings.filter(
    (binding) => binding.producerOwner === producerOwner,
  );
  const matchedBindings = ownerBindings.filter((binding) =>
    binding.producerPaths.some(
      (producerPath) =>
        changedPath === producerPath ||
        changedPath.startsWith(
          producerPath.endsWith("/") ? producerPath : `${producerPath}/`,
        ),
    ),
  );
  return matchedBindings.length > 0 ? matchedBindings : ownerBindings;
}

/**
 * Regression Static Ownersを選択する。
 *
 * @responsibility Regression Static Ownersの候補集合、選択理由、選択不能時の境界を所有する。
 * @trace ARCH-000003
 * @input catalog: TestCatalog、changedPaths: readonly string[]、selectedEntries: readonly TestCatalogEntry[]
 * @returns readonly TestCatalogEntry["owner"][]を返す。
 * @precondition 「catalog: TestCatalog、changedPaths: readonly string[]、selectedEntries: readonly TestCatalogEntry[]」がselectRegressionStaticOwnersの入力契約を満たす。
 * @postcondition selectRegressionStaticOwnersの責務を完了した結果だけを返す。
 * @effect N/A: selectRegressionStaticOwnersは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: selectRegressionStaticOwnersは独自の失敗分岐を所有しない。
 * @invariant selectRegressionStaticOwnersは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: selectRegressionStaticOwnersはProcess内の同一Subsystemで完結する。
 * @security N/A: selectRegressionStaticOwnersはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: selectRegressionStaticOwnersは共有非同期状態を持たない同期処理である。
 */
export function selectRegressionStaticOwners(
  catalog: TestCatalog,
  changedPaths: readonly string[],
  selectedEntries: readonly TestCatalogEntry[],
): readonly TestCatalogEntry["owner"][] {
  const owners = new Set(selectedEntries.map((entry) => entry.owner));
  const docOwners = documentationOwners(catalog);
  for (const rawPath of changedPaths) {
    const changedPath = rawPath.replaceAll("\\", "/").replace(/^\.\//u, "");
    if (isSharedRuntimePath(catalog, changedPath)) {
      for (const owner of catalog.owners) owners.add(owner.id);
      continue;
    }
    const direct = catalog.tests.find(
      (entry) => entry.path.toLowerCase() === changedPath.toLowerCase(),
    );
    if (direct !== undefined) {
      owners.add(direct.owner);
      continue;
    }
    if (isDocumentationPath(changedPath) && docOwners.size > 0) {
      for (const owner of docOwners) owners.add(owner);
      continue;
    }
    const owner = ownerForPath(catalog, changedPath);
    if (owner === null) {
      for (const entry of catalog.tests) owners.add(entry.owner);
      continue;
    }
    owners.add(owner);
    for (const binding of applicableConsumerBindings(
      catalog,
      changedPath,
      owner,
    ))
      if (binding.consumerStatic) owners.add(binding.consumerOwner);
  }
  return [...owners].sort();
}

/**
 * Regression Testsを選択する。
 *
 * @responsibility Regression Testsの候補集合、選択理由、選択不能時の境界を所有する。
 * @trace ARCH-000003
 * @input catalog: TestCatalog、changedPaths: readonly string[]、levels: ReadonlySet<TestLevel>
 * @returns readonly TestCatalogEntry[]を返す。
 * @precondition 「catalog: TestCatalog、changedPaths: readonly string[]、levels: ReadonlySet<TestLevel>」がselectRegressionTestsの入力契約を満たす。
 * @postcondition selectRegressionTestsの責務を完了した結果だけを返す。
 * @effect N/A: selectRegressionTestsは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: selectRegressionTestsは独自の失敗分岐を所有しない。
 * @invariant selectRegressionTestsは入力から導いた結果以外の共有状態を変更しない。
 * @boundary N/A: selectRegressionTestsはProcess内の同一Subsystemで完結する。
 * @security N/A: selectRegressionTestsはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: selectRegressionTestsは共有非同期状態を持たない同期処理である。
 */
export function selectRegressionTests(
  catalog: TestCatalog,
  changedPaths: readonly string[],
  levels: ReadonlySet<TestLevel> = new Set<TestLevel>([
    "unit",
    "integration",
    "system",
  ]),
): readonly TestCatalogEntry[] {
  const eligibleEntries = catalog.tests.filter((entry) =>
    levels.has(entry.level),
  );
  if (changedPaths.length === 0) return [];
  const selected = new Map<string, TestCatalogEntry>();

  const docOwners = documentationOwners(catalog);
  for (const rawPath of changedPaths) {
    const changedPath = rawPath.replaceAll("\\", "/").replace(/^\.\//u, "");
    if (isSharedRuntimePath(catalog, changedPath)) {
      for (const entry of eligibleEntries) selected.set(entry.path, entry);
      continue;
    }
    const direct = eligibleEntries.find(
      (entry) => entry.path.toLowerCase() === changedPath.toLowerCase(),
    );
    if (direct !== undefined) {
      selected.set(direct.path, direct);
      continue;
    }
    if (isDocumentationPath(changedPath) && docOwners.size > 0) {
      for (const entry of eligibleEntries)
        if (docOwners.has(entry.owner)) selected.set(entry.path, entry);
      continue;
    }
    const owner = ownerForPath(catalog, changedPath);
    if (owner === null) {
      for (const entry of eligibleEntries) selected.set(entry.path, entry);
      continue;
    }
    const ownerEntries = eligibleEntries.filter(
      (entry) => entry.owner === owner,
    );
    for (const entry of ownerEntries) selected.set(entry.path, entry);
    for (const binding of applicableConsumerBindings(
      catalog,
      changedPath,
      owner,
    ))
      for (const testId of binding.testIds) {
        const consumerTest = eligibleEntries.find(
          (entry) => entry.id === testId,
        );
        if (consumerTest !== undefined)
          selected.set(consumerTest.path, consumerTest);
      }
  }
  return [...selected.values()].sort((left, right) =>
    left.path < right.path ? -1 : left.path > right.path ? 1 : 0,
  );
}

/**
 * Owner Packageが本番で静的に依存するCRDD Package。
 *
 * @responsibility consumerBindingsと照合する本番依存の観測値を型として固定する。
 * @trace ARCH-000003
 * @shape Owner IDごとに、依存先Owner IDの集合または観測不能（null）を持つ。
 * @invariant 依存先は台帳のOwnerへ解決できたCRDD Packageだけを含む。
 * @boundary N/A: 型宣言は外部境界を開かない。
 * @security N/A: Authority、秘密値または信頼判断を扱わない。
 * @compatibility 呼出し側はOwner IDとnullの意味だけへ依存する。
 */
export type OwnerStaticDependencies = ReadonlyMap<
  TestCatalogEntry["owner"],
  ReadonlySet<TestCatalogEntry["owner"]> | null
>;

/**
 * consumerBindingsとPackageの本番依存の集合一致を検査する。
 *
 * @responsibility 本番依存の組（依存先→利用側）と台帳のconsumerBindingsの組を双方向に照合する。
 * @trace ARCH-000003
 * @input catalog: 受付済みの台帳、dependencies: Ownerごとの本番依存（観測不能はnull）。
 * @returns 並び順を固定した失敗理由。欠落・余分・観測不能を区別する。
 * @precondition dependenciesは台帳の全Ownerを鍵に持つ。
 * @postcondition 空配列のときだけ両集合が一致する。
 * @effect N/A: 入力と局所値だけを扱う。
 * @failure 観測不能のOwnerは一致扱いにせず consumer_binding_dependency_unobservable を返す。
 * @invariant 同じ依存先→利用側の組を複数のbindingで登録しても一つの組として扱う。
 * @boundary N/A: Process内の同一Subsystemで完結する。
 * @security N/A: Authority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: 同期局所処理。
 */
export function inspectConsumerBindingDependencies(
  catalog: TestCatalog,
  dependencies: OwnerStaticDependencies,
): readonly string[] {
  const failures: string[] = [];
  const declared = new Set(
    catalog.consumerBindings.map(
      (binding) => `${binding.producerOwner}->${binding.consumerOwner}`,
    ),
  );
  const observed = new Set<string>();
  const unobservable = new Set<string>();
  for (const owner of catalog.owners) {
    const producers = dependencies.get(owner.id);
    if (producers === undefined || producers === null) {
      unobservable.add(owner.id);
      failures.push(`consumer_binding_dependency_unobservable:${owner.id}`);
      continue;
    }
    for (const producer of producers) observed.add(`${producer}->${owner.id}`);
  }
  for (const pair of [...observed].sort())
    if (!declared.has(pair)) failures.push(`consumer_binding_missing:${pair}`);
  for (const pair of [...declared].sort())
    if (
      !observed.has(pair) &&
      !unobservable.has(pair.slice(pair.indexOf("->") + 2))
    )
      failures.push(`consumer_binding_without_dependency:${pair}`);
  return failures;
}
