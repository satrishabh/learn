**Baseline:** Google Cloud as documented in December 2026, including Gemini Enterprise Agent Platform (formerly Vertex AI) API `v1`; the current gcloud CLI. **Prerequisites:** The *Projects and IAM* and *Global VPC networking* lessons.

## What you will learn
How to choose between Cloud SQL, Spanner, Firestore and Cloud Storage, where BigQuery fits, and how to call a Gemini model through Gemini Enterprise Agent Platform.

## Operational databases
- **Cloud SQL** runs managed PostgreSQL, MySQL or SQL Server. The high-availability setting keeps a standby in another zone of the same region and fails over automatically. Give it a private IP through Private Service Access, and connect with the Cloud SQL Auth Proxy or IAM database authentication.
- **AlloyDB** is PostgreSQL-compatible, for heavier workloads.
- **Spanner** is a relational database that scales horizontally with strong consistency, across regions if needed. Choose it when one database server is no longer enough, not by default.
- **Firestore** is a serverless document database with real-time listeners, common in web and mobile apps.
- **Memorystore** provides managed Valkey or Redis for caching.

## Storage and analytics
**Cloud Storage** holds objects in buckets. Its classes are Standard, Nearline, Coldline and Archive. The colder classes have minimum storage durations of 30, 90 and 365 days, and charge more to read.

**BigQuery** is a serverless data warehouse. You query with SQL and pay per data scanned or for reserved capacity. The *BigQuery hands-on* lesson covers it.

## Gemini Enterprise Agent Platform
**Gemini Enterprise Agent Platform**, called Vertex AI until April 2026, is the platform for machine learning and agents. Use it to call Google models such as Gemini, pick open models from **Model Garden**, train and deploy your own models, and evaluate results. Its API keeps the old service name, `aiplatform.googleapis.com`. Requests are authorized with IAM, for example `roles/aiplatform.user` (Agent Platform User). You choose an endpoint: a region such as `us-central1`, or `global` for higher availability. A request to the global endpoint may be processed in any region. A regional endpoint does not guarantee data residency by itself either, so when your data rules require it, follow the data residency guide. Model names change often, so check the current list before you pick one.

## Worked example
```bash
gcloud services enable aiplatform.googleapis.com
PROJECT=<project-id>
MODEL=<gemini-model-id>
curl -s -X POST \
  -H "Authorization: Bearer $(gcloud auth print-access-token)" \
  -H "Content-Type: application/json" \
  "https://us-central1-aiplatform.googleapis.com/v1/projects/$PROJECT/locations/us-central1/publishers/google/models/$MODEL:generateContent" \
  -d '{"contents":[{"role":"user","parts":[{"text":"Explain a database index in one sentence."}]}]}'
```

If your model is not offered in `us-central1`, use the global endpoint instead: `https://aiplatform.googleapis.com/v1/projects/$PROJECT/locations/global/publishers/google/models/$MODEL:generateContent`. The response is JSON. Your answer is in `candidates[0].content.parts[0].text`, and `usageMetadata` shows the input and output token counts you are billed for. Re-run it and the wording will usually differ. A single short request costs a fraction of a cent. Nothing persistent is created.

## Practice and self-review
1. Choose a store: a product catalog for a mobile app with offline sync; an orders database for one region; a ledger that must accept writes in three continents.
2. You keep yearly audit exports and read them almost never. Which storage class, and what happens if you delete one after a month?
3. Send the same prompt with a `generationConfig` that sets `temperature` to 0. What changes?

## References
- [Cloud SQL documentation](https://cloud.google.com/sql/docs)
- [Cloud Storage classes](https://cloud.google.com/storage/docs/storage-classes)
- [Gemini Enterprise Agent Platform documentation](https://docs.cloud.google.com/gemini-enterprise-agent-platform)
