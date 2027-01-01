# expressir-ts

TypeScript/wasm runtime for [Expressir](https://github.com/expressir/expressir):
EXPRESS schema parse, remark attach and scan, format and format options,
check and resolve; the ISO 10303-21 population (parse, validate, recovery,
round trip, diff, tagged-value wire, typing, clause 12 semantic
validation); SHTOLO flatten and concat; coverage; the XSD, ISO 10303-28
uos and JSON Schema writers; OWL 2 Turtle, SHACL 1.0 / JSON-LD and
EXPRESS-G DIM 0.2 documents (entity, schema and page levels), and
interface GraphViz DOT; the P28 uos/document readers; the evaluator
(expressions, function calls,
WHERE rules, population checks, builtins); schema compare and patch; the
cross-reference report; ASCII scan; the LSP document rows; and the guarded
incremental parse session —
the [expressir-rs](https://github.com/expressir/expressir-rs) core
compiled to wasm, the same engine the ruby, rust, C, and python tiers
use.

```js
import {
  wireSchema,
  attachRemarks,
  format,
  parsePopulation,
  validatePopulation,
  coverage,
  uosXml,
  populationWireJson,
  lspSymbols,
  expressgEntity,
  expressgSchema,
  expressgPages,
} from "expressir";

const wire = wireSchema("SCHEMA demo; ENTITY e; a : STRING; END_ENTITY; END_SCHEMA;");
const entityDim = expressgEntity(wire);
const schemaDim = expressgSchema(wire);
const pagesJson = expressgPages(attachRemarks(wire, source), null, { max_nodes: 20 });
console.log(format(attachRemarks(wire, source)));

const verdict = validatePopulation(["E"], populationSource);

const report = coverage(attachRemarks(wire, source), ["ATTRIBUTE"]);
const uos = uosXml(
  populationWireJson(populationSource),
  wire.schemas[0],
  { id: "uos1", schema_ref: "DEMO", target_namespace: "urn:example", prefix: "u" },
);
const symbols = lspSymbols(source);
```

`wireSchema` returns the model-hash wire (what attach/format/check
consume, the same shape the C ABI's `expr_parse_schema` returns);
`parseSchema` is the compact declaration-inventory view.

## Exported surface

All 50 exported functions and the `Session` class of the vendored wasm
build (expressir-rs v2.5.37 + SHACL/JSON-LD PR #321 + OWL 2 parity PR
#326 + EXPRESS-G DIM 0.2 PR #324 + SARIF/receipts PR #325) are wrapped:
the 40 prior functions plus the three EXPRESS-G DIM 0.2 emitters and the
seven SARIF/receipt exports.

| Area | Functions |
|---|---|
| Schema | `wireSchema`, `parseSchema`, `attachRemarks`, `format`, `formatWithOptions`, `check`, `resolve`, `flattenSchema`, `concatSchema`, `coverage`, `scanAscii`, `scanRemarks` |
| Session | `IncrementalSession` (class: `applyEdit`, `wire`, `close`) |
| Interop & schema compare | `xsdXml`, `jsonSchema`, `owl`, `shacl`, `jsonld`, `expressgEntity`, `expressgSchema`, `expressgPages`, `interfaceDot`, `schemaCompare`, `schemaPatch` |
| SARIF & receipts | `checkSarif`, `receiptCanonical`, `receiptDigest`, `receiptBuild`, `receiptSignatureBytes`, `receiptAttachSignature`, `receiptVerify` |
| Population & P28 | `parsePopulation`, `validatePopulation`, `parsePopulationRecovering`, `roundTripPopulation`, `populationWireJson`, `diffPopulation`, `typePopulation`, `validatePopulationSemantic`, `uosXml`, `uosParse`, `documentParse`, `xref` |
| Evaluator | `evalExpression`, `evalCall`, `evalRulesCheck`, `evalPopulationCheck`, `evalBuiltin` |
| LSP | `lspSymbols`, `lspInventory`, `lspRenameEdits` |

Input-shape notes: `xsdXml`, `jsonSchema`, `owl`, `evalCall`,
`evalRulesCheck`, `evalPopulationCheck`, `schemaCompare`,
`schemaPatch` and `uosParse` take a single schema node
(`wireSchema(...).schemas[0]`); `shacl` and `jsonld` take a single
schema node or an ExpFile wire — with the ExpFile wire the first schema
is rendered and its siblings resolve `USE`/`REFERENCE FROM` interface
items, matching the Ruby exporter. `shacl(schema, baseIri, format,
pretty)` selects `format` `"turtle"` (default), `"jsonld"` or
`"context"` and `baseIri` null/empty selects the default
`https://expressir.org/owl/{schema.id}#`; `jsonld(schema, baseIri,
pretty)` is the `@context` document (`shacl(schema, baseIri, "context")
=== jsonld(schema, baseIri)`); `coverage` takes an attached wire
(`attachRemarks` first); `uosXml` takes the population wire from
`populationWireJson`; `evalRulesCheck` and `evalPopulationCheck` take
the gate population encoding (`GatePopulation`, the shape `uosParse`
returns); `interfaceDot` takes a repository wire (resolve it first so
interface targets carry names).

EXPRESS-G notes: `expressgEntity`, `expressgSchema` and `expressgPages`
take a schema node (`wireSchema(...).schemas[0]`, no repository scope) or
an ExpFile wire (sibling schemas resolve `USE`/`REFERENCE` interfaces;
the optional `schema` name selects the schema); `expressgPages` reads the
schema's `__expressg` remark blocks from an attached wire
(`attachRemarks(wireSchema(source), source)`). Options mirror the Ruby
keywords: `title`/`description` (string, `false` to omit, null default),
`graph_id`, and for pages `max_nodes`, `include_schema_level` and `plan`
(`"auto"` / `"remarks"`). Output is byte-identical to the Ruby canonical
fixtures (`test/fixtures/expressg/`). SVG rendering is not part of the
wasm surface (it executes an external etassia executable): emit the DIM
0.2 document and render it with etassia; the C ABI, PyO3 and native Rust
tiers expose the renderer bridge.

`checkSarif(wire, findings, dialect, options)` renders the SARIF 2.1.0
document (`options`: `toolVersion`, `cwd`, `sources`, `pretty`,
`nodeRegions`); `findings` null runs the core checker over the wire,
`nodeRegions: true` marks the offending nodes instead of the schema
declaration. `receiptBuild(files, options)` builds a clause-cited
validation receipt (`files` is `[{path, source}]` or `{path: source}`;
options `dialect`, `toolVersion`, `grammarDigest`, `generatedAt`);
`receiptCanonical`/`receiptDigest` give the canonical JSON and its
SHA-256; `receiptSignatureBytes` returns the exact bytes an Ed25519
signature covers; `receiptAttachSignature` attaches `{alg, value}`;
`receiptVerify(receipt, { files, verifySignature, signatureValid, cwd })`
verifies digest, files, findings, summary and signature structure. The
core adds no crypto dependency: the host signs or verifies
`receiptSignatureBytes` (Node `crypto` / WebCrypto support Ed25519) and
passes the verdict as `signatureValid`. Orchestration surfaces (`doctor`,
LER packages, manifests, the SMRL XML index, changes import, the
workspace-manifest receipt and the GitHub Action) stay CLI/Ruby
surfaces — the per-tier core-vs-orchestration matrix is in
[docs/bindings-parity.md](docs/bindings-parity.md) and expressir-rs
`docs/distribution.md`.

`formatWithOptions(wire, noRemarks, keepUntaggedRemarks)` adds the
formatter's `keep_untagged_remarks` pair: with `noRemarks` set,
`keepUntaggedRemarks` keeps the source's own `--` comments while
stripping the tagged annotation blocks (`format(wire, noRemarks)` equals
`keepUntaggedRemarks` false). `IncrementalSession` wraps the wasm
`Session` class: `applyEdit(startByte, endByte, replacement)` replaces
the byte span and returns `{ ok: true }` or `{ ok: false, error }`,
`wire()` returns the model wire or throws when the session holds no tree
after a failed edit, and `close()` releases the Rust session (every
method throws after close).

`concatSchema` reads the schema files named by the wire from the host
filesystem; when the host rejects the read (wasm32 has no filesystem)
the engine embeds the schema's wire-carried `source` instead. A hand-
built wire with `file` entries and no `source` still rejects with the
engine error.

The audit against the Ruby core (`Expressir::Core`) and the remaining
gaps that need new Rust/wasm exports are recorded in
[docs/bindings-parity.md](docs/bindings-parity.md) (expressir#1010).

## Development

```sh
git clone --recurse-submodules https://github.com/expressir/expressir-ts
cd expressir-ts
npm run refresh-wasm   # rebuilds vendor/expressir-wasm from the pinned submodule
npm install && npm test
```

## Architecture

One core (`expressir-rs`), many tiers: rust, C (`expr_*` family),
wasm (here), ruby (`expressir`), python (`expressir-py`). Every tier
exposes the same operations over the model-hash wire JSON and the
Part 21 exchange structure. No EXPRESS code lives in this package; the
vendored wasm build is the contract (`vendor/expressir-wasm/BUILT_FROM`
pins it). See [expressir.org](https://expressir.org).
