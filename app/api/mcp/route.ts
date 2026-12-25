export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 15;

import { handleMcpRequest } from "@/lib/mcp/server";

export async function POST(request: Request): Promise<Response> {
  return handleMcpRequest(request);
}

export async function GET(request: Request): Promise<Response> {
  return handleMcpRequest(request);
}

export async function DELETE(request: Request): Promise<Response> {
  return handleMcpRequest(request);
}

export async function OPTIONS(request: Request): Promise<Response> {
  return handleMcpRequest(request);
}
