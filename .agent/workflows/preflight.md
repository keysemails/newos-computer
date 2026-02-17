---
description: Ensure all services are running before testing or developing the UI
---

# Pre-Flight Check

Before making any changes to the A2UI or testing voice features, verify all services are up.

// turbo-all

1. **Check gateway** (:3210):
```bash
curl -sf http://localhost:3210/health > /dev/null && echo "✓ Gateway OK" || echo "✗ Gateway DOWN — run: cd newOS/Core/gateway && bun run index.ts"
```

2. **Check ASR server** (:8765):
```bash
lsof -i :8765 | grep -q LISTEN && echo "✓ ASR OK" || echo "✗ ASR DOWN — run: cd newOS/Core/gateway && .venv/bin/python3 -c 'import asr_server; import asyncio; asyncio.run(asr_server.main())'"
```

3. **If either is down**, run `/start-services` to bring everything up.
