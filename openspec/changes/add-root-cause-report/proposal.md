# Proposal

## Why

每次封存都會留下 `root-cause.md`，但只能逐一閱讀，看不出哪一類失敗最常發生。沒有彙整，GH-600 的調校迴路就只有紀錄，沒有回饋。

## What Changes

- 新增 `npm run tuning:report`，彙整所有封存的根因分類、次數與調校建議。
- 不修改任何檔案，也不自動調整 `config.yaml`。

## Capabilities

### New Capabilities

- `root-cause-report`: 彙整封存紀錄中的失敗根因，供維護者決定調校優先順序。

## Impact

- 新增 `src/root-cause-report.ts` 與對應測試。
- `package.json` 新增一個 script，不新增相依套件。

## Governance

- Issue: Fixes #1
- Autonomy Level: L2

### Rollback Plan

功能獨立且唯讀。以 `git revert` 還原 Impl PR 的單一 squash commit 即可，沒有資料需要遷移。
