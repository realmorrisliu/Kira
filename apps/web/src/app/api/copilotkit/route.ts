/**
 * CopilotKit API Route Handler (Next.js App Router)
 *
 * 作用：前端和 Python Agent 之间的桥梁
 * 1. 接收前端的 GraphQL 请求
 * 2. 转发到 Python FastAPI (http://localhost:8000/copilotkit)
 * 3. 返回 Agent 的流式响应
 */

import {
  CopilotRuntime,
  ExperimentalEmptyAdapter,
  copilotRuntimeNextJSAppRouterEndpoint,
} from "@copilotkit/runtime";
import { LangGraphHttpAgent } from "@ag-ui/langgraph";
import { NextRequest } from "next/server";

// Agent API URL（从环境变量读取）
const AGENT_API_URL =
  process.env.NEXT_PUBLIC_AGENT_API_URL || "http://localhost:8000";

// 初始化 CopilotRuntime
const runtime = new CopilotRuntime({
  agents: {
    kira_calendar_agent: new LangGraphHttpAgent({
      url: `${AGENT_API_URL}/copilotkit`,
    }),
  },
});

const serviceAdapter = new ExperimentalEmptyAdapter();

// 创建 Route Handler
const { POST: handlePOST } = copilotRuntimeNextJSAppRouterEndpoint({
  runtime,
  serviceAdapter,
  endpoint: "/api/copilotkit",
});

// 导出 POST 方法
export async function POST(req: NextRequest) {
  try {
    return await handlePOST(req);
  } catch (error) {
    console.error("CopilotKit runtime error:", error);

    return new Response(
      JSON.stringify({
        error: "CopilotKit runtime error",
        message: error instanceof Error ? error.message : "Unknown error",
      }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      }
    );
  }
}

// CORS Preflight（如果需要跨域）
export async function OPTIONS(req: NextRequest) {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
    },
  });
}
