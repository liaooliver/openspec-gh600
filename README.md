# OpenSpec × GH-600

用 [OpenSpec](https://github.com/Fission-AI/OpenSpec) 管理規格，用 GitHub 當控制平面，讓 AI 代理的每一次變更都可稽核、可回滾，而且閘門沒過就合併不了。

OpenSpec 的理念是 *Enablers, not Gates*：它把意圖寫成檔案，但不阻止任何人跳過。這個 repo 保留它的規格層，再補上 GH-600 要求的權限隔離、前置驗收契約與 Fail-Closed 閘門。只使用 OpenSpec 原生的擴充點，沒有修改它的原始碼。

## 流程

```mermaid
flowchart LR
  I[Issue] --> P[Planner]
  P -->|Plan PR| PG{plan-gate}
  PG --> H1[人工核准]
  H1 -->|清空對話| E[Executor]
  E -->|Impl PR| IG{impl-gate + ci}
  IG --> V[Verifier 唯讀審查]
  V --> H2[人工核准]
  H2 --> M[(main)]
  M -->|Archive PR| AG{archive-gate}
  AG --> S[(openspec/specs)]
  S -.根因回饋.-> P
```

一個變更會經過三個 PR。`openspec-gate` 是唯一的必要檢查，它依實際檔案差異判斷 PR 類型：

| 類型 | 可以改什麼 | 閘門檢查 |
| --- | --- | --- |
| plan | 只有 `openspec/changes/<name>/` | 規劃產出物齊備、Issue、Autonomy Level、Rollback Plan、情境標註、每項任務有驗證指令 |
| impl | 程式碼，以及 `tasks.md` 的勾選狀態 | 規劃已在 main 上、契約未被改動、任務 100% 完成、lint、typecheck、test |
| archive | `openspec/specs/` 與封存 | 封存內容與已合併版本一致、有根因分類、主規格嚴格驗證 |
| governance | `.github/`、閘門腳本、schema、設定、文件 | schema 與規格驗證、lint、typecheck、test |
| revert | main 上某個 commit 的完整反向 | 同 governance |

## 開始使用

需要 Node.js 22.20 以上。

```bash
npm ci
npm run lint && npm run typecheck && npm test
npm run spec:validate
```

1. 用「變更需求」範本開 Issue。
2. 規劃：用 `planner` 代理，或在 Claude Code、Codex 執行 `/openspec-propose`。開 Plan PR，加上標籤 `openspec:plan`。
3. 審查並合併 Plan PR。這是成本最低的修正時機。
4. **開新對話**，用 `executor` 代理或 `/openspec-apply-change` 實作。開 Impl PR。
5. 用 `verifier` 代理審查，解決所有意見後合併。
6. 用 `/openspec-archive-change` 封存，填寫 `root-cause.md`，開 Archive PR。

需要回滾時，在已合併的 PR 上按 **Revert** 即可，閘門會自動辨識。

## 文件

- [架構與設計決策](docs/architecture.md)
- [Ruleset 設定與檢核表](docs/ruleset.md)
