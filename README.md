# lasop

lasop is a command-line checker that scans GeoJSON files for coordinates out of range and prints one line per problem.

Walks GeoJSON geometries and reports positions outside longitude and latitude ranges, likely swaps and open rings.

## Install

```sh
git clone https://github.com/gomyx/lasop
cd lasop
```

It needs Node.js 22.18 or newer, which runs TypeScript directly; the whole tool is `index.ts`.

## Usage

```sh
node index.ts sample.geojson
```

Pass several files at once, or `-` to read standard input. From your own code:

```ts
import { readFileSync } from "node:fs";
import { check } from "./index.ts";

for (const f of check(readFileSync("sample.geojson", "utf8"))) console.log(f.line, f.message);
```

## What it checks

- A longitude outside -180..180 or a latitude outside -90..90.
- A position that would be valid with the two numbers swapped; GeoJSON order is longitude first.
- A polygon ring whose first and last positions differ.

## Options

| Option | Effect |
|---|---|
| `--json` | print one JSON object per finding |
| `--quiet` | print nothing; only set the exit status |
| `--max N` | stop after N findings |

## Example

Running it on the `sample.geojson` file in this repository prints:

```text
sample.geojson:5: [48.85, 120.35] is out of range; looks like latitude and longitude are swapped
sample.geojson:7: polygon ring is not closed
```

## Exit status

`0` when nothing is found, `1` when there are findings, `2` when a file cannot be read.

## Use in CI

Run `node index.ts <files>` as a build step. The job fails when lasop finds coordinates out of range in your GeoJSON files, and the log shows each file and line. Add `--json` if another tool reads the output.

## Design

- Findings are sorted by line, so two runs over the same input print the same report.
- Findings go to standard output and errors to standard error.
- No network access, no configuration file and no dependencies; flags only.

## FAQ

**Does it change my files?**
No. lasop only reads its input and never writes to it.

**Can it check many files at once?**
Yes. Pass them all on the command line; the exit status covers the whole run.

## Background

GeoJSON (RFC 7946) puts longitude before latitude, the reverse of how many people say them. A swapped point in Europe can land in the ocean off Africa and still look valid. Polygon rings must be closed: the last position repeats the first. Positions may carry a third number for altitude, which is not range-checked.

## Limitations

It does not check ring winding order or self-intersections.

## License

MIT. See [LICENSE](LICENSE).
