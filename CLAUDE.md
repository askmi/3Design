@AGENTS.md

## Только для Claude Code

- Общие правила правь в `AGENTS.md`, навыки, агентов и расширения — в `.agents/`. В этом файле держи только то, что относится к Claude Code.
- `.claude/skills` и `.claude/agents` — ссылки на `.agents/`. Новые файлы создавай и правь по пути `.agents/…`.
- Ключ `hooks` в `.claude/settings.json` и файл `.mcp.json` создаёт `npm run agents`. Личные настройки храни в `.claude/settings.local.json`.
