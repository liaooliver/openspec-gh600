# Design

## Context

封存位於 `openspec/changes/archive/<日期>-<名稱>/`，`root-cause.md` 的格式由 schema 範本定義，archive-gate 已確保新封存都有有效分類。動機見 proposal.md。

## Goals / Non-Goals

**Goals:**

- 解析與輸出分離，解析邏輯可用純文字測試。

**Non-Goals:**

- 不提供 JSON 輸出或圖表，等實際需要時再加。

## Decisions

- **不與 `scripts/gate/` 共用解析程式碼。** 閘門屬於治理層，只能由獨立的 PR 修改；若被 `src/` 引用，一般功能就會牽動閘門。代價是分類清單會重複一次。
- **分類無效時失敗，而不是略過。** 略過會讓統計看起來正常，實際上少算。

## Risks / Trade-offs

- 分類清單與閘門不同步 → 新增分類時，報表會以失敗狀態指出無法辨識的封存，不會默默漏算。
