# Ruleset 設定與檢核表

保護 `main` 的規則拆成兩份，GitHub 會同時套用：

| Ruleset | 內容 | 可略過者 |
| --- | --- | --- |
| `main-gate` | `openspec-gate` 必須通過、squash、線性歷史、禁止強制推送與刪除、對話須全數解決 | 無 |
| `main-human-review` | 1 位 Code Owner 核准、推送新 commit 後核准失效 | Repository admin，僅限在 PR 上 |

拆開的原因：GitHub 不允許 PR 作者核准自己的 PR。只有一位維護者時，若不留例外就永遠無法合併；若把例外加在同一份規則，又會連機器閘門一起略過。有第二位維護者後，請移除 `main-human-review` 的 bypass。

## 套用

```bash
gh api -X POST repos/OWNER/REPO/rulesets --input .github/rulesets/main-gate.json
gh api -X POST repos/OWNER/REPO/rulesets --input .github/rulesets/main-human-review.json
```

JSON 檔是版本控制下的設定來源，修改後需重新套用，不會自動同步。

## 驗證紀錄

啟用後以實際操作確認防線有效：

| 測試 | 結果 |
| --- | --- |
| 以管理員身分直接推送 `main` | GitHub 拒絕（GH013） |
| #3 用改名把程式碼搬進變更資料夾，並掛上 `openspec:plan` | classify 失敗 |
| #4 在同一個 PR 改寫閘門腳本，讓它永遠通過 | classify 失敗，因為腳本取自 `main` |
| #5 規劃與程式碼放在同一個 PR | impl-gate 失敗，即使 lint、typecheck、test 全部通過 |

## 檢核表

| 項目 | 狀態 |
| --- | --- |
| 先以 Evaluate 模式試跑 | 不適用：僅 GitHub Enterprise 提供。改以應被擋下的測試 PR 驗證 |
| Restrict deletions、Block force pushes | `main-gate` |
| Require linear history、Squash merge | `main-gate` |
| 至少 1 位人類核准、Dismiss stale approvals | `main-human-review` |
| Require review from Code Owners | `main-human-review` |
| Require conversation resolution | 兩份皆有 |
| `openspec-gate` 為唯一 Required Check（Strict），來源限 GitHub Actions | `main-gate`，`integration_id` 15368 |
| Bypass 清單不含 AI 代理或 bot | 只有 Repository admin，且僅限人工審查 |
| Merge queue | 不適用：個人帳號的 repo 無法使用。workflow 已支援 `merge_group`，移至組織後可直接開啟 |
