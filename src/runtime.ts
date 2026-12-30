//! The Expressir wasm runtime for TypeScript: the vendored
//! expressir-rs wasm build (vendor/expressir-wasm/BUILT_FROM pins it)
//! exposes the engine operations over the model-hash wire JSON and the
//! Part 21 exchange structure — schema parse, remark attach, format,
//! check, resolve, population parse/validate/round-trip/type/semantic
//! validation, diff, SHTOLO/expand, interop writers (XSD, UOS), the
//! checker, coverage, ASCII scan, and the LSP document rows. JSON in,
//! JSON out. No EXPRESS code lives in this package; the engine build
//! is the contract.

import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

interface WasmExpressir {
  wire_schema(source: string): string;
  parse_schema(source: string): string;
  attach_remarks(wire_json: string, source: string, annotations: boolean): string;
  format(wire_json: string, no_remarks: boolean): string;
  check(wire_json: string, dialect: string | null): string;
  resolve(wire_json: string): string;
  parse_population(source: string): string;
  validate_population(entities_json: string, source: string): string;
  flatten_schema(repository_wire_json: string, root_id: string, longform_name: string): string;
  concat_schema(repository_wire_json: string, root_id: string): string;
  parse_population_recovering(source: string): string;
  xref(schema_source: string, population_source: string): string;
  round_trip_population(source: string): string;
  population_wire_json(source: string): string;
  scan_ascii(source: string, check_remarks: boolean): string;
  diff_population(base: string, revised: string): string;
  type_population(schema_wire_json: string, schema_index: number, source: string): string;
  validate_population_semantic(schema_wire_json: string, schema_index: number, source: string): string;
  coverage(wire_json: string, skip_types_json: string): string;
  uos_xml(population_json: string, schema_json: string, options_json: string): string;
  xsd_xml(schema_json: string): string;
  lsp_symbols(source: string): string;
  lsp_inventory(source: string): string;
  lsp_rename_edits(source: string, path: string): string;
}

export interface PopulationRecord {
  id: number;
  keyword: string;
  complex: boolean;
}

export interface Population {
  file_schemas: string[];
  records: PopulationRecord[];
  anchors: string[][];
  references: string[];
}

export interface Verdict {
  valid: boolean;
  errors: string[];
}

export interface Finding {
  [key: string]: unknown;
}

/** Walk up from this module to the package root (which holds package.json). */
function packageRoot(): string {
  let dir = dirname(fileURLToPath(import.meta.url));
  for (; !existsSync(join(dir, "package.json")); dir = dirname(dir)) {
    if (dir === dirname(dir)) {
      throw new Error("package.json not found above the expressir runtime");
    }
  }
  return dir;
}

// The vendored wasm glue is CommonJS and lives outside the compiled tree;
// loading is deferred to the first engine call: importing this module
// costs nothing, and the wasm compiles only when parsing is real.
const require = createRequire(import.meta.url);
let wasmModule: WasmExpressir | null = null;

function wasm(): WasmExpressir {
  if (wasmModule === null) {
    wasmModule = require(
      join(packageRoot(), "vendor", "expressir-wasm", "expressir.cjs"),
    ) as WasmExpressir;
  }
  return wasmModule;
}

function parseJson<T>(text: string, what: string): T {
  try {
    return JSON.parse(text) as T;
  } catch (error) {
    throw new Error(`the engine returned invalid ${what} JSON: ${String(error)}`);
  }
}

/** Parses an EXPRESS schema into the model-hash wire object — the
 * shape attachRemarks/format/check consume (the C ABI's
 * expr_parse_schema output). */
export function wireSchema(source: string): Record<string, unknown> {
  return parseJson(wasm().wire_schema(source), "schema wire");
}

/** Parses an EXPRESS schema into a declaration inventory (schema
 * name + entity names + per-entity attribute names) — the compact
 * browser-oriented summary view. */
export function parseSchema(source: string): Record<string, unknown> {
  return parseJson(wasm().parse_schema(source), "schema wire");
}

/** Attaches tagged + untagged remarks to a wire. */
export function attachRemarks(
  wire: Record<string, unknown> | string,
  source: string,
  annotations = false,
): Record<string, unknown> {
  const wireJson = typeof wire === "string" ? wire : JSON.stringify(wire);
  return parseJson(wasm().attach_remarks(wireJson, source, annotations), "attached wire");
}

/** Formats a wire to EXPRESS text; `noRemarks` strips remarks. */
export function format(wire: Record<string, unknown> | string, noRemarks = false): string {
  const wireJson = typeof wire === "string" ? wire : JSON.stringify(wire);
  return wasm().format(wireJson, noRemarks);
}

/** Runs the checker over a wire; returns the findings array. */
export function check(
  wire: Record<string, unknown> | string,
  dialect: string | null = null,
): Finding[] {
  const wireJson = typeof wire === "string" ? wire : JSON.stringify(wire);
  return parseJson(wasm().check(wireJson, dialect), "findings");
}

