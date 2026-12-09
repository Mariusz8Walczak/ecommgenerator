import YAML from "yaml";
import type { Manifest } from "./schema.js";
import { canonicalize, ManifestValidationError } from "./canonicalize.js";

const stripBom = (t: string): string => (t.charCodeAt(0) === 0xfeff ? t.slice(1) : t);

/** YAML 1.2 core schema: dates stay strings, no custom tags, duplicate keys are errors. */
export function parseYaml(text: string): unknown {
  const doc = YAML.parseDocument(stripBom(text), { schema: "core", uniqueKeys: true, prettyErrors: true, merge: false });
  if (doc.errors.length) {
    throw new ManifestValidationError(doc.errors.map((e) => ({ path: e.linePos?.[0] ? `linia ${e.linePos[0].line}` : "", message: `Błąd składni YAML: ${e.message.split("\n")[0]}` })));
  }
  return doc.toJS({ maxAliasCount: 0 });
}

export function parseManifestYaml(text: string): Manifest {
  return canonicalize(parseYaml(text));
}

const HEADER = "# Kanoniczny manifest sklepu (ecomm canonicalize). Edytuj ten plik, potem: ecomm generate.\n";

/** Canonical YAML: schema key order, sorted sets, LF, no anchors, no line folding. */
export function stringifyManifest(m: Manifest, opts: { header?: string } = {}): string {
  const body = YAML.stringify(m, {
    lineWidth: 0,
    minContentWidth: 0,
    indent: 2,
    aliasDuplicateObjects: false,
    defaultStringType: "PLAIN",
    defaultKeyType: "PLAIN",
    singleQuote: false,
  });
  return (opts.header ?? HEADER) + body.replace(/\r\n/g, "\n");
}
