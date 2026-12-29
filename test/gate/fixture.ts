import type { Files } from '../../scripts/gate/checks.ts';

/** 一份完整且符合治理規則的規劃。 */
export const plan = (): Files =>
  new Map([
    ['.openspec.yaml', 'schema: gh600-governed\ncreated: 2026-01-01\n'],
    ['proposal.md', '# Proposal\n\n## Why\n\n目前無法匯出資料，使用者需要可攜格式才能搬移自己的資料。\n\n## What Changes\n\n- 新增匯出\n\n## Capabilities\n\n### New Capabilities\n- `data-export`: 匯出\n\n## Impact\n\n- src/\n\n## Governance\n\n- Issue: Fixes #1\n- Autonomy Level: L2\n\n### Rollback Plan\n\ngit revert 單一 commit。\n'],
    ['specs/data-export/spec.md', '# Spec Delta\n\n## Purpose\n\nLets users take their data out of the product in a portable and documented format.\n\n## ADDED Requirements\n\n### Requirement: Export\nThe system SHALL export data as CSV.\n\n#### Scenario: [CI-Deterministic] export\n- **WHEN** a user exports\n- **THEN** a CSV is produced\n'],
    ['design.md', '# Design\n\n## Context\n\n直接輸出。\n'],
    ['eval-plan.md', '# Evaluation Plan\n\n## Deterministic Checks\n\n`npm test`\n\n## LLM-Judge Criteria\n\n無\n\n## Boundaries\n\n- 允許修改：src/\n\n## Retry, Escalation & Rollback\n\n- 3 次\n'],
    ['tasks.md', '# Tasks\n\n## 1. Core\n\n- [ ] 1.1 實作匯出，驗證：`npm test`\n- [ ] 1.2 型別，驗證：`npm run typecheck`\n'],
  ]);
export const ticked = (s: string) => s.replaceAll('[ ]', '[x]');
export const edit = (files: Files, name: string, fn: (s: string) => string): Files => new Map(files).set(name, fn(files.get(name) ?? ''));
export const ROOT_CAUSE = '# Root Cause\n\n- Category: None\n- Summary: 無\n- Tuning: 無\n';