/** Parses an ISO-10303-21 population into its structural inventory. */
export function parsePopulation(source: string): Population {
  return parseJson(wasm().parse_population(source), "population inventory");
}

/** Validates a population's records against an entity inventory. */
export function validatePopulation(entities: string[], source: string): Verdict {
  return parseJson(
    wasm().validate_population(JSON.stringify(entities), source),
    "verdict",
  );
}

/** The recovered population envelope: the inventory on well-formed
 * input, the failure forensics on malformed input (#627). */
export interface RecoveredPopulation {
  ok: boolean;
  population: Population | null;
  error: { offset: number; line?: number; column?: number; expected?: string[] } | null;
  consumed_upto: number | null;
  resyncs: { offset: number; end: number }[];
  partial_records: PopulationRecord[];
  partial_references: [number, string][];
}

/** Runs the SHTOLO longform over a resolved repository wire (#636):
 * the closure copy with the id munges, prune, the extensible folding,
 * the subtype-constraint elimination, the conversions, provenance.
 * Returns the longform schema wire JSON string. */
export function flattenSchema(
  repositoryWire: Record<string, unknown> | string,
  rootId: string,
  longformName: string,
): string {
  const wireJson = typeof repositoryWire === "string" ? repositoryWire : JSON.stringify(repositoryWire);
  return wasm().flatten_schema(wireJson, rootId, longformName);
}

/** Parses an ISO-10303-21 population through the recovery envelope
 * (#627). */
export function parsePopulationRecovering(source: string): RecoveredPopulation {
  return parseJson(wasm().parse_population_recovering(source), "recovery envelope");
}

/** Renders the eengine-style per-instance cross-reference report
 * (eengine `--xref` parity): the report text over an EXPRESS schema
 * and a Part 21 population. */
export function xref(schemaSource: string, populationSource: string): string {
  return wasm().xref(schemaSource, populationSource);
}

function wireJsonOf(wire: object | string): string {
  return typeof wire === "string" ? wire : JSON.stringify(wire);
}

/** Resolves a wire's references in place (#635): fills `base_path` on
 * every reference node exactly like the Ruby ResolveReferencesModelVisitor.
 * Returns the resolved wire. */
export function resolve(wire: Record<string, unknown> | string): Record<string, unknown> {
  return parseJson(wasm().resolve(wireJsonOf(wire)), "resolved wire");
}

/** The concatenated artifact for `rootId` over a resolved repository
 * wire (#636): the interface closure and the artifact text.
 *
 * The artifact writer embeds the schema files the wire's `file` entries
 * name. The wasm32 build has no host filesystem (`std::fs` is
 * unsupported there), so a closure that embeds files rejects with the
 * platform's unsupported error; a file-backed concat runs on the native
 * (C ABI/Ruby/Python) tiers. */
export function concatSchema(
  repositoryWire: Record<string, unknown> | string,
  rootId: string,
): ConcatenatedSchema {
  return parseJson(wasm().concat_schema(wireJsonOf(repositoryWire), rootId), "concatenated schema");
}

export interface ConcatenatedSchema {
  /** The closure's schema ids, alphabetically (the artifact section order). */
  ids: string[];
  /** The concatenated EXPRESS text (provenance banner + embedded files). */
  artifact: string;
}

export interface AsciiCharDetail {
  char: string;
  hex: string;
  utf8: string;
  is_math: boolean;
  replacement: string;
  replacement_type: string;
}

/** One non-ASCII violation row (#643): the line/column and the
 * offending characters with their replacement suggestions. */
export interface AsciiViolation {
  line_number: number;
  column: number;
  match_text: string;
  line: string;
  char_details: AsciiCharDetail[];
}

/** Scans an EXPRESS source for non-ASCII violations (#643). */
export function scanAscii(source: string, checkRemarks = false): AsciiViolation[] {
  return parseJson(wasm().scan_ascii(source, checkRemarks), "ascii violations");
}

/** Parses an ISO-10303-21 exchange structure and re-emits it (#642):
 * the parse -> write round trip through the full value model. */
export function roundTripPopulation(source: string): string {
  return wasm().round_trip_population(source);
}

/** The tagged-value JSON wire of an exchange structure (#642) — the
 * value-identical form the UOS writer consumes. */
export interface PopulationWire {
  header: { keyword: string; params: unknown[] }[];
  instances: Record<string, unknown>;
  sections: { name: string | null; contexts: string[]; instance_ids: string[] }[];
  anchors: Record<string, unknown>;
  references: Record<string, string>;
}

/** Serializes an ISO-10303-21 exchange structure to its tagged-value
 * JSON wire (#642). */
export function populationWireJson(source: string): PopulationWire {
  return parseJson(wasm().population_wire_json(source), "population wire");
}

export interface PopulationDiff {
  added: number[];
  removed: number[];
  changed: number[];
}

/** Diffs two ISO-10303-21 exchange structures (#642): the added,
 * removed and changed instance ids. */
export function diffPopulation(base: string, revised: string): PopulationDiff {
  return parseJson(wasm().diff_population(base, revised), "population diff");
}

