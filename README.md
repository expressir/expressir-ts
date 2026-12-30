# expressir-ts

TypeScript/wasm runtime for [Expressir](https://github.com/expressir/expressir):
EXPRESS schema parse, remark attach, format, check and resolve; the
ISO 10303-21 population (parse, validate, recovery, round trip, diff,
tagged-value wire, typing, clause 12 semantic validation); SHTOLO
flatten and concat; coverage; the XSD and ISO 10303-28 uos writers;
the cross-reference report; ASCII scan; and the LSP document rows —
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
} from "expressir";

const wire = wireSchema("SCHEMA demo; ENTITY e; a : STRING; END_ENTITY; END_SCHEMA;");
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

All 24 exports of the vendored wasm build (expressir-rs v2.5.29) are
wrapped:

| Area | Functions |
|---|---|
| Schema | `wireSchema`, `parseSchema`, `attachRemarks`, `format`, `check`, `resolve`, `flattenSchema`, `concatSchema`, `coverage`, `scanAscii`, `xsdXml` |
| Population | `parsePopulation`, `validatePopulation`, `parsePopulationRecovering`, `roundTripPopulation`, `populationWireJson`, `diffPopulation`, `typePopulation`, `validatePopulationSemantic`, `uosXml`, `xref` |
| LSP | `lspSymbols`, `lspInventory`, `lspRenameEdits` |

Input-shape notes: `xsdXml` and `uosXml` take a single schema wire
(`wireSchema(...).schemas[0]`); `coverage` takes an attached wire
(`attachRemarks` first); `uosXml` takes the population wire from
`populationWireJson`.

`concatSchema` reads the schema files named by the wire from the host
filesystem; wasm32 has no filesystem, so file-backed closures reject
with the platform's unsupported error until the inline-source fallback
lands (see the Rust follow-up in the parity doc).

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
