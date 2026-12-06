**Baseline:** Snowflake as documented in December 2026; Snowpark for Python 1.59. **Prerequisites:** "Transformations: Dynamic Tables, Streams and Tasks" in this topic, basic Python, and "How LLMs work" in the LLMs topic.

## What you will learn
How Snowpark runs Python inside Snowflake, and how Cortex AI functions call language models from SQL.

## Snowpark: DataFrames that become SQL
Snowpark is a library for Python, Java and Scala with a DataFrame API like PySpark's. It builds a query lazily and, on an action such as `show`, `collect` or `save_as_table`, sends SQL to a virtual warehouse. The data stays in Snowflake.

For logic SQL cannot express, write a **UDF** (applied per row) or a **stored procedure** (a program running many statements). Snowflake runs that code in a sandbox next to the data. Prefer DataFrame operations where possible: they become SQL the optimizer understands, while a Python UDF is opaque to it.

## Cortex AI: models as SQL functions
Cortex AI functions run models hosted inside Snowflake, so you do not send table text to an outside service.

- `AI_COMPLETE` sends a prompt to a model you name and returns text. Models vary by region; check the documentation's list.
- `AI_SENTIMENT` returns the overall sentiment of a text: positive, negative, neutral or mixed.
- `AI_CLASSIFY` picks labels from categories you provide.
- `AI_SUMMARIZE_AGG` summarizes text across many rows.

You pay per token in credits, so test on `LIMIT 100` first, and spot-check results.

**Cortex Search** adds hybrid keyword and vector search, the retrieval half of RAG. **Cortex Analyst** answers natural-language questions by generating SQL over a **semantic view** that describes your tables and business terms.

## Worked example
First create a few learner reviews to work with, in a SQL worksheet or notebook cell:

```sql
CREATE OR REPLACE TABLE learn.public.reviews (
  review_id INT, topic STRING, rating INT, review_text STRING);
INSERT INTO learn.public.reviews VALUES
  (1, 'kafka', 1, 'The consumer example fails: the topic name in the code is wrong.'),
  (2, 'kafka', 2, 'The video stutters and the audio drifts out of sync after three minutes.'),
  (3, 'snowflake', 5, 'Clear explanation of micro-partitions. Thank you!'),
  (4, 'snowflake', 2, 'The hint for practice question 2 gives the wrong answer.');
```

Then, in a Snowflake notebook:

```python
from snowflake.snowpark.context import get_active_session
from snowflake.snowpark.functions import col, count

session = get_active_session()
low = (session.table("learn.public.reviews")
       .filter(col("rating") <= 2)
       .group_by("topic")
       .agg(count(col("review_id")).alias("low_reviews"))
       .sort(col("low_reviews").desc()))

low.explain()   # prints the generated SQL
low.show(5)     # runs it on the warehouse
```

`explain()` shows one `SELECT` with `WHERE`, `GROUP BY` and `ORDER BY`. Outside a notebook, build a session with `Session.builder.configs(...).create()`.

Then label review text in SQL:

```sql
SELECT review_id,
       AI_SENTIMENT(review_text) AS sentiment,
       AI_CLASSIFY(review_text,
         ['content error', 'video problem', 'praise', 'other']):labels[0]::STRING AS label
FROM learn.public.reviews
LIMIT 100;
```

Each row gets an object such as `{"categories": [{"name": "overall", "sentiment": "negative"}]}` and one label. `AI_CLASSIFY` returns an object whose `labels` field is an array, so `:labels[0]` takes the first.

## Practice and self-review
1. Keep only topics with more than 10 low reviews, then find that condition in the generated SQL.
2. Label 20 reviews and check them by hand. How many are wrong?
3. Explain when Cortex Search beats putting a whole table into an `AI_COMPLETE` prompt.

## References
- [Snowflake: Snowpark developer guide](https://docs.snowflake.com/en/developer-guide/snowpark/index)
- [Snowflake: Cortex AI functions](https://docs.snowflake.com/en/user-guide/snowflake-cortex/aisql)
- [Snowflake: AI_CLASSIFY](https://docs.snowflake.com/en/sql-reference/functions/ai_classify)
