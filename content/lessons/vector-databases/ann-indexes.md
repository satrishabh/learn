## Approximate nearest neighbours

Exact search compares against every vector, which is too slow at millions of rows. ANN indexes trade a little recall for huge speed-ups.

| Index | Idea | Notes |
|---|---|---|
| **HNSW** | layered proximity graph | high recall, more memory |
| **IVF** | cluster vectors, search nearest clusters | tune `nprobe` |
| **PQ** | compress vectors | lower memory, lower accuracy |

## Tune for recall and speed

Tune for your recall/latency target and always measure **recall@k** against exact search on a sample.