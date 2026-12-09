# Runbook

All commands assume `kubectl` points at the right cluster.

## Pod is not starting

    kubectl -n deploy-pulse get pods,pvc,events
    kubectl -n deploy-pulse logs deployment/deploy-pulse

- `CreateContainerConfigError`: the `deploy-pulse` Secret or its `api-token` key is missing.
- `API_TOKEN must be at least 16 characters`: replace the Secret, then restart the rollout.
- `Pending`: the volume claim is unbound. Check that the cluster has a default StorageClass.

## Pod is running but not ready

`/readyz` returns 503 when SQLite cannot be read. Check the events and the volume.
Restarting does not repair a full or failed volume.

## Roll back

    kubectl -n deploy-pulse rollout undo deployment/deploy-pulse

Migrations only move forward, so take a volume snapshot before releasing one.

## Rotate the token

    kubectl -n deploy-pulse create secret generic deploy-pulse \
      --from-literal=api-token="$(openssl rand -hex 24)" --dry-run=client -o yaml | kubectl apply -f -
    kubectl -n deploy-pulse rollout restart deployment/deploy-pulse

Update every pipeline that posts events afterwards.
