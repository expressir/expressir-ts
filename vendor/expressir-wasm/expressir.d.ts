/* tslint:disable */
/* eslint-disable */

/**
 * An incremental parse session over one EXPRESS source
 * (expressir-rs#301). `new Session(source)` parses the source
 * (throws on an unparsable source); `apply_edit(start_byte,
 * end_byte, replacement)` replaces the byte span and returns the
 * result JSON (`{"ok":true}` / `{"ok":false,"error":"..."}`);
 * `wire()` returns the current model wire JSON (`source.exp`).
 * Release it with the generated `free()` (Rust drops the session
 * state; wasm32 re-parses the full source per edit through the
 * walker, since parsanol's incremental cache compaction needs a
 * monotonic clock absent on wasm32-unknown-unknown).
 */
export class Session {
    free(): void;
    [Symbol.dispose](): void;
    apply_edit(start_byte: number, end_byte: number, replacement: string): string;
    constructor(source: string);
    wire(): string;
}

export function attach_remarks(wire_json: string, source: string, annotations: boolean): string;

export function check(wire_json: string, dialect?: string | null): string;

export function check_sarif(wire_json: string, findings_json?: string | null, options_json?: string | null, dialect?: string | null): string;

export function concat_schema(repository_wire: string, root_id: string): string;

export function coverage(wire_json: string, skip_types_json: string): string;

export function diff_population(base: string, revised: string): string;

export function document_parse(xml: string): string;

export function eval_builtin(name: string, arguments_json: string): string;

export function eval_call(schema_json: string, name: string, arguments_json: string): string;

export function eval_expression(expression_json: string, variables_json: string): string;

export function eval_population_check(schema_json: string, population_json: string): string;

export function eval_rules_check(schema_json: string, population_json: string): string;

export function expressg_entity(wire_json: string, schema?: string | null, options_json?: string | null): string;

export function expressg_pages(wire_json: string, schema?: string | null, options_json?: string | null): string;

export function expressg_schema(wire_json: string, schema?: string | null, options_json?: string | null): string;

export function flatten_schema(repository_wire: string, root_id: string, longform_name: string): string;

export function format(wire_json: string, no_remarks: boolean): string;

export function format_with_options(wire_json: string, no_remarks: boolean, keep_untagged_remarks: boolean): string;

export function interface_dot(repository_json: string, root_schema: number, options_json?: string | null): string;

export function json_schema(schema_json: string): string;

export function jsonld(schema_json: string, base_iri: string | null | undefined, pretty: boolean): string;

export function lsp_inventory(source: string): string;

export function lsp_rename_edits(source: string, path: string): string;

export function lsp_symbols(source: string): string;

export function owl(schema_json: string, base_iri?: string | null): string;

export function parse_population(source: string): string;

export function parse_population_recovering(source: string): string;

export function parse_schema(source: string): string;

export function population_wire_json(source: string): string;

export function receipt_attach_signature(receipt_json: string, alg: string, value: string): string;

export function receipt_build(input_json: string): string;

export function receipt_canonical(value_json: string): string;

export function receipt_digest(value_json: string): string;

export function receipt_signature_bytes(receipt_json: string): string;

export function receipt_verify(receipt_json: string, options_json?: string | null): string;

export function resolve(wire_json: string): string;

export function round_trip_population(source: string): string;

export function scan_ascii(source: string, check_remarks: boolean): string;

export function scan_remarks(source: string, annotations: boolean): string;

export function schema_compare(base_json: string, revised_json: string): string;

export function schema_patch(base_json: string, deltas_json: string): string;

export function shacl(schema_json: string, base_iri: string | null | undefined, format: string | null | undefined, pretty: boolean): string;

export function type_population(schema_wire: string, schema_index: number, source: string): string;

export function uos_parse(xml: string, schema_json: string): string;

export function uos_xml(population_json: string, schema_json: string, options_json: string): string;

export function validate_population(entities_json: string, source: string): string;

export function validate_population_semantic(schema_wire: string, schema_index: number, source: string): string;

export function wire_schema(source: string): string;

export function xref(schema_source: string, population_source: string): string;

export function xsd_xml(schema_json: string): string;
