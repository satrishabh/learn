## Load and summarize data

```python
import pandas as pd

df = pd.read_csv('events.csv', parse_dates=['ts'])
daily = (df[df.event == 'lesson_complete']
         .groupby([df.ts.dt.date, 'topic'])
         .size()
         .unstack(fill_value=0))
print(daily.tail())
```

## The core libraries

- **NumPy**: fast n-dimensional arrays; vectorize instead of looping
- **pandas**: tabular analysis, the lingua franca of data science
- **Polars**: Rust-powered DataFrames, multi-threaded and lazy, often much faster
- **Matplotlib / Plotly**: visualization
- **Jupyter**: interactive notebooks

These are the foundation for the Machine Learning roadmap.