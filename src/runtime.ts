//! The Expressir wasm runtime for TypeScript: the vendored
//! expressir-rs wasm build (vendor/expressir-wasm/BUILT_FROM pins it)
//! exposes the engine operations over the model-hash wire JSON and the
//! Part 21 exchange structure — schema parse, remark attach and scan,
//! format and format options, check, resolve, population parse/validate/
//! round-trip/type/semantic validation, diff, SHTOLO/expand, the P28
//! uos/document readers, interop writers (XSD, UOS, JSON Schema, OWL,
//! SHACL 1.0 / JSON-LD, EXPRESS-G DIM 0.2, interface DOT), the
//! evaluator (expressions, calls, WHERE rules,
//! population checks, builtins), schema compare/patch, the checker,
//! coverage, ASCII scan, the LSP document rows, and the incremental
//! parse session. JSON in, JSON out. No EXPRESS code lives in this
//! package; the engine build is the contract.

import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

interface WasmExpressir {
  wire_schema(source: string): string;
  parse_schema(source: string): string;
  attach_remarks(wire_json: string, source: string, annotations: boolean): string;
  format(wire_json: string, no_remarks: boolean): string;
  format_with_options(
    wire_json: string,
    no_remarks: boolean,
    keep_untagged_remarks: boolean,
  ): string;
  check(wire_json: string, dialect: string | null): string;
  check_sarif(
    wire_json: string,
    findings_json: string | null,
    options_json: string | null,
    dialect: string | null,
  ): string;
  receipt_canonical(value_json: string): string;
  receipt_digest(value_json: string): string;
  receipt_build(input_json: string): string;
  receipt_signature_bytes(receipt_json: string): string;
  receipt_attach_signature(receipt_json: string, alg: string, value: string): string;
  receipt_verify(receipt_json: string, options_json: string | null): string;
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
  scan_remarks(source: string, annotations: boolean): string;
  uos_parse(xml: string, schema_json: string): string;
  document_parse(xml: string): string;
  json_schema(schema_json: string): string;
  owl(schema_json: string, base_iri: string | null): string;
  shacl(
    schema_json: string,
    base_iri: string | null,
    format: string | null,
    pretty: boolean,
  ): string;
  jsonld(schema_json: string, base_iri: string | null, pretty: boolean): string;
  expressg_entity(
    wire_json: string,
    schema: string | null,
    options_json: string | null,
  ): string;
  expressg_schema(
    wire_json: string,
    schema: string | null,
    options_json: string | null,
  ): string;
  expressg_pages(
    wire_json: string,
    schema: string | null,
    options_json: string | null,
  ): string;
  interface_dot(
    repository_json: string,
    root_schema: number,
    options_json: string | null,
  ): string;
  eval_expression(expression_json: string, variables_json: string): string;
  eval_call(schema_json: string, name: string, arguments_json: string): string;
  eval_rules_check(schema_json: string, population_json: string): string;
  eval_population_check(schema_json: string, population_json: string): string;
  eval_builtin(name: string, arguments_json: string): string;
  schema_compare(base_json: string, revised_json: string): string;
  schema_patch(base_json: string, deltas_json: string): string;
  Session: new (source: string) => WasmSession;
}

/** The wasm-bindgen `Session` class export: its methods must not be
 * called after `free()` (the Rust pointer is gone). `IncrementalSession`
 * below owns that lifecycle. */
