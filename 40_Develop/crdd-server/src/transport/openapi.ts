/**
 * CRDD Serverが既に提供するHTTPインターフェースを記述する。
 * @responsibility 既存のURL、搬送形式、認証条件、失敗の意味をOpenAPIとして公開する。
 * @trace ARCH-000012
 * @boundary 外部のHTTP契約と各Routeの実行・入力検査。
 * @security 実資格、Host情報、非公開Path、MCP Toolの入出力は含めない。
 */

import { readFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { createRequire } from "node:module";
import {
  apiErrorContent,
  describePublicHttpOperations,
  type DocumentedOperation,
  type DocumentedResponse,
  errorResponse,
  managementErrorSchema,
} from "./catalog.ts";
import { matchesRequestHost, setResponseHeaders } from "./http.ts";

type OpenApiPaths = Record<
  string,
  Record<string, DocumentedOperation | readonly object[]>
>;

// HTTPの通信契約。操作別の業務入力・認可・保存条件は実装Ownerに残す。
const openApiDocument = {
  openapi: "3.1.1",
  info: {
    title: "CRDD Server HTTP API",
    version: "0.22",
    description:
      "単体loopback配置のHTTP操作の開発用参照。対応する共有のリポジトリ個別操作では、ログイン済みでGitHub未連携の場合、IDや登録の有無を問わず403 git_host_link_requiredを返す。共有のログイン・管理操作、BrowserのHTML・静的資産、MCP JSON-RPCは対象外。AI実行は文書を有効にするだけでは利用できない。",
  },
  servers: [{ url: "/", description: "単体loopback配置（--docs）" }],
  components: {
    examples: {
      GitHostLinkRequired: {
        summary: "共有の個別操作で本人のGitHub連携がない場合",
        value: { error: "git_host_link_required" },
      },
    },
    schemas: {
      ManagementError: {
        description:
          "共有の管理経路が返す認可済みの操作結果。共有経路自体はこの単体向け文書では公開しない。",
        ...managementErrorSchema,
      },
    },
  },
} as const;

const html = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CRDD Server API</title><link rel="stylesheet" href="/docs/swagger-ui.css"></head><body><div id="swagger-ui"></div><script defer src="/docs/swagger-ui-bundle.js"></script><script defer src="/docs/swagger-initializer.js"></script></body></html>`;
const initializer = `SwaggerUIBundle({
  dom_id: "#swagger-ui",
  url: "/openapi.json",
  validatorUrl: null,
  supportedSubmitMethods: [],
  persistAuthorization: false,
  queryConfigEnabled: false
});`;

/** 登録と同じ操作から得た定義だけをPath Itemへまとめる。 */
function createOpenApiPaths() {
  const paths: OpenApiPaths = {};
  for (const {
    path,
    method,
    operation,
    head,
    pathParameters,
  } of describePublicHttpOperations()) {
    const pathname = path.replace(/:(\w+)/gu, "{$1}");
    paths[pathname] ??= {};
    const item = paths[pathname];
    if (pathParameters) item.parameters = pathParameters;
    item[method] = operation;
    if (head) item.head = head;
  }
  return paths;
}

/** 一覧と管理APIは変えず、共有にも対応する個別操作の403に固定例を載せる。 */
function documentSharedLinkResponses() {
  const paths = Object.fromEntries(
    Object.entries(createOpenApiPaths()).map(([path, operations]) => {
      if (
        !path.startsWith("/api/repositories/{repositoryId}/") &&
        path !== "/api/projects/{projectId}"
      )
        return [path, operations];
      const methods = Object.fromEntries(
        Object.entries(operations).map(([method, operation]) => {
          // Path Itemには操作のほか、共通parametersも含まれる。
          if (!("responses" in operation)) return [method, operation];
          const responses: Record<string, DocumentedResponse> =
            operation.responses;
          const response =
            responses["403"] ?? errorResponse("対象の操作は許可されない。");
          const description = `${response.description} 共有の有効な本人にGitHub連携がなければ git_host_link_required を返す。登録の有無やGitHubの権限の証明ではない。`;
          const accessError =
            method === "head"
              ? { description }
              : {
                  ...response,
                  description,
                  content: {
                    ...response.content,
                    "application/json": {
                      ...(response.content?.["application/json"] ??
                        apiErrorContent["application/json"]),
                      examples: {
                        gitHostLinkRequired: {
                          $ref: "#/components/examples/GitHostLinkRequired",
                        },
                      },
                    },
                  },
                };
          return [
            method,
            {
              ...operation,
              responses: { ...operation.responses, "403": accessError },
            },
          ];
        }),
      );
      return [path, methods];
    }),
  );
  return { ...openApiDocument, paths };
}

/** 固定仕様とSwagger UIを起動時に読み込む。欠落時は待受を始めない。 @trace ARCH-000012 */
export async function createOpenApiDocumentation() {
  const require = createRequire(import.meta.url);
  const [css, script] = await Promise.all([
    readFile(require.resolve("swagger-ui-dist/swagger-ui.css")),
    readFile(require.resolve("swagger-ui-dist/swagger-ui-bundle.js")),
  ]);
  const assets = new Map<string, readonly [string, Buffer]>([
    [
      "/openapi.json",
      [
        "application/json; charset=utf-8",
        Buffer.from(JSON.stringify(documentSharedLinkResponses())),
      ],
    ],
    ["/docs", ["text/html; charset=utf-8", Buffer.from(html)]],
    ["/docs/swagger-ui.css", ["text/css; charset=utf-8", css]],
    ["/docs/swagger-ui-bundle.js", ["text/javascript; charset=utf-8", script]],
    [
      "/docs/swagger-initializer.js",
      ["text/javascript; charset=utf-8", Buffer.from(initializer)],
    ],
  ]);

  return (request: IncomingMessage, response: ServerResponse): boolean => {
    const asset = assets.get(request.url ?? "");
    if (!asset) return false;
    setResponseHeaders(response);
    const port = request.socket.localPort;
    if (
      request.socket.remoteAddress !== "127.0.0.1" ||
      typeof port !== "number" ||
      ![
        `127.0.0.1:${port}`,
        `localhost:${port}`,
        ...(port === 80 ? ["127.0.0.1", "localhost"] : []),
      ].some((host) => matchesRequestHost(request, host)) ||
      [
        "forwarded",
        "x-forwarded-host",
        "x-forwarded-proto",
        "x-forwarded-for",
      ].some((key) => request.headers[key] !== undefined) ||
      request.headers["sec-fetch-site"] === "cross-site"
    ) {
      response.statusCode = 403;
      response.end();
      return true;
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      response.statusCode = 405;
      response.setHeader("Allow", "GET, HEAD");
      response.end();
      return true;
    }
    response.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; font-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    );
    response.statusCode = 200;
    response.setHeader("Content-Type", asset[0]);
    response.setHeader("Content-Length", asset[1].byteLength);
    response.end(request.method === "GET" ? asset[1] : undefined);
    return true;
  };
}
