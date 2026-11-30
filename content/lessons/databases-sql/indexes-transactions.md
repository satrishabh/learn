## Speed up queries and protect data

B-tree indexes speed up lookups and sorts; read plans with `EXPLAIN ANALYZE`. Transactions give **ACID** guarantees; understand isolation levels and avoid long-running transactions.

## Check the plan

Run `EXPLAIN ANALYZE` before and after adding an index. If the plan still scans the whole table, the index is not used for that query shape.