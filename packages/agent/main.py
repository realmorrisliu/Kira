"""
Kira Calendar Agent - FastAPI Server
Integrates LangGraph agent with CopilotKit
"""

import os
import warnings
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from copilotkit import LangGraphAGUIAgent
from ag_ui_langgraph import add_langgraph_fastapi_endpoint
from dotenv import load_dotenv
from langgraph.store.sqlite.aio import AsyncSqliteStore
from agent import workflow
from turso_checkpointer import get_turso_checkpointer_from_env
from pydantic.warnings import UnsupportedFieldAttributeWarning

# CopilotKit's ag-ui models rely on camelCase aliases which trigger noisy
# UnsupportedFieldAttributeWarning messages on pydantic>=2.10. These warnings
# are safe to ignore until the upstream library is updated.
warnings.filterwarnings("ignore", category=UnsupportedFieldAttributeWarning)

# Load environment variables
load_dotenv()

# Global variables for graph, checkpointer, and store
graph = None
checkpointer = None
turso_checkpointer = None
store = None
store_cm = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    FastAPI lifespan event handler
    Handles startup and shutdown logic for proper resource management
    """
    global graph, checkpointer, turso_checkpointer, store, store_cm

    # Startup: Initialize agent
    print("🚀 Starting Kira agent...")

    # Create data directory
    os.makedirs("data", exist_ok=True)

    # Initialize checkpointer (async version with Turso sync)
    turso_checkpointer = get_turso_checkpointer_from_env()
    checkpointer = await turso_checkpointer.get_checkpointer()
    print("✓ Checkpointer initialized (AsyncSqliteSaver)")

    # Initialize store (async version)
    store_cm = AsyncSqliteStore.from_conn_string("data/store.db")
    store = await store_cm.__aenter__()
    print("✓ Store initialized (AsyncSqliteStore)")

    # Compile graph
    graph = workflow.compile(checkpointer=checkpointer, store=store)
    print("✓ Graph compiled successfully")

    # 🔥 Register endpoint after graph is initialized
    # This needs to be done here to ensure graph is available
    add_langgraph_fastapi_endpoint(
        app=app,
        agent=LangGraphAGUIAgent(
            name="kira_calendar_agent",
            description="Intelligent calendar and task management assistant that helps you organize your schedule, add events, manage tasks, and stay productive.",
            graph=graph,
        ),
        path="/copilotkit",
    )
    print("✓ CopilotKit endpoint registered at /copilotkit")
    print("✓ Kira agent ready")

    yield

    # Shutdown: Clean up resources
    print("\n🛑 Shutting down Kira agent...")

    if turso_checkpointer:
        await turso_checkpointer.close()

    if store_cm:
        await store_cm.__aexit__(None, None, None)

    print("✓ Kira agent shutdown complete")


# Initialize FastAPI app with lifespan handler
app = FastAPI(
    title="Kira Calendar Agent API",
    description="AI-powered calendar and task management assistant",
    version="1.0.0",
    lifespan=lifespan,
)

# Configure CORS
allowed_origins = os.getenv("ALLOWED_ORIGINS", "http://localhost:3000").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
async def root():
    """Root endpoint - health check"""
    return {
        "status": "ok",
        "message": "Kira Calendar Agent API is running",
        "version": "1.0.0",
    }


@app.get("/health")
async def health():
    """Health check endpoint for monitoring"""
    return {"status": "healthy"}


if __name__ == "__main__":
    import uvicorn

    # Run the server
    uvicorn.run(
        app, host="0.0.0.0", port=int(os.getenv("PORT", 8000)), log_level="info"
    )
