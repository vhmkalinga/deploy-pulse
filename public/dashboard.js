const $ = (id) => document.getElementById(id);

const plural = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;

function duration(hours) {
  if (hours === null) return '–';
  if (hours < 1) return `${Math.round(hours * 60)} min`;
  return hours < 48 ? `${hours.toFixed(1)} h` : `${(hours / 24).toFixed(1)} days`;
}

async function getJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Request failed (${response.status})`);
  return response.json();
}

function row({ service, status, finishedAt, id }) {
  const tr = document.createElement('tr');
  for (const value of [service, status, new Date(finishedAt).toLocaleString(), id]) {
    tr.insertCell().textContent = value;
  }
  tr.cells[1].className = status;
  return tr;
}

async function refresh() {
  const query = `?days=${$('days').value}`;
  try {
    const [dora, deployments] = await Promise.all([
      getJson(`/api/v1/dora${query}`),
      getJson(`/api/v1/deployments${query}`),
    ]);
    $('frequency').textContent = `${dora.deploymentsPerDay.toFixed(2)} / day`;
    $('lead').textContent = duration(dora.leadTimeHours);
    $('failures').textContent =
      dora.changeFailureRate === null ? '–' : `${(dora.changeFailureRate * 100).toFixed(1)}%`;
    $('recovery').textContent = duration(dora.recoveryTimeHours);
    $('rows').replaceChildren(...deployments.map(row));
    $('state').textContent = dora.total
      ? `${plural(dora.total, 'deployment')}, ${plural(dora.openIncidents, 'open incident')}`
      : 'No deployments in this window yet.';
  } catch (error) {
    $('state').textContent = `Could not load data. ${error.message}`;
  }
}

$('days').addEventListener('change', refresh);
refresh();
