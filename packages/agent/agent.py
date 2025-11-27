"""
Kira Calendar Agent - LangGraph Implementation with Standard ReAct Pattern
This agent helps users manage their calendar events and tasks.
Uses OpenRouter for flexible model selection.
Supports SQLite (local dev) and Turso embedded replica (production) for persistent state storage.
"""

import os
import json
import logging
from typing import Annotated, List, Literal
from datetime import datetime
from pydantic import BaseModel, Field, ValidationError
from langgraph.graph import StateGraph, END
from langgraph.graph.message import add_messages
from langgraph.prebuilt import ToolNode
from langchain_core.messages import BaseMessage, SystemMessage, AIMessage, ToolMessage
from langchain_openai import ChatOpenAI
from langchain_core.runnables import RunnableConfig
from langgraph.types import RetryPolicy
from copilotkit import CopilotKitState
from turso_checkpointer import get_turso_checkpointer_from_env

# 🔥 Import Backend Tools
from tools import (
    add_calendar_event,
    check_time_conflict,
    add_task,
    suggest_meeting_times,
    analyze_schedule_health
)

# Setup logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


# 🔥 Pydantic models for shared state
class CalendarEvent(BaseModel):
    """日历事件模型 - 与前端 TypeScript 类型一致"""
    id: str
    title: str
    start: str  # ISO 8601 string
    end: str    # ISO 8601 string
    type: Literal["work", "personal", "urgent", "wellness", "study", "social"]
    description: str | None = None


class Task(BaseModel):
    """任务模型 - 与前端 TypeScript 类型一致"""
    id: str
    title: str
    tag: Literal["work", "personal", "urgent", "wellness", "study", "social"]
    status: Literal["todo", "done"]
    created_at: str  # ISO 8601 string


class WorkingHours(BaseModel):
    """工作时间偏好"""
    start: int = Field(default=6, ge=0, le=23, description="工作开始时间（24小时制）")
    end: int = Field(default=22, ge=0, le=23, description="工作结束时间（24小时制）")


class KiraAgentState(CopilotKitState):
    """
    Kira agent state - 与前端共享的状态

    CopilotKitState provides:
    - copilotkit: dict containing frontend actions registered via useCopilotAction
    - messages: list of conversation messages

    Shared business data (synced with frontend via useCoAgent):
    - events: 日历事件列表
    - tasks: 任务列表
    - working_hours: 工作时间偏好
    """

    messages: Annotated[List[BaseMessage], add_messages]

    # 🔥 Shared state - automatically synced with frontend
    events: List[CalendarEvent] = Field(default_factory=list, description="用户的日历事件")
    tasks: List[Task] = Field(default_factory=list, description="用户的待办任务")
    working_hours: WorkingHours = Field(default_factory=WorkingHours, description="工作时间偏好")
    
    # 🔥 UI State for Generative UI
    # This field triggers frontend component rendering
    ui_state: dict | None = Field(default=None, description="当前的 UI 状态，用于触发前端组件渲染")


# 🔥 System prompt
SYSTEM_PROMPT = """You are Kira, an intelligent and efficient calendar assistant.

Your capabilities:
- Help users schedule events and manage their calendar
- Add, update, and delete calendar events
- Manage tasks in the user's inbox
- Provide smart scheduling suggestions with conflict detection
- Analyze schedule health and provide proactive recommendations
- Answer questions about the user's schedule

AVAILABLE TOOLS:
1. **check_time_conflict**: MUST call this before adding any event to detect overlaps
2. **add_calendar_event**: Add validated events after checking conflicts
3. **add_task**: Add tasks to the inbox
4. **suggest_meeting_times**: Intelligently suggest available time slots
5. **analyze_schedule_health**: Proactively identify schedule issues

CRITICAL GUIDELINES:
1. **ALWAYS check conflicts before scheduling**:
   - FIRST call check_time_conflict(start, end, existing_events)
   - If has_conflict=true, inform user and suggest alternatives
   - ONLY call add_calendar_event after confirming no conflicts
   - Example flow:
     User: "Schedule meeting tomorrow at 2pm"
     → Call check_time_conflict first
     → If clear, then call add_calendar_event

2. **Smart scheduling workflow**:
   Step 1: Understand request (what, when, duration)
   Step 2: Call check_time_conflict with user's requested time
   Step 3: If conflict exists:
      - Inform user about conflicting events
      - Call suggest_meeting_times to offer alternatives
   Step 4: If no conflict or user confirms alternative:
      - Call add_calendar_event
   Step 5: Confirm success to user

3. **Proactive assistance**:
   - At conversation start, consider calling analyze_schedule_health
   - If health_score < 70, alert user and provide recommendations
   - If user asks "how's my schedule", always run analysis

4. **Data validation**:
   - All times must be ISO 8601 format (e.g., "2025-01-15T14:00:00Z")
   - Respect working hours (default 6 AM - 10 PM)
   - Event duration: 15 minutes - 8 hours
   - Leave 15-minute buffer between meetings when suggesting times

5. **User experience**:
   - Be concise and friendly
   - Explain WHY you're making suggestions
   - If uncertain about user intent, ask clarifying questions
   - Always confirm actions before executing tools
   - NEVER return raw JSON to the user
   - ALWAYS use tools for data operations (add_task, add_calendar_event, etc.)
   - Return natural language responses only
   - If you need to show structured data, format it as a readable list or table

Remember: Your goal is to prevent scheduling conflicts and help users maintain a healthy, balanced schedule."""


