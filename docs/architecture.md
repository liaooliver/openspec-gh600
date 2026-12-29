# 架構與設計決策

## 演進階段

每個階段是一個 commit，可用 `git log --reverse` 依序閱讀。

| 階段 | 內容 | 補上的能力 |
| --- | --- | --- |
| 0 | OpenSpec 1.2.0 原始骨架 | 外部記憶、差異規格 |
| 1 | 升級至 2.4.2，版本由 lockfile 鎖定 | 可重現的工具鏈 |
| 2 | `gh600-governed` schema | 前置驗收契約 `eval-plan.md` |
| 3 | `openspec/config.yaml` | 自主層級、重試熔斷、根因分類 |
| 4 | 三個 Custom Agents | 規劃、執行、驗證權限分離 |
| 5 | `openspec-gate` workflow | 單一 Fail-Closed 裁決 |
| 6 | CODEOWNERS 與 Rulesets | 主幹硬防線 |

## GH-600 六大領域對照

| 領域 | 實作位置 |
| --- | --- |
| 規劃與執行分離 | Plan PR 與 Impl PR 分流；`checkImpl` 要求契約已在 main 上 |
| 工具權限與隔離 | `.github/agents/*.agent.md` 的 `tools`；路徑限制由 `classify` 強制 |
| 記憶與防漂移 | 交接時開新對話，只從檔案重建上下文 |
| 前置標準與評估 | `eval-plan.md`；情境標註 `[CI-Deterministic]` 或 `[LLM-Judge]` |
| 多代理協作稽核 | Issue、PR、封存紀錄；既有封存不可修改 |
| 失敗分析與調校 | `root-cause.md`；revert 類型 |

## 與原始設計稿的差異

原始設計把閘門邏輯寫成 workflow 內嵌的 bash。這裡改為 `scripts/gate/` 的 TypeScript，因此可以在本機測試。實測設計稿後修正了以下問題，每一項都有對應測試：

| 設計稿的行為 | 問題 | 現在的做法 |
| --- | --- | --- |
| `git diff --name-only` | 改名只顯示新路徑，可把程式碼搬進變更資料夾並偽裝成 Plan PR | 加上 `--no-renames` |
| 直接比對 base 與 head | main 前進後，別人的變更會算進這個 PR | 比對 merge base |
| 只檢查 `eval-plan.md` 存在 | 規劃與程式碼可放在同一個 PR，跳過規劃審查 | 契約必須已在 main 上，且實作期間不可改動 |
| 任務必須 100% 完成 | `git revert` 會取消勾選，回滾被自己的閘門擋下 | 完整反向的 PR 歸類為 revert |
| 執行 PR 內的檢查邏輯 | PR 可以改寫自己的裁判 | 閘門腳本與 CLI 取自 base 分支 |
| `config.yaml` 的 rules | 只是提示詞，CLI 不會強制 | `checkPlan` 逐項檢查 |
| 治理檔歸入 archive | 與封存混用同一條規則 | 獨立為 governance，且不可與程式碼混合 |

## 代理身分

代理以 GitHub App `openspec-gh600-agent` 推送分支與開 PR，不使用維護者的帳號。PR 作者因此不是維護者本人，維護者可以正常核准。

| 權限 | 等級 | 理由 |
| --- | --- | --- |
| Contents、Issues、Pull requests | 讀寫 | 推送分支、開 PR、更新 Issue |
| Actions、Checks、Metadata | 唯讀 | 查看閘門結果 |
| Workflows、Administration | 無 | 不能修改 CI 閘門的 workflow，也不能修改 Ruleset |

App 只安裝在這個 repo，每次使用的權杖 1 小時後失效，且不在任何 bypass 清單中。私鑰存放在 repo 之外。

## 已知限制

- **workflow 檔本身**：`pull_request` 事件會使用 PR 版本的 workflow，因此改動 `.github/workflows/` 的 PR 仍可能影響自己的結果。代理的 GitHub App 沒有 Workflows 權限，無法推送這類變更；由人類提出的變更則靠審查與 CODEOWNERS 把關。
- **本機憑證**：代理與維護者共用同一台電腦時，仍可能取得維護者已登入的憑證。代理工作期間請登出維護者的 `gh`。
- **代理的路徑限制**：Custom Agent 的 `tools` 只能限制工具種類，無法限制路徑。越界寫入會在 PR 階段被擋下，不會在當下被阻止。
- **Verifier 的結論**：LLM 判斷不是必要檢查。它的意見會成為 PR 對話，必須解決才能合併。
