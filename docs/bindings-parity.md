# Bindings parity — TypeScript against the Ruby core

Reference: [expressir#1010](https://github.com/expressir/expressir/issues/1010)
("Bindings parity: audit and align Python/TypeScript exported surface with
the Ruby core").

Audited at the pins this package ships:

| Tier | Version | Engine |
|---|---|---|
| Ruby (core) | expressir 2.5.39 | ext `expressir_core` over expressir-rs v2.5.24 (`ext/expressir_core/src/lib.rs`) |
| Engine (Rust) | expressir-rs v2.5.37 + SHACL/JSON-LD (`b3a63c4`, PR #321) + OWL 2 parity (PR #326) + EXPRESS-G DIM 0.2 (PR #324) + SARIF/receipts (PR #325, merged `main`) | `src/ffi/c_express.rs`, `src/ffi/py_express.rs`, `src/wasm.rs` |
| TypeScript (this package) | @expressir/expressir 2.5.7 | vendored wasm built from the same merged `main` commit (`vendor/expressir-wasm/BUILT_FROM`) |
| Python (`expressir-py`) | expressir 2.5.23 | `expressir._native` (PyO3 subset) + `_ffi` ctypes over the same `expr_*` C ABI |

The engine and TypeScript rows are re-audited at expressir-rs
`000cd12` (v2.5.37 plus the expressir#1093 SHACL/JSON-LD exports, the
PR #326 OWL 2 parity fix, and the expressir#1092 EXPRESS-G DIM 0.2
emitters and renderer bridge). The Ruby and Python rows are as recorded by the earlier parity audit; the
engine v2.5.32, v2.5.34, v2.5.35 and expressir#1093 exports reach those
tiers through their own binding PRs (the engine already exports the
surface on the C ABI and PyO3).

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
| C ABI (`expr_*`) | 73 functions: the 52 engine operations (the same set as the wasm functions plus the native-only EXPRESS-G renderer, with `expr_parse_schema` for `wire_schema`, `expr_schema_inventory` for `parse_schema`, `expr_population_json` for `population_wire_json`, `expr_format_options` for `format_with_options`), the handle-based `expr_session_*` (4), `expr_set_*` (10) and `expr_batch_*` (4), plus the `expr_version`, `expr_last_error` and `expr_string_free` helpers; the seven `expr_check_sarif` / `expr_receipt_*` entries and `expr_shacl` / `expr_jsonld` are part of the engine operations |
| PyO3 (`expressir._native`) | 54 pyfunctions (the 40 shared engine operations + `version` + `set_write`, including `shacl`, `jsonld`, the five EXPRESS-G functions and the seven SARIF/receipt functions) and the `Session`, `Set`, `BatchStream` classes |
| wasm | 50 exported functions + the `Session` class (constructor, `apply_edit`, `wire`, generated `free()`): the engine operations with `population_wire_json` named so and `wire_schema`/`parse_schema` split out; `format_with_options` and the `Session` class are the v2.5.34 additions, v2.5.35 fixes the wasm32 `Session`, `shacl` / `jsonld` are the expressir#1093 additions, `expressg_entity` / `expressg_schema` / `expressg_pages` are the expressir#1092 additions, and `check_sarif`, `receipt_canonical`, `receipt_digest`, `receipt_build`, `receipt_signature_bytes`, `receipt_attach_signature` and `receipt_verify` are the expressir#1102 additions |
| **TypeScript before the expressir#1010 PR** | 37 of 38 wasm functions (no `format_with_options`, no `Session`) |
| **TypeScript at this pin (expressir#1010 + #1093 + #1092 + #1102)** | **50 of 50 wasm functions** (`formatWithOptions`, `shacl`, `jsonld`, `expressgEntity`, `expressgSchema`, `expressgPages` and the seven SARIF/receipt exports added) and the `IncrementalSession` wrapper for the wasm `Session` class |
| Python (`expressir-py`) | the expressir#1093 PR (expressir-py#45) exposes `shacl` / `jsonld` and the 58 engine C ABI functions; the v2.5.32–v2.5.35 exports ride the expressir#1010 PR; the expressir#1092 PR (expressir-py#46) exposes `expressg_entity` / `expressg_schema` / `expressg_pages` / `expressg_render` and the typed renderer errors; the expressir#1102 PR (expressir-py#47) exposes the seven SARIF/receipt functions |

The C ABI's `expr_session_*` handle family, `expr_set_*` /
`expr_batch_*` and PyO3 `schema_inventory` / `set_write` / `Set` /
`BatchStream` are native-only (filesystem and worker-thread surfaces);
the wasm build exports none of them, so the TypeScript package adds no
wrappers for them. The wasm tier's stateful session is the `Session`
class instead.

## Audit table

| Feature | Ruby / C / wasm export | Python exposed | TypeScript exposed | Gap |
|---|---|---|---|---|
| Schema parse — model wire | Ruby `Core.parse_to_model_hash` · C `expr_parse_schema` · wasm `wire_schema` | `parse_schema` | `wireSchema` | None. Note the cross-tier naming: Python `parse_schema` (C ABI name) returns the model wire, while wasm/TS `parse_schema`/`parseSchema` returns the compact inventory |
| Schema parse — compact inventory | C `expr_schema_inventory` · PyO3 `schema_inventory` (v2.5.34) · wasm `parse_schema` | — | `parseSchema` | None in the engine (v2.5.34 exports all three faces); the Python wrapper rides the expressir-py bindings PR |
| Remark attach | Ruby `Core.parse_to_model_attached*` (parse pipeline) · C `expr_attach_remarks` · wasm `attach_remarks` | `attach_remarks` | `attachRemarks` | None |
| Remark scan (`RemarkUnit` rows) | Ruby `Core.scan_remarks(source, annotations)` · C `expr_scan_remarks` · wasm `scan_remarks` | — | `scanRemarks` (new) | None in the engine (v2.5.32 exports all three faces); the Python wrapper rides the expressir-py bindings PR. Rows are the Ruby `RemarkScanner::Remark` serialization: `position`, `end_position`, `line`, `text`, `tag`, `format` |
| Format | Ruby `Core.format_model_hash(wire, no_remarks, keep_untagged_remarks)` · C `expr_format(wire, no_remarks)`, `expr_format_options(wire, no_remarks, keep_untagged_remarks)` · wasm `format`, `format_with_options` (v2.5.34) | `format` | `format`, `formatWithOptions` (new) | None in the engine (v2.5.34 exports the option pair on the C ABI, PyO3 and wasm; the Python `format_options` wrapper rides its PR). `keepUntaggedRemarks` is observable when `noRemarks` is set: the tagged annotation blocks are stripped and the source's own `--` comments kept. `formatWithOptions(wire, noRemarks, false)` equals `format(wire, noRemarks)` |
| Checker (findings: id/severity/schema/message) | Ruby `Core.check_model_hash` (`CheckNote`) · C `expr_check` · wasm `check` | `check` | `check` | None — the finding JSON carries the same id/severity/schema/message fields |
| Resolve references | Ruby `Core.resolve_model_hash` · C `expr_resolve` · wasm `resolve` | `resolve` (new) | `resolve` (new) | None |
| SARIF 2.1.0 report of checker findings | Ruby `Express::CheckSarif` (pure Ruby; `validate check --format sarif`) · C `expr_check_sarif` · wasm `check_sarif` | `check_sarif` (expressir-py#46) | `checkSarif` (expressir#1102) | None (wasm/TS). Byte-identical to the Ruby goldens in `test/fixtures/sarif/` (schema-fallback and `nodeRegions` lanes, clean, dialect 1994, construct-rich). Options: `toolVersion`, `cwd`, `sources`, `pretty`, `nodeRegions` |
| Validation receipts — canonical JSON + digest | Ruby `Receipt.generate`, `ValidationReceipt.digest_for` · C `expr_receipt_canonical`, `expr_receipt_digest` · wasm `receipt_canonical`, `receipt_digest` | `receipt_canonical`, `receipt_digest` (expressir-py#46) | `receiptCanonical`, `receiptDigest` (expressir#1102) | None (wasm/TS): sorted keys, compact separators, SHA-256 of the canonical bytes |
| Validation receipts — build + verify | Ruby `ValidationReceipt.generate` / `verify_json` · C `expr_receipt_build`, `expr_receipt_verify` · wasm `receipt_build`, `receipt_verify` | `receipt_build`, `receipt_verify` (expressir-py#46) | `receiptBuild`, `receiptVerify` (expressir#1102) | None (wasm/TS). Byte-identical receipts and verification reports against `test/fixtures/receipt/` (single/multi-file, clean, dialect 1994, construct-rich; tamper/missing/changed-source paths) |
| Validation receipts — Ed25519 signing boundary | C `expr_receipt_signature_bytes`, `expr_receipt_attach_signature` · wasm equivalents | `receipt_signature_bytes`, `receipt_attach_signature`, `receipt_verify(..., signature_valid=...)` | `receiptSignatureBytes`, `receiptAttachSignature`, `receiptVerify(..., { signatureValid })` (expressir#1102) | None: the core adds no crypto dependency. Node `crypto` / WebCrypto Ed25519 sign or verify the exact canonical bytes from `receiptSignatureBytes` (or Python `cryptography`), and the verdict is passed back as `signatureValid`; absent keeps Ruby's no-key `missing_key` status. Structure/alg/base64 checks are in the core |
| Workspace-manifest receipt (`expressir receipt MANIFEST`), doctor, LER packages, manifests | Ruby `Receipt`, `Package`, `SchemaManifest`, `Commands::Doctor` (CLI/Ruby orchestration) | — | — | By design (orchestration): YAML manifests, dataset/mapping validators and filesystem/archive flows; core primitives they compose (`check`, `receipt_digest`, P21 validation) are exposed |
| SMRL XML index, changes import/validate | Ruby `Express::SmrlXml`, `Changes` (CLI/Ruby orchestration) | — | — | By design (orchestration): corpus indexing and eengine changes import stay in the CLI |
| GitHub Action (SARIF upload/summary) | `action.yml` wrapping `validate check --format sarif` | — | — | By design: composite CI wrapper over the CLI, not an engine surface |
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
| Incremental session | Ruby `Core::IncrementalSession` (`new`, `wire`, `apply_edit`) · C `expr_session_new`, `expr_session_apply_edit`, `expr_session_wire`, `expr_session_free` · PyO3 `Session` · wasm `Session` class (v2.5.34: constructor, `apply_edit`, `wire`, generated `free()`) | — | `IncrementalSession` (new) | None in the engine API (v2.5.34 exports the session on all three faces); the Python `Session` wrapper rides the expressir-py bindings PR. The wasm class is wrapped as `IncrementalSession`, which owns `free()` via idempotent `close()` and guards every method after close. On wasm32 the engine re-parses the full source per edit through the walker (parsanol's incremental cache compaction needs a monotonic clock that wasm32-unknown-unknown lacks — v2.5.35 fixed the construction trap, expressir-rs#312); native targets run the incremental session |
| Compiled sets + batch compile | Ruby `Core.write_set`, `Core::Set` (`open`, `digest`, `count`, `next`, `wire_paths`, `hydrate_one`, `matches_sources`), `Core::BatchStream` (`start`, `next`, `write_set`) · C `expr_set_*` (10), `expr_batch_*` (4) · PyO3 `set_write`, `Set`, `BatchStream` (v2.5.34) | — | — | Native-only: the compiled-set reader/writer and the batch compiler read files and run worker threads, so the wasm build exports none of them → no TypeScript wrapper. The engine v2.5.34 exports landed on the C ABI and PyO3; the Python wrapper rides its PR |
| Interop JSON Schema | Ruby `Interop::JsonSchema` (pure Ruby) · C `expr_json_schema` · wasm `json_schema` | — | `jsonSchema` (new) | None in the engine (v2.5.32 exports all three faces); Python wrapper rides its own PR. Input is a single schema node; output is a JSON Schema 2020-12 document |
| Interop OWL / RDF Turtle | Ruby `Interop::Owl` (pure Ruby) · C `expr_owl` · wasm `owl` | — | `owl` (new) | None in the engine (v2.5.32); Python wrapper rides its own PR. `baseIri` null or empty selects `https://expressir.org/owl/{schema.id}#` |
| Interface GraphViz DOT | Ruby `Express::InterfaceDot` (pure Ruby) · C `expr_interface_dot` · wasm `interface_dot` | — | `interfaceDot` (new) | None in the engine (v2.5.32); Python wrapper rides its own PR. Input is a repository wire (resolve first so interface targets carry names), the root schema index, and options (`iface`, `uf_color`, `rf_color`, `depth`, `prune`, `version`) |
| Interop SHACL 1.0 shapes graph | Ruby `Interop::Shacl` (pure Ruby) · C `expr_shacl` · wasm `shacl` | `shacl` (expressir-py#45) | `shacl` (expressir#1093) | None — `format` selects `turtle` (default), `jsonld` (the shapes graph as JSON-LD) or `context` (the JSON-LD `@context`); `baseIri` null or empty selects `https://expressir.org/owl/{schema.id}#`; `pretty` selects pretty/compact JSON. A schema node or an ExpFile wire is accepted (the ExpFile wire resolves `USE`/`REFERENCE FROM` siblings like the Ruby exporter). Output is byte-identical to the Ruby canonical fixtures (`test/fixtures/shacl/`) |
| JSON-LD `@context` | Ruby `Interop::JsonLd` (pure Ruby) · C `expr_jsonld`, `expr_shacl(..., format="context")` · wasm `jsonld`, `shacl(..., format="context")` | `jsonld` (expressir-py#45) | `jsonld` (expressir#1093) | None — same `baseIri`/`pretty` options; `jsonld(schema, baseIri, pretty)` equals `shacl(schema, baseIri, "context", pretty)` |
| Vertical profiles (`dpp-espr`, `ap242`, `ifc`) | Ruby `Profiles::Manifest`/`Runner`/`Report` + `profiles/*.yaml` (CLI orchestration) · core primitives C `expr_check` (dialect), the P21 validate/type functions, `expr_xsd_xml`/`expr_uos_xml`/`expr_uos_parse`, `expr_json_schema`/`expr_owl`/`expr_shacl`/`expr_jsonld` · wasm equivalents | `shacl`, `jsonld`, `owl`, `json_schema`, `xsd_xml`, `uos_xml`, `uos_parse`, `check`, and the P21 functions (all profile check primitives) | same as Python | By design: profile manifests (YAML), the runner/report, artifact files and the clause-cited validation receipt stay Ruby/CLI orchestration; every primitive the profile checks run is exposed on all tiers (boundary documented in expressir-rs `docs/distribution.md`) |
| EXPRESS-G DIM 0.2 (entity, schema, pages) | Ruby `Interop::Expressg` (pure Ruby) · C `expr_expressg_entity`, `expr_expressg_schema`, `expr_expressg_pages` · wasm `expressg_entity`, `expressg_schema`, `expressg_pages` (expressir#1092, engine PR #324) | `expressg_entity`, `expressg_schema`, `expressg_pages` (expressir-py#46) | `expressgEntity`, `expressgSchema`, `expressgPages` | None for DIM emission: byte-identical to the Ruby canonical fixtures (`test/fixtures/expressg/`). Schema node or ExpFile wire; options `title`/`description`/`graph_id` and pages `max_nodes`/`include_schema_level`/`plan`; explicit page plans read attached `__expressg` remarks |
| EXPRESS-G SVG rendering (etassia bridge) | Ruby `Interop::Expressg::Renderer` (external etassia executable) · C `expr_expressg_render` + `expr_expressg_render_error_kind` (expressir#1092) | `expressg_render` (expressir-py#46) | — | Native only by design: the bridge executes an external etassia executable (`EXPRESSIR_ETASSIA_BIN` then `PATH`), which wasm32 cannot do; the wasm/TS surface exposes DIM emission only, and the DIM documents render with etassia on any host |
| Evaluator expression | Ruby `Eval::Expression` (pure Ruby) · C `expr_eval_expression` · wasm `eval_expression` | — | `evalExpression` (new) | None in the engine (v2.5.32); Python wrapper rides its own PR. Expression wire node + gate variable map in, gate-encoded value out |
| Evaluator function call | Ruby `Eval::Interpreter#call` (pure Ruby) · C `expr_eval_call` · wasm `eval_call` | — | `evalCall` (new) | None in the engine (v2.5.32); Python wrapper rides its own PR. Single schema node + name + gate-encoded arguments; falls through to the builtin table; a bare RETURN encodes as `{ nil: true }` |
| Evaluator WHERE rules | Ruby `Eval::Rules` (pure Ruby) · C `expr_eval_rules_check` · wasm `eval_rules_check` | — | `evalRulesCheck` (new) | None in the engine (v2.5.32); Python wrapper rides its own PR. Single schema node + gate population in, `{ results }` out |
| Evaluator population check | Ruby `Eval::Population` (pure Ruby) · C `expr_eval_population_check` · wasm `eval_population_check` | — | `evalPopulationCheck` (new) | None in the engine (v2.5.32); Python wrapper rides its own PR. WHERE + UNIQUE + global rules; single schema node + gate population in, `{ findings }` out |
| Evaluator builtin call | Ruby `Eval::Interpreter#call_builtin` (pure Ruby) · C `expr_eval_builtin` · wasm `eval_builtin` | — | `evalBuiltin` (new) | None in the engine (v2.5.32); Python wrapper rides its own PR. Name + gate-encoded arguments in, gate-encoded value out |
| Schema compare | Ruby `Express::SchemaCompare` (pure Ruby) · C `expr_schema_compare` · wasm `schema_compare` | — | `schemaCompare` (new) | None in the engine (v2.5.32); Python wrapper rides its own PR. Two schema nodes in, `{ deltas }` envelope out |
| Schema patch | Ruby `Express::SchemaPatch` (pure Ruby) · C `expr_schema_patch` · wasm `schema_patch` | — | `schemaPatch` (new) | None in the engine (v2.5.32); Python wrapper rides its own PR. Base schema node + compare envelope in, revised schema node out |
| SMRL XML index / listing | Ruby `Express::SmrlXml`, `Express::Listing` (pure Ruby) | — | — | Ruby-only: no Rust implementation exists |

## SARIF and validation receipts (expressir#1102)

Engine expressir-rs PR #1102 adds the SARIF 2.1.0 renderer
(`src/sarif.rs`, a port of `Express::CheckSarif`), the validation
receipt engine (`src/receipt.rs`, a port of `ValidationReceipt`) and
seven wasm exports (`check_sarif`, `receipt_canonical`,
`receipt_digest`, `receipt_build`, `receipt_signature_bytes`,
`receipt_attach_signature`, `receipt_verify`); the vendored wasm under
`vendor/expressir-wasm` is rebuilt from that branch. The core checker
records the offending node pointer per finding internally (the `check`
finding shape is unchanged), so receipts carry the Ruby walk's line and
byte column and `nodeRegions: true` reproduces the Ruby-walk SARIF
regions.

- `checkSarif(wire, findings = null, dialect = null, options = {})` —
  SARIF 2.1.0 JSON text. `findings` null runs the core checker
  (`dialect` `"1994"` / `"2004"`); `options` carries `toolVersion`,
  `cwd`, `sources` (`{path: source}` keyed by schema `file`), `pretty`
  and `nodeRegions`.
- `receiptCanonical(value)`, `receiptDigest(value)` — canonical JSON
  and its SHA-256 hex.
- `receiptBuild(files, options)` — `files` is `[{path, source}]` (the
  recorded display path + source) or `{path: source}`; `options`:
  `dialect`, `toolVersion`, `grammarDigest`, `generatedAt`. Returns
  the parsed canonical receipt.
- `receiptSignatureBytes(receipt)`, `receiptAttachSignature(receipt,
  signature, alg = "ed25519")` — the exact Ed25519 signing message and
  the attachment step.
- `receiptVerify(receipt, { files, verifySignature, signatureValid,
  cwd })` — digest, file digests, re-run findings/summary equality and
  signature structure; `signatureValid` is the host's Ed25519 verdict
  over `receiptSignatureBytes` (Node `crypto` and WebCrypto support
  Ed25519), absent keeps the Ruby no-key `missing_key` status.

Orchestration stays in the Ruby CLI: `doctor`, LER packages, manifests,
the workspace-manifest receipt, the SMRL XML index, changes import and
the GitHub Action (see the audit table above, which marks every tier
core API vs orchestration).

Tests: `test/runtime.test.mjs` asserts byte-identical SARIF (both
lanes, dialect 1994, options/errors) and receipt / verification-report
goldens from `test/fixtures/sarif/` and `test/fixtures/receipt/`, the
canonical/digest helpers, signing-boundary statuses and the
tamper/missing/changed-source paths.

## SHACL and JSON-LD (expressir#1093)

Engine expressir-rs PR #321 (merged as `b3a63c4`) adds the SHACL 1.0 shapes graph
and JSON-LD `@context` emitters to the core and exports them as
`shacl` and `jsonld` on the wasm surface. The vendored wasm under
`vendor/expressir-wasm` is rebuilt from `000cd12` (which includes PR
#321, the PR #326 OWL 2 parity fix and the EXPRESS-G emitters;
`BUILT_FROM = 000cd12...`). This package wraps them, all typed and
tested:

- `shacl(schema, baseIri = null, format = "turtle", pretty = true)` —
  the Ruby `Interop::Shacl` output. `format` is `"turtle"` (the shapes
  graph in Turtle, the default), `"jsonld"` (the same shapes graph as
  JSON-LD) or `"context"` (the JSON-LD `@context` document); `baseIri`
  null/empty selects `https://expressir.org/owl/{schema.id}#`; `pretty`
  selects pretty-printed JSON for the JSON formats. An unknown format
  throws the engine error (`unsupported format '...' (expected: turtle,
  jsonld, context)`).
- `jsonld(schema, baseIri = null, pretty = true)` — the JSON-LD
  `@context` document (the Ruby `Interop::JsonLd` / `Shacl.export_context`).
- Both accept a single schema node (`wireSchema(...).schemas[0]`) or an
  ExpFile wire (`wireSchema(...)`): the ExpFile form renders the first
  schema and resolves its `USE FROM` / `REFERENCE FROM` interface items
  against the sibling schemas, matching the Ruby exporter; a lone schema
  node has no siblings to resolve against.

`test/runtime.test.mjs` asserts byte-identical Turtle, JSON-LD
(pretty/compact) and context output against the shared Ruby canonical
fixtures under `test/fixtures/shacl/` (the three vertical-profile
schemas, Annex H, a construct-rich schema and a cross-schema
`USE`/`REFERENCE` pair), plus option (`baseIri`, `format`, `pretty`) and
error coverage.

## EXPRESS-G DIM 0.2 (expressir#1092)

Expressir-rs PR #324 (`000cd12`, closing expressir/expressir#1092) adds
the EXPRESS-G (ISO 10303-11 Annex D) DIM 0.2 emitters and the etassia
renderer bridge to the core: C ABI `expr_expressg_entity` /
`expr_expressg_schema` / `expr_expressg_pages` /
`expr_expressg_render` / `expr_expressg_render_error_kind`, PyO3
`expressg_entity` / `expressg_schema` / `expressg_pages` /
`expressg_render`, wasm `expressg_entity` / `expressg_schema` /
`expressg_pages`, and CLI `expressg` / `expressg-render`. This package
wraps the three wasm emitters as `expressgEntity`, `expressgSchema` and
`expressgPages` (schema node or ExpFile wire; `schema` selector;
options mirroring the Ruby keywords) with byte parity against the Ruby
canonical fixtures committed under `test/fixtures/expressg/`. The SVG
renderer bridge is native-only (it runs an external etassia executable;
the wasm surface cannot spawn processes), so the TypeScript package
exposes DIM emission only — the DIM documents render with etassia on
any host. The `expressir-rs` submodule pin is the PR #324 branch
commit (`000cd12`) and is re-pointed to the merged commit after merge.

## TypeScript surface

`src/runtime.ts` wraps all 43 wasm functions and the wasm `Session`
class (the expressir#1010 PR added `formatWithOptions` and
`IncrementalSession` over the then-38 wasm functions; expressir#1093
adds `shacl` and `jsonld`; expressir#1092 adds `expressgEntity`,
`expressgSchema` and `expressgPages`). The additions for engine
v2.5.34/v2.5.35 (expressir-rs#301, #312), all typed and tested:

- `formatWithOptions(wire, noRemarks = false, keepUntaggedRemarks = false)`
  — the engine's `format_with_options`: the Ruby
  `Core.format_model_hash(wire, no_remarks, keep_untagged_remarks)`
  option pair. `noRemarks` strips the annotation blocks;
  `keepUntaggedRemarks` keeps the source's own untagged comments (`--`
  lines) when `noRemarks` is set (with `noRemarks` false it has no
  observable effect). `formatWithOptions(wire, noRemarks, false)` equals
  `format(wire, noRemarks)`; `format` itself is unchanged.
- `IncrementalSession` — a guarded wrapper over the wasm `Session`
  class: `new IncrementalSession(source)` opens a session (throws the
  engine parse error for an unparsable source),
  `applyEdit(startByte, endByte, replacement)` replaces the byte span
  `[startByte, endByte)` of the session's own source and returns the
  typed `SessionEditResult` (`{ ok: true }` / `{ ok: false, error }`),
  `wire()` returns the current model wire (`source.exp`) or throws when
  the session holds no tree after a failed edit, `closed` reports the
  state, and `close()` releases the Rust session state via the wasm
  `free()` (idempotent). Every method throws after `close()`, so a
  deleted wasm object is never passed across the boundary. The edit
  offsets are UTF-8 byte offsets and must be non-negative integers
  (`RangeError` otherwise); an out-of-range, reversed or mid-UTF-8 span
  throws the engine error and leaves the session untouched.

The 13 added for engine v2.5.32 (expressir-rs#294), all typed and
tested:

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
- `shacl(schema, baseIri = null, format = "turtle", pretty = true)` —
  SHACL 1.0 shapes graph in Turtle/JSON-LD or the JSON-LD `@context`
  (see the SHACL and JSON-LD section above).
- `jsonld(schema, baseIri = null, pretty = true)` — the JSON-LD
  `@context` document.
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
- `shacl` and `jsonld` take a **schema node or an ExpFile wire**; with
  the ExpFile wire the first schema is rendered and its siblings resolve
  `USE`/`REFERENCE FROM` interface items (matching the Ruby exporter);
  `shacl`'s `format` is `"turtle"` (default), `"jsonld"` or `"context"`
  and `pretty` applies to the JSON formats.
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
- `formatWithOptions` takes the same attached wire as `format`;
  `keepUntaggedRemarks` only has an observable effect when `noRemarks`
  is true, and the comments it keeps come from the wire (`attachRemarks`
  first).

## Rust build follow-up (expressir-rs)

The follow-up items recorded by the earlier parity PRs have landed in the
engine: the wasm concat writer falls back to the wire-carried `source`
(`src/expand.rs`), the C ABI exposes `expr_lsp_symbols` and
`expr_lsp_rename_edits`, and the PyO3 module covers the full surface.
Engine v2.5.32 (expressir-rs#294) landed the 13 exports the earlier PR
wraps on the C ABI, PyO3 and wasm. Engine v2.5.34 (expressir-rs#301,
#302) landed `expr_schema_inventory` / PyO3 `schema_inventory`,
`expr_format_options` / PyO3 `format_options` / wasm
`format_with_options`, the wasm `Session` class, and the
compiled-set/batch handle families on the C ABI and PyO3. Engine
v2.5.35 (expressir-rs#312) fixed the wasm32 `Session` constructor trap:
the v2.5.34 wasm session ran parsanol's incremental walker, whose cache
compaction calls `std::time::Instant::now()` — unsupported on
wasm32-unknown-unknown ("time not implemented on this platform") — so
wasm32 now re-parses the full source per edit through `ParsedTree::parse`
(the engine's v2.5.34 probe ran on wasm32-wasip1, where the clock
exists). `docs/rust-followup.patch` is the historical diff against
v2.5.29 and is superseded.

Remaining engine gaps (from the audit table):

- In-memory concat for hand-built wires without `source`.
- EXPRESS-G/DIM exporter and SMRL XML index/listing: Ruby-only, no Rust
  implementation.
- Python wrapper exposure of the v2.5.32–v2.5.35 engine exports rides
  the expressir-py bindings PR.

## Reproducing the tests

```sh
npm install
npm test   # tsc build + node --test against the vendored v2.5.35 wasm
```

The suite runs 37 tests against the committed `vendor/expressir-wasm/`
build; no wasm rebuild is needed.
