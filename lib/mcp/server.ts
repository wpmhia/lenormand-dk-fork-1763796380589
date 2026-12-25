import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import {
  BodyTooLargeError,
  getClientIP,
  rateLimit,
  readBodyWithLimit,
} from "@/lib/rate-limit";
import {
  MCP_SERVER_INSTRUCTIONS,
  MCP_SERVER_NAME,
  MCP_SERVER_TITLE,
  MCP_SERVER_VERSION,
  MCP_TOOLS,
  isOriginAllowed,
  readMcpConfig,
  type McpConfig,
} from "@/lib/mcp/config";
import {
  cardMeaningOutputSchema,
  createReading,
  createReadingInputSchema,
  getCardMeaning,
  getCardMeaningInputSchema,
  interpretSpread,
  interpretSpreadInputSchema,
  listSpreads,
  listSpreadsInputSchema,
  readingOutputSchema,
  spreadsOutputSchema,
} from "@/lib/mcp/service";

function toolResult(payload: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(payload) }],
    structuredContent: payload as Record<string, unknown>,
  };
}

export function createLenormandMcpServer(): McpServer {
  const server = new McpServer(
    {
      name: MCP_SERVER_NAME,
      title: MCP_SERVER_TITLE,
      version: MCP_SERVER_VERSION,
    },
    {
      instructions: MCP_SERVER_INSTRUCTIONS,
      maxToolInputElements: 256,
    },
  );

  server.registerTool(
    "create_reading",
    {
      title: MCP_TOOLS.create_reading.title,
      description: MCP_TOOLS.create_reading.description,
      inputSchema: createReadingInputSchema,
      outputSchema: readingOutputSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async (args) => toolResult(createReading(args)),
  );

  server.registerTool(
    "interpret_spread",
    {
      title: MCP_TOOLS.interpret_spread.title,
      description: MCP_TOOLS.interpret_spread.description,
      inputSchema: interpretSpreadInputSchema,
      outputSchema: readingOutputSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (args) => toolResult(interpretSpread(args)),
  );

  server.registerTool(
    "get_card_meaning",
    {
      title: MCP_TOOLS.get_card_meaning.title,
      description: MCP_TOOLS.get_card_meaning.description,
      inputSchema: getCardMeaningInputSchema,
      outputSchema: cardMeaningOutputSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ card }) => toolResult(getCardMeaning(card)),
  );

  server.registerTool(
    "list_spreads",
    {
      title: MCP_TOOLS.list_spreads.title,
      description: MCP_TOOLS.list_spreads.description,
      inputSchema: listSpreadsInputSchema,
      outputSchema: spreadsOutputSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async () => toolResult(listSpreads()),
  );

  return server;
}

function jsonRpcError(status: number, code: number, message: string): Response {
  return new Response(
    JSON.stringify({
      jsonrpc: "2.0",
      error: { code, message },
      id: null,
    }),
    {
      status,
      headers: {
        "Content-Type": "application/json",
      },
    },
  );
}

function applyMcpHeaders(
  headers: Headers,
  origin: string | null,
  config: McpConfig,
  extra: Record<string, string> = {},
): void {
  headers.set("Cache-Control", "no-store");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "no-referrer");
  for (const [key, value] of Object.entries(extra)) {
    headers.set(key, value);
  }
  if (origin && isOriginAllowed(origin, config)) {
    headers.set("Access-Control-Allow-Origin", origin);
    const vary = headers.get("Vary");
    headers.set("Vary", vary ? `${vary}, Origin` : "Origin");
    headers.set(
      "Access-Control-Expose-Headers",
      "MCP-Protocol-Version, Retry-After",
    );
  }
}

function finalize(
  response: Response,
  origin: string | null,
  config: McpConfig,
  extra: Record<string, string> = {},
): Response {
  const headers = new Headers(response.headers);
  applyMcpHeaders(headers, origin, config, extra);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function preflight(origin: string | null, config: McpConfig): Response {
  const headers = new Headers();
  applyMcpHeaders(headers, origin, config, {
    Allow: "POST, OPTIONS",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers":
      "Content-Type, Accept, MCP-Protocol-Version, Last-Event-ID, Authorization",
    "Access-Control-Max-Age": "600",
  });
  return new Response(null, { status: 204, headers });
}

export async function handleMcpRequest(
  request: Request,
  options: { config?: McpConfig } = {},
): Promise<Response> {
  const config = options.config ?? readMcpConfig();
  const origin = request.headers.get("origin");

  if (!isOriginAllowed(origin, config)) {
    return finalize(
      jsonRpcError(403, -32000, "Forbidden origin."),
      origin,
      config,
    );
  }

  if (request.method === "OPTIONS") {
    return preflight(origin, config);
  }

  if (request.method !== "POST") {
    return finalize(
      jsonRpcError(
        405,
        -32000,
        "Method not allowed. Use POST for MCP Streamable HTTP.",
      ),
      origin,
      config,
      { Allow: "POST, OPTIONS" },
    );
  }

  const limited = await rateLimit(
    getClientIP(request),
    config.rateLimitPerMinute,
    "mcp",
  );
  if (!limited.success) {
    const retryAfter = Math.max(
      1,
      Math.ceil((limited.reset - Date.now()) / 1000),
    );
    return finalize(
      jsonRpcError(429, -32000, "Too many requests. Please try again later."),
      origin,
      config,
      { "Retry-After": String(retryAfter) },
    );
  }

  let parsedBody: unknown;
  try {
    const body = await readBodyWithLimit(request, config.maxBodyBytes);
    parsedBody = JSON.parse(body);
  } catch (error) {
    if (error instanceof BodyTooLargeError) {
      return finalize(
        jsonRpcError(413, -32000, "Request body too large."),
        origin,
        config,
      );
    }
    return finalize(
      jsonRpcError(400, -32700, "Parse error: Invalid JSON."),
      origin,
      config,
    );
  }

  const server = createLenormandMcpServer();
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
    maxRequestBodySize: config.maxBodyBytes,
  });
  // Never forward credentials or request payloads through transport error logs.
  transport.onerror = () => {};

  try {
    await server.connect(transport);
    const response = await transport.handleRequest(request, { parsedBody });
    const body = await response.arrayBuffer();
    const headers = new Headers(response.headers);
    applyMcpHeaders(headers, origin, config);
    return new Response(body.byteLength ? body : null, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  } catch {
    return finalize(
      jsonRpcError(500, -32603, "Internal server error."),
      origin,
      config,
    );
  } finally {
    await transport.close().catch(() => {});
    await server.close().catch(() => {});
  }
}
