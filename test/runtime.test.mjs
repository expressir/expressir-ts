import test from "node:test";
import assert from "node:assert/strict";
import {
  wireSchema,
  parseSchema,
  attachRemarks,
  format,
  check,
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
