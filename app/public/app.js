const { useState, useEffect } = React;

const STATUS_LABELS = {
  received: { label: 'Received', className: 'status-received' },
  applied: { label: 'Applied', className: 'status-applied' },
  conflict_detected: { label: 'Conflict Detected', className: 'status-conflict_detected' },
  conflict: { label: 'Conflict', className: 'status-conflict' },
  resolved: { label: 'Resolved', className: 'status-resolved' },
  failed: { label: 'Failed', className: 'status-failed' },
  retried: { label: 'Retried', className: 'status-retried' },
};

function formatTimestamp(timestamp) {
  return timestamp ? new Date(timestamp).toLocaleString() : '-';
}

function normalizeSourceLabel(source) {
  if (source === 'InteropReconcile') return 'Reconciliation Engine';
  return source;
}

function formatResolution(value) {
  return value || 'Not Required';
}

function formatReason(value) {
  return value || 'Not Required';
}

function computeMismatches(systems) {
  if (!systems) return {};
  const byUbid = {};
  Object.entries(systems).forEach(([systemName, records]) => {
    Object.values(records).forEach((record) => {
      byUbid[record.ubid] = byUbid[record.ubid] || {
        systems: {},
        addressValues: new Set(),
        signatoryValues: new Set(),
      };
      byUbid[record.ubid].systems[systemName] = record;
      byUbid[record.ubid].addressValues.add(record.address);
      byUbid[record.ubid].signatoryValues.add(record.authorised_signatory);
    });
  });
  Object.values(byUbid).forEach((payload) => {
    payload.addressMismatch = payload.addressValues.size > 1;
    payload.signatoryMismatch = payload.signatoryValues.size > 1;
    payload.hasMismatch = payload.addressMismatch || payload.signatoryMismatch;
  });
  return byUbid;
}

