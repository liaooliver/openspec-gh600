# Spec Delta

## Purpose

讓維護者一眼看出 AI 代理最常發生哪一類失敗，並據此決定要優先調校哪些規則。資料來源是每次封存留下的根因紀錄。

## ADDED Requirements

### Requirement: 彙整根因分類

系統 SHALL 讀取所有封存變更的 `root-cause.md`，並依 Reasoning、Tool Misuse、Context-Env、None 四類輸出次數。

#### Scenario: [CI-Deterministic] 多筆封存

- **GIVEN** 兩筆封存分類為 Reasoning，一筆為 None
- **WHEN** 維護者執行報表
- **THEN** 輸出顯示 Reasoning 為 2、None 為 1，其餘為 0

#### Scenario: [CI-Deterministic] 沒有任何封存

- **WHEN** 封存資料夾不存在或沒有任何變更
- **THEN** 輸出說明目前沒有封存紀錄，且以成功狀態結束

### Requirement: 列出調校建議

系統 SHALL 列出每筆失敗的變更名稱、分類與調校建議，分類為 None 的紀錄 MUST NOT 列入。

#### Scenario: [CI-Deterministic] 只列出失敗

- **GIVEN** 一筆 Tool Misuse 附有調校建議，另一筆為 None
- **WHEN** 維護者執行報表
- **THEN** 只列出 Tool Misuse 那一筆及其建議

#### Scenario: [LLM-Judge] 輸出容易理解

- **WHEN** 不熟悉本專案的維護者閱讀輸出
- **THEN** 能直接看出哪一類失敗最多，以及下一步該調整什麼

### Requirement: 紀錄不完整時不得隱瞞

系統 MUST 在封存缺少 `root-cause.md` 或分類無效時，指出是哪一個封存，並以失敗狀態結束。

#### Scenario: [CI-Deterministic] 缺少根因紀錄

- **GIVEN** 一筆封存沒有 `root-cause.md`
- **WHEN** 維護者執行報表
- **THEN** 輸出指出該封存名稱，且結束狀態不為 0

#### Scenario: [CI-Deterministic] 分類無效

- **GIVEN** 一筆封存的分類不屬於四個有效值
- **WHEN** 維護者執行報表
- **THEN** 輸出指出該封存名稱，且結束狀態不為 0
