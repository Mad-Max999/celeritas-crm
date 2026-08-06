import React, { useState, useEffect } from 'react';
import axios from 'axios';

const API_URL = '/api';

function CustomerTimeline({ customerId }) {
  const [logs, setLogs] = useState([]);

  useEffect(() => {
    if (customerId) {
      axios.get(`${API_URL}/customers/${customerId}/logs`)
        .then(res => setLogs(res.data))
        .catch(err => console.error(err));
    }
  }, [customerId]);

  if (!customerId) return <div style={{ color: 'var(--text-secondary)' }}>Select a customer to view timeline.</div>;

  return (
    <div className="timeline">
      {logs.length === 0 ? (
        <div style={{ color: 'var(--text-secondary)', fontStyle: 'italic' }}>No timeline history for this customer.</div>
      ) : (
        logs.map(log => (
          <div key={log.id} className="timeline-item animate-fade-in">
            <div className="timeline-date">{new Date(log.timestamp).toLocaleString()} - Agent: {log.agent_name}</div>
            <div style={{ fontWeight: 600, color: 'var(--primary-accent)', marginBottom: '0.25rem' }}>
              Status Updated: {log.status}
            </div>
            {log.remarks && (
              <div style={{ background: 'rgba(255,255,255,0.05)', padding: '0.75rem', borderRadius: '6px', fontSize: '0.9rem' }}>
                "{log.remarks}"
              </div>
            )}
          </div>
        ))
      )}
    </div>
  );
}

export default CustomerTimeline;
