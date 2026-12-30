# Bindings parity — TypeScript against the Ruby core

Reference: [expressir#1010](https://github.com/expressir/expressir/issues/1010)
("Bindings parity: audit and align Python/TypeScript exported surface with
the Ruby core").

Audited at the pins this package ships:

| Tier | Version | Engine |
|---|---|---|
| Ruby (core) | expressir 2.5.39 | ext `expressir_core` over expressir-rs v2.5.24 (`ext/expressir_core/src/lib.rs`) |
| Engine (Rust) | expressir-rs v2.5.29 (`8afefc15`) | `src/ffi/c_express.rs`, `src/ffi/py_express.rs`, `src/wasm.rs` |
| TypeScript (this package) | @expressir/expressir 2.5.7 | vendored wasm built from the same v2.5.29 commit (`vendor/expressir-wasm/BUILT_FROM`) |
| Python (`expressir-py`) | expressir 2.5.23 | `expressir._native` (PyO3 subset) + `_ffi` ctypes over the same `expr_*` C ABI |

Legend for the export column: **Ruby** = `Expressir::Core` magnus
methods on the ext; **C** = `expr_*` C ABI (expressir-rs
`src/ffi/c_express.rs`); **wasm** = export in the vendored wasm build.
Features implemented in pure Ruby (model layer, not `Expressir::Core`)
are marked *pure Ruby*. `(new)` marks the functions added by the
bindings-parity PRs (expressir-py and this one).

## Surface at a glance

| Tier | Exposed |
|---|---|
| Ruby `Expressir::Core` | 22 singleton methods + `Set`, `BatchStream`, `IncrementalSession`, `RemarkUnit`, `CheckNote` (plus the pure-Ruby model features) |
| C ABI (`expr_*`) | 21 engine functions |
| wasm | 24 exports (the 21 C ABI functions, with `wire_schema` split out of `parse_schema`, plus `lsp_symbols` and `lsp_rename_edits`) |
| **TypeScript before this PR** | 10 of 24 wasm exports |
| **TypeScript after this PR** | **24 of 24 wasm exports** (every export of the v2.5.29 wasm build is wrapped and typed) |
| Python before its parity PR | 9 of 21 C ABI functions |
| Python after its parity PR | 21 of 21 C ABI functions (see the expressir-py PR) |

## Audit table

| Feature | Ruby / C / wasm export | Python exposed | TypeScript exposed | Gap |
|---|---|---|---|---|
| Schema parse — model wire | Ruby `Core.parse_to_model_hash` · C `expr_parse_schema` · wasm `wire_schema` | `parse_schema` | `wireSchema` | None. Note the cross-tier naming: Python `parse_schema` (C ABI name) returns the model wire, while wasm/TS `parse_schema`/`parseSchema` returns the compact inventory |
| Schema parse — compact inventory | wasm `parse_schema` only | — | `parseSchema` | Python lacks the compact view; C ABI has no equivalent export (wasm-only view) → optional Rust export `expr_schema_inventory` |
| Remark attach | Ruby `Core.parse_to_model_attached*` (parse pipeline) · C `expr_attach_remarks` · wasm `attach_remarks` | `attach_remarks` | `attachRemarks` | None |
| Remark scan (`RemarkUnit` rows) | Ruby `Core.scan_remarks(source, annotations)` | — | — | Needs Rust export: `expr_scan_remarks` + PyO3 + wasm `scan_remarks` (`remark::scan_with` exists in the crate) |
| Format | Ruby `Core.format_model_hash(wire, no_remarks, keep_untagged_remarks)` · C `expr_format(wire, no_remarks)` · wasm `format` | `format` | `format` | `keep_untagged_remarks` flag is Ruby-ext only (absent from the C ABI/wasm) |
| Checker (findings: id/severity/schema/message) | Ruby `Core.check_model_hash` (`CheckNote`) · C `expr_check` · wasm `check` | `check` | `check` | None — the finding JSON carries the same id/severity/schema/message fields |
| Resolve references | Ruby `Core.resolve_model_hash` · C `expr_resolve` · wasm `resolve` | `resolve` (new) | `resolve` (new) | None |
| Typed model objects | Ruby `Core.parse_to_model`, `parse_to_model_attached`, `Set#hydrate_one` | — | — | By design: bindings consume the wire JSON (no node objects) |
| Population structural parse | Ruby `P21::Parser` (pure Ruby) · C `expr_parse_population` · wasm `parse_population` | `parse_population` | `parsePopulation` | None |
| Population validate (entity inventory) | Ruby `P21::Validator` (pure Ruby) · C `expr_validate_population` · wasm `validate_population` | `validate_population` | `validatePopulation` | None |
| Population recovery envelope | Ruby `Core.parse_population_recovering` · C `expr_parse_population_recovering` · wasm `parse_population_recovering` | `parse_population_recovering` | `parsePopulationRecovering` | None |
| Population round trip | Ruby `P21::Writer` (pure Ruby) · C `expr_round_trip_population` · wasm `round_trip_population` | `round_trip_population` (new) | `roundTripPopulation` (new) | None |
| Population tagged-value wire | Ruby `P21::Json` (pure Ruby) · C `expr_population_json` · wasm `population_wire_json` | `population_wire_json` (new) | `populationWireJson` (new) | None |
| Population diff | Ruby `P21::Diff` (pure Ruby) · C `expr_diff_population` · wasm `diff_population` | `diff_population` (new) | `diffPopulation` (new) | None |
| Population typing (ISO 10303-11 9.2.5) | Ruby `P21::Typing` (pure Ruby) · C `expr_type_population` · wasm `type_population` | `type_population` (new) | `typePopulation` (new) | None |
| Population semantic validation (clause 12) | Ruby `P21::Validator` (pure Ruby) · C `expr_validate_population_semantic` · wasm `validate_population_semantic` | `validate_population_semantic` (new) | `validatePopulationSemantic` (new) | None |
| Xref report | Ruby `Core.xref` · C `expr_xref` · wasm `xref` | `xref` | `xref` | None |
| ASCII scan | Ruby `Core.scan_ascii` · C `expr_scan_ascii` · wasm `scan_ascii` | `scan_ascii` (new) | `scanAscii` (new) | None |
| Documentation coverage | Ruby `Core.coverage_model_hash` · C `expr_coverage` · wasm `coverage` | `coverage` (new) | `coverage` (new) | None |
| XSD writer | Ruby `Core.xsd_xml` · C `expr_xsd_xml` · wasm `xsd_xml` | `xsd_xml` (new) | `xsdXml` (new) | None (input is a single schema wire, e.g. `wireSchema(...).schemas[0]`) |
| P28 uos writer | Ruby `Core.uos_xml` · C `expr_uos_xml` · wasm `uos_xml` | `uos_xml` (new) | `uosXml` (new) | None (input is a population wire + a single schema wire) |
| P28 uos / document parser | Ruby `P28::Uos.parse`, `P28::Document.parse` (pure Ruby) | — | — | Rust `p28::uos_parse_json` / `p28::document_parse_json` exist but are not exported → `expr_uos_parse`, `expr_document_parse` + PyO3 + wasm |
| SHTOLO longform (flatten) | Ruby `Core.flatten_schema` · C `expr_flatten_schema` · wasm `flatten_schema` | `flatten_schema` | `flattenSchema` | None |
| Concat / interface closure | Ruby `Core.concat_schema` · C `expr_concat_schema` · wasm `concat_schema` | `concat_schema` (new) | `concatSchema` (new) | Native tiers read the schema files from the host filesystem. The wasm export is non-functional for file-backed closures (wasm32 `std::fs` is unsupported) → Rust follow-up: inline `source` fallback (`docs/rust-followup.patch`); TS surfaces the engine error until then |
| LSP document symbols | Ruby `Core.lsp_symbols` · wasm `lsp_symbols` | — | `lspSymbols` (new) | C ABI and PyO3 do not export it (`lsp::symbols_json` exists) → `expr_lsp_symbols` (`docs/rust-followup.patch`) |
| LSP navigation inventory | Ruby `Core.lsp_inventory` · C `expr_lsp_inventory` · wasm `lsp_inventory` | `lsp_inventory` (new) | `lspInventory` (new) | None |
| LSP rename edits | Ruby `Core.lsp_rename_edits` · wasm `lsp_rename_edits` | — | `lspRenameEdits` (new) | C ABI and PyO3 do not export it (`lsp::rename_edits_json` exists) → `expr_lsp_rename_edits` (`docs/rust-followup.patch`) |
| Incremental session | Ruby `Core::IncrementalSession` (`new`, `wire`, `apply_edit`) | — | — | Rust `IncrementalSession` exists; needs a stateful C ABI handle design (new exports) |
| Compiled sets + batch compile | Ruby `Core.write_set`, `Core::Set` (`open`, `digest`, `count`, `next`, `wire_paths`, `hydrate_one`, `matches_sources`), `Core::BatchStream` (`start`, `next`, `write_set`) | — | — | Rust `compiled_set` + `batch` exist; need C ABI exports (handle-based; larger design) |
| Interop JSON Schema | Ruby `Interop::JsonSchema` (pure Ruby) | — | — | Rust `interop::json_schema_json` exists but is not exported → `expr_json_schema` + PyO3 + wasm `json_schema` |
| Interop OWL / RDF Turtle | Ruby `Interop::Owl` (pure Ruby) | — | — | Rust `interop::owl_json` exists but is not exported → `expr_owl` + PyO3 + wasm `owl` |
| Interface GraphViz DOT | Ruby `Express::InterfaceDot` (pure Ruby) | — | — | Rust `interop::interface_dot` exists but is not exported → `expr_interface_dot` (JSON options) + PyO3 + wasm `interface_dot` |
| EXPRESS-G / DIM export | Ruby `Express::ExpressgExporter` (pure Ruby) | — | — | Ruby-only: no Rust implementation exists → needs a Rust port + exports |
| Evaluator (expressions, calls, WHERE rules, population check) | Ruby `Eval::{Expression,Interpreter,Rules,Population}` (pure Ruby) | — | — | Rust `eval::evaluate_json`, `eval_interpreter::call_json`, `eval_rules::{check_json,population_check_json}`, `eval_builtins::call_builtin_json` exist but are not exported → `expr_eval_expression`, `expr_eval_call`, `expr_eval_rules_check`, … + PyO3 + wasm |
| Schema compare / patch | Ruby `Express::SchemaCompare` (pure Ruby) | — | — | Rust `schema_compare::{compare_json,patch_json}` exist but are not exported → `expr_schema_compare`, `expr_schema_patch` + PyO3 + wasm |
| SMRL XML index / listing | Ruby `Express::SmrlXml`, `Express::Listing` (pure Ruby) | — | — | Ruby-only: no Rust implementation exists |

## What this PR exposes (TypeScript)

`src/runtime.ts` now wraps all 24 wasm exports (previously 10). The 14
added functions, all typed and tested:

- `resolve(wire)` — resolved model wire (`base_path` filled).
- `concatSchema(repositoryWire, rootId)` — `{ ids, artifact }`.
  **Limitation**: the artifact writer embeds the schema files named by
  the wire; wasm32 has no host filesystem, so a file-backed closure
  rejects with the platform's unsupported error. The wrapper asserts
  the engine error and documents it; the inline-source fallback lands
  with the Rust follow-up (`docs/rust-followup.patch`).
- `roundTripPopulation(source)` — canonical exchange-structure text.
- `populationWireJson(source)` — the tagged-value JSON wire.
- `diffPopulation(base, revised)` — `{ added, removed, changed }`.
- `typePopulation(schemaWire, schemaIndex, source)` — typing report
  (ISO 10303-11 9.2.5); rejects out-of-range/negative `schemaIndex`.
- `validatePopulationSemantic(schemaWire, schemaIndex, source)` —
  clause 12 validation notes.
- `scanAscii(source, checkRemarks)` — non-ASCII violation rows.
- `coverage(wire, skipTypes)` — documentation-coverage report over an
  attached wire; `skipTypes` defaults to `[]`.
- `uosXml(populationWire, schemaWire, options)` — clause 9 uos XML.
- `xsdXml(schema)` — XML Schema document for a single schema wire.
- `lspSymbols(source)` — document-symbol rows.
- `lspInventory(source)` — declarations + resolved references.
- `lspRenameEdits(source, path)` — rename edit rows.

Input-shape notes recorded in the JSDoc:

- `xsdXml` and `uosXml` take a **single schema wire**
  (`wireSchema(...).schemas[0]`), matching the Ruby `schema.to_hash`
  contract.
- `coverage` takes an **attached** wire (`attachRemarks` first) and an
  optional `skipTypes` array (`"ATTRIBUTE"`, `"TYPE:STRING"`,
  `"FUNCTION:INNER"`, …).
- `uosXml` takes the population wire from `populationWireJson`.

## Rust build follow-up (expressir-rs)

None of these are built in this PR (no Rust/wasm builds run here).
`docs/rust-followup.patch` is a ready-to-apply diff against
expressir-rs v2.5.29 (`8afefc15`) containing:

- `src/expand.rs`: inline-source fallback in the concat writer (when
  the host filesystem returns `Unsupported`, embed the schema wire's
  `source` text instead of failing) — makes the wasm `concat_schema`
  export work for parsed wires in Node/browsers.
- `src/ffi/c_express.rs`: `expr_lsp_symbols` and `expr_lsp_rename_edits`
  (unblocks Python LSP parity; also gives native hosts the two LSP
  entry points wasm already has).
- `src/ffi/py_express.rs`: wrap the remaining 8 C ABI functions plus
  the two LSP functions in the PyO3 module.

Proposed (not in the patch; larger or design-dependent): in-memory
concat for hand-built wires without `source`, `expr_scan_remarks`,
interop exports (`json_schema`, `owl`, `interface_dot`), evaluator
exports, schema compare/patch, P28 parsers, incremental session and
compiled-set handles. See the audit table.

## Reproducing the tests

```sh
npm install
npm test   # tsc build + node --test against the vendored v2.5.29 wasm
```

The suite runs 20 tests against the committed `vendor/expressir-wasm/`
build; no wasm rebuild is needed.
