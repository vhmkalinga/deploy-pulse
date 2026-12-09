export function createTelemetry() {
  const requests = new Map();

  return {
    observe(method, route, status, seconds) {
      const labels = `method="${method}",route="${route}",status="${status}"`;
      const current = requests.get(labels) ?? { count: 0, seconds: 0 };
      requests.set(labels, { count: current.count + 1, seconds: current.seconds + seconds });
    },

    render(totals) {
      const lines = [
        '# HELP deploy_pulse_deployments Stored deployments by status.',
        '# TYPE deploy_pulse_deployments gauge',
        ...totals.map((t) => `deploy_pulse_deployments{status="${t.status}"} ${t.count}`),
        '# HELP http_request_duration_seconds Time spent serving HTTP requests.',
        '# TYPE http_request_duration_seconds summary',
      ];
      for (const [labels, { count, seconds }] of requests) {
        lines.push(`http_request_duration_seconds_sum{${labels}} ${seconds}`);
        lines.push(`http_request_duration_seconds_count{${labels}} ${count}`);
      }
      return `${lines.join('\n')}\n`;
    },
  };
}
