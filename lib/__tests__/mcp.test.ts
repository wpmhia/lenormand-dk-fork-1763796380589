import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { NextRequest } from "next/server";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { buildDeterministicReading } from "@/lib/interpretation/nlg";
import {
  SPREAD_DEFINITIONS,
  SPREAD_IDS,
  type SpreadId,
} from "@/lib/spread-definitions";
import { MCP_SERVER_NAME, readMcpConfig } from "@/lib/mcp/config";
import {
  buildReadingOutput,
  createReading,
  drawCards,
  getCardMeaning,
  interpretSpread,
  listSpreads,
} from "@/lib/mcp/service";
import { handleMcpRequest } from "@/lib/mcp/server";
import { middleware } from "@/middleware";

const root = resolve(__dirname, "../..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

const GT_CARDS = [
  7, 8, 22, 17, 30, 35, 18, 25, 32, 20, 29, 27, 23, 34, 21, 24, 33, 12, 1, 4,
  15, 3, 2, 26, 11, 10, 13, 9, 6, 16, 5, 14, 19, 31, 28, 36,
];

const FIXTURES: Record<SpreadId, number[]> = {
  "single-card": [16],
  "daily-card": [16],
  "sentence-3": [24, 21, 33],
  "sentence-5": [24, 21, 33, 16, 31],
  comprehensive: [24, 21, 6, 34, 30, 35, 16, 8, 11],
  "grand-tableau": GT_CARDS,
};

let ipCounter = 0;
function nextIp(): string {
  ipCounter += 1;
  return `198.51.100.${(ipCounter % 240) + 1}`;
}

interface RpcResponse {
  jsonrpc: "2.0";
  id?: string | number | null;
  result?: Record<string, unknown>;
  error?: { code: number; message: string };
}

let requestId = 0;

async function mcpRequest(
  body: unknown,
  options: {
    method?: string;
    origin?: string;
    headers?: Record<string, string>;
    ip?: string;
    rawBody?: string;
    config?: ReturnType<typeof readMcpConfig>;
  } = {},
): Promise<Response> {
  const headers = new Headers({
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
    "x-forwarded-for": options.ip ?? nextIp(),
    ...(options.origin ? { origin: options.origin } : {}),
    ...options.headers,
  });
  const request = new Request("https://lenormand.dk/mcp", {
    method: options.method ?? "POST",
    headers,
    body:
      options.method && options.method !== "POST"
        ? undefined
        : (options.rawBody ??
          (body === undefined ? undefined : JSON.stringify(body))),
  });
  return handleMcpRequest(
    request,
    options.config ? { config: options.config } : {},
  );
}

async function rpc(
  method: string,
  params: Record<string, unknown> = {},
  options: Parameters<typeof mcpRequest>[1] = {},
) {
  requestId += 1;
  const response = await mcpRequest(
    { jsonrpc: "2.0", id: requestId, method, params },
    options,
  );
  const parsed = (await response.json()) as RpcResponse;
  return { response, parsed };
}

async function callTool(
  name: string,
  args: Record<string, unknown>,
  options: Parameters<typeof mcpRequest>[1] = {},
) {
  const { response, parsed } = await rpc(
    "tools/call",
    { name, arguments: args },
    options,
  );
  expect(response.status).toBe(200);
  const result = parsed.result as {
    content: { type: string; text: string }[];
    structuredContent?: Record<string, unknown>;
    isError?: boolean;
  };
  return result;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("MCP native engine adapter", () => {
  it("lists every spread directly from the existing registry", () => {
    const result = listSpreads();
    expect(result.server).toBe(MCP_SERVER_NAME);
    expect(result.spreads.map((spread) => spread.id).sort()).toEqual(
      [...SPREAD_IDS].sort(),
    );
    for (const spread of result.spreads) {
      const definition = SPREAD_DEFINITIONS[spread.id];
      expect(spread.name).toBe(definition.label);
      expect(spread.cardCount).toBe(definition.cardCount);
      expect(spread.description).toBe(definition.description);
      expect(spread.geometry.kind).toBe(
        definition.layoutType === "single"
          ? "single"
          : definition.layoutType === "linear-sentence"
            ? "line"
            : "grid",
      );
    }
    const grand = result.spreads.find(
      (spread) => spread.id === "grand-tableau",
    )!;
    expect(grand.geometry).toEqual({
      kind: "grid",
      rows: 4,
      columns: 9,
      length: null,
    });
  });

  it("returns authoritative card meanings by number, name and alias", () => {
    const stars = getCardMeaning(16);
    expect(stars.card.id).toBe(16);
    expect(stars.card.name).toBe("Stars");
    expect(stars.card.meaning).toBe(
      "Hope, goals, guidance, inspiration, clarity.",
    );
    expect(stars.source.name).toBe("Lenormand.dk");
    expect(getCardMeaning("stars").card.id).toBe(16);
    expect(getCardMeaning("16").card.id).toBe(16);
    expect(getCardMeaning("Crossroads").card.name).toBe("Paths");
    expect(() => getCardMeaning(37)).toThrow(/Unknown Lenormand card/);
    expect(() => getCardMeaning("Not a card")).toThrow(
      /Unknown Lenormand card/,
    );
  });

  it("draws unique cards using an unbiased partial Fisher-Yates shuffle", () => {
    const drawn = drawCards(9);
    expect(drawn).toHaveLength(9);
    expect(new Set(drawn).size).toBe(9);
    expect(drawn.every((id) => id >= 1 && id <= 36)).toBe(true);
    expect(drawCards(3, () => 0)).toEqual([1, 2, 3]);
    expect(drawCards(36)).toHaveLength(36);
    expect(() => drawCards(0)).toThrow(/Invalid draw count/);
  });

  it("creates readings for every spread through the existing deterministic engine", () => {
    for (const id of SPREAD_IDS) {
      const output = createReading(
        {
          question: "What should I focus on?",
          spreadId: id,
          significatorPreference: "both",
        },
        () => FIXTURES[id],
      );
      expect(output.cards.map((card) => card.cardId)).toEqual(FIXTURES[id]);
      expect(output.reading).toBe(
        buildDeterministicReading({
          spreadId: id,
          cardIds: FIXTURES[id],
          significatorPreference: "both",
        }).reading,
      );
      expect(output.spread.id).toBe(id);
      expect(output.engineVersion).toBe("lenormand.native.v1");
      expect(output.source.name).toBe("Lenormand.dk");
    }
  });

  it("matches the website engine for identical cards and preserves supplied cards", () => {
    for (const id of SPREAD_IDS) {
      const question = "Wat betekent dit voor mijn werk?";
      const output = interpretSpread({
        question,
        spreadId: id,
        cardIds: FIXTURES[id],
      });
      expect(output.question).toBe(question);
      expect(output.cards.map((card) => card.cardId)).toEqual(FIXTURES[id]);
      expect(output.reading).toBe(
        buildDeterministicReading({ spreadId: id, cardIds: FIXTURES[id] })
          .reading,
      );
    }
    const a = buildReadingOutput({
      question: "First question",
      spreadId: "sentence-3",
      cardIds: [24, 21, 33],
    });
    const b = buildReadingOutput({
      question: "Une autre question",
      spreadId: "sentence-3",
      cardIds: [24, 21, 33],
    });
    expect(a.reading).toBe(b.reading);
    expect(a.cards).toEqual(b.cards);
    expect(a.question).not.toBe(b.question);
  });

  it("returns valid combinations and exact houses for the Grand Tableau", () => {
    const output = interpretSpread({
      question: "What is happening in the family?",
      spreadId: "grand-tableau",
      cardIds: GT_CARDS,
    });
    expect(output.cards).toHaveLength(36);
    expect(output.cards.every((card) => card.meaning.length > 0)).toBe(true);
    expect(output.houses).toHaveLength(36);
    expect(output.houses.find((house) => house.house === 11)).toMatchObject({
      houseCard: "Whip",
      card: "Woman",
      meaning: "Conflict involving a woman",
    });
    expect(output.geometry.layout).toBe("grid");
    expect(output.geometry.rows).toBe(4);
    expect(output.geometry.columns).toBe(9);
    expect(output.geometry.centrePositions).toEqual([14, 23]);
    expect(output.geometry.centreConventionPositions).toEqual([14, 15, 23, 24]);
    expect(output.combinations.length).toBeGreaterThan(0);
    expect(
      output.combinations.some(
        (combo) => combo.positions[0] === 1 && combo.positions[1] === 2,
      ),
    ).toBe(true);
    expect(output.combinations.every((combo) => combo.meaning.length > 0)).toBe(
      true,
    );
    expect(output.reading).toContain(
      "House 11: Woman (significator) in the house of Whip",
    );
  });

  it("rejects invalid card counts, identifiers, duplicates and unknown spreads", () => {
    expect(() =>
      interpretSpread({
        question: "Q",
        spreadId: "sentence-3",
        cardIds: [1, 2],
      }),
    ).toThrow(/requires exactly 3 cards/);
    expect(() =>
      interpretSpread({
        question: "Q",
        spreadId: "sentence-3",
        cardIds: [1, 1, 2],
      }),
    ).toThrow(/same card twice/);
    for (const bad of [
      [0, 2, 3],
      [1, 37, 3],
      [1, 2.5, 3],
    ]) {
      expect(() =>
        interpretSpread({
          question: "Q",
          spreadId: "sentence-3",
          cardIds: bad,
        }),
      ).toThrow(/integers from 1 to 36/);
    }
    expect(() =>
      interpretSpread({
        question: "Q",
        spreadId: "not-a-spread" as SpreadId,
        cardIds: [1, 2, 3],
      }),
    ).toThrow(/Unknown spread/);
    expect(() =>
      createReading({ question: "Q", spreadId: "sentence-3" }, () => [1, 1, 2]),
    ).toThrow(/same card twice/);
  });

  it("never calls fetch, an LLM provider or storage from the MCP adapter", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    listSpreads();
    getCardMeaning(24);
    interpretSpread({
      question: "Q",
      spreadId: "sentence-3",
      cardIds: [24, 21, 33],
    });
    createReading({ question: "Q", spreadId: "single-card" }, () => [16]);
    expect(fetchSpy).not.toHaveBeenCalled();
    const source = read("lib/mcp/service.ts");
    expect(source).not.toMatch(
      /fetch\(|redis|drizzle|prisma|deepseek|openai|anthropic|console\./i,
    );
    expect(source).toContain("buildDeterministicReadingFromFacts");
    expect(source).toContain("buildSpreadFacts");
    expect(source).not.toContain("generateInterpretation");
    expect(read("lib/mcp/server.ts")).not.toMatch(
      /console\.|deepseek|openai|anthropic|generateInterpretation/i,
    );
  });
});

describe("MCP Streamable HTTP endpoint", () => {
  it("initializes across supported protocol versions", async () => {
    for (const protocolVersion of [
      "2025-11-25",
      "2025-06-18",
      "2025-03-26",
      "2024-11-05",
      "2024-10-07",
    ]) {
      const { response, parsed } = await rpc("initialize", {
        protocolVersion,
        capabilities: {},
        clientInfo: { name: "vitest-client", version: "1.0.0" },
      });
      expect(response.status).toBe(200);
      const result = parsed.result as {
        protocolVersion: string;
        instructions: string;
        serverInfo: { name: string; version: string };
        capabilities: { tools: unknown };
      };
      expect(result.protocolVersion).toBe(protocolVersion);
      expect(result.serverInfo.name).toBe(MCP_SERVER_NAME);
      expect(result.serverInfo.version).toBe("0.1.0");
      expect(result.instructions).toContain("authoritative interpretation");
      expect(result.capabilities.tools).toBeDefined();
    }
  });

  it("discovers the four tools with schemas", async () => {
    const { response, parsed } = await rpc("tools/list");
    expect(response.status).toBe(200);
    const tools = (
      parsed.result as {
        tools: { name: string; inputSchema: unknown; outputSchema: unknown }[];
      }
    ).tools;
    expect(tools.map((tool) => tool.name)).toEqual([
      "create_reading",
      "interpret_spread",
      "get_card_meaning",
      "list_spreads",
    ]);
    for (const tool of tools) {
      expect(tool.inputSchema, tool.name).toBeDefined();
      expect(tool.outputSchema, tool.name).toBeDefined();
    }
  });

  it("invokes tools and returns structured content with compatible JSON text", async () => {
    const spreads = await callTool("list_spreads", {});
    expect(spreads.isError).not.toBe(true);
    const spreadsPayload = spreads.structuredContent as ReturnType<
      typeof listSpreads
    >;
    expect(spreadsPayload.spreads).toHaveLength(SPREAD_IDS.length);
    expect(spreadsPayload.spreads.map((spread) => spread.id)).toContain(
      "grand-tableau",
    );
    expect(JSON.parse(spreads.content[0]!.text)).toEqual(spreadsPayload);

    const card = await callTool("get_card_meaning", { card: "Heart" });
    expect(card.isError).not.toBe(true);
    const cardPayload = card.structuredContent as ReturnType<
      typeof getCardMeaning
    >;
    expect(cardPayload.card).toMatchObject({ id: 24, name: "Heart" });
    expect(JSON.parse(card.content[0]!.text)).toEqual(cardPayload);

    const interpreted = await callTool("interpret_spread", {
      question: "Should I contact my partner tonight?",
      spreadId: "sentence-3",
      cardIds: [24, 21, 33],
    });
    expect(interpreted.isError).not.toBe(true);
    const interpretedPayload = interpreted.structuredContent as ReturnType<
      typeof interpretSpread
    >;
    expect(interpretedPayload.reading).toBe(
      buildDeterministicReading({
        spreadId: "sentence-3",
        cardIds: [24, 21, 33],
      }).reading,
    );
    expect(JSON.parse(interpreted.content[0]!.text)).toEqual(
      interpretedPayload,
    );

    const created = await callTool("create_reading", {
      question: "Wat betekent de brief voor mijn werk?",
      spreadId: "sentence-3",
      significatorPreference: "both",
    });
    expect(created.isError).not.toBe(true);
    const createdPayload = created.structuredContent as ReturnType<
      typeof createReading
    >;
    expect(createdPayload.question).toBe(
      "Wat betekent de brief voor mijn werk?",
    );
    expect(createdPayload.cards).toHaveLength(3);
    expect(
      new Set(createdPayload.cards.map((entry) => entry.cardId)).size,
    ).toBe(3);
    expect(createdPayload.reading).toBe(
      buildDeterministicReading({
        spreadId: "sentence-3",
        cardIds: createdPayload.cards.map((entry) => entry.cardId),
        significatorPreference: "both",
      }).reading,
    );
  });

  it("returns safe tool errors for invalid input", async () => {
    const wrongCount = await callTool("interpret_spread", {
      question: "Q",
      spreadId: "sentence-3",
      cardIds: [1, 2],
    });
    expect(wrongCount.isError).toBe(true);
    expect(wrongCount.content[0]!.text).toMatch(/requires exactly 3 cards/);

    const duplicate = await callTool("interpret_spread", {
      question: "Q",
      spreadId: "sentence-3",
      cardIds: [1, 1, 2],
    });
    expect(duplicate.isError).toBe(true);
    expect(duplicate.content[0]!.text).toMatch(/same card twice/);

    const unknownCard = await callTool("get_card_meaning", {
      card: "not-a-card",
    });
    expect(unknownCard.isError).toBe(true);
    expect(unknownCard.content[0]!.text).toMatch(/Unknown Lenormand card/);

    const missingQuestion = await callTool("create_reading", {
      spreadId: "sentence-3",
    });
    expect(missingQuestion.isError).toBe(true);
  });

  it("validates Origin and supports allowed browser origins", async () => {
    const denied = await mcpRequest(
      { jsonrpc: "2.0", id: 1, method: "tools/list" },
      { origin: "https://evil.example" },
    );
    expect(denied.status).toBe(403);
    expect((await denied.json()).error.message).toMatch(/origin/i);

    const allowed = await mcpRequest(
      { jsonrpc: "2.0", id: 2, method: "tools/list" },
      { origin: "https://lenormand.dk" },
    );
    expect(allowed.status).toBe(200);
    expect(allowed.headers.get("access-control-allow-origin")).toBe(
      "https://lenormand.dk",
    );
    expect(allowed.headers.get("cache-control")).toContain("no-store");

    const noOrigin = await mcpRequest({
      jsonrpc: "2.0",
      id: 3,
      method: "tools/list",
    });
    expect(noOrigin.status).toBe(200);
    expect(noOrigin.headers.get("access-control-allow-origin")).toBeNull();

    const preflight = await mcpRequest(undefined, {
      method: "OPTIONS",
      origin: "https://lenormand.dk",
      headers: { "access-control-request-method": "POST" },
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-methods")).toContain(
      "POST",
    );
    expect(preflight.headers.get("access-control-allow-origin")).toBe(
      "https://lenormand.dk",
    );
  });

  it("rejects unsupported methods, malformed JSON and oversized bodies", async () => {
    const get = await mcpRequest(undefined, { method: "GET" });
    expect(get.status).toBe(405);
    expect(get.headers.get("allow")).toContain("POST");
    expect((await get.json()).error.code).toBe(-32000);

    const malformed = await mcpRequest(undefined, { rawBody: "{not-json" });
    expect(malformed.status).toBe(400);
    expect((await malformed.json()).error.code).toBe(-32700);

    const config = { ...readMcpConfig(), maxBodyBytes: 1024 };
    const huge = await mcpRequest(
      { jsonrpc: "2.0", id: 4, method: "ping", padding: "x".repeat(2000) },
      { config },
    );
    expect(huge.status).toBe(413);
    expect((await huge.json()).error.message).toMatch(/too large/i);
  });

  it("enforces configurable rate limiting", async () => {
    const config = { ...readMcpConfig(), rateLimitPerMinute: 2 };
    const ip = `203.0.113.${(Date.now() % 200) + 1}`;
    const first = await mcpRequest(
      { jsonrpc: "2.0", id: 1, method: "ping" },
      { config, ip },
    );
    const second = await mcpRequest(
      { jsonrpc: "2.0", id: 2, method: "ping" },
      { config, ip },
    );
    const third = await mcpRequest(
      { jsonrpc: "2.0", id: 3, method: "ping" },
      { config, ip },
    );
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(third.status).toBe(429);
    expect(third.headers.get("retry-after")).toBeTruthy();
    expect((await third.json()).error.message).toMatch(/Too many requests/);
  });

  it("keeps concurrent stateless requests isolated", async () => {
    const requests = Array.from({ length: 12 }, (_, index) => {
      const cardIds = index % 2 === 0 ? [24, 21, 33] : [16, 31, 1];
      return callTool("interpret_spread", {
        question: `Parallel question ${index} — この手紙は仕事に何を意味しますか？`,
        spreadId: "sentence-3",
        cardIds,
      }).then((result) => ({ index, cardIds, result }));
    });
    const results = await Promise.all(requests);
    for (const { index, cardIds, result } of results) {
      expect(result.isError).not.toBe(true);
      const payload = result.structuredContent as ReturnType<
        typeof interpretSpread
      >;
      expect(payload.question).toContain(`Parallel question ${index}`);
      expect(payload.cards.map((card) => card.cardId)).toEqual(cardIds);
      expect(payload.reading).toBe(
        buildDeterministicReading({ spreadId: "sentence-3", cardIds }).reading,
      );
    }
  });

  it("works end to end with the official MCP TypeScript client", async () => {
    const clientIp = `192.0.2.${(Date.now() % 200) + 1}`;
    const fetchImpl = async (url: string | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      if (!headers.has("x-forwarded-for"))
        headers.set("x-forwarded-for", clientIp);
      const request = new Request(
        typeof url === "string" ? url : url.toString(),
        {
          ...init,
          headers,
        },
      );
      return handleMcpRequest(request);
    };
    const transport = new StreamableHTTPClientTransport(
      new URL("https://lenormand.dk/mcp"),
      {
        fetch: fetchImpl,
      },
    );
    const client = new Client({
      name: "vitest-official-client",
      version: "1.0.0",
    });
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    await client.connect(transport);
    const tools = await client.listTools();
    expect(tools.tools.map((tool) => tool.name)).toEqual([
      "create_reading",
      "interpret_spread",
      "get_card_meaning",
      "list_spreads",
    ]);
    const response = await client.callTool({
      name: "interpret_spread",
      arguments: {
        question: "What does that new relationship look like?",
        spreadId: "sentence-3",
        cardIds: [24, 21, 33],
      },
    });
    const payload = response.structuredContent as ReturnType<
      typeof interpretSpread
    >;
    expect(payload.cards.map((card) => card.name)).toEqual([
      "Heart",
      "Mountain",
      "Key",
    ]);
    expect(payload.reading).toContain("Heart with Mountain");
    expect(payload.reading).toContain("Mountain with Key");
    expect(fetchSpy).not.toHaveBeenCalled();
    await client.close();
  });
});

describe("MCP server documentation and website integration", () => {
  it("keeps the endpoint stateless, runtime-limited and privacy-preserving", () => {
    const route = read("app/mcp/route.ts");
    expect(route).toContain('runtime = "nodejs"');
    expect(route).toContain('dynamic = "force-dynamic"');
    expect(route).toContain("maxDuration = 15");
    expect(route).toContain("handleMcpRequest");
    const server = read("lib/mcp/server.ts");
    expect(server).toContain("sessionIdGenerator: undefined");
    expect(server).toContain("enableJsonResponse: true");
    expect(server).not.toMatch(
      /console\.|writeFile|appendFile|localStorage|sessionStorage/i,
    );
    expect(server).not.toMatch(
      /deepseek|openai|anthropic|generateInterpretation/i,
    );
    expect(read("lib/mcp/config.ts")).toContain("MCP_ALLOWED_ORIGINS");
  });

  it("adds a discreet footer link, developer page and sitemap entry", () => {
    const footer = read("components/Footer.tsx");
    expect(footer).toContain('href="/developers"');
    expect(footer).toContain(">MCP</Link>");
    const page = read("app/developers/page.tsx");
    expect(page).toContain("Lenormand for AI Assistants");
    expect(page).toContain("MCP_ENDPOINT_URL");
    expect(page).toContain("MCP_TOOLS");
    expect(page).toContain("CopyEndpointButton");
    expect(page).toMatch(/privacy/i);
    expect(page).toMatch(/usage limits/i);
    expect(page).not.toMatch(
      /text-white|bg-(?:amber|green|blue|purple|violet)-/,
    );
    expect(read("app/sitemap.ts")).toContain("/developers");
  });

  it("keeps the MCP response free of browser session cookies", async () => {
    const mcpResponse = await middleware(
      new NextRequest("https://lenormand.dk/mcp"),
    );
    expect(mcpResponse.headers.get("set-cookie")).toBeNull();
    const pageResponse = await middleware(
      new NextRequest("https://lenormand.dk/developers"),
    );
    expect(pageResponse.headers.get("set-cookie")).toContain(
      "reading_session=",
    );
  });

  it("prepares the MCP Registry manifest with the canonical identity", () => {
    const manifest = JSON.parse(read("server.json"));
    expect(manifest.name).toBe("dk.lenormand/mcp");
    expect(manifest.description.length).toBeLessThanOrEqual(100);
    expect(manifest.remotes).toEqual([
      { type: "streamable-http", url: "https://lenormand.dk/mcp" },
    ]);
  });
});