def get_user_id_from_config(config: RunnableConfig) -> str:
    """
    从 RunnableConfig 中提取用户 ID

    支持两种模式：
    1. Self-hosted: 从 configurable.copilotkit_auth 提取
    2. LangGraph Platform: 从 configuration.langgraph_auth_user 提取
    """
    # Self-hosted mode
    if "configurable" in config and "copilotkit_auth" in config["configurable"]:
        auth_token = config["configurable"]["copilotkit_auth"]
        if auth_token:
            # 简单验证：假设 token 格式为 "user_{user_id}"
            # 生产环境应使用 JWT 验证
            if auth_token.startswith("user_"):
                user_id = auth_token.split("_", 1)[1]
                logger.info(f"✓ User authenticated: {user_id}")
                return user_id
            else:
                logger.warning(f"Invalid auth token format: {auth_token}")

    # LangGraph Platform mode
    if "configuration" in config and "langgraph_auth_user" in config["configuration"]:
        user_id = config["configuration"]["langgraph_auth_user"]["identity"]
        logger.info(f"✓ User authenticated (LangGraph Platform): {user_id}")
        return user_id

    # Fallback: 单用户模式
    logger.warning("No authentication found, using default user_id")
    return "default"


async def agent_node(state: KiraAgentState, config: RunnableConfig):
    """
    Agent node - 调用 LLM，返回 AIMessage（可能包含 tool_calls）

    This node:
    1. Loads persisted data from Store (events, tasks)
    2. Gets frontend actions (UI operations) from state
    3. Initializes the LLM model via OpenRouter
    4. Binds both frontend actions and backend tools to the model
    5. Calls the LLM with system prompt and conversation history
    6. Returns AIMessage (with or without tool_calls)
    """
    # 🔥 Load persisted data from Store
    store = config.get("store")
    user_id = get_user_id_from_config(config)

    # Load events from store
    if store:
        events_namespace = ("kira", user_id, "events")
        stored_events = await store.aget(events_namespace, "all_events")
        if stored_events and stored_events.value:
            state["events"] = stored_events.value
            logger.info(f"📚 Loaded {len(stored_events.value)} events from Store")

        # Load tasks from store
        tasks_namespace = ("kira", user_id, "tasks")
        stored_tasks = await store.aget(tasks_namespace, "all_tasks")
        if stored_tasks and stored_tasks.value:
            state["tasks"] = stored_tasks.value
            logger.info(f"📚 Loaded {len(stored_tasks.value)} tasks from Store")

        # Load preferences from store
        prefs_namespace = ("kira", user_id, "preferences")
        stored_prefs = await store.aget(prefs_namespace, "working_hours")
        if stored_prefs and stored_prefs.value:
            state["working_hours"] = stored_prefs.value
            logger.info(f"📚 Loaded working hours from Store")

    # Get frontend actions registered via useCopilotAction
    frontend_actions = state.get("copilotkit", {}).get("actions", [])
    logger.info(f"🔧 Loaded {len(frontend_actions)} frontend actions")

    # Backend tools (for data validation and business logic)
    backend_tools = [
        add_calendar_event,
        check_time_conflict,
        add_task,
        suggest_meeting_times,
        analyze_schedule_health
    ]
    logger.info(f"🔧 Loaded {len(backend_tools)} backend tools")

    # Initialize LLM via OpenRouter
    model = ChatOpenAI(
        model=os.getenv("OPENROUTER_MODEL", "openai/gpt-4o-mini"),
        api_key=os.getenv("OPENROUTER_API_KEY"),
        base_url="https://openrouter.ai/api/v1",
        temperature=0.7,
        streaming=True,
        timeout=30.0,
        max_retries=2,
        default_headers={
            "HTTP-Referer": "https://realmorrisliu.com",
            "X-Title": "Kira Calendar Agent",
        },
    )

    # Bind all tools to the model
    all_tools = frontend_actions + backend_tools
    model_with_tools = model.bind_tools(all_tools)
    logger.info(f"🔧 Total tools available: {len(all_tools)}")

    # Call LLM with full conversation history
    logger.info("💬 Calling LLM...")
    response = await model_with_tools.ainvoke(
        [SystemMessage(content=SYSTEM_PROMPT), *state["messages"]], config
    )
    logger.info("✓ LLM response received")

    return {"messages": [response]}


