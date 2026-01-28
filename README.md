# Clawdbot on Google Cloud Run

Deploy Clawdbot (Moltbot) to Google Cloud Run with Google Chat integration and Gemini AI.

## Features

- **Main AI Model**: Gemini 3 Flash Preview via OpenAI-compatible endpoint
- **Image Generation**: Nano Banana tools (gemini-2.0-flash-exp-image-generation)
- **Channel**: Google Chat (DMs + Groups)

## Prerequisites

1. Google Cloud Project with billing enabled
2. APIs enabled:
   - Cloud Run API
   - Cloud Build API
   - Artifact Registry API
   - Secret Manager API
3. Gemini API Key from [Google AI Studio](https://aistudio.google.com/apikey)
4. Google Chat App configured (see below)

## Setup

### 1. Configure Variables

Edit `cloudbuild.yaml` and update the substitutions:

```yaml
substitutions:
  _GCP_PROJECT_ID: your-project-id
  _GCP_REGION: asia-east1  # or your preferred region
  _AR_REPO_NAME: clawdbot-repo
  _SERVICE_NAME: clawdbot
  _TAG: v1
```

### 2. Create Artifact Registry Repository

```bash
gcloud artifacts repositories create clawdbot-repo \
  --repository-format=docker \
  --location=asia-east1 \
  --project=YOUR_PROJECT_ID
```

### 3. Store Secrets in Secret Manager

```bash
# Store Gemini API Key
echo -n "YOUR_GEMINI_API_KEY" | gcloud secrets create gemini-api-key \
  --data-file=- \
  --project=YOUR_PROJECT_ID

# Store Google Chat Service Account JSON
gcloud secrets create clawdbot-googlechat-sa \
  --data-file=path/to/service-account.json \
  --project=YOUR_PROJECT_ID
```

### 4. Configure Google Chat App

1. Go to [Google Cloud Console](https://console.cloud.google.com/apis/api/chat.googleapis.com/hangouts-chat)
2. Create a new Chat App with:
   - **App URL**: `https://YOUR_SERVICE_URL/googlechat`
   - **Slash commands** (optional)
3. Download the Service Account JSON key

### 5. Build and Deploy

```bash
# Build with Cloud Build
gcloud builds submit --config=cloudbuild.yaml \
  --substitutions=_GEMINI_API_KEY="YOUR_API_KEY" \
  --project=YOUR_PROJECT_ID

# Or deploy manually
gcloud run deploy clawdbot \
  --image=REGION-docker.pkg.dev/PROJECT_ID/clawdbot-repo/clawdbot:TAG \
  --region=asia-east1 \
  --platform=managed \
  --allow-unauthenticated \
  --memory=2Gi \
  --cpu=1 \
  --min-instances=1 \
  --set-env-vars="GEMINI_API_KEY=YOUR_KEY" \
  --set-secrets="GOOGLE_CHAT_SERVICE_ACCOUNT_FILE=clawdbot-googlechat-sa:latest"
```

## File Structure

```
.
├── Dockerfile.cloudrun          # Docker image for Cloud Run
├── cloudbuild.yaml              # Cloud Build configuration
├── scripts/
│   └── cloudrun-entrypoint.sh   # Runtime config generator
└── extensions/
    └── nano-banana/             # Image generation plugin
        ├── clawdbot.plugin.json
        ├── package.json
        ├── index.ts
        └── src/
            └── nano-banana-tool.ts
```

## Environment Variables

| Variable | Description |
|----------|-------------|
| `GEMINI_API_KEY` | Your Gemini API key |
| `GOOGLE_CHAT_AUDIENCE` | Cloud Run service URL (auto-detected if not set) |
| `PORT` | Server port (default: 8080) |

## Usage

Once deployed, you can:

1. **Chat with AI**: Send messages in Google Chat
2. **Generate Images**: Say "generate an image of a cat"
3. **Edit Images**: Send an image and say "change the background to blue"

## Troubleshooting

Check logs:
```bash
gcloud run services logs read clawdbot --region=asia-east1 --limit=50
```

## License

MIT

