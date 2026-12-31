# Bindings parity — TypeScript against the Ruby core

Reference: [expressir#1010](https://github.com/expressir/expressir/issues/1010)
("Bindings parity: audit and align Python/TypeScript exported surface with
the Ruby core").

Audited at the pins this package ships:

| Tier | Version | Engine |
|---|---|---|
| Ruby (core) | expressir 2.5.39 | ext `expressir_core` over expressir-rs v2.5.24 (`ext/expressir_core/src/lib.rs`) |
| Engine (Rust) | expressir-rs v2.5.32 (`f4ccc032`) | `src/ffi/c_express.rs`, `src/ffi/py_express.rs`, `src/wasm.rs` |
| TypeScript (this package) | @expressir/expressir 2.5.7 | vendored wasm built from the same v2.5.32 commit (`vendor/expressir-wasm/BUILT_FROM`) |
| Python (`expressir-py`) | expressir 2.5.23 | `expressir._native` (PyO3 subset) + `_ffi` ctypes over the same `expr_*` C ABI |

The engine and TypeScript rows are re-audited at expressir-rs v2.5.32
(`f4ccc032`). The Ruby and Python rows are as recorded by the earlier
parity audit; the engine v2.5.32 exports reach those tiers through their
own binding PRs (the engine already exports the v2.5.32 surface on the
C ABI and PyO3).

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
| C ABI (`expr_*`) | 36 engine functions (+ `expr_version`, `expr_last_error`, and the 4 handle-based `expr_session_*` functions) |
| PyO3 (`expressir._native`) | 36 pyfunctions (+ `version`, and the `Session` class) |
| wasm | 37 exports — the 36 C ABI operations with `population_json` named `population_wire_json` and `wire_schema` split out of `parse_schema` |
| **TypeScript before this PR** | 24 of 37 wasm exports |
| **TypeScript after this PR** | **37 of 37 wasm exports** (every export of the v2.5.32 wasm build is wrapped and typed) |
| Python (`expressir-py`) | 21 of the 36 C ABI functions at its audited pin; the v2.5.32 C ABI + PyO3 exports ride its own bindings PR |

## Audit table

| Feature | Ruby / C / wasm export | Python exposed | TypeScript exposed | Gap |
|---|---|---|---|---|
| Schema parse — model wire | Ruby `Core.parse_to_model_hash` · C `expr_parse_schema` · wasm `wire_schema` | `parse_schema` | `wireSchema` | None. Note the cross-tier naming: Python `parse_schema` (C ABI name) returns the model wire, while wasm/TS `parse_schema`/`parseSchema` returns the compact inventory |
| Schema parse — compact inventory | wasm `parse_schema` only | — | `parseSchema` | Python lacks the compact view; C ABI has no equivalent export (wasm-only view) → optional Rust export `expr_schema_inventory` |
| Remark attach | Ruby `Core.parse_to_model_attached*` (parse pipeline) · C `expr_attach_remarks` · wasm `attach_remarks` | `attach_remarks` | `attachRemarks` | None |
| Remark scan (`RemarkUnit` rows) | Ruby `Core.scan_remarks(source, annotations)` · C `expr_scan_remarks` · wasm `scan_remarks` | — | `scanRemarks` (new) | None in the engine (v2.5.32 exports all three faces); the Python wrapper rides the expressir-py bindings PR. Rows are the Ruby `RemarkScanner::Remark` serialization: `position`, `end_position`, `line`, `text`, `tag`, `format` |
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
| P28 uos / document parser | Ruby `P28::Uos.parse`, `P28::Document.parse` (pure Ruby) · C `expr_uos_parse`, `expr_document_parse` · wasm `uos_parse`, `document_parse` | — | `uosParse`, `documentParse` (new) | None in the engine (v2.5.32 exports all three faces); the Python wrapper rides the expressir-py bindings PR. `uosParse` takes a single schema node and returns the gate population encoding; `documentParse` returns the `express` elements + per-uos gate populations keyed by express id |
| SHTOLO longform (flatten) | Ruby `Core.flatten_schema` · C `expr_flatten_schema` · wasm `flatten_schema` | `flatten_schema` | `flattenSchema` | None |
| Concat / interface closure | Ruby `Core.concat_schema` · C `expr_concat_schema` · wasm `concat_schema` | `concat_schema` (new) | `concatSchema` (new) | The wasm writer now falls back to the wire-carried `source` when the host filesystem is unavailable (engine `src/expand.rs`), so parsed wires concat on wasm32; a hand-built wire with `file` entries and no `source` still rejects. In-memory concat for such wires remains a Rust follow-up |
| LSP document symbols | Ruby `Core.lsp_symbols` · C `expr_lsp_symbols` · wasm `lsp_symbols` | — | `lspSymbols` (new) | None in the engine (v2.5.32; the C ABI + PyO3 exports landed after the parity PR); the Python wrapper rides the expressir-py bindings PR |
| LSP navigation inventory | Ruby `Core.lsp_inventory` · C `expr_lsp_inventory` · wasm `lsp_inventory` | `lsp_inventory` (new) | `lspInventory` (new) | None |
| LSP rename edits | Ruby `Core.lsp_rename_edits` · C `expr_lsp_rename_edits` · wasm `lsp_rename_edits` | — | `lspRenameEdits` (new) | None in the engine (v2.5.32; the C ABI + PyO3 exports landed after the parity PR); the Python wrapper rides the expressir-py bindings PR |
| Incremental session | Ruby `Core::IncrementalSession` (`new`, `wire`, `apply_edit`) · C `expr_session_new`, `expr_session_apply_edit`, `expr_session_wire`, `expr_session_free` · PyO3 `Session` | — | — | The wasm surface deliberately omits the stateful session (stateless only), so the TS bindings have no wrapper; the Python `Session` wrapper rides the expressir-py bindings PR |
| Compiled sets + batch compile | Ruby `Core.write_set`, `Core::Set` (`open`, `digest`, `count`, `next`, `wire_paths`, `hydrate_one`, `matches_sources`), `Core::BatchStream` (`start`, `next`, `write_set`) | — | — | Rust `compiled_set` + `batch` exist; need C ABI exports (handle-based; larger design) |
| Interop JSON Schema | Ruby `Interop::JsonSchema` (pure Ruby) · C `expr_json_schema` · wasm `json_schema` | — | `jsonSchema` (new) | None in the engine (v2.5.32 exports all three faces); Python wrapper rides its own PR. Input is a single schema node; output is a JSON Schema 2020-12 document |
| Interop OWL / RDF Turtle | Ruby `Interop::Owl` (pure Ruby) · C `expr_owl` · wasm `owl` | — | `owl` (new) | None in the engine (v2.5.32); Python wrapper rides its own PR. `baseIri` null or empty selects `https://expressir.org/owl/{schema.id}#` |
| Interface GraphViz DOT | Ruby `Express::InterfaceDot` (pure Ruby) · C `expr_interface_dot` · wasm `interface_dot` | — | `interfaceDot` (new) | None in the engine (v2.5.32); Python wrapper rides its own PR. Input is a repository wire (resolve first so interface targets carry names), the root schema index, and options (`iface`, `uf_color`, `rf_color`, `depth`, `prune`, `version`) |
| EXPRESS-G / DIM export | Ruby `Express::ExpressgExporter` (pure Ruby) | — | — | Ruby-only: no Rust implementation exists → needs a Rust port + exports |
| Evaluator expression | Ruby `Eval::Expression` (pure Ruby) · C `expr_eval_expression` · wasm `eval_expression` | — | `evalExpression` (new) | None in the engine (v2.5.32); Python wrapper rides its own PR. Expression wire node + gate variable map in, gate-encoded value out |
| Evaluator function call | Ruby `Eval::Interpreter#call` (pure Ruby) · C `expr_eval_call` · wasm `eval_call` | — | `evalCall` (new) | None in the engine (v2.5.32); Python wrapper rides its own PR. Single schema node + name + gate-encoded arguments; falls through to the builtin table; a bare RETURN encodes as `{ nil: true }` |
| Evaluator WHERE rules | Ruby `Eval::Rules` (pure Ruby) · C `expr_eval_rules_check` · wasm `eval_rules_check` | — | `evalRulesCheck` (new) | None in the engine (v2.5.32); Python wrapper rides its own PR. Single schema node + gate population in, `{ results }` out |
| Evaluator population check | Ruby `Eval::Population` (pure Ruby) · C `expr_eval_population_check` · wasm `eval_population_check` | — | `evalPopulationCheck` (new) | None in the engine (v2.5.32); Python wrapper rides its own PR. WHERE + UNIQUE + global rules; single schema node + gate population in, `{ findings }` out |
| Evaluator builtin call | Ruby `Eval::Interpreter#call_builtin` (pure Ruby) · C `expr_eval_builtin` · wasm `eval_builtin` | — | `evalBuiltin` (new) | None in the engine (v2.5.32); Python wrapper rides its own PR. Name + gate-encoded arguments in, gate-encoded value out |
| Schema compare | Ruby `Express::SchemaCompare` (pure Ruby) · C `expr_schema_compare` · wasm `schema_compare` | — | `schemaCompare` (new) | None in the engine (v2.5.32); Python wrapper rides its own PR. Two schema nodes in, `{ deltas }` envelope out |
| Schema patch | Ruby `Express::SchemaPatch` (pure Ruby) · C `expr_schema_patch` · wasm `schema_patch` | — | `schemaPatch` (new) | None in the engine (v2.5.32); Python wrapper rides its own PR. Base schema node + compare envelope in, revised schema node out |
| SMRL XML index / listing | Ruby `Express::SmrlXml`, `Express::Listing` (pure Ruby) | — | — | Ruby-only: no Rust implementation exists |

## TypeScript surface

`src/runtime.ts` wraps all 37 wasm exports (previously 24). The 13
added for engine v2.5.32 (expressir-rs#294), all typed and tested:

- `scanRemarks(source, annotations = false)` — `RemarkUnit[]` rows
  (`position`, `end_position`, `line`, `text`, `tag`, `format`); with
  `annotations` the EXPRESSdoc `tail_annotation` / `embedded_annotation`
  forms are included.
- `uosParse(xml, schema)` — the gate population
  (`{ instances: [{ id, records: [{ keyword, params }] }] }`) parsed
  from a clause 9 uos document against a single schema node.
- `documentParse(xml)` — the iso_10303_28 envelope:
  `{ express: [{ id, schema_name, source }], units: { [expressId]:
  population } }`.
- `jsonSchema(schema)` — the JSON Schema 2020-12 document (`$schema`,
  `$id`, `title`, `$defs`, `anyOf`).
- `owl(schema, baseIri = null)` — OWL 2 Turtle text; null or empty
  `baseIri` selects `https://expressir.org/owl/{schema.id}#`.
- `interfaceDot(repository, rootSchema, options = null)` — GraphViz DOT
  text over a repository wire; `options` may set `iface`
  (`"both"` | `"use"` | `"ref"`), `uf_color`, `rf_color`, `depth`,
  `prune`, `version`. Rejects a negative or non-integer `rootSchema`.
- `evalExpression(expression, variables = {})` — the gate-encoded
  result (`EvalValue`) of one expression wire node over a gate-encoded
  variable map.
- `evalCall(schema, name, args = [])` — gate-encoded result of calling
  a schema function (falling through to the builtin table).
- `evalRulesCheck(schema, population)` — `{ results: RuleResult[] }`
  (WHERE rule outcomes: `pass`, `fail`, `unknown`, `error`).
- `evalPopulationCheck(schema, population)` — `{ findings:
  PopulationFinding[] }` (WHERE, UNIQUE and global rule violations).
- `evalBuiltin(name, args = [])` — gate-encoded result of one builtin
  call.
- `schemaCompare(base, revised)` — `{ deltas: SchemaDelta[] }` (the
  `added` / `removed` / `changed` sequence the patch consumes).
- `schemaPatch(base, deltas)` — the revised schema node.

The earlier parity PR wrapped the remaining 14 exports of the
v2.5.29 wasm build: `resolve`, `concatSchema`, `roundTripPopulation`,
`populationWireJson`, `diffPopulation`, `typePopulation`,
`validatePopulationSemantic`, `scanAscii`, `coverage`, `uosXml`,
`xsdXml`, `lspSymbols`, `lspInventory`, `lspRenameEdits`.

Input-shape notes recorded in the JSDoc:

- `xsdXml`, `jsonSchema`, `owl`, `evalCall`, `evalRulesCheck`,
  `evalPopulationCheck`, `schemaCompare`, `schemaPatch` and `uosParse`
  take a **single schema node** (`wireSchema(...).schemas[0]`), matching
  the Ruby `schema.to_hash` contract — not the full ExpFile wire.
- `coverage` takes an **attached** wire (`attachRemarks` first) and an
  optional `skipTypes` array (`"ATTRIBUTE"`, `"TYPE:STRING"`,
  `"FUNCTION:INNER"`, …).
- `uosXml` takes the population wire from `populationWireJson`;
  `evalRulesCheck` and `evalPopulationCheck` take the gate population
  encoding (`GatePopulation`, the shape `uosParse` returns).
- `interfaceDot` takes a repository wire (`{ schemas: [...] }` or a full
  ExpFile wire); `resolve` it first so interface targets carry names.
- `evalExpression` takes a wire expression node and a gate-encoded
  variable map; `evalCall` / `evalBuiltin` take gate-encoded argument
  arrays; `evalBuiltin("ABS", [-5])` returns `5` and
  `evalBuiltin("ODD", [7])` returns `{ logical: "TRUE" }`.
- `concatSchema` reads the schema files named by the wire from the host
  filesystem; when the host rejects the read (wasm32 has no filesystem)
  the engine embeds the schema's wire-carried `source` instead. A wire
  with only `file` entries and no `source` still rejects with the
  engine error.

## Rust build follow-up (expressir-rs)

The follow-up items recorded by the earlier parity PR have landed in the
engine: the wasm concat writer falls back to the wire-carried `source`
(`src/expand.rs`), the C ABI exposes `expr_lsp_symbols` and
`expr_lsp_rename_edits`, and the PyO3 module covers the full surface.
Engine v2.5.32 (expressir-rs#294) also landed the 13 exports this PR
wraps on the C ABI, PyO3 and wasm. `docs/rust-followup.patch` is the
historical diff against v2.5.29 and is superseded.

Remaining engine gaps (from the audit table):

- Compact schema inventory on the C ABI (`expr_schema_inventory`) — the
  wasm-only `parse_schema` view.
- In-memory concat for hand-built wires without `source`.
- Stateful incremental session on wasm (deliberately omitted: stateless
  only; the C ABI `expr_session_*` handles and PyO3 `Session` exist).
- Compiled sets + batch compile C ABI exports (handle-based design).
- Formatter `keep_untagged_remarks` flag on the C ABI / wasm (Ruby-ext
  only).
- EXPRESS-G/DIM exporter and SMRL XML index/listing: Ruby-only, no Rust
  implementation.
- Python wrapper exposure of the v2.5.32 engine exports rides the
  expressir-py bindings PR.

## Reproducing the tests

```sh
npm install
npm test   # tsc build + node --test against the vendored v2.5.32 wasm
```

The suite runs 33 tests against the committed `vendor/expressir-wasm/`
build; no wasm rebuild is needed.
