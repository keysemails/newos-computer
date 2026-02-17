# Add OpenAI Codex Auth Plugin to newOS

Enable GPT-5.x / Codex model access via ChatGPT Plus/Pro subscription OAuth, following the same pattern as the Gemini integration.

## Key Findings from Plugin Source

The Codex plugin is architecturally different from Gemini:

| | Gemini | Codex |
|---|---|---|
| **Endpoint** | `cloudcode-pa.googleapis.com/v1internal:generateContent` | `chatgpt.com/backend-api/codex/responses` |
| **API format** | Gemini `contents[]` format | OpenAI [Responses API](https://platform.openai.com/docs/api-reference/responses) |
| **Auth** | Google OAuth → access token | ChatGPT OAuth → JWT access token + account ID |
| **Token refresh** | `oauth2.googleapis.com/token` | `auth.openai.com/oauth/token` |
| **Client ID** | Google installed app | `app_EMoamEEZ73f0CkXaXp7hrann` |
| **Required headers** | Code Assist headers | `chatgpt-account-id`, `originator: codex_cli_rs`, `OpenAI-Beta: responses=experimental` |

## Proposed Changes

### OpenCode Configuration

#### [MODIFY] [opencode.json](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/opencode.json)
- Add `"opencode-openai-codex-auth"` to the `plugin` array

#### [MODIFY] [opencode.json](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/opencode-kernel/opencode.json)
- Add `"opencode-openai-codex-auth"` to the `plugin` array
- Keep Gemini as default, but add OpenAI provider config for optional use

---

### Gateway Adapter

#### [MODIFY] [adapter.ts](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/opencode-kernel/adapter.ts)

Add a `CodexKernelAdapter` class that:
1. Reads OpenAI OAuth credentials from `~/.local/share/opencode/auth.json` → `openai` key
2. Refreshes tokens via `auth.openai.com/oauth/token` with client ID `app_EMoamEEZ73f0CkXaXp7hrann`
3. Extracts `accountId` from the JWT access token
4. Sends requests to `chatgpt.com/backend-api/codex/responses` with:
   - Responses API format: `{ model, input: [{type:"message", role:"user", content:[{type:"input_text", text}]}], stream: false, store: false }`
   - Required headers: `chatgpt-account-id`, `originator`, `OpenAI-Beta`
5. Parses the Responses API output format to extract text

Update `loadModelConfig()` to recognize `openai:` prefix (e.g., `openai:gpt-5.2-codex`) and update `createAdapter()` to instantiate `CodexKernelAdapter` for the `openai` provider.

---

### Authentication

Run `opencode auth login` to authenticate with OpenAI (ChatGPT OAuth), storing credentials in `auth.json` under the `openai` key.

## Verification Plan

### Manual Verification
1. Run `opencode auth login` and authenticate with OpenAI
2. Switch the model in `opencode-kernel/opencode.json` from `google:gemini-3-flash-preview` to `openai:gpt-5.2-codex`
3. Restart the gateway — should log `🌟 Using Codex model: gpt-5.2-codex`
4. Open `http://localhost:3210/` and type "who are you?" — should get a response from GPT-5.2 Codex
5. Switch back to Gemini model and confirm it still works
