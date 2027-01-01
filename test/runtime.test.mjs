import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as runtime from "../dist/runtime.js";
import {
  wireSchema,
  parseSchema,
  attachRemarks,
  format,
  formatWithOptions,
  check,
  checkSarif,
  parsePopulation,
  validatePopulation,
  flattenSchema,
  parsePopulationRecovering,
  xref,
  resolve,
  concatSchema,
  scanAscii,
  roundTripPopulation,
  populationWireJson,
  diffPopulation,
  typePopulation,
  validatePopulationSemantic,
  coverage,
  uosXml,
  xsdXml,
  lspSymbols,
  lspInventory,
  lspRenameEdits,
  scanRemarks,
  uosParse,
  documentParse,
  jsonSchema,
  owl,
  shacl,
  jsonld,
  expressgEntity,
  expressgSchema,
  expressgPages,
  receiptCanonical,
  receiptDigest,
  receiptBuild,
  receiptSignatureBytes,
  receiptAttachSignature,
  receiptVerify,
  interfaceDot,
  evalExpression,
  evalCall,
  evalRulesCheck,
  evalPopulationCheck,
  evalBuiltin,
  schemaCompare,
  schemaPatch,
  IncrementalSession,
} from "../dist/runtime.js";

const SCHEMA =
  "SCHEMA demo;\nENTITY e;\n  a : STRING;\n  (*\"demo.e\" the note *)\nEND_ENTITY;\nEND_SCHEMA;\n";
const POPULATION =
  "ISO-10303-21;\nHEADER;\nFILE_NAME('x');\nENDSEC;\nDATA;\n#1=E('v');\nENDSEC;\nEND-ISO-10303-21;\n";
const REF_SCHEMA = [
  "SCHEMA demo;",
  "  ENTITY base;",
  "  END_ENTITY;",
  "  ENTITY sub SUBTYPE OF (base);",
  "    name : base;",
  "  END_ENTITY;",
  "END_SCHEMA;",
  "",
].join("\n");

test("wireSchema inventories declarations and drives the round trip", () => {
  const wire = wireSchema(SCHEMA);
  const schema = wire.schemas[0];
  assert.equal(schema.id, "demo");

  const attached = attachRemarks(wire, SCHEMA);
  const text = format(attached);
  assert.match(text, /SCHEMA demo;/);
  const stripped = format(attached, true);
  assert.match(stripped, /END_ENTITY;/);
  assert.ok(Array.isArray(check(wire)));
});

test("formatWithOptions keeps untagged remarks when noRemarks is set", () => {
  const source = [
    "SCHEMA demo;",
    "  -- untagged schema remark",
    "  ENTITY e;",
    "    a : STRING;",
    '    (*"demo.e" the note *)',
    "  END_ENTITY;",
    "  -- after entity",
    "END_SCHEMA;",
    "",
  ].join("\n");
  const attached = attachRemarks(wireSchema(source), source);

  const all = formatWithOptions(attached);
  assert.equal(all, format(attached));
  assert.ok(all.includes('(*"demo.e" the note *)'));
  assert.ok(all.includes("-- untagged schema remark"));
  assert.ok(all.includes("-- after entity"));

  // keepUntaggedRemarks is observable only with noRemarks set: the
  // full-remark form renders identically either way.
  assert.equal(formatWithOptions(attached, false, true), all);

  // noRemarks with keepUntaggedRemarks false strips both the tagged
  // descriptions and the untagged comments — format(wire, true).
  const stripped = formatWithOptions(attached, true, false);
  assert.equal(stripped, format(attached, true));
  assert.ok(!stripped.includes('(*"demo.e" the note *)'));
  assert.ok(!stripped.includes("-- untagged schema remark"));
  assert.ok(!stripped.includes("-- after entity"));
  assert.match(stripped, /SCHEMA demo;/);
  assert.match(stripped, /END_SCHEMA;/);

  // keepUntaggedRemarks keeps the source's own comments while stripping
  // the tagged descriptions.
  const kept = formatWithOptions(attached, true, true);
  assert.ok(!kept.includes('(*"demo.e" the note *)'));
  assert.ok(kept.includes("-- untagged schema remark"));
  assert.ok(kept.includes("-- after entity"));
  assert.match(kept, /SCHEMA demo;/);
  assert.match(kept, /END_SCHEMA;/);
  assert.equal(formatWithOptions(JSON.stringify(attached), true, true), kept);
});

test("parseSchema returns the compact inventory view", () => {
  const schemas = parseSchema(SCHEMA);
  assert.equal(schemas[0].name, "demo");
  assert.deepEqual(schemas[0].entities[0].attributes, ["a"]);
});

test("population parse + validate", () => {
  const population = parsePopulation(POPULATION);
  assert.deepEqual(
    new Set(population.records.map((r) => r.keyword)),
    new Set(["E"]),
  );
  const verdict = validatePopulation(["E"], POPULATION);
  assert.equal(verdict.valid, true);
  assert.equal(validatePopulation(["NotE"], POPULATION).valid, false);
});

test("flattenSchema returns the longform wire", () => {
  const repoWire = {
    schemas: [
      {
        id: "mim",
        interfaces: [
          {
            _class: "Expressir::Model::Declarations::Interface",
            kind: "USE",
            schema: { _class: "Expressir::Model::References::SimpleReference", id: "arm" },
          },
        ],
      },
      { id: "arm", interfaces: [] },
    ],
  };
  const longform = JSON.parse(flattenSchema(repoWire, "mim", "mim_long"));
  assert.equal(longform.id, "mim_long");
});

test("parsePopulationRecovering carries the envelope", () => {
  const ok = parsePopulationRecovering(POPULATION);
  assert.equal(ok.ok, true);
  assert.equal(ok.population.records[0].keyword, "E");

  const junked = POPULATION.replace(
    "ENDSEC;\nEND-ISO-10303-21;",
    "\n#9999=JUNK(%%%);\nENDSEC;\nEND-ISO-10303-21;",
  );
  const bad = parsePopulationRecovering(junked);
  assert.equal(bad.ok, false);
  assert.equal(bad.consumed_upto, bad.error.offset);
});

