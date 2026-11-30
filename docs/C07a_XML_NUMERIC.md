# C07a Rekordbox XML numeric syntax

This contract applies to `extractRekordboxXML` for WC-NUMERIC-01 and WD-XML-DECIMAL-01. Rekordbox specifies whole seconds for `TotalTime`, decimal BPM, signed integer types for the other parsed count fields, and dot or comma as the decimal separator for floats. The app applies its existing nonnegative catalog bounds. [Rekordbox XML format specification](https://cdn.rekordbox.com/files/20200410160904/xml_format_list.pdf)

| XML attribute | Accepted form | Inclusive value range | Absent or blank |
|---|---|---:|---|
| `COLLECTION Entries` | Whole base-ten count | 0–2,147,483,647 | Absent skips the declared-count check. Present blank is invalid. The application still requires 1–100,000 actual tracks and exact agreement when a count is supplied. |
| `TRACK TotalTime` | Whole base-ten seconds | 0–86,400 | `0` |
| `TRACK AverageBpm` | Whole or fractional base-ten BPM, using a single dot or comma | 0–400 | Unknown `0` |
| `TRACK PlayCount` | Whole base-ten count | 0–1,000,000,000 | `0` |
| `TRACK BitRate` | Whole base-ten kbps | 0–1,000,000 | `0` |
| `TRACK Year` | Whole base-ten year | 0–9,999 | `0` |

The parser accepts ASCII digits, leading zeros, an optional leading `+`, and surrounding XML whitespace. It rejects a minus sign on the value, including `-0`, embedded whitespace, nondecimal prefixes, `NaN`, `Infinity`, partial tokens and numeric attributes exceeding 64 decoded characters. Whole fields require digits and disallow decimal separators and exponent syntax. The existing count check still rejects an export whose declared count differs from the observed count.

BPM allows `.5` and `,5` as leading fractions. A decimal separator must be followed by a digit. A complete `e`/`E` exponent with optional sign remains supported for BPM, including BPM written with a comma mantissa. For example, `1.265e2` and `1,265E+2` both yield 126.5. Nonfinite results, out-of-range BPM and nonzero values rounded down to unknown `0` are invalid. A single separator always means a decimal fraction. For example, `126,500` is 126.5 and `1,234` is 1.234. Repeated or mixed separators and whitespace grouping are invalid. This contract avoids guessing that a single separator is a thousands marker.

Malformed numeric data is rejected during XML validation, before the import handler replaces catalog or session state. The import error identifies the attribute and, for track fields, the one-based XML row number. The raw value is omitted from feedback. Existing exact string `TrackID`s, missing BPM handling, project/session formats and C05/C06 identity rules apply normally. Media flags continue to use the existing `Location`, `Size`, `Kind` and genre logic. Native Rekordbox versions and third-party exporters with fractional `TotalTime` or integer exponents require separate compatibility evidence before broadening this XML grammar.

The focused browser suite uses a real file input. It checks both BPM separators, missing metadata, exact source IDs, every guarded numeric field, and full rollback against an edited named project with persisted AutoSave, a pending Build draft, Must-Play, locks, ratings, and Undo. The frozen musical goldens remain the reference for generation behavior.