function App() {
  const [systems, setSystems] = useState(null);
  const [audit, setAudit] = useState([]);
  const [traceId, setTraceId] = useState('');
  const [traceData, setTraceData] = useState([]);
  const [form, setForm] = useState({ sourceSystem: 'SWS', ubid: 'UBID-123', address: '', authorised_signatory: '' });
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('Ready to submit an update or inspect a request trace.');
  const [filterUbid, setFilterUbid] = useState('');
  const [filterRequestId, setFilterRequestId] = useState('');

  useEffect(() => {
    refreshState();
  }, []);

  function refreshState() {
    setLoading(true);
    Promise.all([
      fetch('/api/state').then((r) => r.json()),
      fetch('/api/audit').then((r) => r.json()),
    ])
      .then(([stateData, auditData]) => {
        setSystems(stateData.systems);
        setAudit(auditData.audit || []);
      })
      .catch((err) => setMessage(`Unable to refresh: ${err.message}`))
      .finally(() => setLoading(false));
  }

  function handleInputChange(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  }

  function collectChanges() {
    const changes = {};
    if (form.address.trim()) changes.address = form.address.trim();
    if (form.authorised_signatory.trim()) changes.authorised_signatory = form.authorised_signatory.trim();
    return changes;
  }

  function submitUpdate() {
    const changes = collectChanges();
    if (!Object.keys(changes).length) {
      setMessage('Enter at least one field to update.');
      return;
    }
    setLoading(true);
    fetch('/api/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ubid: form.ubid, sourceSystem: form.sourceSystem, changes }),
    })
      .then((response) => response.json())
      .then((result) => {
        if (result.error) {
          setMessage(`Error: ${result.error}`);
        } else {
          setMessage(`Update submitted. Request ID: ${result.requestId}`);
          setTraceId(result.requestId);
          setForm((current) => ({ ...current, address: '', authorised_signatory: '' }));
          refreshState();
        }
      })
      .catch((err) => setMessage(`Network error: ${err.message}`))
      .finally(() => setLoading(false));
  }

  function requestTrace(id = traceId) {
    const queryId = id.trim();
    if (!queryId) {
      setMessage('Enter a request ID to inspect trace.');
      return;
    }
    setLoading(true);
    fetch(`/api/trace/${encodeURIComponent(queryId)}`)
      .then((response) => response.json())
      .then((data) => {
        setTraceData(data.trace || []);
        setMessage(data.trace?.length ? `Trace loaded for ${queryId}` : `No trace found for ${queryId}`);
      })
      .catch((err) => setMessage(`Unable to load trace: ${err.message}`))
      .finally(() => setLoading(false));
  }

  function reconcile() {
    setLoading(true);
    fetch('/api/reconcile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ubid: form.ubid }),
    })
      .then((response) => response.json())
      .then((result) => {
        if (result.error) {
          setMessage(`Error: ${result.error}`);
        } else {
          setMessage(`Reconciliation completed. Request ID: ${result.requestId}`);
          setTraceId(result.requestId);
          refreshState();
        }
      })
      .catch((err) => setMessage(`Unable to reconcile: ${err.message}`))
      .finally(() => setLoading(false));
  }

  function retryRequest(requestId) {
    setLoading(true);
    fetch(`/api/retry/${encodeURIComponent(requestId)}`, {
      method: 'POST',
    })
      .then((response) => response.json())
      .then((result) => {
        if (result.error) {
          setMessage(`Error: ${result.error}`);
        } else {
          setMessage(`Retry initiated. Request ID: ${result.requestId}`);
          setTraceId(result.requestId);
          refreshState();
        }
      })
      .catch((err) => setMessage(`Unable to retry: ${err.message}`))
      .finally(() => setLoading(false));
  }

  const requestIds = Array.from(new Set(audit.map((entry) => entry.request_id))).reverse();
  const filteredAudit = audit.filter((entry) => {
    if (filterUbid && !entry.ubid.includes(filterUbid)) return false;
    if (filterRequestId && !entry.request_id.includes(filterRequestId)) return false;
    return true;
  }).slice(-50).reverse();

  const mismatches = computeMismatches(systems);
  const hasConflict = (entry) => entry.conflict || entry.status === 'conflict_detected' || entry.status === 'resolved';

  return (
    React.createElement('div', null,
      React.createElement('header', null,
        React.createElement('div', null,
          React.createElement('h1', null, 'CogniBridge Interoperability Dashboard'),
          React.createElement('p', null, 'Submit updates, monitor conflicts, inspect traces, and manage reconciliation.')
        ),
        React.createElement('div', { className: 'status' },
          React.createElement('span', { className: 'chip' }, loading ? 'Loading…' : 'Live mode'),
          React.createElement('span', { className: 'chip' }, `Requests: ${requestIds.length}`)
        )
      ),

      React.createElement('section', { className: 'section grid grid-2' },
        React.createElement('div', { className: 'card' },
          React.createElement('h2', null, 'Submit a new update'),
          React.createElement('label', null, 'Source System'),
          React.createElement('select', { name: 'sourceSystem', value: form.sourceSystem, onChange: handleInputChange },
            React.createElement('option', { value: 'SWS' }, 'SWS'),
            React.createElement('option', { value: 'ShopEstablishment' }, 'Shop Establishment'),
            React.createElement('option', { value: 'Factories' }, 'Factories')
          ),
          React.createElement('label', null, 'UBID'),
          React.createElement('input', { name: 'ubid', value: form.ubid, onChange: handleInputChange }),
          React.createElement('label', null, 'Registered Address'),
          React.createElement('input', { name: 'address', value: form.address, onChange: handleInputChange, placeholder: 'e.g. 24 New Market Road' }),
          React.createElement('label', null, 'Authorised Signatory'),
          React.createElement('input', { name: 'authorised_signatory', value: form.authorised_signatory, onChange: handleInputChange, placeholder: 'e.g. Brian Smith' }),
          React.createElement('div', { className: 'refresh-bar' },
            React.createElement('button', { type: 'button', onClick: submitUpdate, disabled: loading }, 'Submit Update'),
            React.createElement('button', { type: 'button', className: 'button-secondary', onClick: reconcile, disabled: loading }, 'Reconcile UBID')
          ),
          React.createElement('p', { className: 'note' }, 'Submit updates to trigger propagation and conflict detection.')
        ),

        React.createElement('div', { className: 'card' },
          React.createElement('h2', null, 'Request tracing & retry'),
          React.createElement('label', null, 'Request ID'),
          React.createElement('input', { name: 'traceId', value: traceId, onChange: (e) => setTraceId(e.target.value), placeholder: 'Paste or select request ID' }),
          React.createElement('div', { className: 'refresh-bar' },
            React.createElement('button', { type: 'button', onClick: () => requestTrace(traceId), disabled: loading }, 'Load Trace'),
            React.createElement('button', { type: 'button', className: 'button-secondary', onClick: () => retryRequest(traceId), disabled: loading }, 'Retry Request'),
            React.createElement('button', { type: 'button', className: 'button-secondary', onClick: refreshState, disabled: loading }, 'Refresh State')
          ),
          React.createElement('div', { className: 'note' }, 'Recent request IDs: '),
          React.createElement('div', null,
            requestIds.slice(0, 8).map((id) => React.createElement('button', { key: id, type: 'button', className: 'button-secondary', style: { fontSize: '0.88rem' }, onClick: () => { setTraceId(id); requestTrace(id); } }, id))
          )
        )
      ),

      React.createElement('section', { className: 'section' },
        React.createElement('h2', null, 'System state'),
        systems ? React.createElement('div', { className: 'system-grid' },
          Object.entries(systems).map(([systemName, records]) =>
            React.createElement('div', { key: systemName, className: 'system-card' },
              React.createElement('strong', null, systemName),
              Object.values(records).map((record) => {
                const mismatch = mismatches[record.ubid];
                return React.createElement('div', { key: `${systemName}-${record.ubid}`, className: mismatch?.hasMismatch ? 'state-card-warning' : '' },
                  React.createElement('p', null,
                    React.createElement('strong', null, 'UBID:'), ' ', record.ubid,
                    mismatch?.hasMismatch && React.createElement('span', { className: 'state-badge warning' }, 'Mismatch')
                  ),
                  React.createElement('p', null,
                    React.createElement('strong', null, 'Address:'), ' ', record.address,
                    mismatch?.addressMismatch && React.createElement('span', { className: 'state-badge warning small' }, 'Different')
                  ),
                  React.createElement('p', null,
                    React.createElement('strong', null, 'Signatory:'), ' ', record.authorised_signatory,
                    mismatch?.signatoryMismatch && React.createElement('span', { className: 'state-badge warning small' }, 'Different')
                  ),
                  React.createElement('p', null, React.createElement('strong', null, 'Version:'), ' ', record.version)
                );
              })
            )
          )
        ) : React.createElement('p', null, 'Loading system state...')
      ),

      React.createElement('section', { className: 'section' },
        React.createElement('h2', null, 'Audit log'),
        React.createElement('div', { className: 'filters' },
          React.createElement('label', null, 'Filter by UBID:'),
          React.createElement('input', { value: filterUbid, onChange: (e) => setFilterUbid(e.target.value), placeholder: 'e.g. UBID-123' }),
          React.createElement('label', null, 'Filter by Request ID:'),
          React.createElement('input', { value: filterRequestId, onChange: (e) => setFilterRequestId(e.target.value), placeholder: 'e.g. abc-123' })
        ),
        React.createElement('table', null,
          React.createElement('thead', null,
            React.createElement('tr', null,
              React.createElement('th', null, 'Time'),
              React.createElement('th', null, 'Request'),
              React.createElement('th', null, 'UBID'),
              React.createElement('th', null, 'Source → Target'),
              React.createElement('th', null, 'Changes'),
              React.createElement('th', null, 'Conflict'),
              React.createElement('th', null, 'Reason'),
              React.createElement('th', null, 'Resolution'),
              React.createElement('th', null, 'Status')
            )
          ),
          React.createElement('tbody', null,
            filteredAudit.map((entry) => {
              const status = STATUS_LABELS[entry.status] || { label: entry.status, className: 'status-received' };
              const rowClass = entry.status === 'conflict_detected' ? 'conflict-row' : entry.status === 'received' ? 'received-row' : '';
              const sourceLabel = normalizeSourceLabel(entry.source_system);
              return React.createElement('tr', { key: `${entry.event_id}-${entry.target_system}`, className: rowClass },
                React.createElement('td', null, formatTimestamp(entry.timestamp)),
                React.createElement('td', null, entry.request_id),
                React.createElement('td', null, entry.ubid),
                React.createElement('td', null, `${sourceLabel} → ${entry.target_system}`),
                React.createElement('td', null, Object.entries(entry.changes || {}).map(([k, v]) => `${k}: ${v}`).join(', ')),
                React.createElement('td', null, entry.conflict ? 'Yes' : 'No'),
                React.createElement('td', null, formatReason(entry.reason)),
                React.createElement('td', null, formatResolution(entry.resolution)),
                React.createElement('td', null,
                  React.createElement('span', { className: `status-badge ${status.className}` }, status.label)
                )
              );
            })
          )
        )
      ),

      React.createElement('section', { className: 'section' },
        React.createElement('h2', null, 'Current trace output'),
        React.createElement('div', { className: 'trace-lifecycle' },
          traceData.length ? traceData.map((entry, index) =>
            React.createElement('div', { key: index, className: 'trace-entry' },
              React.createElement('strong', null, `${entry.status.toUpperCase()}: ${normalizeSourceLabel(entry.source_system)} → ${entry.target_system}`),
              React.createElement('p', null, `Time: ${formatTimestamp(entry.timestamp)}`),
              React.createElement('p', null, `Conflict: ${entry.conflict ? 'Yes' : 'No'}`),
              React.createElement('p', null, `Reason: ${formatReason(entry.reason)}`),
              React.createElement('p', null, `Resolution: ${formatResolution(entry.resolution)}`),
              React.createElement('p', null, `Changes: ${Object.entries(entry.changes || {}).map(([k, v]) => `${k}: ${v}`).join(', ')}`)
            )
          ) : React.createElement('p', null, 'Select a request ID to inspect the full end-to-end trace here.')
        )
      )
    )
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(App));