# Deploy Pulse

[![CI](https://github.com/vhmkalinga/deploy-pulse/actions/workflows/ci.yml/badge.svg)](https://github.com/vhmkalinga/deploy-pulse/actions/workflows/ci.yml)

A self-hosted service that records deployments from CI pipelines and reports the four DORA metrics: deployment frequency, lead time for changes, change failure rate and time to restore.

```mermaid
flowchart LR
  P[CI pipelines] -->|POST with bearer token| A[Node.js service]
  A --> D[(SQLite volume)]
  B[Browser] -->|dashboard| A
  M[Prometheus] -->|/metrics| A
```

## What is inside

| Area | Implementation | Where |
| --- | --- | --- |
| API | Node.js, validation, idempotent writes | [src](src) |
| Data | SQL, indexes, versioned migrations | [store.js](src/store.js) |
| Testing | Unit, HTTP and process tests with coverage thresholds | [test](test) |
| Containers | Distroless, non-root, read-only filesystem | [Dockerfile](Dockerfile) |
| Kubernetes | Probes, resource limits, restricted pod security, network policy | [k8s](k8s) |
| Infrastructure as code | Terraform for ECR and a keyless publisher role, with tests | [infra](infra) |
| CI | Tests, vulnerability scan, deployment to a temporary cluster | [ci.yml](.github/workflows/ci.yml) |
| Operations | JSON logs, Prometheus metrics, graceful shutdown | [runbook](docs/runbook.md) |

The trade-offs are explained in [design decisions](docs/decisions.md).

## Run it

With Node.js 22.13 or newer (there is nothing to install):

```bash
export API_TOKEN="$(openssl rand -hex 24)"
node --run start
```

Or with Docker:

```bash
export API_TOKEN="$(openssl rand -hex 24)"
docker compose up --build
```

Open http://localhost:3000. From another terminal with the same `API_TOKEN`, add an event:

```bash
node --run smoke
```

## API

| Method and path | Purpose |
| --- | --- |
| `POST /api/v1/deployments` | Record a deployment (token required) |
| `GET /api/v1/deployments?days=30&service=name` | Latest 100 deployments in the window |
| `GET /api/v1/dora?days=30&service=name` | The four metrics |
| `GET /healthz`, `GET /readyz` | Liveness, readiness |
| `GET /metrics` | Prometheus metrics |

Example request body:

```json
{
  "id": "checkout-run-1842",
  "service": "checkout",
  "status": "success",
  "committedAt": "2026-03-10T08:00:00Z",
  "finishedAt": "2026-03-10T10:00:00Z"
}
```

Repeating a request returns 200. Reusing an ID with different data returns 409.

### How the metrics are defined

- **Deployment frequency:** successful deployments divided by days in the window.
- **Lead time:** median time from commit to successful deployment.
- **Change failure rate:** failed deployments divided by all deployments.
- **Time to restore:** median time from a service's first failure to its next success.

Only events inside the window count. A failed deployment stands in for an incident, so outages that start after a successful deployment are not detected.

## Test

```bash
node --run test
```

## Deploy to a local Kubernetes cluster

```bash
kind create cluster
docker build -t deploy-pulse:local .
kind load docker-image deploy-pulse:local
kubectl apply -f k8s/namespace.yaml
kubectl -n deploy-pulse create secret generic deploy-pulse --from-literal=api-token="$(openssl rand -hex 24)"
kubectl apply -k k8s
kubectl -n deploy-pulse port-forward service/deploy-pulse 3000:80
```

## Scope

- CI tests the image and manifests in a temporary cluster. It does not publish an image or deploy to a hosted environment.
- The Terraform is validated and tested against a mocked provider. It has not been applied to an AWS account.
- There is one shared write token, no rate limiting and no read authentication, so do not expose the service directly to the internet.
