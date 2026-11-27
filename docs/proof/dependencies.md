# LC-01 dependency evaluation

Status: core intake dependency decision tested on Node 24.3.0. Select the two bounded custom adapters. A separate browser smoke check exercised them in the actual Chrome worker.

| Package | Version | License | Use and evidence |
|---|---|---|---|
| [dbf](https://pypi.org/project/dbf/0.99.11/) | 0.99.11 | BSD | Independent fixture writer. Observed 0x83 and 0x30 with DBT/FPT, deleted rows and Visual FoxPro null flags. |
| [dbfread](https://pypi.org/project/dbfread/2.0.7/) | 2.0.7 | MIT | Reference reader for typed data. It exposes the raw null flags without applying them. Structural checks are required. |
| [aenum](https://pypi.org/project/aenum/3.1.17/) | 3.1.17 | BSD | dbf dependency. |
| [ReportLab](https://pypi.org/project/reportlab/4.5.1/) | 4.5.1 | BSD | Fixture-only PDF writer. Its invariant mode produced four deterministic PDFs. |
| [Pillow](https://pypi.org/project/pillow/13.0.0/) | 13.0.0 | MIT-CMU | ReportLab dependency. |
| [charset-normalizer](https://pypi.org/project/charset-normalizer/3.5.3/) | 3.5.3 | MIT | ReportLab dependency. |
| [PDF.js distribution](https://www.npmjs.com/package/pdfjs-dist/v/6.5.438) | 6.5.438 | Apache-2.0 | Preferred extraction candidate. Node spike used `isEvalSupported: false` and `enableXfa: false`, verified 18 exact report lines, the control header and total, and absence of document JavaScript. Browser integration and CSP still need testing. |
| [loaders.gl DBFLoader](https://loaders.gl/docs/modules/shapefile/api-reference/dbf-loader) | 4.5.5 | MIT | Rejected as the product adapter. The library's browser-compatible parser API returned 0 of 24 physical rows for each golden loan source. Its returned results expose no source locators, raw/deleted representation or companion memo resolution. |
| [dbffile](https://www.npmjs.com/package/dbffile) | 1.14.1 | MIT | Excluded before runtime comparison because it requires Node file access. |

## DBF spike result

The loaders.gl probe used its public `DBFLoader.parseSync` with complete ArrayBuffers. It returned zero rows and no usable diagnostics for golden A and B, plus N1, N2b and N3 on both profiles. It also returned zero rows for both N8b versions, with no explicit unsupported version. The candidate lacks the evidence boundary regardless of row count. The approved bounded adapters returned 24 physical rows on each golden source, 19 on each N1 and 24 on each N2b and N3, with the expected coverage diagnostics. N8b returned zero rows with an explicit unsupported-version diagnostic. Deleted rows, raw bytes and memo locators are available on the golden results.

## Reproduce the Node spike

```powershell
npm.cmd install --prefix .venv/lc01-js-probe --ignore-scripts --save-exact pdfjs-dist@6.5.438 '@loaders.gl/shapefile@4.5.5' '@loaders.gl/core@4.5.5'
node tests/bakeoff/probe.mjs
```

## LC-03 workbench dependencies

- React and React DOM 19.3.1 (MIT) render the workbench. Vite 8.3.8 (MIT) serves and bundles it.
- PDF.js distribution 6.5.438 (Apache-2.0) is the pinned report dependency. Its lazy reader and worker are emitted from the same package.
- Source Sans 3 5.3.1 and IBM Plex Mono 5.3.0 (SIL Open Font License 1.1) are bundled locally through Fontsource.