function schemaIndexOf(schemaIndex: number): number {
  if (!Number.isInteger(schemaIndex) || schemaIndex < 0) {
    throw new RangeError(`schemaIndex must be a non-negative integer, got ${schemaIndex}`);
  }
  return schemaIndex;
}

export interface TypingResult {
  id: number;
  /** The entity paths the instance conforms to (ISO 10303-11 9.2.5). */
  entities: string[];
  issues: string[];
}

export interface TypingReport {
  results: TypingResult[];
}

/** Types a population's instances against a schema wire (ISO 10303-11
 * 9.2.5, #642). `schemaIndex` selects the schema among the wire's
 * schemas (0-based); the wire is the model-hash wire from `wireSchema`. */
export function typePopulation(
  schemaWire: Record<string, unknown> | string,
  schemaIndex: number,
  source: string,
): TypingReport {
  return parseJson(
    wasm().type_population(wireJsonOf(schemaWire), schemaIndexOf(schemaIndex), source),
    "typing report",
  );
}

export interface SemanticNote {
  id: string;
  severity: string;
  instance: number | null;
  message: string;
}

export interface SemanticReport {
  notes: SemanticNote[];
}

/** Validates a population against a schema wire (ISO 10303-21 clause 12
 * semantics, #642). `schemaIndex` selects the schema among the wire's
 * schemas (0-based); the wire is the model-hash wire from `wireSchema`. */
export function validatePopulationSemantic(
  schemaWire: Record<string, unknown> | string,
  schemaIndex: number,
  source: string,
): SemanticReport {
  return parseJson(
    wasm().validate_population_semantic(wireJsonOf(schemaWire), schemaIndexOf(schemaIndex), source),
    "semantic report",
  );
}

export interface CoverageRow {
  type: string;
  name: string;
  documented: boolean;
  skipped: boolean;
}

export interface SchemaCoverage {
  id: string;
  total: number;
  documented: number;
  coverage: number;
  rows: CoverageRow[];
}

export interface CoverageReport {
  total: number;
  documented: number;
  undocumented: number;
  coverage: number;
  schemas: SchemaCoverage[];
}

/** The documentation-coverage report (#644) over an ATTACHED model wire
 * (attach the remarks first — coverage reads them). `skipTypes` is the
 * skip-expression list (e.g. `"TYPE:SUBTYPE"`, `"FUNCTION:INNER"`). */
export function coverage(
  wire: Record<string, unknown> | string,
  skipTypes: string[] = [],
): CoverageReport {
  return parseJson(
    wasm().coverage(wireJsonOf(wire), JSON.stringify(skipTypes)),
    "coverage report",
  );
}

export interface UosOptions {
  id?: string;
  schema_ref?: string;
  target_namespace: string;
  prefix: string;
}

/** Emits the ISO 10303-28 clause 9 uos document (#640) for a
 * population wire (see `populationWireJson`) and a single schema wire
 * (e.g. `wireSchema(source).schemas[0]`). */
export function uosXml(
  populationWire: Record<string, unknown> | string,
  schemaWire: Record<string, unknown> | string,
  options: UosOptions | string,
): string {
  return wasm().uos_xml(wireJsonOf(populationWire), wireJsonOf(schemaWire), wireJsonOf(options));
}

/** Emits the XML Schema rendering of a single schema wire (#641)
 * (e.g. `wireSchema(source).schemas[0]`). */
export function xsdXml(schema: Record<string, unknown> | string): string {
  return wasm().xsd_xml(wireJsonOf(schema));
}

/** One LSP document-symbol row (#646): the declaration's name, LSP
 * symbol kind, 1-based line span and byte selection. */
export interface DocumentSymbol {
  name: string;
  kind: number;
  span_line: number;
  span_end_line: number;
  sel_start: number;
  sel_len: number;
}

/** The LSP document-symbol rows for one document (#646). */
export function lspSymbols(source: string): DocumentSymbol[] {
  return parseJson(wasm().lsp_symbols(source), "symbols");
}

export interface LspDeclaration {
  id: string;
  class: string;
  sel_start: number;
  path: string;
}

export interface LspReference {
  sel_start: number;
  offset: number;
  id: string;
  base_path: string;
}

export interface LspInventory {
  declarations: LspDeclaration[];
  references: LspReference[];
}

/** The LSP navigation inventory (#646): declarations and resolved
 * references in one native pass. */
export function lspInventory(source: string): LspInventory {
  return parseJson(wasm().lsp_inventory(source), "inventory");
}

/** One rename edit row (#646): the byte selection to replace. */
export interface RenameEdit {
  sel_start: number;
  sel_len: number;
}

/** The rename edits for the declaration at `path` (#646): the
 * declaration's own selection plus every resolved reference's, ordered
 * by byte position. */
export function lspRenameEdits(source: string, path: string): RenameEdit[] {
  return parseJson(wasm().lsp_rename_edits(source, path), "rename edits");
}
