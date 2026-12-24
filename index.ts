#!/usr/bin/env node
// lasop: Walks GeoJSON geometries and reports positions outside longitude and latitude ranges, likely swaps and open rings.
// Usage: node index.ts [--json] [--quiet] [--max N] FILE [FILE ...]
// Exit status: 0 nothing found, 1 findings, 2 a file could not be read.
// Needs Node.js 22.18 or newer (runs TypeScript directly). MIT License. See LICENSE.
import { readFileSync } from "node:fs";
import { dirname } from "node:path";
import { pathToFileURL } from "node:url";

export type Finding = { line: number; message: string };

type Pos = number[];

export function check(text: string, base = "."): Finding[] {
  let doc: any;
  try {
    doc = JSON.parse(text);
  } catch (e) {
    return [{ line: 1, message: `not valid JSON: ${(e as Error).message}` }];
  }
  const lines = text.split(/\r?\n/);
  const coordLines = lines.flatMap((l, i) => Array(l.split('"coordinates"').length - 1).fill(i + 1));
  const out: Finding[] = [];
  let g = 0;
  const point = (p: Pos, line: number) => {
    const [lon, lat] = p;
    if (Math.abs(lon) <= 180 && Math.abs(lat) <= 90) return;
    const swap = Math.abs(lat) <= 180 && Math.abs(lon) <= 90;
    out.push({ line, message: `[${lon}, ${lat}] is out of range${swap ? "; looks like latitude and longitude are swapped" : ""}` });
  };
  const geometry = (geo: any) => {
    if (!geo) return;
    if (geo.type === "GeometryCollection") return geo.geometries.forEach(geometry);
    const line = coordLines[g++] ?? 1;
    const c = geo.coordinates;
    if (geo.type === "Point") point(c, line);
    else if (geo.type === "MultiPoint" || geo.type === "LineString") c.forEach((p: Pos) => point(p, line));
    else if (geo.type === "MultiLineString") c.flat().forEach((p: Pos) => point(p, line));
    else if (geo.type === "Polygon" || geo.type === "MultiPolygon") {
      const rings: Pos[][] = geo.type === "Polygon" ? c : c.flat();
      for (const ring of rings) {
        ring.forEach((p) => point(p, line));
        const [a, b] = [ring[0], ring[ring.length - 1]];
        if (a[0] !== b[0] || a[1] !== b[1]) out.push({ line, message: "polygon ring is not closed" });
      }
    }
  };
  const features = doc.type === "FeatureCollection" ? doc.features : doc.type === "Feature" ? [doc] : [{ geometry: doc }];
  for (const f of features) geometry(f.geometry);
  return out;
}

export function main(argv: string[]): number {
  const files: string[] = [];
  let json = false;
  let quiet = false;
  let max = 0;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--json") json = true;
    else if (a === "--quiet") quiet = true;
    else if (a === "--max") max = Number(argv[++i] ?? "0");
    else files.push(a);
  }
  if (files.length === 0 || Number.isNaN(max)) {
    console.error("usage: node index.ts [--json] [--quiet] [--max N] FILE [FILE ...]");
    return 2;
  }
  let total = 0;
  for (const f of files) {
    let text: string;
    try {
      text = readFileSync(f === "-" ? 0 : f, "utf8");
    } catch (e) {
      console.error(`lasop: ${f}: ${(e as Error).message}`);
      return 2;
    }
    const found = check(text, f === "-" ? "." : dirname(f));
    found.sort((x, y) => x.line - y.line || (x.message < y.message ? -1 : x.message > y.message ? 1 : 0));
    for (const x of found) {
      total++;
      if (!quiet) console.log(json ? JSON.stringify({ file: f, line: x.line, message: x.message }) : `${f}:${x.line}: ${x.message}`);
      if (max && total >= max) return 1;
    }
  }
  return total ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv.slice(2));
}
