const HOUR_MS = 3_600_000;

function median(values) {
  if (values.length === 0) return null;
  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/**
 * Calculates the four DORA metrics.
 *
 * An incident opens at a service's first failed deployment and closes at that
 * service's next successful one. `deployments` must be in chronological order.
 */
export function calculateDora(deployments, days) {
  const leadTimes = [];
  const recoveries = [];
  const openIncidents = new Map();
  let failed = 0;

  for (const { service, status, committedAt, finishedAt } of deployments) {
    if (status === 'failure') {
      failed++;
      if (!openIncidents.has(service)) openIncidents.set(service, finishedAt);
      continue;
    }
    leadTimes.push((finishedAt - committedAt) / HOUR_MS);
    if (openIncidents.has(service)) {
      recoveries.push((finishedAt - openIncidents.get(service)) / HOUR_MS);
      openIncidents.delete(service);
    }
  }

  return {
    days,
    total: deployments.length,
    deploymentsPerDay: leadTimes.length / days,
    leadTimeHours: median(leadTimes),
    changeFailureRate: deployments.length ? failed / deployments.length : null,
    recoveryTimeHours: median(recoveries),
    openIncidents: openIncidents.size,
  };
}
