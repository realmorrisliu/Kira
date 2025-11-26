# Kira - AI Calendar Assistant

你的 AI 驱动的第二大脑，用于日程管理和任务规划。

## 技术栈

### 前端
- **Next.js 16.0.4** (App Router)
- **React 19.2.0**
- **Tailwind CSS 4.1.17**
- **Clerk** - 用户认证
- **CopilotKit** - AI Agent 集成
- **Framer Motion** - 动画

### 后端
- **Python 3.10+**
- **FastAPI** - Web 框架
- **LangGraph** - AI Agent 工作流
- **OpenRouter** - LLM API

## 项目结构

```
Kira/
├── apps/web/              # Next.js 前端应用
│   ├── src/
│   │   ├── app/          # App Router 页面
│   │   ├── components/   # React 组件
│   │   ├── context/      # 状态管理
│   │   └── types/        # TypeScript 类型
│   └── .env.local        # 环境变量
├── packages/agent/        # Python FastAPI Agent
│   ├── agent.py          # LangGraph 工作流
│   ├── main.py           # FastAPI 服务
│   └── .env              # Agent 环境变量
└── pnpm-workspace.yaml   # Monorepo 配置
```

## 快速开始

### 前置要求

- Node.js 18+
- pnpm 8+
- Python 3.10+
- uv (Python 包管理器)

### 安装依赖

```bash
# 安装前端依赖
pnpm install

# 安装后端依赖
cd packages/agent
uv sync
```

### 启动开发环境

**方式 1：同时启动前后端（推荐）**
```bash
pnpm dev:all
```

**方式 2：分别启动**

```bash
# 终端 1：启动前端
pnpm dev

# 终端 2：启动后端
cd packages/agent
uv run fastapi dev main.py --port 8000
```

访问 http://localhost:3000

## 环境变量配置

### 前端环境变量 (`apps/web/.env.local`)

```bash
# Clerk 认证
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=your_clerk_publishable_key
CLERK_SECRET_KEY=your_clerk_secret_key

# CopilotKit
NEXT_PUBLIC_COPILOTKIT_LICENSE_KEY=your_copilotkit_license_key

# Agent API URL
NEXT_PUBLIC_AGENT_API_URL=http://localhost:8000
```

### 后端环境变量 (`packages/agent/.env`)

```bash
# OpenRouter API
OPENROUTER_API_KEY=your_openrouter_api_key
OPENROUTER_MODEL=x-ai/grok-4.1-fast:free

# CORS 配置
ALLOWED_ORIGINS=http://localhost:3000

# 环境
ENVIRONMENT=dev

# 端口
PORT=8000
```

## 可用命令

```bash
# 开发
pnpm dev              # 启动前端开发服务器
pnpm dev:all          # 同时启动前后端
pnpm dev:agent        # 仅启动后端

# 构建
pnpm build            # 构建前端生产版本

# 启动
pnpm start            # 启动前端生产服务器

# 代码检查
pnpm lint             # ESLint 检查
```

## 功能特性

### ✨ AI 助手
- 自然语言添加任务和事件
- 智能日程建议
- 冲突检测

### 📅 日历管理
- 周视图和日视图
- 拖拽排序（计划中）
- 事件分类（工作、个人、紧急等）

### ✅ 任务管理
- 任务收件箱
- 日期池（Day Pool）
- 快速添加和完成

### 🎨 设计系统
- Glassmorphism 风格
- 深色/浅色模式
- 响应式设计

## 开发指南

### 添加新组件

所有组件都必须添加 `'use client'` 指令（Client Components）：

```typescript
'use client';

import { useState } from 'react';

export function MyComponent() {
  // 组件逻辑
}
```

### 状态管理

使用 `ScheduleContext` 管理全局状态：

```typescript
import { useSchedule } from '@/context/ScheduleContext';

function MyComponent() {
  const { events, tasks, addEvent, addTask } = useSchedule();
  // 使用状态
}
```

### AI Agent 集成

使用 CopilotKit 注册前端操作：

```typescript
import { useCopilotAction } from "@copilotkit/react-core";

useCopilotAction({
  name: "myAction",
  description: "操作描述",
  parameters: [
    { name: "param1", type: "string", description: "参数描述" }
  ],
  handler: async ({ param1 }) => {
    // 处理逻辑
    return "确认信息";
  },
});
```

## 部署

### Vercel (前端)

```bash
cd apps/web
vercel deploy --prod
```

**环境变量设置：**
- 在 Vercel Dashboard 添加所有 `NEXT_PUBLIC_*` 和 `CLERK_SECRET_KEY`

### Railway (后端)

```bash
cd packages/agent
railway up
```

**环境变量设置：**
- `OPENROUTER_API_KEY`
- `ALLOWED_ORIGINS` = 你的 Vercel 域名

## 故障排除

### Q: 提示 "Cannot call hooks in Server Component"
**A:** 确保组件顶部有 `'use client'` 指令

### Q: Agent 连接失败
**A:** 检查：
1. Agent 是否运行：`curl http://localhost:8000/health`
2. CORS 配置是否正确
3. `NEXT_PUBLIC_AGENT_API_URL` 环境变量

### Q: Clerk 重定向循环
**A:** 检查 `src/proxy.ts` 的 matcher 配置

## 许可证

MIT

## 作者

Morris Liu
