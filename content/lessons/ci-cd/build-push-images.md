## Build and push images

```yaml
  image:
    runs-on: ubuntu-latest
    permissions: { contents: read, id-token: write }
    steps:
      - uses: actions/checkout@v4
      - uses: aws-actions/configure-aws-credentials@v4
        with:
          role-to-assume: arn:aws:iam::123456789012:role/gha-deploy
          aws-region: us-east-1
      - uses: aws-actions/amazon-ecr-login@v2
        id: ecr
      - uses: docker/build-push-action@v6
        with:
          context: services/content-service
          push: true
          tags: ${{ steps.ecr.outputs.registry }}/sarvaikam/content-service:${{ github.sha }}
      - uses: aquasecurity/trivy-action@0.24.0
        with:
          image-ref: ${{ steps.ecr.outputs.registry }}/sarvaikam/content-service:${{ github.sha }}
          exit-code: '1'
          severity: CRITICAL,HIGH
```

## Keyless authentication

`id-token: write` enables **OIDC**: GitHub exchanges a short-lived token for cloud credentials, so no access keys are stored as secrets. Azure (`azure/login`) and GCP (`google-github-actions/auth`) support the same pattern.