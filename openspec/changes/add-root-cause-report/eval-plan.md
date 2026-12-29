# Evaluation Plan

## Deterministic Checks

| 情境 | 指令 | 通過條件 |
| --- | --- | --- |
| 多筆封存 | `npm test` | 四類次數正確 |
| 沒有任何封存 | `npm test` | 有說明文字，結束狀態為 0 |
| 只列出失敗 | `npm test` | None 不出現在建議清單 |
| 缺少根因紀錄 | `npm test` | 指出封存名稱，結束狀態不為 0 |
| 分類無效 | `npm test` | 指出封存名稱，結束狀態不為 0 |
| 實際執行 | `npm run tuning:report` | 在本 repo 可正常執行 |

## LLM-Judge Criteria

1. 輸出是否把次數最多的失敗類別排在最前面？
2. 每筆失敗是否都同時呈現變更名稱、分類與建議？
3. 錯誤訊息是否指出要修正哪個檔案？

## Boundaries

- 允許修改：`src/`、`test/root-cause-report.test.ts`、`package.json` 的 scripts、本變更的 `tasks.md` 勾選狀態
- 禁區：`scripts/gate/`、`.github/`、`openspec/config.yaml`、`openspec/schemas/`、`openspec/specs/`

## Retry, Escalation & Rollback

- 重試上限：同一錯誤 3 次
- 升級條件：需要修改禁區，或需要新增相依套件時，停止並請求人工介入
- 回滾方式：`git revert` Impl PR 的 squash commit
