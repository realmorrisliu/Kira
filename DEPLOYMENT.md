# Deployment Guide: Vercel + Google Cloud Run

This project uses a hybrid deployment architecture:
- **Frontend (@kira/web)**: Deployed to **Vercel** (Best for Next.js).
- **Agent Backend (Python)**: Deployed to **Google Cloud Run** (Best for containerized Python apps).

## 1. Deploy Agent (Google Cloud Run)

The agent is a Python FastAPI application. We have added a `Dockerfile` in `packages/agent` to support this.

### Prerequisites
- Google Cloud SDK (`gcloud`) installed and authenticated.
- A Google Cloud Project created.

### Steps

1. **Navigate to the agent directory**:
   ```bash
   cd packages/agent
   ```

2. **Deploy using gcloud**:
   Replace `YOUR_PROJECT_ID` and `YOUR_SERVICE_NAME` (e.g., `kira-agent`).
   ```bash
   gcloud run deploy kira-agent \
     --source . \
     --project YOUR_PROJECT_ID \
     --region us-central1 \
     --allow-unauthenticated
   ```
   *(Note: `--allow-unauthenticated` allows public access, which is needed for the frontend to call it, unless you set up a proxy. You will secure it via CORS and potentially API keys).*

3. **Set Environment Variables**:
   You can set these in the Google Cloud Console or via CLI.
   - `OPENAI_API_KEY`: Your OpenAI key.
   - `TURSO_DATABASE_URL`: Your Turso DB URL.
   - `TURSO_AUTH_TOKEN`: Your Turso token.
   - `ALLOWED_ORIGINS`: Initially `http://localhost:3000`. You will update this after deploying the frontend.

4. **Get the URL**:
   After deployment, copy the Service URL (e.g., `https://kira-agent-xyz-uc.a.run.app`).

## 2. Deploy Frontend (Vercel)

The frontend is a Next.js application.

### Steps

1. **Go to Vercel Dashboard** and "Add New Project".
2. **Import your repository**.
3. **Configure Project**:
   - **Root Directory**: Click "Edit" and select `apps/web`.
   - **Framework Preset**: Next.js (should be auto-detected).
   - **Build Command**: `next build` (default is fine).
   - **Install Command**: `pnpm install` (default is fine).

4. **Environment Variables**:
   Add the following variables in Vercel:
   - `NEXT_PUBLIC_AGENT_API_URL`: The Cloud Run URL from Step 1 (e.g., `https://kira-agent-xyz-uc.a.run.app`).
   - `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`: Your Clerk key.
   - `CLERK_SECRET_KEY`: Your Clerk secret.
   - Any other vars from `.env.local`.

5. **Deploy**: Click "Deploy".

## 3. Final Configuration

Once the frontend is deployed, you'll get a Vercel URL (e.g., `https://kira-web.vercel.app`).

1. **Update Agent CORS**:
   Go back to Google Cloud Run -> Edit Service -> Variables.
   Update `ALLOWED_ORIGINS` to include your Vercel URL:
   ```text
   http://localhost:3000,https://kira-web.vercel.app
   ```
   *(Separate multiple origins with commas)*.

2. **Redeploy Agent**: Save changes (this triggers a new revision).

## Summary of Changes Made
- Created `packages/agent/Dockerfile`: Configured for Python 3.11 + uv.
- Created `packages/agent/.dockerignore`: To keep the image clean.