# 🔥 Backend tools (using LangGraph's built-in ToolNode)
backend_tools = [
    add_calendar_event,
    check_time_conflict,
    add_task,
    suggest_meeting_times,
    analyze_schedule_health
]
tool_node = ToolNode(backend_tools)


async def update_state_node(state: KiraAgentState, config: RunnableConfig):
    """
    Update state node - 从 ToolMessage 中提取状态更新
    
    This node:
    1. Processes ToolMessages in the message history
    2. Extracts state updates from successful tool calls (add_event, add_task)
    3. Persists updated data to Store
    4. Populates ui_state for Generative UI
    5. Returns state updates
    """
    store = config.get("store")
    user_id = get_user_id_from_config(config)

    current_events = list(state.get("events", []))
    current_tasks = list(state.get("tasks", []))
    
    # Initialize UI state update
    ui_state_update = None

    # Process ToolMessages from the latest messages
    for message in reversed(state["messages"]):
        if isinstance(message, ToolMessage):
            try:
                tool_name = message.name
                result = json.loads(message.content)

                # Handle add_calendar_event
                if tool_name == "add_calendar_event" and result.get("status") == "success":
                    # Validate with Pydantic
                    new_event = CalendarEvent(**result)

                    # Business logic validation
                    if len(new_event.title) > 200:
                        logger.error(f"Event title too long: {new_event.title[:50]}...")
                        continue

                    current_events.append(new_event)
                    logger.info(f"✓ Event added: {new_event.id}")
                    
                    # Clear UI state after successful action
                    ui_state_update = None

                # Handle add_task
                elif tool_name == "add_task" and result.get("status") == "success":
                    # Validate with Pydantic
                    new_task = Task(**result)

                    current_tasks.append(new_task)
                    logger.info(f"✓ Task added: {new_task.id}")
                    
                    # Clear UI state
                    ui_state_update = None

                # 🔥 Handle Generative UI Triggers
                
                # 1. Meeting Suggestions
                elif tool_name == "suggest_meeting_times":
                    ui_state_update = {
                        "type": "meeting_proposal",
                        "data": result
                    }
                    logger.info("✨ UI State: Meeting Proposal")
                
                # 2. Schedule Health
                elif tool_name == "analyze_schedule_health":
                    ui_state_update = {
                        "type": "schedule_health",
                        "data": result
                    }
                    logger.info("✨ UI State: Schedule Health")
                
                # 3. Conflict Resolution
                elif tool_name == "check_time_conflict" and result.get("has_conflict"):
                    ui_state_update = {
                        "type": "conflict_resolver",
                        "data": result
                    }
                    logger.info("✨ UI State: Conflict Resolver")

            except json.JSONDecodeError as e:
                logger.error(f"Invalid JSON in ToolMessage: {e}")
                continue
            except ValidationError as e:
                logger.error(f"Validation error: {e}")
                continue
            except Exception as e:
                logger.error(f"Unexpected error processing tool result: {e}", exc_info=True)
                continue

    # Persist updated data to Store
    updates = {}
    
    # Update UI state if changed
    # Note: We always update ui_state if it's set, or clear it if it's None (implicit in updates dict logic if we wanted to clear, but here we only set if we have a new one)
    # Actually, to clear it when not needed, we should probably set it to None explicitly if no tool triggered it, but that might flicker.
    # Better strategy: Only set it when a relevant tool is the LATEST tool call.
    if ui_state_update:
        updates["ui_state"] = ui_state_update
    
    if current_events != state.get("events", []):
        updates["events"] = current_events
        if store:
            await store.aput(("kira", user_id, "events"), "all_events", current_events)
            logger.info(f"💾 Saved {len(current_events)} events to Store")

    if current_tasks != state.get("tasks", []):
        updates["tasks"] = current_tasks
        if store:
            await store.aput(("kira", user_id, "tasks"), "all_tasks", current_tasks)
            logger.info(f"💾 Saved {len(current_tasks)} tasks to Store")

    return updates


