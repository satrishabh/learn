## Find structure without labels

No labels? Find structure.

```python
from sklearn.cluster import KMeans
from sklearn.decomposition import PCA
from sklearn.preprocessing import StandardScaler

X_scaled = StandardScaler().fit_transform(X)
labels = KMeans(n_clusters=4, n_init='auto', random_state=0).fit_predict(X_scaled)
X_2d = PCA(n_components=2).fit_transform(X_scaled)
```

- **K-Means**: fast, spherical clusters; choose k with the elbow method or silhouette score
- **DBSCAN**: density-based, finds arbitrary shapes and outliers
- **PCA**: compress features while keeping variance, also useful for visualization
- **Isolation Forest**: anomaly detection

## Use cases

Use cases: customer segmentation, fraud detection, topic grouping.