test("xref renders the eengine cross-reference report", () => {
  const schema = [
    "SCHEMA xg;",
    "ENTITY base; id : STRING; END_ENTITY;",
    "ENTITY product SUBTYPE OF (base); note : STRING; END_ENTITY;",
    "ENTITY holder; part : product; END_ENTITY;",
    "END_SCHEMA;",
    "",
  ].join("\n");
  const population = [
    "ISO-10303-21;",
    "HEADER;",
    "FILE_SCHEMA(('XG'));",
    "ENDSEC;",
    "DATA;",
    "#1=BASE('b1');",
    "#2=PRODUCT('p1','n');",
    "#3=HOLDER(#2);",
    "ENDSEC;",
    "END-ISO-10303-21;",
    "",
  ].join("\n");

  const report = xref(schema, population);
  assert.ok(report.startsWith("/* Schemata: XG */"), "banner");
  assert.ok(report.includes("BASE.id: 'b1'"), "inherited attr");
  assert.ok(report.includes("refs: #3<HOLDER>"), "refs");
  assert.ok(report.includes("refs: <<None>>"), "none refs");
});

test("resolve fills base_path on every reference", () => {
  const wire = wireSchema(REF_SCHEMA);
  assert.ok(!JSON.stringify(wire).includes("base_path"));
  const resolved = resolve(wire);
  assert.match(JSON.stringify(resolved), /"base_path":"source\.exp\.demo\.base"/);
});

test("concatSchema surfaces the closure; the wasm tier has no host filesystem", () => {
  const empty = concatSchema({ schemas: [] }, "mim");
  assert.deepEqual(empty.ids, []);
  assert.match(empty.artifact, /Concatenated File produced by expressir/);

  const repoWire = {
    schemas: [
      {
        id: "mim",
        file: "/x/mim.exp",
        interfaces: [
          {
            _class: "Expressir::Model::Declarations::Interface",
            kind: "USE",
            schema: { _class: "Expressir::Model::References::SimpleReference", id: "arm" },
          },
        ],
      },
      { id: "arm", file: "/x/arm.exp", interfaces: [] },
    ],
  };
  assert.throws(() => concatSchema(repoWire, "mim"), /arm\.exp/);
});

test("scanAscii reports non-ASCII runs with replacement suggestions", () => {
  assert.deepEqual(scanAscii(SCHEMA), []);
  const rows = scanAscii("SCHEMA demo; ENTITY \u00e9; END_ENTITY; END_SCHEMA;");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].match_text, "\u00e9");
  assert.equal(rows[0].char_details[0].replacement, '"000000E9"');
});