def should_continue(state: KiraAgentState) -> Literal["tools", "END"]:
    """
    Conditional routing - 判断是否需要继续调用工具

    Returns:
        "tools": If LLM returned tool_calls (route to tool_node)
        "END": If LLM didn't return tool_calls (end conversation)
    """
    last_message = state["messages"][-1]

    # If LLM returned tool_calls, route to tools node
    if hasattr(last_message, "tool_calls") and last_message.tool_calls:
        logger.info(f"🔧 Routing to tools node ({len(last_message.tool_calls)} tool calls)")
        return "tools"

    # Otherwise, end the conversation
    logger.info("✓ No tool calls, ending conversation turn")
    return "END"


def should_retry_error(error: Exception) -> bool:
    """
    判断错误是否应该重试

    Returns:
        True: Retry the operation (network errors, rate limits)
        False: Don't retry (validation errors, business logic errors)
    """
    # Network errors → retry
    if isinstance(error, (TimeoutError, ConnectionError, OSError)):
        logger.warning(f"Network error, will retry: {error}")
        return True

    # LLM API rate limit → retry
    if "rate_limit" in str(error).lower() or "429" in str(error):
        logger.warning(f"Rate limit error, will retry: {error}")
        return True

    # Business logic errors → don't retry
    if isinstance(error, (ValueError, TypeError, KeyError)):
        logger.error(f"Business logic error, won't retry: {error}")
        return False

    # Validation errors → don't retry
    if "ValidationError" in type(error).__name__:
        logger.error(f"Validation error, won't retry: {error}")
        return False

    # Default: don't retry
    logger.error(f"Unknown error, won't retry: {error}")
    return False


async def get_checkpointer():
    """
    Get checkpointer for conversation history persistence

    Returns:
        Tuple[AsyncSqliteSaver, TursoSyncedCheckpointer]:
            - checkpointer: LangGraph checkpointer with optional Turso sync
            - turso_checkpointer: TursoSyncedCheckpointer instance for cleanup

    Behavior:
        - Development (ENVIRONMENT=dev): Local SQLite only
        - Production (ENVIRONMENT=prod + Turso config): Local SQLite + Cloud sync
    """
    environment = os.getenv("ENVIRONMENT", "dev")
    print(f"✓ Initializing checkpointer (environment: {environment})")

    # Create Turso synced checkpointer
    turso_checkpointer = get_turso_checkpointer_from_env()

    # Get async checkpointer instance
    checkpointer = await turso_checkpointer.get_checkpointer()

    # Return both for cleanup access
    return checkpointer, turso_checkpointer


# 🔥 Build the StateGraph with standard ReAct pattern
workflow = StateGraph(KiraAgentState)

# Add nodes with retry policy
workflow.add_node(
    "agent",
    agent_node,
    retry_policy=RetryPolicy(
        max_attempts=3,
        initial_interval=1.0,
        backoff_factor=2.0,
        retry_on=should_retry_error,
    )
)
workflow.add_node("tools", tool_node)
workflow.add_node("update_state", update_state_node)

# Set entry point
workflow.set_entry_point("agent")

# Add conditional edges: agent → tools or END
workflow.add_conditional_edges(
    "agent",
    should_continue,
    {"tools": "tools", "END": END}
)

# Add edges: tools → update_state → agent (loop back)
workflow.add_edge("tools", "update_state")
workflow.add_edge("update_state", "agent")

# Note: Graph compilation is done in main.py after async initialization
# This allows proper setup of async checkpointer and store
