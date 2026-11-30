/** Workspaceの実行Ownerを操作受付時だけ読み込む。 @trace ARCH-000012 */

/** 取消済みの操作をOwnerへ配送せず、形式が確定した操作だけを実行へ渡す。 */
export async function prepareWorkspaceOperation(
  input: unknown,
  signal: AbortSignal,
  onDispatch?: () => void,
  surface: "mcp" | "rest" = "mcp",
) {
  if (signal.aborted) return null;
  const { executeWorkspace, inspectWorkspaceCommand } = await import(
    "./workspace.ts"
  );
  if (signal.aborted) return null;
  const command = inspectWorkspaceCommand(input, surface);
  return command
    ? {
        command,
        executeWorkspace: async (
          ...args: Parameters<typeof executeWorkspace>
        ) => {
          signal.throwIfAborted();
          onDispatch?.();
          return executeWorkspace(
            args[0],
            args[1],
            args[2],
            args[3],
            args[4],
            surface,
          );
        },
      }
    : null;
}
