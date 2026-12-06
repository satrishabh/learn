**Baseline:** NumPy 2.5, pandas 3.1 and Polars 2.2 on Python 3.12 or later (tested with CPython 3.15).
**Prerequisites:** "Type hints, dataclasses and pytest", and an active virtual environment where you have run
`pip install numpy pandas polars`.

## What you will learn
You will see why NumPy arrays are fast, summarise a table of learning events with pandas, and run the same summary
as a lazy Polars query. You will also learn the traps each library sets, and how to choose between them.

## NumPy: one type, whole-array operations
A Python list holds pointers to separate objects. A NumPy `ndarray` holds raw values of one **dtype**, such as
`int64` or `float64`, in one block of memory. An operation like `minutes.sum()` or `minutes * 60` runs as a
compiled loop over that block. This is **vectorisation**, and it is usually many times faster than a Python
`for` loop over the same values. **Broadcasting** stretches a smaller array, or a single number, across a bigger
one, so `minutes * 60` needs no loop at all.

Traps:
- Fixed-width integers **wrap around** silently in array arithmetic. An `int8` holds -128 to 127, so 100 + 100
  becomes -56. Pick a dtype wide enough for your results.
- Slicing returns a **view** that shares memory. Changing `a[:10]` changes `a`. Call `.copy()` when you need
  independent data.
- Never compare floats with `==`. Use `np.isclose`.

## pandas: labelled tables, evaluated eagerly
A pandas `DataFrame` is a set of named columns that share a row **index**. Each column is a `Series` with its own
dtype. Each method runs straight away and returns a new object, so you build an analysis step by step and can
inspect every step.

- `read_csv(..., parse_dates=["ts"])` turns text into real timestamps. Without it, `ts` stays text and `.dt`
  fails.
- Text columns get the `str` dtype by default since pandas 3.0. It uses PyArrow when that package is installed.
- `groupby(...).agg(...)` splits, applies and combines. `count` and `sum` skip missing values (`NaN`), so
  `count` can be lower than the number of rows.
- **Copy-on-Write** is always on since pandas 3.0. A filtered frame behaves as an independent copy, so changing
  it never changes the original. Chained assignment such as `df[df.event == "x"]["minutes"] = 0` never updates
  `df`, and pandas warns with `ChainedAssignmentError`. Write `df.loc[df.event == "x", "minutes"] = 0` instead.

## Polars: expressions and a query planner
Polars is a DataFrame library written in Rust. It runs on all CPU cores and has no row index. You describe columns
with **expressions** such as `pl.col("minutes").sum()`. In **lazy** mode (`scan_csv` for files, or `.lazy()` on a
frame), Polars only records a plan. `collect()` then optimises the plan as a whole: it reads only the columns the
query uses and applies filters as early as possible. `query.explain()` prints the optimised plan.

Traps:
- `group_by` does not keep the input order, for speed. Sort the result, or pass `maintain_order=True`.
- Types are strict. Polars won't quietly turn numbers into text, so fix the schema at load time.
- `to_pandas()` needs PyArrow. Convert at the edges of your code, not back and forth in the middle.

## Choosing
| Need | Choose |
|---|---|
| Numeric arrays, matrices, maths for other libraries | NumPy |
| Exploring data, plotting, and libraries that expect pandas | pandas |
| Large files, many cores, repeatable pipelines | Polars, in lazy mode |

All three are the base layer for scikit-learn and the Machine Learning roadmap.

## Worked example
Save as `learning_stats.py` and run `python learning_stats.py`. The CSV text stands in for an export from
progress-service.

```python
import io
import time

import numpy as np
import pandas as pd
import polars as pl

CSV = """ts,user,topic,event,minutes
2026-11-02 09:15,asha,java,lesson_complete,18
2026-11-02 10:40,ravi,golang,lesson_complete,25
2026-11-02 11:05,asha,java,quiz_failed,4
2026-11-03 08:30,meera,java,lesson_complete,22
2026-11-03 19:10,ravi,golang,lesson_complete,31
2026-11-03 20:45,asha,python,lesson_complete,15
2026-11-04 07:55,meera,python,lesson_complete,
"""

# --- NumPy: one dtype, whole-array operations ---
minutes = np.random.default_rng(seed=7).integers(5, 60, size=1_000_000)
start = time.perf_counter()
loop_total = 0
for m in minutes:
    loop_total += int(m)
loop_s = time.perf_counter() - start
start = time.perf_counter()
vector_total = int(minutes.sum())
vector_s = time.perf_counter() - start
print("numpy:", minutes.dtype, loop_total == vector_total, "vectorised faster:", vector_s < loop_s)
print("int8 wraps:", np.array([100, 120], dtype=np.int8) + 100)

# --- pandas: labelled columns, eager operations ---
df = pd.read_csv(io.StringIO(CSV), parse_dates=["ts"])
print(df.dtypes)
done = df[df["event"] == "lesson_complete"]
daily = done.groupby([done["ts"].dt.date, "topic"]).size().unstack(fill_value=0)
print(daily)
per_user = df.groupby("user")["minutes"].agg(["count", "sum"])
print(per_user)
done = done.assign(minutes=done["minutes"].fillna(0))  # a new frame; df is unchanged
print("missing in df:", int(df["minutes"].isna().sum()), "| in done:", int(done["minutes"].isna().sum()))

# --- Polars: expressions, planned lazily, then collected ---
query = (
    pl.read_csv(io.StringIO(CSV), try_parse_dates=True)
    .lazy()
    .filter(pl.col("event") == "lesson_complete")
    .group_by("topic")
    .agg(
        pl.len().alias("completions"),
        pl.col("minutes").sum().alias("minutes"),
    )
    .sort("topic")
)
print(query.collect())
```

Expected output:

```text
numpy: int64 True vectorised faster: True
int8 wraps: [-56 -36]
ts         datetime64[us]
user                  str
topic                 str
event                 str
minutes           float64
dtype: object
topic       golang  java  python
ts                              
2026-11-02       1     1       0
2026-11-03       1     1       1
2026-11-04       0     0       1
       count   sum
user              
asha       3  37.0
meera      1  22.0
ravi       2  56.0
missing in df: 1 | in done: 0
shape: (3, 3)
┌────────┬─────────────┬─────────┐
│ topic  ┆ completions ┆ minutes │
│ ---    ┆ ---         ┆ ---     │
│ str    ┆ u32         ┆ i64     │
╞════════╪═════════════╪═════════╡
│ golang ┆ 2           ┆ 56      │
│ java   ┆ 2           ┆ 40      │
│ python ┆ 2           ┆ 15      │
└────────┴─────────────┴─────────┘
```

`minutes` holds a missing value in the last row, so pandas reads the column as `float64`, and meera's `count` is
1 although she has two rows. The `quiz_failed` row is filtered out of `daily` and of the Polars result.

## Practice and self-review
- Change the dtype in the `int8` line to `np.int16`. What prints, and why?
- Add `done.loc[done["topic"] == "java", "minutes"] = 0` after the `assign` line. Does `df` change? Now try
  the chained form and read the warning.
- Print `query.explain()`. How many of the five columns does the plan read?
- Remove `.sort("topic")`. Is the row order of the Polars result still guaranteed? Why not?
- Add the average minutes per topic to both the pandas and the Polars summary.

## References
- [NumPy: the absolute basics for beginners](https://numpy.org/doc/stable/user/absolute_beginners.html)
- [pandas migration guide: Copy-on-Write](https://pandas.pydata.org/docs/user_guide/migration.html#copy-on-write-cow)
- [Polars user guide: lazy API](https://docs.pola.rs/user-guide/lazy/)
