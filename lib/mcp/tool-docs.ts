import { toJsonSchemaCompat } from "@modelcontextprotocol/sdk/server/zod-json-schema-compat.js";
import { MCP_TOOLS } from "@/lib/mcp/config";
import {
  cardMeaningOutputSchema,
  createReadingInputSchema,
  getCardMeaningInputSchema,
  interpretSpreadInputSchema,
  listSpreadsInputSchema,
  readingOutputSchema,
  spreadsOutputSchema,
} from "@/lib/mcp/service";

type ToolName = keyof typeof MCP_TOOLS;
type JsonSchema = Record<string, unknown>;

export interface McpToolDocumentation {
  name: ToolName;
  title: string;
  description: string;
  inputSchema: JsonSchema;
  outputSchema: JsonSchema;
}

const TOOL_SCHEMAS = {
  create_reading: {
    input: createReadingInputSchema,
    output: readingOutputSchema,
  },
  interpret_spread: {
    input: interpretSpreadInputSchema,
    output: readingOutputSchema,
  },
  get_card_meaning: {
    input: getCardMeaningInputSchema,
    output: cardMeaningOutputSchema,
  },
  list_spreads: { input: listSpreadsInputSchema, output: spreadsOutputSchema },
} as const;

export const MCP_TOOL_DOCS: McpToolDocumentation[] = (
  Object.keys(MCP_TOOLS) as ToolName[]
).map((name) => {
  const schemas = TOOL_SCHEMAS[name];
  return {
    name,
    title: MCP_TOOLS[name].title,
    description: MCP_TOOLS[name].description,
    inputSchema: toJsonSchemaCompat(schemas.input, {
      strictUnions: true,
      pipeStrategy: "input",
    }),
    outputSchema: toJsonSchemaCompat(schemas.output, {
      strictUnions: true,
      pipeStrategy: "output",
    }),
  };
});
