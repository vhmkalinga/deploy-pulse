# Design decisions

| Decision | Reason | Cost |
| --- | --- | --- |
| SQLite on a persistent volume | Nothing else to operate, and write volume is a few events per deployment | One replica, and brief downtime on rollout. Move to Postgres to scale out. |
| No npm dependencies | `node:http`, `node:sqlite` and `node:test` cover the need, with no package supply chain | Routing is manual and `node:sqlite` is still marked experimental in Node 22. |
| Client-supplied deployment IDs | Pipelines can retry safely | Callers must choose a stable ID, such as the CI run ID. |
| Token on writes only | The dashboard works without a login system | Reads and `/metrics` must stay on a private network. |
| Separate liveness and readiness | A database fault removes the pod from traffic without a restart loop | Two endpoints to maintain. |
| Distroless, non-root image | No shell or package manager in the runtime | Debugging needs an ephemeral container. |
| Actions and base image pinned by digest | Upstream tags can be moved | Updates arrive as Dependabot pull requests. |
| GitHub OIDC for AWS | No long-lived cloud keys in GitHub | The account needs an OIDC provider first. |
