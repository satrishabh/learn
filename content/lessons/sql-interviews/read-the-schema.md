**Baseline:** PostgreSQL 19.0 (run through PGlite 0.6.1); the ideas apply to any SQL database. **Who this is
for:** anyone facing a SQL screen or a data-heavy coding round.

## What interviewers check

Most wrong SQL answers are not syntax errors. They return the right columns at the **wrong level of detail**: one
row per order when the prompt wanted one per customer, or a customer counted twice. Before you write a query,
interviewers watch whether you:

- find the **grain** of each table: what one row represents;
- find the **keys**: what identifies a row, and how tables link;
- define the **result**: its grain, columns, filters, order, and what happens to rows with no match;
- **ask** about anything the schema doesn't settle, such as nulls, duplicates and time zones.

## Grain and keys

The **grain** is one sentence: "one row per order", "one row per product within an order". The primary key tells
you the grain. A composite key such as `(order_id, product_id)` means one row per pair.

**Foreign keys** show the relationships, and the direction tells you what a join will do:

| Join | Relationship | Effect on row count |
|---|---|---|
| `orders` to `customers` | Many to one | Keeps the orders' row count; each order finds at most one customer |
| `customers` to `orders` | One to many | One row per order; customers with no orders vanish unless you use a `LEFT JOIN` |
| `orders` to `order_items` | One to many | One row per item; any order-level total gets repeated |

Joining towards the "many" side changes the grain. That is the root of most double counting, and step 2 shows how
to handle it.

## Define the result before the query

Turn the prompt into a short contract and say it aloud:

1. **Output grain:** "one row per customer".
2. **Columns:** "customer name and number of orders".
3. **Filters:** "orders in November 2026". Ask which time zone, and whether the end date is included.
4. **Missing matches:** "customers with no orders appear with 0".
5. **Order and ties:** "most orders first, then by name".

### Weak and strong openings

**Prompt:** "Show each customer and how many orders they placed."

**Weak:** typing `SELECT * FROM customers JOIN orders ...` straight away.

**Strong:** "Orders has one row per order, with a nullable `customer_id`, so guest checkouts exist. The output is
one row per customer, so I'll start from customers and `LEFT JOIN` orders, so that customers with no orders get 0.
Guest orders belong to no customer, so they won't appear. Is that what you want? I'll count `order_id`, not rows."

## Worked example

When you're unsure of the grain, ask, or check it with a quick profiling query. Comparing `count(*)` with
`count(DISTINCT key)` and counting nulls tells you most of what you need.

```sql
CREATE TABLE customers (
  customer_id int PRIMARY KEY,
  name        text NOT NULL,
  country     text                                   -- nullable
);
CREATE TABLE orders (
  order_id    int PRIMARY KEY,
  customer_id int REFERENCES customers,              -- NULL for a guest checkout
  ordered_at  date NOT NULL
);
CREATE TABLE order_items (
  order_id    int REFERENCES orders,
  product_id  int,
  quantity    int NOT NULL,
  PRIMARY KEY (order_id, product_id)                 -- grain: one product within one order
);
INSERT INTO customers VALUES (1, 'Asha', 'IN'), (2, 'Ben', 'GB'), (3, 'Chen', NULL);
INSERT INTO orders VALUES (10, 1, '2026-11-02'), (11, 1, '2026-11-20'), (12, 3, '2026-11-21'),
                          (13, NULL, '2026-11-22');
INSERT INTO order_items VALUES (10, 100, 1), (10, 101, 2), (11, 100, 1), (12, 102, 5), (13, 100, 1);

SELECT 'orders' AS table_name, count(*) AS row_count,
       count(DISTINCT order_id) AS distinct_orders,
       count(DISTINCT customer_id) AS distinct_customers,
       count(*) - count(customer_id) AS null_customer_ids
FROM orders
UNION ALL
SELECT 'order_items', count(*), count(DISTINCT order_id), NULL, NULL
FROM order_items;
```

Expected result:

```text
 table_name  | row_count | distinct_orders | distinct_customers | null_customer_ids
-------------+-----------+-----------------+--------------------+-------------------
 orders      |         4 |               4 |                  2 |                 1
 order_items |         5 |               4 | NULL               | NULL
```

