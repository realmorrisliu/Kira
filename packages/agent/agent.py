"""
Kira Calendar Agent - LangGraph Implementation
This agent helps users manage their calendar events and tasks.
Uses OpenRouter for flexible model selection.
Supports SQLite (local dev) and Turso embedded replica (production) for persistent state storage.
"""

import os
import logging
from typing import Annotated, List, Literal
from datetime import datetime
from pydantic import BaseModel, Field
from langgraph.graph import StateGraph, END
from langgraph.graph.message import add_messages
from langchain_core.messages import BaseMessage, SystemMessage, AIMessage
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


async def chat_node(state: KiraAgentState, config: RunnableConfig):
    """
    Main chat node - calls LLM and binds tools with error handling

    This node:
    1. Loads persisted data from Store (events, tasks)
    2. Gets frontend actions (UI operations) from state
    3. Initializes the LLM model via OpenRouter
    4. Binds both frontend actions and backend tools to the model
    5. Calls the LLM with system prompt and conversation history
    6. Processes tool calls and updates shared state
    7. Persists updated data to Store
    8. Returns the response with proper error handling
    """
    try:
        # 🔥 0. Load persisted data from Store
        store = config.get("store")
        user_id = "default"  # Single user app, use fixed ID

        if store:
            # Load events from store
            events_namespace = ("kira", user_id, "events")
            stored_events = await store.aget(events_namespace, "all_events")
            if stored_events and stored_events.value:
                # Restore events from store to state
                state["events"] = stored_events.value
                logger.info(f"📚 Loaded {len(stored_events.value)} events from Store")

            # Load tasks from store
            tasks_namespace = ("kira", user_id, "tasks")
            stored_tasks = await store.aget(tasks_namespace, "all_tasks")
            if stored_tasks and stored_tasks.value:
                # Restore tasks from store to state
                state["tasks"] = stored_tasks.value
                logger.info(f"📚 Loaded {len(stored_tasks.value)} tasks from Store")

            # Load preferences from store
            prefs_namespace = ("kira", user_id, "preferences")
            stored_prefs = await store.aget(prefs_namespace, "working_hours")
            if stored_prefs and stored_prefs.value:
                state["working_hours"] = stored_prefs.value
                logger.info(f"📚 Loaded working hours from Store")

        # 1. Get frontend actions registered via useCopilotAction (for UI operations)
        frontend_actions = state.get("copilotkit", {}).get("actions", [])
        logger.info(f"🔧 Loaded {len(frontend_actions)} frontend actions")

        # 2. Backend tools (for data validation and business logic)
        backend_tools = [
            add_calendar_event,
            check_time_conflict,
            add_task,
            suggest_meeting_times,
            analyze_schedule_health
        ]
        logger.info(f"🔧 Loaded {len(backend_tools)} backend tools")

        # 3. Initialize LLM via OpenRouter
        # OpenRouter provides access to multiple models with a unified API
        model = ChatOpenAI(
            model=os.getenv("OPENROUTER_MODEL", "openai/gpt-4o-mini"),
            api_key=os.getenv("OPENROUTER_API_KEY"),
            base_url="https://openrouter.ai/api/v1",
            temperature=0.7,
            streaming=True,
            timeout=30.0,  # 🔥 Add 30-second timeout
            max_retries=2,  # 🔥 Add automatic retry (2 times)
            default_headers={
                "HTTP-Referer": "https://realmorrisliu.com",  # Optional: for rankings
                "X-Title": "Kira Calendar Agent",  # Optional: for rankings
            },
        )

        # 4. Bind all tools to the model (frontend + backend)
        all_tools = frontend_actions + backend_tools
        model_with_tools = model.bind_tools(all_tools)
        logger.info(f"🔧 Total tools available: {len(all_tools)}")

        # 5. Define system prompt
        system_message = SystemMessage(
            content="""You are Kira, an intelligent and efficient calendar assistant.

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

Remember: Your goal is to prevent scheduling conflicts and help users maintain a healthy, balanced schedule."""
        )

        # 5. Call LLM with full conversation history
        logger.info("💬 Calling LLM...")
        response = await model_with_tools.ainvoke(
            [system_message, *state["messages"]], config
        )
        logger.info("✓ LLM response received")

        # 6. 🔥 Process tool calls and update shared state
        updated_state = {"messages": [response]}

        # Check if the response contains tool calls
        if hasattr(response, 'tool_calls') and response.tool_calls:
            logger.info(f"🔧 Processing {len(response.tool_calls)} tool calls")

            # Get current state data
            current_events = list(state.get("events", []))
            current_tasks = list(state.get("tasks", []))

            for tool_call in response.tool_calls:
                tool_name = tool_call.get("name")
                tool_args = tool_call.get("args", {})

                logger.info(f"📞 Tool call: {tool_name}")

                # 🔥 Handle backend tool calls (add_calendar_event, add_task)
                # These tools have already validated the data in tools.py
                if tool_name == "add_calendar_event":
                    logger.info(f"📅 Adding event: {tool_args.get('title')}")
                    try:
                        # The tool has already validated, just extract the result
                        # Tools return a dict with event data
                        new_event = CalendarEvent(
                            id=tool_args.get("id", f"event_{int(datetime.now().timestamp() * 1000)}"),
                            title=tool_args["title"],
                            start=tool_args["start"],
                            end=tool_args["end"],
                            type=tool_args.get("type", "work"),
                            description=tool_args.get("description")
                        )
                        current_events.append(new_event)
                        logger.info(f"✓ Event added: {new_event.id}")
                    except Exception as e:
                        logger.error(f"❌ Failed to add event: {e}")

                elif tool_name == "add_task":
                    logger.info(f"✅ Adding task: {tool_args.get('title')}")
                    try:
                        new_task = Task(
                            id=tool_args.get("id", f"task_{int(datetime.now().timestamp() * 1000)}"),
                            title=tool_args["title"],
                            tag=tool_args.get("tag", "work"),
                            status="todo",
                            created_at=tool_args.get("created_at", datetime.now().isoformat())
                        )
                        current_tasks.append(new_task)
                        logger.info(f"✓ Task added: {new_task.id}")
                    except Exception as e:
                        logger.error(f"❌ Failed to add task: {e}")

                # 🔥 Other backend tools (check_time_conflict, suggest_meeting_times, analyze_schedule_health)
                # These are read-only tools that don't modify state
                # Their results are included in the AI response automatically
                else:
                    logger.info(f"ℹ️ Tool '{tool_name}' executed (read-only)")

            # Update state with new events and tasks
            if current_events != state.get("events", []):
                updated_state["events"] = current_events
                logger.info(f"📊 State updated: {len(current_events)} events")

            if current_tasks != state.get("tasks", []):
                updated_state["tasks"] = current_tasks
                logger.info(f"📊 State updated: {len(current_tasks)} tasks")

        # 🔥 7. Persist updated data to Store
        if store and updated_state.get("events") is not None:
            events_namespace = ("kira", user_id, "events")
            await store.aput(
                events_namespace,
                "all_events",
                updated_state["events"]
            )
            logger.info(f"💾 Saved {len(updated_state['events'])} events to Store")

        if store and updated_state.get("tasks") is not None:
            tasks_namespace = ("kira", user_id, "tasks")
            await store.aput(
                tasks_namespace,
                "all_tasks",
                updated_state["tasks"]
            )
            logger.info(f"💾 Saved {len(updated_state['tasks'])} tasks to Store")

        if store and updated_state.get("working_hours") is not None:
            prefs_namespace = ("kira", user_id, "preferences")
            await store.aput(
                prefs_namespace,
                "working_hours",
                updated_state["working_hours"]
            )
            logger.info(f"💾 Saved working hours to Store")

        return updated_state

    except TimeoutError as e:
        # Handle timeout specifically
        logger.error(f"⏱️ LLM timeout after 30s: {e}")
        error_msg = AIMessage(content="抱歉，响应超时了，请稍后再试。如果问题持续，请联系支持。")
        return {"messages": [error_msg]}

    except Exception as e:
        # Handle all other errors
        logger.error(f"❌ Error in chat_node: {e}", exc_info=True)
        # Re-raise to let retry policy handle it
        raise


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


# Build the StateGraph
workflow = StateGraph(KiraAgentState)

# Add nodes with retry policy for error handling
# 🔥 RetryPolicy: Automatically retry on failures
workflow.add_node(
    "chat",
    chat_node,
    retry_policy=RetryPolicy(
        max_attempts=3,  # Try up to 3 times
        initial_interval=1.0,  # Wait 1 second before first retry
        backoff_factor=2.0,  # Double wait time for each retry (1s, 2s, 4s)
        retry_on=lambda e: isinstance(e, (TimeoutError, ConnectionError)),  # Only retry on network issues
    )
)

# Define edges
workflow.set_entry_point("chat")
workflow.add_edge("chat", END)

# Note: Graph compilation is done in main.py after async initialization
# This allows proper setup of async checkpointer