interface WasmSession {
  free(): void;
  apply_edit(start_byte: number, end_byte: number, replacement: string): string;
  wire(): string;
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

/** Formats a wire to EXPRESS text with the formatter's option pair —
 * the Ruby `Core.format_model_hash(wire, no_remarks, keep_untagged_remarks)`.
 * `noRemarks` strips the annotation blocks; `keepUntaggedRemarks` keeps
 * the source's own untagged comments (`--` lines) when `noRemarks` is
 * set (it has no observable effect when `noRemarks` is false).
 * `format(wire, noRemarks)` equals `formatWithOptions(wire, noRemarks,
 * false)`. */
export function formatWithOptions(
  wire: Record<string, unknown> | string,
  noRemarks = false,
  keepUntaggedRemarks = false,
): string {
  const wireJson = typeof wire === "string" ? wire : JSON.stringify(wire);
  return wasm().format_with_options(wireJson, noRemarks, keepUntaggedRemarks);
}

/** Runs the checker over a wire; returns the findings array. */
export function check(
  wire: Record<string, unknown> | string,
  dialect: string | null = null,
): Finding[] {
  const wireJson = typeof wire === "string" ? wire : JSON.stringify(wire);
  return parseJson(wasm().check(wireJson, dialect), "findings");
}

/** The `checkSarif` options (the engine's SARIF option object). */
export interface CheckSarifOptions {
  /** Driver version override (default: the engine version). */
  toolVersion?: string | null;
  /** Artifact URI base (the Ruby `Dir.pwd`); absent keeps paths as given. */
  cwd?: string | null;
  /** Source text keyed by the wire's schema `file` path — supplies the
   * SARIF regions (unreadable/absent paths yield region-less results). */
  sources?: Record<string, string> | string | null;
  /** Pretty-printed JSON (the Ruby default true); false emits compact. */
  pretty?: boolean;
  /** Mark the core checker's offending nodes instead of the schema
   * declaration (the Ruby-walk lane); default false. */
  nodeRegions?: boolean;
}

/** Renders the checker findings over a wire as a SARIF 2.1.0 document
 * (the Ruby `Express::CheckSarif` / `validate check --format sarif`).
 * `findings` null runs the core checker over the wire (`dialect`
 * `"1994"` or `"2004"`, like `check`); otherwise it is the `check(...)`
 * finding array. Returns the SARIF JSON text. */
export function checkSarif(
  wire: Record<string, unknown> | string,
  findings: Finding[] | string | null = null,
  dialect: string | null = null,
  options: CheckSarifOptions = {},
): string {
  const optionObject: Record<string, unknown> = {};
  if (options.toolVersion != null) optionObject.tool_version = options.toolVersion;
  if (options.cwd != null) optionObject.cwd = options.cwd;
  if (options.sources != null) {
    optionObject.sources =
      typeof options.sources === "string"
        ? JSON.parse(options.sources)
        : options.sources;
  }
  if (options.pretty !== undefined) optionObject.pretty = options.pretty;
  if (options.nodeRegions !== undefined) optionObject.node_regions = options.nodeRegions;
  const optionsJson =
    Object.keys(optionObject).length > 0 ? JSON.stringify(optionObject) : null;
  const findingsJson =
    findings == null
      ? null
      : typeof findings === "string"
        ? findings
        : JSON.stringify(findings);
  return wasm().check_sarif(wireJsonOf(wire), findingsJson, optionsJson, dialect);
}

/** One receipt input file: the recorded display path and its source text. */
export interface ReceiptFile {
  path: string;
  source: string;
}

/** Receipt inputs: `[{path, source}]` entries or a `{path: source}` map. */
export type ReceiptFiles = ReceiptFile[] | Record<string, string>;

export interface ReceiptBuildOptions {
  /** ISO 10303-11 edition: "1994"/"2004" or "10303-11:1994"/"10303-11:2004". */
  dialect?: string | null;
  /** Tool version recorded in `tool.version` (default: the engine version). */
  toolVersion?: string | null;
  /** Grammar digest override (default: the embedded grammar's SHA-256). */
  grammarDigest?: string | null;
  /** ISO 8601 UTC timestamp; omitted keeps the receipt deterministic. */
  generatedAt?: string | null;
}

export type Receipt = Record<string, unknown>;

export interface ReceiptVerification {
  verified: boolean;
  checks: Record<string, unknown>;
  errors: string[];
}

export interface ReceiptVerifyOptions {
  /** Current sources matched to the recorded paths (basename/order). */
  files?: ReceiptFiles | null;
  /** Require a signature to be present (the Ruby `--verify-signature`). */
  verifySignature?: boolean;
  /** The host's Ed25519 verdict over `receiptSignatureBytes(receipt)`:
   * true → verified, false → invalid; absent keeps the Ruby no-key
   * `missing_key` status. */
  signatureValid?: boolean | null;
  /** Directory the current/recorded paths are displayed against. */
  cwd?: string | null;
}

function jsonTextOf(value: unknown): string {
  return typeof value === "string" ? value : JSON.stringify(value);
}

/** Canonical JSON of any JSON value (the Ruby `Receipt.generate`):
 * recursively sorted object keys, UTF-8, compact separators. */
export function receiptCanonical(value: unknown): string {
  return wasm().receipt_canonical(jsonTextOf(value));
}

/** SHA-256 hex of the canonical JSON of `value` (the Ruby
 * `ValidationReceipt.digest_for`). */
export function receiptDigest(value: unknown): string {
  return wasm().receipt_digest(jsonTextOf(value));
}

/** Builds a clause-cited validation receipt (the Ruby
 * `ValidationReceipt.generate`): clause-cited findings with 1-based line
 * and byte column, file digests, summary and `receipt_digest`.
 * `receiptCanonical(receipt)` gives the exact canonical bytes. Ed25519
 * signing is the host's step over `receiptSignatureBytes`. */
export function receiptBuild(
  files: ReceiptFiles,
  options: ReceiptBuildOptions = {},
): Receipt {
  const payload: Record<string, unknown> = { files };
  if (options.dialect != null) payload.dialect = options.dialect;
  if (options.toolVersion != null) payload.tool_version = options.toolVersion;
  if (options.grammarDigest != null) payload.grammar_digest = options.grammarDigest;
  if (options.generatedAt != null) payload.generated_at = options.generatedAt;
  return parseJson(wasm().receipt_build(JSON.stringify(payload)), "receipt");
}

/** The exact canonical UTF-8 bytes an Ed25519 signature covers: the
 * canonical receipt without `signature` (including `receipt_digest`). */
export function receiptSignatureBytes(receipt: Receipt | string): string {
  return wasm().receipt_signature_bytes(wireJsonOf(receipt));
}

/** Attaches `{alg, value}` (`signature` is the base64 Ed25519 signature
 * over `receiptSignatureBytes(receipt)`) and returns the signed receipt. */
export function receiptAttachSignature(
  receipt: Receipt | string,
  signature: string,
  alg = "ed25519",
): Receipt {
  return parseJson(
    wasm().receipt_attach_signature(wireJsonOf(receipt), alg, signature),
    "signed receipt",
  );
}

/** Verifies a receipt (the Ruby `ValidationReceipt.verify_json`):
 * digest, file digests, re-run findings/summary equality and signature
 * structure. `signatureValid` is the host's Ed25519 verdict over
 * `receiptSignatureBytes`. */
export function receiptVerify(
  receipt: Receipt | string,
  options: ReceiptVerifyOptions = {},
): ReceiptVerification {
  const optionObject: Record<string, unknown> = {};
  if (options.files != null) optionObject.files = options.files;
  if (options.verifySignature !== undefined) {
    optionObject.verify_signature = options.verifySignature;
  }
  if (options.signatureValid !== undefined && options.signatureValid !== null) {
    optionObject.signature_valid = options.signatureValid;
  }
  if (options.cwd != null) optionObject.cwd = options.cwd;
  const optionsJson =
    Object.keys(optionObject).length > 0 ? JSON.stringify(optionObject) : null;
  return parseJson(
    wasm().receipt_verify(wireJsonOf(receipt), optionsJson),
    "receipt verification",
  ) as ReceiptVerification;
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

function nonNegativeIndex(index: number, name: string): number {
  if (!Number.isInteger(index) || index < 0) {
    throw new RangeError(`${name} must be a non-negative integer, got ${index}`);
  }
  return index;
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
    wasm().type_population(wireJsonOf(schemaWire), nonNegativeIndex(schemaIndex, "schemaIndex"), source),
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
    wasm().validate_population_semantic(wireJsonOf(schemaWire), nonNegativeIndex(schemaIndex, "schemaIndex"), source),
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

/** One scanned remark row — the Ruby `RemarkScanner::Remark`
 * serialization: byte offsets, 1-based line, text, optional tag, and
 * the format (`tail`, `embedded`, or in annotations mode
 * `tail_annotation` / `embedded_annotation`). */
export interface RemarkUnit {
  position: number;
  end_position: number;
  line: number;
  text: string;
  tag: string | null;
  format: "tail" | "embedded" | "tail_annotation" | "embedded_annotation";
}

/** Scans an EXPRESS source for remarks; `annotations` enables the
 * EXPRESSdoc annotation forms (`---`, `(**`). */
export function scanRemarks(source: string, annotations = false): RemarkUnit[] {
  return parseJson(wasm().scan_remarks(source, annotations), "remark rows");
}

/** One gate-encoded population record: the entity keyword and its
 * positional attribute values in the evaluator's gate encoding
 * (`{ number }`, `{ ref }`, `{ enum }`, `{ binary }`, `{ bool }`,
 * `{ const }`, `{ typed }`, `{ list }`, or a plain string). */
export interface GateRecord {
  keyword: string;
  params: unknown[];
}

/** One gate-encoded population instance. */
export interface GateInstance {
  id: number;
  records: GateRecord[];
}

/** One population mutation carried alongside the gate encoding. */
export interface GateMutation {
  target: number;
  index: number;
  value: unknown;
}

/** The population gate encoding the evaluator lanes consume
 * (`eval_rules::GatePopulation`), also the result of the clause 9 uos
 * reader. */
export interface GatePopulation {
  instances: GateInstance[];
  mutations?: GateMutation[];
}

/** Parses a clause 9 uos document against a single schema node
 * (`wireSchema(source).schemas[0]`, not the full ExpFile wire) into
 * the gate population encoding (the Ruby `P28::Uos.parse`). */
export function uosParse(
  xml: string,
  schema: Record<string, unknown> | string,
): GatePopulation {
  return parseJson(wasm().uos_parse(xml, wireJsonOf(schema)), "uos population");
}

/** One `<express>` element of an iso_10303_28 envelope. */
export interface ExpressElement {
  id: string;
  schema_name: string;
  source: string;
}

/** The parsed iso_10303_28 envelope: its express elements and the
 * per-uos populations keyed by the express id the uos references. */
export interface ParsedDocument {
  express: ExpressElement[];
  units: Record<string, GatePopulation>;
}

/** Parses an iso_10303_28 envelope (the Ruby `P28::Document.parse`):
 * the express elements (with their source) and the per-uos
 * populations keyed by express id. */
export function documentParse(xml: string): ParsedDocument {
  return parseJson(wasm().document_parse(xml), "parsed document");
}

/** The JSON Schema 2020-12 document for one schema node (the Ruby
 * `Interop::JsonSchema`): `$schema`, `$id`, `title`, `$defs` and the
 * root `anyOf` over the schema's entities. */
export interface JsonSchemaDocument {
  $schema: string;
  $id: string;
  title: string;
  $defs: Record<string, unknown>;
  anyOf?: Record<string, unknown>[];
  [key: string]: unknown;
}

/** Renders a single schema node (`wireSchema(source).schemas[0]`) as a
 * JSON Schema 2020-12 document. */
export function jsonSchema(
  schema: Record<string, unknown> | string,
): JsonSchemaDocument {
  return parseJson(wasm().json_schema(wireJsonOf(schema)), "JSON Schema document");
}

/** Renders a single schema node (`wireSchema(source).schemas[0]`) as
 * OWL 2 Turtle (the Ruby `Interop::Owl`); `baseIri` null or empty
 * selects `https://expressir.org/owl/{schema.id}#`. */
export function owl(
  schema: Record<string, unknown> | string,
  baseIri: string | null = null,
): string {
  return wasm().owl(wireJsonOf(schema), baseIri);
}

/** The SHACL export formats accepted by `shacl`: `"turtle"` (the shapes
 * graph in Turtle, the default), `"jsonld"` (the same shapes graph
 * serialized as JSON-LD) and `"context"` (the JSON-LD `@context`
 * document). */
export type ShaclFormat = "turtle" | "jsonld" | "context";

/** Renders a schema node (`wireSchema(source).schemas[0]`) or an ExpFile
 * wire — whose first schema is rendered with its siblings resolving
 * `USE`/`REFERENCE FROM` interface items — as a SHACL 1.0 shapes graph
 * (the Ruby `Interop::Shacl`). `baseIri` null or empty selects
 * `https://expressir.org/owl/{schema.id}#`; `format` selects `"turtle"`
 * (default), `"jsonld"` or `"context"`; `pretty` selects pretty-printed
 * JSON for the JSON formats. An unknown format throws the engine
 * error. */
export function shacl(
  schema: Record<string, unknown> | string,
  baseIri: string | null = null,
  format: ShaclFormat | null = "turtle",
  pretty = true,
): string {
  return wasm().shacl(wireJsonOf(schema), baseIri, format, pretty);
}

/** Renders a schema node or ExpFile wire as the JSON-LD `@context`
 * document (the Ruby `Interop::JsonLd` / `Interop::Shacl.export_context`).
 * `baseIri` null or empty selects `https://expressir.org/owl/{schema.id}#`;
 * `pretty` selects pretty-printed JSON. */
export function jsonld(
  schema: Record<string, unknown> | string,
  baseIri: string | null = null,
  pretty = true,
): string {
  return wasm().jsonld(wireJsonOf(schema), baseIri, pretty);
}

/** The EXPRESS-G `title`/`description` option (the Ruby keyword): a
 * custom string, `false` to omit the field, or null/undefined for the
 * default text. */
export type ExpressgTextOption = string | false | null | undefined;

/** Options of the EXPRESS-G entity-level and schema-level emitters. */
export interface ExpressgDocumentOptions {
  title?: ExpressgTextOption;
  description?: ExpressgTextOption;
}

/** Options of `expressgSchema`: also the graph id override. */
export interface ExpressgSchemaOptions extends ExpressgDocumentOptions {
  graph_id?: string | null;
}

/** Options of `expressgPages`. */
export interface ExpressgPagesOptions {
  /** Definitions per page (default 20, clamped to at least 1). */
  max_nodes?: number | null;
  /** Prepend a schema-level page to the automatic plan (default false). */
  include_schema_level?: boolean | null;
  /** `"auto"`, `"remarks"`, or null for the Ruby default (the schema's
   * `__expressg` remark blocks when present, else automatic pagination). */
  plan?: "auto" | "remarks" | null;
}

function expressgOptions(options: object | string | null | undefined): string | null {
  return options === null || options === undefined ? null : wireJsonOf(options);
}

/** Renders a schema node (`wireSchema(source).schemas[0]`) or an ExpFile
 * wire as an EXPRESS-G Annex D entity-level DIM 0.2 document (the Ruby
 * `Expressir::Interop::Expressg.entity_json`). `schema` names the schema
 * in an ExpFile wire (null or empty selects the first; a lone schema
 * node has no repository scope). `options` may carry `title` and
 * `description` (a string, `false` to omit, or null for the default). */
export function expressgEntity(
  wire: Record<string, unknown> | string,
  schema: string | null = null,
  options: ExpressgDocumentOptions | string | null = null,
): string {
  return wasm().expressg_entity(wireJsonOf(wire), schema, expressgOptions(options));
}

/** Renders a schema node or ExpFile wire as an EXPRESS-G Annex D
 * schema-level DIM 0.2 document over the CLI entry set (the selected
 * schema, or every schema of the wire, followed by the `USE`/`REFERENCE`
 * interface targets not loaded in the wire). `options` may carry
 * `title`, `description` and `graph_id`. */
export function expressgSchema(
  wire: Record<string, unknown> | string,
  schema: string | null = null,
  options: ExpressgSchemaOptions | string | null = null,
): string {
  return wasm().expressg_schema(wireJsonOf(wire), schema, expressgOptions(options));
}

/** Renders a schema node or ExpFile wire as the EXPRESS-G page DIM 0.2
 * documents of one schema (a pretty-printed JSON array of documents; the
 * Ruby `Expressir::Interop::Expressg.pages_json`). `options` may carry
 * `max_nodes`, `include_schema_level` and `plan` (`"auto"` or
 * `"remarks"`). Explicit plans read the schema's `__expressg` remark
 * items, so pass a wire with attached remarks
 * (`attachRemarks(wireSchema(source), source)`). SVG rendering is not
 * part of the wasm surface (it needs an external etassia executable):
 * emit the DIM 0.2 document and render it with etassia. */
export function expressgPages(
  wire: Record<string, unknown> | string,
  schema: string | null = null,
  options: ExpressgPagesOptions | string | null = null,
): string {
  return wasm().expressg_pages(wireJsonOf(wire), schema, expressgOptions(options));
}

/** The interface-dot options (the Ruby `InterfaceDot` defaults for any
 * field left out: `iface` "both", `uf_color` "blue", `rf_color`
 * "green", `depth` null, `prune` [] and the engine version). */
export interface InterfaceDotOptions {
  iface?: "both" | "use" | "ref";
  uf_color?: string;
  rf_color?: string;
  depth?: number | null;
  prune?: string[];
  version?: string;
}

/** Renders the interface dependency GraphViz DOT text (the Ruby
 * `Express::InterfaceDot`) over a repository wire (`{ schemas: [...] }`
 * or a full ExpFile wire — resolve it first so interface targets carry
 * names). `rootSchema` is the 0-based index of the root schema in the
 * wire's `schemas`; `options` null selects the Ruby defaults. */
export function interfaceDot(
  repository: Record<string, unknown> | string,
  rootSchema: number,
  options: InterfaceDotOptions | string | null = null,
): string {
  return wasm().interface_dot(
    wireJsonOf(repository),
    nonNegativeIndex(rootSchema, "rootSchema"),
    options === null ? null : wireJsonOf(options),
  );
}

/** The evaluator's gate JSON encoding of a value (`eval::value_to_json`):
 * a JSON number for INTEGER/REAL, a string for STRING and the `"#id"`
 * instance tag, or one of the tagged forms (`logical`, `enum`,
 * `binary`, `indeterminate`, `nil` for a bare RETURN from `evalCall`,
 * and `aggregate`). */
export type EvalValue =
  | string
  | number
  | { logical: "TRUE" | "FALSE" | "UNKNOWN" }
  | { enum: string }
  | { binary: string }
  | { indeterminate: true }
  | { nil: true }
  | { aggregate: { kind: "list" | "set" | "bag"; elements: EvalValue[] } };

/** Evaluates one expression wire node against a gate-encoded variable
 * map (`name -> value`, the `EvalValue` encoding; defaults to empty).
 * Returns the gate-encoded result. */
export function evalExpression(
  expression: Record<string, unknown> | string,
  variables: Record<string, EvalValue> | string = {},
): EvalValue {
  return parseJson(
    wasm().eval_expression(wireJsonOf(expression), wireJsonOf(variables)),
    "evaluation result",
  );
}

/** Calls a schema function by name over a single schema node
 * (`wireSchema(source).schemas[0]`), falling through to the builtin
 * table; `args` are gate-encoded argument values (`EvalValue[]`).
 * Returns the gate-encoded result (a bare RETURN encodes as
 * `{ nil: true }`). */
export function evalCall(
  schema: Record<string, unknown> | string,
  name: string,
  args: EvalValue[] | string = [],
): EvalValue {
  return parseJson(
    wasm().eval_call(wireJsonOf(schema), name, wireJsonOf(args)),
    "evaluation result",
  );
}

/** One WHERE-rule result: `status` is `pass`, `fail`, `unknown` or
 * `error`; `message` names the failing `#instance: entity.rule` (or
 * the error text) and is null otherwise. */
export interface RuleResult {
  instance: string;
  rule_id: string;
  status: "pass" | "fail" | "unknown" | "error";
  message: string | null;
}

/** The WHERE-rule check report (`Eval::Rules`). */
export interface RulesCheckReport {
  results: RuleResult[];
}

/** Checks a population's WHERE rules against a single schema node
 * (`wireSchema(source).schemas[0]`); the population is the gate
 * population encoding (`GatePopulation`, as `uosParse` returns). */
export function evalRulesCheck(
  schema: Record<string, unknown> | string,
  population: GatePopulation | string,
): RulesCheckReport {
  return parseJson(
    wasm().eval_rules_check(wireJsonOf(schema), wireJsonOf(population)),
    "rules check report",
  );
}

/** One population-scale finding: a WHERE, UNIQUE or global rule
 * violation. */
export interface PopulationFinding {
  kind: "where" | "unique" | "global";
  instance: string | null;
  rule_id: string;
  message: string;
}

/** The population-scale check report (`Eval::Population`). */
export interface PopulationCheckReport {
  findings: PopulationFinding[];
}

/** Checks a population at population scale against a single schema
 * node: WHERE rules, UNIQUE constraints and global rules. The
 * population is the gate population encoding (`GatePopulation`). */
export function evalPopulationCheck(
  schema: Record<string, unknown> | string,
  population: GatePopulation | string,
): PopulationCheckReport {
  return parseJson(
    wasm().eval_population_check(wireJsonOf(schema), wireJsonOf(population)),
    "population check report",
  );
}

/** Calls one evaluator builtin by name over gate-encoded arguments
 * (`EvalValue[]`), e.g. `evalBuiltin("ABS", [-5])` -> `5`. */
export function evalBuiltin(
  name: string,
  args: EvalValue[] | string = [],
): EvalValue {
  return parseJson(wasm().eval_builtin(name, wireJsonOf(args)), "evaluation result");
}

/** One structural schema delta: `op` is `added`, `removed` or
 * `changed`, `path` is the canonical `schema.item[.attribute]` path,
 * and `node` is the added/changed node or null for a removal. */
export interface SchemaDelta {
  op: "added" | "removed" | "changed";
  path: string;
  node: Record<string, unknown> | null;
}

/** The schema-compare result envelope, which `schemaPatch` consumes. */
export interface SchemaDeltas {
  deltas: SchemaDelta[];
}

/** Compares two schema nodes (the Ruby `Express::SchemaCompare`):
 * returns the delta sequence envelope (`{ deltas }`). */
export function schemaCompare(
  base: Record<string, unknown> | string,
  revised: Record<string, unknown> | string,
): SchemaDeltas {
  return parseJson(
    wasm().schema_compare(wireJsonOf(base), wireJsonOf(revised)),
    "schema deltas",
  );
}

/** Applies a delta sequence (the `schemaCompare` output envelope) to a
 * base schema node and returns the revised schema node (the Ruby
 * `Express::SchemaPatch`). */
export function schemaPatch(
  base: Record<string, unknown> | string,
  deltas: SchemaDeltas | string,
): Record<string, unknown> {
  return parseJson(
    wasm().schema_patch(wireJsonOf(base), wireJsonOf(deltas)),
    "patched schema",
  );
}

/** One session edit outcome: `ok` true when the edited source parsed;
 * on a parse failure `ok` false carries the engine error and the
 * session holds no tree until a repairing edit re-seeds from a full
 * parse. */
export type SessionEditResult = { ok: true } | { ok: false; error: string };

function byteOffset(value: number, name: string): number {
  if (!Number.isInteger(value) || value < 0) {
    throw new RangeError(`${name} must be a non-negative integer, got ${value}`);
  }
  return value;
}

/** A guarded wrapper over the wasm `Session` class (expressir-rs#301):
 * a parse session over one EXPRESS source that tracks edits. The wasm
 * object's methods must never be called after `free()` (a deleted
 * object is undefined behavior); `close()` releases the Rust session
 * state and is idempotent, and every method throws after close. */
export class IncrementalSession {
  #session: WasmSession | null;

  /** Opens a session over `source`; throws the engine parse error when
   * the source does not parse. */
  constructor(source: string) {
    this.#session = new (wasm().Session)(source);
  }

  /** Whether `close()` has released the session. */
  get closed(): boolean {
    return this.#session === null;
  }

  /** Replaces the byte span `[startByte, endByte)` of the session's
   * own source with `replacement` and re-parses. Returns `{ ok: true }`
   * when the edited source parses and `{ ok: false, error }` on a
   * parse failure (the session keeps the edited source; the next edit
   * re-seeds from a full parse). The offsets are UTF-8 byte offsets and
   * must be non-negative integers (rejects anything else with a
   * `RangeError`); an out-of-range, reversed or mid-UTF-8 span throws
   * the engine error and leaves the session untouched. Throws after
   * `close()`. */
  applyEdit(startByte: number, endByte: number, replacement: string): SessionEditResult {
    const session = this.#open();
    return parseJson<SessionEditResult>(
      session.apply_edit(
        byteOffset(startByte, "startByte"),
        byteOffset(endByte, "endByte"),
        replacement,
      ),
      "edit result",
    );
  }

  /** The current model wire JSON (`source.exp`). Throws when the
   * session holds no tree (its last edit failed to parse) or after
   * `close()`. */
  wire(): Record<string, unknown> {
    const session = this.#open();
    return parseJson(session.wire(), "session wire");
  }

  /** Releases the Rust session state; idempotent. */
  close(): void {
    const session = this.#session;
    if (session === null) {
      return;
    }
    this.#session = null;
    session.free();
  }

  #open(): WasmSession {
    if (this.#session === null) {
      throw new Error("the incremental session is closed");
    }
    return this.#session;
  }
}
