# LC-02 intake performance

Measured on Windows with Node v24.3.0 on 2026-11-26, using original synthetic inputs prepared in memory before measurement. Garbage collection ran immediately before and after each parse. Retained heap is the post-collection difference while the result was still live. RSS is approximate. These measurements cover the pure adapter.

| Shape | Input bytes | Runtime | Retained heap | RSS increase |
|---|---:|---:|---:|---:|
| 10,000 Visual FoxPro rows × 10 descriptors | 581,437 | 52 ms | 27.4 MiB | 51.5 MiB |
| 100,000 dBASE III rows × 3 descriptors | 2,500,130 | 187 ms | 92.4 MiB | 155.6 MiB |
| 100,000 Visual FoxPro rows × 10 descriptors, initial probe before observation limit | 5,801,437 | 459 ms | 272.5 MiB | 335.5 MiB |

The 100,000-row wide input demonstrated that a byte-only limit would permit an expensive materialized table. Intake now checks the physical rows and the product of rows and descriptors before allocating result objects. The limits are 100 MiB per registered input, 250 MiB across the sources of an intake, 100,000 physical rows and 350,000 field observations per table, and 64 KiB payload per memo. The 10-field, 100,000-row input now fails before materialization. Browser peak heap and full multi-table case memory remain to be measured with the workbench.

Run `node --expose-gc --disable-warning=ExperimentalWarning tests/bakeoff/heap.mjs` to repeat the calibrated checks.