test("roundTripPopulation re-emits the exchange structure", () => {
  const text = roundTripPopulation(POPULATION);
  assert.match(text, /^ISO-10303-21;/);
  assert.match(text, /#1=E\('v'\);/);
});

test("populationWireJson carries the tagged-value wire the UOS writer consumes", () => {
  const wire = populationWireJson(POPULATION);
  assert.deepEqual(
    wire.header.map((h) => h.keyword),
    ["FILE_NAME"],
  );
  assert.equal(wire.instances["1"].keyword, "E");
  assert.deepEqual(wire.sections[0].instance_ids, ["1"]);
});

test("diffPopulation reports added, removed and changed instance ids", () => {
  assert.deepEqual(diffPopulation(POPULATION, POPULATION), {
    added: [],
    removed: [],
    changed: [],
  });
  const changed = diffPopulation(POPULATION, POPULATION.replace("E('v')", "E('w')"));
  assert.deepEqual(changed.changed, [1]);
  const added = diffPopulation(
    POPULATION,
    POPULATION.replace("ENDSEC;\nEND-ISO-10303-21;", "#2=E('w');\nENDSEC;\nEND-ISO-10303-21;"),
  );
  assert.deepEqual(added.added, [2]);
  const removed = diffPopulation(
    POPULATION.replace("ENDSEC;\nEND-ISO-10303-21;", "#2=E('w');\nENDSEC;\nEND-ISO-10303-21;"),
    POPULATION,
  );
  assert.deepEqual(removed.removed, [2]);
});

test("typePopulation types instances against the schema wire", () => {
  const wire = wireSchema(SCHEMA);
  const report = typePopulation(wire, 0, POPULATION);
  assert.deepEqual(report.results, [{ id: 1, entities: ["e"], issues: [] }]);
  assert.throws(() => typePopulation(wire, -1, POPULATION), RangeError);
});

test("validatePopulationSemantic reports clause 12 notes", () => {
  const wire = wireSchema(SCHEMA);
  assert.deepEqual(validatePopulationSemantic(wire, 0, POPULATION), { notes: [] });
  const bad = validatePopulationSemantic(wire, 0, POPULATION.replace("E('v')", "NotE('v')"));
  assert.equal(bad.notes[0].id, "p21_unknown_entity");
  assert.equal(bad.notes[0].severity, "error");
  assert.equal(bad.notes[0].instance, 1);
});

test("coverage reports documented rows over an attached wire", () => {
  const attached = attachRemarks(wireSchema(SCHEMA), SCHEMA);
  const report = coverage(attached);
  assert.equal(report.total, 2);
  assert.equal(report.documented, 1);
  assert.deepEqual(
    report.schemas[0].rows.map((r) => [r.type, r.name, r.documented]),
    [
      ["ENTITY", "e", true],
      ["ATTRIBUTE", "a", false],
    ],
  );
  const skipped = coverage(attached, ["ATTRIBUTE"]);
  assert.equal(skipped.total, 1);
  assert.equal(skipped.schemas[0].rows[1].skipped, true);
});

test("uosXml emits the clause 9 uos document", () => {
  const wire = wireSchema(SCHEMA);
  const xml = uosXml(populationWireJson(POPULATION), wire.schemas[0], {
    id: "uos1",
    schema_ref: "DEMO",
    target_namespace: "urn:example",
    prefix: "u",
  });
  assert.match(xml, /^<u:uos id="uos1" express="demo"/);
  assert.match(xml, /<u:E id="id1">/);
  assert.match(xml, /<A>v<\/A>/);
});

test("xsdXml renders a single schema wire", () => {
  const wire = wireSchema(SCHEMA);
  const xsd = xsdXml(wire.schemas[0]);
  assert.match(xsd, /^<xs:schema /);
  assert.match(xsd, /<xs:element name="e" type="e">/);
  assert.match(xsd, /<xs:element name="a" type="xs:string">/);
});

test("lspSymbols returns the document-symbol rows", () => {
  const rows = lspSymbols(SCHEMA);
  assert.deepEqual(
    rows.map((r) => [r.name, r.kind]),
    [
      ["demo", 3],
      ["e", 5],
      ["a", 8],
    ],
  );
  const e = rows[1];
  assert.equal(SCHEMA.slice(e.sel_start, e.sel_start + e.sel_len), "e");
});

test("lspInventory resolves declarations and references", () => {
  const inventory = lspInventory(REF_SCHEMA);
  assert.deepEqual(
    inventory.declarations.map((d) => d.id),
    ["demo", "base", "sub", "name"],
  );
  const base = inventory.declarations.find((d) => d.id === "base");
  assert.equal(base.path, "document.exp.demo.base");
  const refs = inventory.references.filter((r) => r.id === "base");
  assert.ok(refs.length >= 2);
  for (const ref of refs) {
    assert.equal(ref.base_path, base.path);
  }
});

test("lspRenameEdits covers the declaration and its references", () => {
  const edits = lspRenameEdits(REF_SCHEMA, "document.exp.demo.base");
  const starts = [...REF_SCHEMA.matchAll(/\bbase\b/gi)].map((m) => m.index);
  assert.deepEqual(
    edits.map((e) => e.sel_start),
    starts,
  );
  assert.ok(edits.every((e) => e.sel_len === 4));
  assert.deepEqual(lspRenameEdits(REF_SCHEMA, "document.exp.demo.missing"), []);
});

test("scanRemarks returns the remark rows and the annotation forms", () => {
  const source = [
    "SCHEMA demo;",
    '  (*"demo.e" the note *)',
    "  -- a tail remark",
    "END_SCHEMA;",
    "",
  ].join("\n");
  const rows = scanRemarks(source);
  assert.deepEqual(
    rows.map((r) => [r.format, r.tag, r.text, r.line]),
    [
      ["embedded", "demo.e", "the note", 2],
      ["tail", null, "a tail remark", 3],
    ],
  );
  assert.equal(
    source.slice(rows[0].position, rows[0].end_position),
    '(*"demo.e" the note *)',
  );
  assert.equal(
    source.slice(rows[1].position, rows[1].end_position),
    "-- a tail remark",
  );

  const annotated = scanRemarks(
    "SCHEMA demo;\n  --- a schema annotation\nEND_SCHEMA;\n",
    true,
  );
  assert.equal(annotated.length, 1);
  assert.equal(annotated[0].format, "tail_annotation");
  assert.equal(annotated[0].text, "a schema annotation");
  assert.equal(annotated[0].tag, null);
});

test("uosParse reads a clause 9 uos document against a schema node", () => {
  const source =
    "SCHEMA demo;\n  ENTITY thing;\n    label : STRING;\n  END_ENTITY;\nEND_SCHEMA;\n";
  const schema = wireSchema(source).schemas[0];
  const uos =
    '<ep:uos id="uos01" express="demo" xmlns:ep="URN:demo">' +
    '<ep:thing id="id1"><Label>gadget</Label></ep:thing>' +
    "</ep:uos>";
  const population = uosParse(uos, schema);
  assert.deepEqual(population.instances, [
    { id: 1, records: [{ keyword: "THING", params: ["gadget"] }] },
  ]);
  assert.throws(() => uosParse("<wrong_root/>", schema), /not a uos document/);
});

test("documentParse reads an iso_10303_28 envelope", () => {
  const inline =
    "SCHEMA demo; ENTITY thing; label : STRING; END_ENTITY; END_SCHEMA;";
  const xml =
    "<iso_10303_28>" +
    `<express id="x1" schema_name="demo">${inline}</express>` +
    '<uos schema="x1"><thing id="id1"><Label>gadget</Label></thing></uos>' +
    "</iso_10303_28>";
  const document = documentParse(xml);
  assert.deepEqual(document.express, [
    { id: "x1", schema_name: "demo", source: inline },
  ]);
  assert.deepEqual(document.units.x1.instances, [
    { id: 1, records: [{ keyword: "THING", params: ["gadget"] }] },
  ]);
  assert.throws(
    () => documentParse("<wrong_root/>"),
    /not an iso_10303_28 document/,
  );
});

test("jsonSchema renders a JSON Schema 2020-12 document from a schema node", () => {
  const source = [
    "SCHEMA demo;",
    "  TYPE color = ENUMERATION OF (red, green);",
    "  END_TYPE;",
    "  ENTITY thing;",
    "    label : STRING;",
    "    tint : color;",
    "  END_ENTITY;",
    "END_SCHEMA;",
    "",
  ].join("\n");
  const document = jsonSchema(wireSchema(source).schemas[0]);
  assert.equal(
    document.$schema,
    "https://json-schema.org/draft/2020-12/schema",
  );
  assert.equal(document.$id, "https://expressir.org/json-schema/demo");
  assert.equal(document.title, "demo");
  assert.deepEqual(document.$defs.color, {
    type: "string",
    enum: ["red", "green"],
  });
  assert.equal(document.$defs.thing.type, "object");
  assert.equal(document.$defs.thing.properties.label.type, "string");
  assert.deepEqual(document.anyOf, [{ $ref: "#/$defs/thing" }]);
  assert.throws(() => jsonSchema("{not json"), /schema json/);
});

const SHACL_FIXTURES = [
  "annex_h_schema",
  "battery_passport",
  "constructs",
  "cross_schema_use",
  "ifc_sample",
  "managed_model_sample",
];
const SHACL_CUSTOM_BASE = "https://example.org/x#";
const here = dirname(fileURLToPath(import.meta.url));
// The golden outputs are Ruby-generated LF text; normalize a CRLF
// checkout (or a Windows-authored copy) before the byte comparisons.
const readLf = (path) => readFileSync(path, "utf8").replace(/\r\n/g, "\n");

test("shacl and jsonld match the Ruby canonical fixtures", () => {
  const dir = join(here, "fixtures", "shacl");
  const golden = (stem, suffix) => readLf(join(dir, `${stem}.${suffix}`));
  for (const stem of SHACL_FIXTURES) {
    const source = readLf(join(dir, `${stem}.exp`));
    const wire = wireSchema(source);
    const schema = wire.schemas[0];
    assert.equal(shacl(wire), golden(stem, "turtle"), stem);
    assert.equal(shacl(wire, SHACL_CUSTOM_BASE), golden(stem, "custom.turtle"), stem);
    assert.equal(shacl(wire, null, "jsonld"), golden(stem, "jsonld"), stem);
    assert.equal(
      shacl(wire, SHACL_CUSTOM_BASE, "jsonld"),
      golden(stem, "custom.jsonld"),
      stem,
    );
    assert.equal(
      shacl(wire, SHACL_CUSTOM_BASE, "jsonld", false),
      golden(stem, "custom.compact.jsonld"),
      stem,
    );
    assert.equal(shacl(wire, null, "context"), golden(stem, "context.json"), stem);
    assert.equal(
      shacl(wire, SHACL_CUSTOM_BASE, "context"),
      golden(stem, "custom.context.json"),
      stem,
    );
    assert.equal(
      shacl(wire, SHACL_CUSTOM_BASE, "context", false),
      golden(stem, "custom.context.compact.json"),
      stem,
    );
    assert.equal(jsonld(wire), golden(stem, "context.json"), stem);
    if (stem !== "cross_schema_use") {
      assert.equal(shacl(schema), golden(stem, "turtle"), stem);
      assert.equal(jsonld(schema), golden(stem, "context.json"), stem);
    }
  }
});

test("shacl resolves USE FROM interfaces over an ExpFile wire", () => {
  const source =
    "SCHEMA user;\n  USE FROM base;\n  ENTITY e;\n    length : measure;\n  END_ENTITY;\nEND_SCHEMA;\n" +
    "SCHEMA base;\n  TYPE measure = REAL;\n  END_TYPE;\nEND_SCHEMA;\n";
  const wire = wireSchema(source);
  assert.ok(
    shacl(wire).includes("sh:path ex:length ;\n        sh:datatype xsd:double"),
  );
  assert.ok(
    shacl(wire.schemas[0]).includes("sh:path ex:length ;\n        sh:class ex:measure"),
  );
});

test("shacl options and errors cover baseIri, format and pretty", () => {
  const source = [
    "SCHEMA demo;",
    "  TYPE color = ENUMERATION OF (red, green);",
    "  END_TYPE;",
    "  ENTITY thing;",
    "    label : STRING;",
    "    tint : color;",
    "  END_ENTITY;",
    "END_SCHEMA;",
    "",
  ].join("\n");
  const schema = wireSchema(source).schemas[0];
  const turtle = shacl(schema);
  assert.ok(turtle.startsWith("@prefix ex: <https://expressir.org/owl/demo#> ."));
  assert.ok(turtle.includes("ex:thingShape a sh:NodeShape"));
  assert.ok(turtle.includes('sh:in ( "red" "green" )'));
  const custom = shacl(schema, SHACL_CUSTOM_BASE);
  assert.ok(custom.startsWith("@prefix ex: <https://example.org/x#> ."));
  assert.equal(shacl(schema, null, "turtle"), turtle);
  assert.equal(shacl(schema, null, "TURTLE"), turtle);
  assert.equal(shacl(schema, undefined, null), turtle);

  const shapes = JSON.parse(shacl(schema, SHACL_CUSTOM_BASE, "jsonld"));
  assert.equal(shapes["@context"].ex, SHACL_CUSTOM_BASE);
  assert.equal(shapes["@graph"][0]["@id"], "ex:thingShape");
  const compact = shacl(schema, null, "jsonld", false);
  assert.ok(!compact.includes("\n"));
  assert.deepEqual(JSON.parse(compact), JSON.parse(shacl(schema, null, "jsonld")));

  const context = JSON.parse(shacl(schema, null, "context"));
  assert.equal(context["@context"]["@vocab"], "https://expressir.org/owl/demo#");
  assert.equal(context["@context"].tint, "ex:tint");
  assert.equal(jsonld(schema), shacl(schema, null, "context"));
  const compactContext = jsonld(schema, SHACL_CUSTOM_BASE, false);
  assert.ok(!compactContext.includes("\n"));
  assert.equal(JSON.parse(compactContext)["@context"].ex, SHACL_CUSTOM_BASE);

  assert.throws(() => shacl(schema, null, "yaml"), /unsupported format 'yaml'/);
  assert.throws(() => shacl("{not json"), /schema json/);
  assert.throws(() => jsonld("{not json"), /schema json/);
});

test("owl renders OWL 2 Turtle with the default and an explicit base IRI", () => {
  const source =
    "SCHEMA demo;\n  ENTITY thing;\n    label : STRING;\n  END_ENTITY;\nEND_SCHEMA;\n";
  const schema = wireSchema(source).schemas[0];
  const turtle = owl(schema);
  assert.ok(turtle.startsWith("@prefix ex: <https://expressir.org/owl/demo#> ."));
  assert.ok(turtle.includes("ex:thing"));
  const custom = owl(schema, "https://example.org/x#");
  assert.ok(custom.startsWith("@prefix ex: <https://example.org/x#> ."));
  assert.throws(() => owl("{not json"), /schema json/);
});

test("interfaceDot renders the interface dependency graph", () => {
  const two = [
    "SCHEMA base; ENTITY b; END_ENTITY; END_SCHEMA;",
    "SCHEMA user_schema; USE FROM base; ENTITY u; END_ENTITY; END_SCHEMA;",
    "",
  ].join("\n");
  const resolved = resolve(wireSchema(two));
  const dot = interfaceDot(resolved, 1);
  assert.match(dot, /^\/\/ -\*- Mode: Dot -\*-/);
  assert.match(dot, /\/\/    \d+\.\d+\.\d+\n/);
  assert.ok(dot.includes("digraph interfaces {"));
  assert.ok(dot.includes("edge [color=blue];"));
  assert.ok(dot.includes("edge [color=green];"));
  assert.ok(dot.includes("user_schema -> base [arrowhead=normal];"));

  const useOnly = interfaceDot(resolved, 1, {
    iface: "use",
    uf_color: "red",
    version: "9.9.9",
  });
  assert.ok(useOnly.includes("//    9.9.9\n"));
  assert.ok(useOnly.includes("edge [color=red];"));
  assert.ok(!useOnly.includes("edge [color=green];"));

  assert.throws(
    () => interfaceDot(resolved, 1, { iface: "sideways" }),
    /iface/,
  );
  assert.throws(() => interfaceDot(resolved, -1), RangeError);
  assert.throws(() => interfaceDot("not json", 0), /repository json/);
});

test("evalExpression evaluates expression nodes against a gate variable map", () => {
  const integer = (value) => ({
    _class: "Expressir::Model::Literals::Integer",
    value: String(value),
  });
  const binary = (operator, operand1, operand2) => ({
    _class: "Expressir::Model::Expressions::BinaryExpression",
    operator,
    operand1,
    operand2,
  });
  assert.equal(evalExpression(binary("ADDITION", integer(3), integer(4))), 7);
  const variable = {
    _class: "Expressir::Model::References::SimpleReference",
    id: "x",
  };
  assert.equal(
    evalExpression(binary("ADDITION", variable, integer(2)), { x: 5 }),
    7,
  );
  assert.deepEqual(
    evalExpression(binary("LESS_THAN", integer(3), integer(4))),
    { logical: "TRUE" },
  );
  assert.throws(
    () => evalExpression(binary("ADDITION", variable, integer(2))),
    /unbound identifier 'x'/,
  );
});

test("evalCall calls schema functions and falls through to builtins", () => {
  const source = [
    "SCHEMA demo;",
    "  FUNCTION add(a : INTEGER; b : INTEGER) : INTEGER;",
    "    RETURN (a + b);",
    "  END_FUNCTION;",
    "END_SCHEMA;",
    "",
  ].join("\n");
  const schema = wireSchema(source).schemas[0];
  assert.equal(evalCall(schema, "add", [3, 4]), 7);
  assert.equal(evalCall(schema, "ABS", [-5]), 5);
  assert.throws(() => evalCall(schema, "mystery_fn", [1]), /MYSTERY_FN/);
});

test("evalRulesCheck checks a population's WHERE rules", () => {
  const source = [
    "SCHEMA eval_rules_gate;",
    "  ENTITY base;",
    "    code : INTEGER;",
    "  END_ENTITY;",
    "  ENTITY node SUBTYPE OF (base);",
    "    label : STRING;",
    "  WHERE",
    "    named : label <> '';",
    "    check_code : code > 0;",
    "  END_ENTITY;",
    "END_SCHEMA;",
    "",
  ].join("\n");
  const schema = wireSchema(source).schemas[0];
  const population = {
    instances: [
      { id: 1, records: [{ keyword: "NODE", params: [{ number: "5" }, "a"] }] },
      { id: 2, records: [{ keyword: "NODE", params: [{ number: "0" }, ""] }] },
    ],
  };
  const report = evalRulesCheck(schema, population);
  assert.deepEqual(report.results, [
    { instance: "#1", rule_id: "named", status: "pass", message: null },
    { instance: "#1", rule_id: "check_code", status: "pass", message: null },
    {
      instance: "#2",
      rule_id: "named",
      status: "fail",
      message: "#2: node.named",
    },
    {
      instance: "#2",
      rule_id: "check_code",
      status: "fail",
      message: "#2: node.check_code",
    },
  ]);
  assert.throws(() => evalRulesCheck(schema, "{}"), /population json/);
});

test("evalPopulationCheck reports population-scale findings", () => {
  const source = [
    "SCHEMA pop_demo;",
    "  ENTITY base ABSTRACT SUPERTYPE;",
    "    code : INTEGER;",
    "  END_ENTITY;",
    "  ENTITY material SUBTYPE OF (base);",
    "    UNIQUE u1 : code;",
    "    WHERE nonneg : code >= 0;",
    "  END_ENTITY;",
    "  ENTITY special SUBTYPE OF (material);",
    "  END_ENTITY;",
    "  ENTITY document SUBTYPE OF (base);",
    "    text : STRING;",
    "  END_ENTITY;",
    "END_SCHEMA;",
    "",
  ].join("\n");
  const schema = wireSchema(source).schemas[0];
  const duplicate = {
    instances: [
      {
        id: 1,
        records: [{ keyword: "MATERIAL", params: [{ number: "9" }] }],
      },
      {
        id: 2,
        records: [{ keyword: "SPECIAL", params: [{ number: "9" }] }],
      },
    ],
  };
  const report = evalPopulationCheck(schema, duplicate);
  assert.deepEqual(report.findings, [
    {
      kind: "unique",
      instance: "#2",
      rule_id: "u1",
      message: "#2: UNIQUE 'u1' duplicates #1 (9.2.2.1)",
    },
  ]);
  const clean = {
    instances: [
      {
        id: 1,
        records: [{ keyword: "MATERIAL", params: [{ number: "5" }] }],
      },
    ],
  };
  assert.deepEqual(evalPopulationCheck(schema, clean), { findings: [] });
  assert.throws(() => evalPopulationCheck(schema, "not json"), /population json/);
});

test("evalBuiltin evaluates builtins in the gate encoding", () => {
  assert.equal(evalBuiltin("ABS", [-5]), 5);
  assert.deepEqual(evalBuiltin("ODD", [7]), { logical: "TRUE" });
  assert.throws(() => evalBuiltin("NO_SUCH_BUILTIN", [1]), /NO_SUCH_BUILTIN/);
  assert.throws(() => evalBuiltin("ABS", "not json"), /arguments json/);
});

const COMPARE_BASE =
  "SCHEMA demo;\n  ENTITY part;\n    name : STRING;\n  END_ENTITY;\nEND_SCHEMA;\n";
const COMPARE_REVISED =
  "SCHEMA demo;\n  ENTITY part;\n    name : STRING;\n    code : INTEGER;\n  END_ENTITY;\n  ENTITY bundle;\n  END_ENTITY;\nEND_SCHEMA;\n";

test("schemaCompare diffs two schema nodes into the delta envelope", () => {
  const base = wireSchema(COMPARE_BASE).schemas[0];
  const revised = wireSchema(COMPARE_REVISED).schemas[0];
  const { deltas } = schemaCompare(base, revised);
  assert.deepEqual(
    deltas.map((d) => [d.op, d.path]),
    [
      ["added", "demo.bundle"],
      ["changed", "demo.part"],
      ["added", "demo.part.code"],
    ],
  );
  assert.equal(deltas[0].node.id, "bundle");
  assert.equal(deltas[2].node.id, "code");

  const removed = schemaCompare(revised, base);
  assert.deepEqual(
    removed.deltas.map((d) => [d.op, d.path]),
    [
      ["removed", "demo.bundle"],
      ["changed", "demo.part"],
      ["removed", "demo.part.code"],
    ],
  );
  assert.equal(removed.deltas[0].node, null);
  assert.equal(removed.deltas[1].node.id, "part");
  assert.equal(removed.deltas[2].node, null);
  assert.throws(() => schemaCompare("not json", revised), /base json/);
});

test("schemaPatch applies the compare envelope to the base schema", () => {
  const base = wireSchema(COMPARE_BASE).schemas[0];
  const revised = wireSchema(COMPARE_REVISED).schemas[0];
  const patched = schemaPatch(base, schemaCompare(base, revised));
  assert.equal(patched.id, "demo");
  assert.deepEqual(
    patched.entities.map((entity) => entity.id),
    ["part", "bundle"],
  );
  const part = patched.entities.find((entity) => entity.id === "part");
  assert.deepEqual(
    part.attributes.map((attribute) => attribute.id),
    ["name", "code"],
  );
  assert.deepEqual(schemaPatch(base, schemaCompare(base, base)), base);
  assert.throws(() => schemaPatch(base, "not json"), /deltas json/);
});

const SESSION_SCHEMA =
  "SCHEMA demo;\n  ENTITY e;\n    a : STRING;\n  END_ENTITY;\nEND_SCHEMA;\n";

test("IncrementalSession parses, applies edits and exposes the model wire", () => {
  const session = new IncrementalSession(SESSION_SCHEMA);
  try {
    assert.equal(session.closed, false);
    assert.deepEqual(session.wire(), wireSchema(SESSION_SCHEMA));

    // Insert an attribute before END_ENTITY; the edited wire matches a
    // fresh parse of the edited source.
    const at = SESSION_SCHEMA.indexOf("  END_ENTITY;");
    const insert = "    b : INTEGER;\n";
    const editedSource =
      SESSION_SCHEMA.slice(0, at) + insert + SESSION_SCHEMA.slice(at);
    assert.deepEqual(session.applyEdit(at, at, insert), { ok: true });
    const edited = session.wire();
    assert.deepEqual(edited, wireSchema(editedSource));
    assert.deepEqual(
      edited.schemas[0].entities[0].attributes.map((attribute) => attribute.id),
      ["a", "b"],
    );
  } finally {
    session.close();
  }
});

test("IncrementalSession reports a failed edit and recovers on the next edit", () => {
  const session = new IncrementalSession(SESSION_SCHEMA);
  try {
    // Drop the final semicolon: the edited source no longer parses, the
    // session holds no tree, and wire() throws until a repair lands.
    const semi = SESSION_SCHEMA.lastIndexOf(";");
    const broken = session.applyEdit(semi, semi + 1, "");
    assert.equal(broken.ok, false);
    assert.equal(typeof broken.error, "string");
    assert.ok(broken.error.length > 0);
    assert.throws(() => session.wire(), /session has no tree/);

    // The repairing edit re-seeds from a full parse of the restored source.
    assert.deepEqual(session.applyEdit(semi, semi, ";"), { ok: true });
    assert.deepEqual(session.wire(), wireSchema(SESSION_SCHEMA));
  } finally {
    session.close();
  }
});

test("IncrementalSession rejects bad spans, unparsable sources and a closed session", () => {
  const session = new IncrementalSession(SESSION_SCHEMA);
  try {
    assert.throws(() => session.applyEdit(-1, 0, "x"), RangeError);
    assert.throws(() => session.applyEdit(0, 1.5, "x"), RangeError);
    assert.throws(
      () =>
        session.applyEdit(SESSION_SCHEMA.length + 1, SESSION_SCHEMA.length + 1, "x"),
      /out of bounds/,
    );
    assert.throws(() => session.applyEdit(5, 2, "x"), /out of bounds/);
    // The rejected spans left the session untouched.
    assert.deepEqual(session.wire(), wireSchema(SESSION_SCHEMA));
  } finally {
    session.close();
  }

  // A span splitting a UTF-8 character throws and leaves the session
  // untouched.
  const multibyte = "SCHEMA demo;\n-- Příliš\nEND_SCHEMA;\n";
  const multibyteSession = new IncrementalSession(multibyte);
  try {
    const split =
      Buffer.byteLength(multibyte.slice(0, multibyte.indexOf("ř")), "utf8") + 1;
    assert.throws(() => multibyteSession.applyEdit(split, split + 1, "x"), /UTF-8/);
    assert.deepEqual(multibyteSession.wire(), wireSchema(multibyte));
  } finally {
    multibyteSession.close();
  }

  const guard = new IncrementalSession(SESSION_SCHEMA);
  assert.equal(guard.closed, false);
  guard.close();
  assert.equal(guard.closed, true);
  guard.close(); // idempotent
  assert.throws(() => guard.applyEdit(0, 0, ""), /closed/);
  assert.throws(() => guard.wire(), /closed/);

  assert.throws(() => new IncrementalSession("not express at all"), /Failed/);
});


const EXPRESSG_FIXTURES = join(
  dirname(fileURLToPath(import.meta.url)),
  "fixtures",
  "expressg",
);

function expressgSource(stem) {
  return readFileSync(join(EXPRESSG_FIXTURES, `${stem}.exp`), "utf8");
}

function assertExpressgGolden(actual, name) {
  assert.equal(actual + "\n", readFileSync(join(EXPRESSG_FIXTURES, name), "utf8"), name);
}

function expressgWire(stem, attach = true) {
  const source = expressgSource(stem);
  const wire = wireSchema(source);
  return attach ? attachRemarks(wire, source) : wire;
}

test("expressgEntity renders the Ruby-canonical entity DIM 0.2 documents", () => {
  for (const stem of ["annex_j1", "annex_j2", "annex_j3", "annex_j4"]) {
    assertExpressgGolden(expressgEntity(expressgWire(stem)), `${stem}.entity.json`);
  }
  for (const stem of [
    "features",
    "decl",
    "simples",
    "annex_d_branches",
    "annex_d_constraints",
  ]) {
    assertExpressgGolden(expressgEntity(expressgWire(stem)), `${stem}.entity.json`);
  }
  const example = expressgWire("j_example1");
  assertExpressgGolden(expressgEntity(example, "top"), "j_example1.entity.json");
  const top = example.schemas.find((schema) => schema.id === "top");
  assertExpressgGolden(expressgEntity(top), "lone_example1_top.entity.json");
  const annex = expressgWire("annex_j1");
  assertExpressgGolden(expressgEntity(annex.schemas[0]), "lone_j1.entity.json");

  const simples = expressgWire("simples");
  assertExpressgGolden(
    expressgEntity(simples, null, { title: false, description: false }),
    "simples.no_title.json",
  );
  assertExpressgGolden(
    expressgEntity(simples, null, {
      title: "Custom title",
      description: "Custom desc",
    }),
    "simples.custom_title.json",
  );
  // A JSON string wire and an object wire are equivalent; false omits
  // the title while an explicit empty string keeps it.
  const custom = expressgEntity(simples, null, { title: "Custom title", description: "Custom desc" });
  assert.equal(custom, expressgEntity(JSON.stringify(simples), null, { title: "Custom title", description: "Custom desc" }));
  assert.equal(JSON.parse(custom).title, "Custom title");
  assert.equal("title" in JSON.parse(expressgEntity(simples, null, { title: false })), false);
  assert.equal(JSON.parse(expressgEntity(simples, null, { title: "", description: null })).title, "");
});

test("expressgSchema renders the Ruby-canonical schema-level DIM 0.2 documents", () => {
  const example = expressgWire("j_example1");
  assertExpressgGolden(expressgSchema(example), "j_example1.schema.json");
  assertExpressgGolden(expressgSchema(example, "geom"), "j_example1.schema_geom.json");
  assertExpressgGolden(
    expressgSchema(example, null, { title: false, description: false }),
    "j_example1.schema_no_text.json",
  );
  const top = example.schemas.find((schema) => schema.id === "top");
  assertExpressgGolden(expressgSchema(top), "lone_example1_top.schema.json");
  assertExpressgGolden(
    expressgSchema(expressgWire("j_example2")),
    "j_example2.schema.json",
  );
  const unloaded = expressgWire("schema_unloaded");
  assertExpressgGolden(expressgSchema(unloaded), "schema_unloaded.json");
  assertExpressgGolden(
    expressgSchema(unloaded, null, { graph_id: "custom-graph" }),
    "schema_unloaded.custom_graph.json",
  );
});

test("expressgPages renders the Ruby-canonical page DIM 0.2 documents", () => {
  const annex = expressgWire("annex_j1");
  assertExpressgGolden(expressgPages(annex), "annex_j1.pages_default.json");
  assertExpressgGolden(
    expressgPages(annex, null, { max_nodes: 2 }),
    "annex_j1.pages_max2.json",
  );
  assertExpressgGolden(
    expressgPages(annex, null, { max_nodes: 2, include_schema_level: true }),
    "annex_j1.pages_max2_schema.json",
  );

  const setTheory = expressgWire("set_theory_schema");
  assertExpressgGolden(expressgPages(setTheory), "set_theory.pages.json");
  assertExpressgGolden(
    expressgPages(expressgWire("remark_app"), "app"),
    "pages_schema_remarks.json",
  );
  assertExpressgGolden(expressgPages(expressgWire("anchors")), "pages_anchors.json");
  assertExpressgGolden(
    expressgPages(expressgWire("duplicate")),
    "pages_duplicate_local.json",
  );

  const auto = JSON.parse(expressgPages(setTheory, null, { plan: "auto" }));
  assert.equal(auto.length, 1);
  assert.equal(auto[0].graph.id, "schema-set_theory_schema-page-1");
  assert.deepEqual(JSON.parse(expressgPages(annex, null, { plan: "remarks" })), []);
  // Without attached remarks the same wire takes the automatic plan.
  const unattached = expressgWire("set_theory_schema", false);
  const autoDocs = JSON.parse(expressgPages(unattached));
  assert.equal(autoDocs.length, 1);
  assert.equal(autoDocs[0].graph.id, "schema-set_theory_schema-page-1");
});

test("expressg options and errors follow the engine contract", () => {
  const wire = expressgWire("annex_j1");
  for (const func of [expressgEntity, expressgSchema, expressgPages]) {
    assert.throws(() => func(wire, "nope"), /no schema 'nope'/);
    assert.throws(() => func("{not json"), /wire json/);
    assert.throws(() => func(wire, null, "{not json"), /options json/);
  }
  for (const func of [expressgEntity, expressgSchema]) {
    assert.throws(() => func(wire, null, { title: 5 }), /options json: title/);
  }
  assert.throws(() => expressgEntity({ schemas: [] }), /no schema in the wire/);
  assert.throws(() => expressgPages(wire, null, { max_nodes: -1 }), /max_nodes/);
  assert.throws(
    () => expressgPages(wire, null, { include_schema_level: "yes" }),
    /include_schema_level/,
  );
  assert.throws(() => expressgPages(wire, null, { plan: "magic" }), /options json: plan/);
  assert.throws(() => expressgSchema(wire, null, { graph_id: 5 }), /graph_id/);
});

test("the wasm surface exposes EXPRESS-G DIM emission only (no etassia renderer)", () => {
  assert.equal(typeof runtime.expressgEntity, "function");
  assert.equal(typeof runtime.expressgSchema, "function");
  assert.equal(typeof runtime.expressgPages, "function");
  // SVG rendering executes an external etassia executable, which the
  // wasm surface cannot do: it is exposed on the native tiers only.
  assert.equal(typeof runtime.expressgRender, "undefined");
});

// --- SARIF 2.1.0 and clause-cited validation receipts (expressir#1102) ---

const SARIF_TOOL_VERSION = "2.5.54";

const wireWithFile = (source, path) => {
  const wire = wireSchema(source);
  wire.schemas[0].file = path;
  return wire;
};

test("checkSarif matches the Ruby canonical fixtures", () => {
  const dir = join(here, "fixtures", "sarif");
  for (const stem of ["clean_schema", "constructs", "rich_violations", "unresolved_use"]) {
    const source = readLf(join(dir, `${stem}.exp`));
    const wire = wireWithFile(source, `${stem}.exp`);
    const sources = { [`${stem}.exp`]: source };
    const sarif = checkSarif(wire, null, null, {
      toolVersion: SARIF_TOOL_VERSION,
      sources,
    });
    assert.equal(sarif, readLf(join(dir, `${stem}.sarif`)), stem);
    const noded = checkSarif(wire, null, null, {
      toolVersion: SARIF_TOOL_VERSION,
      sources,
      nodeRegions: true,
    });
    assert.equal(noded, readLf(join(dir, `${stem}.nodes.sarif`)), stem);
    assert.equal(
      checkSarif(wire, check(wire), null, {
        toolVersion: SARIF_TOOL_VERSION,
        sources,
      }),
      sarif,
    );
  }
  const source = readLf(join(dir, "dialect_1994.exp"));
  const wire = wireWithFile(source, "dialect_1994.exp");
  const sources = { "dialect_1994.exp": source };
  assert.equal(
    checkSarif(wire, null, "1994", { toolVersion: SARIF_TOOL_VERSION, sources }),
    readLf(join(dir, "dialect_1994.1994.sarif")),
  );
  assert.equal(
    checkSarif(wire, null, "1994", {
      toolVersion: SARIF_TOOL_VERSION,
      sources,
      nodeRegions: true,
    }),
    readLf(join(dir, "dialect_1994.1994.nodes.sarif")),
  );
});

test("checkSarif options and errors", () => {
  const source =
    "SCHEMA demo; USE FROM missing_schema; ENTITY e; x : STRING; END_ENTITY; END_SCHEMA;\n";
  const wire = wireWithFile(source, "demo.exp");
  const compact = checkSarif(wire, null, null, {
    toolVersion: "9.9.9",
    sources: { "demo.exp": source },
    pretty: false,
    nodeRegions: true,
  });
  assert.ok(!compact.includes("\n"));
  const doc = JSON.parse(compact);
  assert.equal(doc.runs[0].tool.driver.version, "9.9.9");
  assert.equal(
    doc.runs[0].results[0].locations[0].physicalLocation.region.startLine,
    1,
  );
  assert.ok(checkSarif(wire, null, "1994", { pretty: false }).length > 0);
  assert.throws(() => checkSarif("{not json"));
  assert.throws(() => checkSarif(wire, "{not json"));
});

const RECEIPT_CASES = [
  ["clean_schema", ["clean_schema"], null],
  ["constructs", ["constructs"], null],
  ["dialect_1994", ["dialect_1994"], "10303-11:1994"],
  ["rich_violations", ["rich_violations"], null],
  ["two_files", ["clean_schema", "unresolved_use"], null],
  ["unresolved_use", ["unresolved_use"], null],
];

const receiptDir = () => join(here, "fixtures", "receipt");

test("receipts match the Ruby canonical fixtures byte for byte", () => {
  const dir = receiptDir();
  for (const [stem, names, dialect] of RECEIPT_CASES) {
    const goldenText = readLf(join(dir, `${stem}.receipt.json`));
    const version = JSON.parse(goldenText).tool.version;
    const files = names.map((name) => ({
      path: `${name}.exp`,
      source: readLf(join(dir, `${name}.exp`)),
    }));
    const receipt = receiptBuild(files, { dialect, toolVersion: version });
    assert.equal(receiptCanonical(receipt), goldenText, stem);
    const report = receiptVerify(goldenText, { files });
    assert.equal(
      receiptCanonical(report),
      readLf(join(dir, `${stem}.verify.json`)),
      stem,
    );
  }
});

test("receipt canonical, digest and clause citations", () => {
  assert.equal(
    receiptCanonical({ b: 1, a: [{ z: 0, y: 1 }] }),
    '{"a":[{"y":1,"z":0}],"b":1}',
  );
  assert.equal(receiptDigest({ b: 1, a: 2 }), receiptDigest({ a: 2, b: 1 }));
  assert.equal(
    receiptDigest({ b: 1, a: 2 }),
    "d3626ac30a87e6f7a6428233b3c68299976865fa5508e4267c5415c76af7a772",
  );
  const source =
    "SCHEMA demo;\n  USE FROM missing_schema;\n  ENTITY e; x : STRING; END_ENTITY;\nEND_SCHEMA;\n";
  const receipt = receiptBuild([{ path: "demo.exp", source }], {
    toolVersion: "9.9.9",
  });
  const finding = receipt.findings[0];
  assert.equal(finding.id, "check_unresolved_ref");
  assert.equal(finding.clause, "10.2, 12.7.1");
  assert.equal(finding.line, 2);
  assert.equal(finding.column, 3);
  assert.equal(finding.path, "demo.exp");
  assert.deepEqual(receipt.summary, {
    errors: 2,
    warnings: 0,
    notes: 0,
    total: 2,
    ok: false,
  });
  const unsigned = { ...receipt };
  delete unsigned.receipt_digest;
  assert.equal(receiptDigest(unsigned), receipt.receipt_digest);
  assert.throws(() => receiptCanonical("{not json"));
  assert.throws(() => receiptBuild([]));
  assert.throws(() => receiptBuild([{ path: "demo.exp", source }], { dialect: "bogus" }));
});

test("receipt signing boundary and verification errors", () => {
  const dir = receiptDir();
  const goldenText = readLf(join(dir, "unresolved_use.receipt.json"));
  const receipt = JSON.parse(goldenText);
  const files = [
    { path: "unresolved_use.exp", source: readLf(join(dir, "unresolved_use.exp")) },
  ];
  assert.equal(receiptSignatureBytes(receipt), goldenText);
  const signature = Buffer.alloc(64).toString("base64");
  const signed = receiptAttachSignature(receipt, signature);
  assert.deepEqual(signed.signature, { alg: "ed25519", value: signature });
  assert.equal(receiptSignatureBytes(signed), goldenText);

  const verified = receiptVerify(signed, { files, signatureValid: true });
  assert.equal(verified.verified, true);
  assert.equal(verified.checks.signature, "verified");
  assert.equal(verified.checks.receipt_digest, "ok");
  assert.equal(verified.checks.findings, "match");
  assert.equal(verified.checks.summary, "match");

  const rejected = receiptVerify(signed, { files, signatureValid: false });
  assert.equal(rejected.verified, false);
  assert.equal(rejected.checks.signature, "invalid");

  const noKey = receiptVerify(signed, { files });
  assert.equal(noKey.checks.signature, "missing_key");

  const unsigned = receiptVerify(goldenText, { files, verifySignature: true });
  assert.equal(unsigned.checks.signature, "unsigned");

  const missing = receiptVerify(goldenText);
  assert.equal(missing.checks.files[0].status, "missing");
  assert.equal(missing.checks.findings, "skipped");

  const tampered = JSON.parse(goldenText);
  tampered.findings[0].message = "rewritten";
  const report = receiptVerify(tampered, { files });
  assert.equal(report.verified, false);
  assert.equal(report.checks.receipt_digest, "mismatch");
  assert.equal(report.checks.findings, "mismatch");

  assert.throws(() => receiptVerify("{not json"));
  assert.throws(() => receiptAttachSignature("{not json", signature));
});
