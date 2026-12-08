/**
 * Objectiveの先頭と後続で共用するGraph判定を検証する。
 * @responsibility Objectiveの依存関係、循環の拒否、実行できるTaskの順序を確認する。
 * @trace PRL-UT-007
 * @level UT
 * @boundary 保存・権限・実行は扱わず、入力に対する選択だけを確認する。
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  findReadyWorkTask,
  hasAcyclicWorkGraph,
  listExternalWorkDependencies,
  type WorkGraph,
} from "../../../src/objective/graph.ts";

const graph = {
  taskIds: ["tail", "right", "left", "first"],
  dependencies: [
    { taskId: "left", requires: "first" },
    { taskId: "right", requires: "first" },
    { taskId: "tail", requires: "left" },
    { taskId: "tail", requires: "right" },
    { taskId: "left", requires: "external-a" },
    { taskId: "right", requires: "external-b" },
    { taskId: "tail", requires: "external-a" },
  ],
} as const satisfies WorkGraph;

test("循環判定と外部依存の列挙を分け、外部参照は最初の順に一度だけ返す", () => {
  assert.equal(hasAcyclicWorkGraph(graph), true);
  assert.deepEqual(listExternalWorkDependencies(graph), [
    "external-a",
    "external-b",
  ]);
  assert.equal(
    hasAcyclicWorkGraph({
      ...graph,
      dependencies: [
        ...graph.dependencies,
        { taskId: "first", requires: "tail" },
      ],
    }),
    false,
  );
  assert.equal(hasAcyclicWorkGraph({ taskIds: ["only"] }), true);
  assert.deepEqual(listExternalWorkDependencies({ taskIds: ["only"] }), []);
});

test("先頭と後続は候補の順を維持し、Graph内の全依存が完了した候補だけを選ぶ", () => {
  const cases = [
    { completed: [], candidates: graph.taskIds, expected: "first" },
    {
      completed: ["first"],
      candidates: ["tail", "right", "left"],
      expected: "right",
    },
    {
      completed: ["first"],
      candidates: ["tail", "left", "right"],
      expected: "left",
    },
    {
      completed: ["first", "left", "external-b"],
      candidates: ["tail"],
      expected: undefined,
    },
    {
      completed: ["first", "left", "right"],
      candidates: ["tail"],
      expected: "tail",
    },
    {
      completed: ["first", "left", "right"],
      candidates: [],
      expected: undefined,
    },
  ] as const;
  for (const { completed, candidates, expected } of cases) {
    const rows = candidates.map((id) => ({ id }));
    const original = rows.find(({ id }) => id === expected);
    assert.equal(
      findReadyWorkTask(graph, rows, ({ id }) => id, new Set(completed)),
      original,
    );
  }
});