What it tells you:

- **`orders`:** 4 rows and 4 distinct ids, so one row per order. One `customer_id` is null: a guest checkout.
- **Only 2 of 3 customers have orders,** so "each customer" needs a `LEFT JOIN` from customers, or Ben disappears.
- **`order_items`:** 5 rows but 4 orders, so joining orders to items repeats order 10. Any order-level value
  summed after that join would be counted twice for order 10.

In a live interview you can't run this, but you can say it: "Orders is one row per order. Joining items would give
one row per item, so I'll count before I join."

## Traps

- **Assuming a column is unique** because its name ends in `_id`. Check the key.
- **Starting from the wrong table**, so rows that should show with 0 vanish.
- **Ignoring nullable foreign keys**, such as guest orders or deleted users.
- **Leaving the date range vague:** is the end date included, and in which time zone?
- **Asking no questions.** A one-line check ("Can a customer have no orders?") costs seconds and saves the answer.

## Interview questions

Each answer was run on PostgreSQL 19.0 in PGlite 0.6.1, using the worked example's three tables and rows.

**Q: Customers `LEFT JOIN` orders, then `count(*)`. What does Ben get?**
1, though he has no orders. The left join keeps him as one row with nulls in the order columns, and `count(*)`
counts rows. `count(o.order_id)` counts only non-null order ids and gave Asha 2, Ben 0, Chen 1. When an outer
join is involved, count a column from the joined table.

**Q: Asha has 2 orders. Why does your report say 3?**
The query joined `order_items` before counting, which changed the grain to one row per item, and order 10 has two
items. Joining customers, orders and items gave Asha 3 rows, `count(DISTINCT o.order_id)` 2, and a quantity of 4.
Either count distinct order ids, or aggregate the items per order first and join that result, so each order
appears once.

**Q: Why group by `customer_id` rather than `name`?**
Names aren't keys. With a second customer called Asha (id 4, one order), `GROUP BY c.name` reported one Asha with
3 orders. `GROUP BY c.customer_id` kept them apart: 2 and 1. PostgreSQL still lets you select `c.name` there,
because `name` depends on the primary key. To check whether a column is unique in the data,
`GROUP BY name HAVING count(*) > 1` returned `Asha | 2`.

**Q: `orders.customer_id` is a foreign key. Does every order have a customer?**
No. A foreign key checks a value only when it isn't null. Inserting an order for customer 99 failed with
`violates foreign key constraint "orders_customer_id_fkey"`, but an order with a null `customer_id` was accepted,
as guest checkouts are. The key works in the other direction too: deleting Asha failed because her orders reference
her (the default `NO ACTION`). A `NOT NULL` on the column is what guarantees every order has a customer.

**Q: What does `PRIMARY KEY (order_id, product_id)` tell you?**
The grain is one product within one order, and the database enforces it. A second `(10, 100)` row failed with
`duplicate key value violates unique constraint "order_items_pkey"`, so buying the same product twice means a
larger `quantity`, not another row. Primary key columns are implicitly `NOT NULL`: a null `order_id` failed with a
not-null violation, though the column was declared only as `int`.

**Q: You're given a database, not a diagram. How do you find the keys?**
Ask the catalog. Joining `information_schema.table_constraints` to `information_schema.key_column_usage` on the
constraint name listed, for this schema: `customers` primary key `customer_id`; `orders` primary key `order_id` and
foreign key `customer_id`; `order_items` primary key `order_id, product_id` and foreign key `order_id`. Columns
without a declared constraint, such as a "unique" email that was never declared, need a duplicate check like the one
above.

## Practise it

**Practice:** Using the schema above, write the contract for "total quantity sold per product in November 2026,
highest first". Give the output grain, the tables and join keys, the filter with exact boundaries, the order and
ties. Say which join could change the grain and why it doesn't matter here. Don't write the query yet.

## References
- [Constraints: primary and foreign keys](https://www.postgresql.org/docs/current/ddl-constraints.html)
- [Joins between tables (tutorial)](https://www.postgresql.org/docs/current/tutorial-join.html)
- [Aggregate functions: `count`](https://www.postgresql.org/docs/current/functions-aggregate.html)
