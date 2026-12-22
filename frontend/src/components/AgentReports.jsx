import React, { useState, useEffect } from 'react';
import axios from 'axios';

const API_URL = '/api';

function AgentReports() {
  const [agents, setAgents] = useState([]);
  const [selectedAgentId, setSelectedAgentId] = useState('all');
  
  const todayStr = new Date().toISOString().split('T')[0];
  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(todayStr);
  
  const [reportStats, setReportStats] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleExportNegative = () => {
    let url = `${API_URL}/export-negative?startDate=${startDate}&endDate=${endDate}`;
    if (selectedAgentId !== 'all') {
      url += `&agentId=${selectedAgentId}`;
    }
    const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', '');
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
  };

  useEffect(() => {
    const fetchAgents = async () => {
      try {
        const res = await axios.get(`${API_URL}/users`);
        const callingAgents = res.data.filter(u => u.role === 'calling');
        setAgents(callingAgents);
      } catch (err) {
        console.error('Failed to fetch agents:', err);
      }
    };
    fetchAgents();
  }, []);

  useEffect(() => {
    if (!selectedAgentId) {
      setReportStats(null);
      return;
    }

    const fetchReports = async () => {
      setLoading(true);
      try {
        const res = await axios.get(`${API_URL}/agent-reports?userId=${selectedAgentId}&startDate=${startDate}&endDate=${endDate}`);
        setReportStats(res.data);
      } catch (err) {
        console.error('Failed to fetch reports:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchReports();
  }, [selectedAgentId, startDate, endDate]);

  const renderContent = () => {
    if (loading || !reportStats) return null;
    
    const totalCalls = reportStats.reduce((sum, a) => sum + a.totalCalls, 0);
    let globalPos = 0, globalUnreach = 0, globalNeg = 0;
    
    reportStats.forEach(a => {
      globalPos += (a.statuses['INTERESTED'] || 0) + (a.statuses['POTENTIAL'] || 0) + (a.statuses['NOT READY YET'] || 0);
      globalUnreach += (a.statuses['BUSY'] || 0) + (a.statuses['SWITCH OFF'] || 0) + (a.statuses['NOT ANSWERING'] || 0);
      globalNeg += (a.statuses['NOT INTERESTED'] || 0) + (a.statuses['WRONG NUMBER'] || 0);
    });
    
    const posPercentage = totalCalls > 0 ? Math.round((globalPos / totalCalls) * 100) : 0;

    return (
      <>
        <div className="glass-panel" style={{ padding: '2rem', display: 'flex', justifyContent: 'space-around', alignItems: 'center', background: 'linear-gradient(135deg, rgba(255,255,255,0.05), rgba(255,255,255,0.0))' }}>
          <div style={{ textAlign: 'center' }}>
            <h2 style={{ fontSize: '2.5rem', margin: 0, color: 'var(--primary-accent)' }}>{totalCalls}</h2>
            <p style={{ margin: '0.5rem 0 0 0', color: 'var(--text-secondary)' }}>Total Calls Attempted</p>
          </div>
          <div style={{ textAlign: 'center' }}>
            <h2 style={{ fontSize: '2.5rem', margin: 0, color: '#10b981' }}>{globalPos}</h2>
            <p style={{ margin: '0.5rem 0 0 0', color: 'var(--text-secondary)' }}>Positive ({posPercentage}%)</p>
          </div>
          <div style={{ textAlign: 'center' }}>
            <h2 style={{ fontSize: '2.5rem', margin: 0, color: '#f59e0b' }}>{globalUnreach}</h2>
            <p style={{ margin: '0.5rem 0 0 0', color: 'var(--text-secondary)' }}>Unreachable</p>
          </div>
          <div style={{ textAlign: 'center' }}>
            <h2 style={{ fontSize: '2.5rem', margin: 0, color: '#ef4444' }}>{globalNeg}</h2>
            <p style={{ margin: '0.5rem 0 0 0', color: 'var(--text-secondary)' }}>Negative</p>
          </div>
        </div>

        <div className="glass-panel" style={{ padding: '1.5rem', overflowX: 'hidden' }}>
          <h3 style={{ marginBottom: '1.5rem' }}>Agent Performance Breakdown</h3>
          {reportStats.length > 0 ? (
          <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
            <thead>
              <tr>
                <th style={{ textAlign: 'left', padding: '8px', borderBottom: '1px solid var(--border-color)' }}>Agent</th>
                <th style={{ padding: '8px', borderBottom: '1px solid var(--border-color)' }}>Total</th>
                <th style={{ padding: '8px', borderBottom: '1px solid var(--border-color)', color: '#10b981' }}>Positive</th>
                <th style={{ padding: '8px', borderBottom: '1px solid var(--border-color)', color: '#f59e0b' }}>Unreach</th>
                <th style={{ padding: '8px', borderBottom: '1px solid var(--border-color)', color: '#ef4444' }}>Negative</th>
                <th style={{ padding: '8px', borderBottom: '1px solid var(--border-color)', fontSize: '0.75rem', color: '#10b981' }}>Intr</th>
                <th style={{ padding: '8px', borderBottom: '1px solid var(--border-color)', fontSize: '0.75rem', color: '#10b981' }}>Pot</th>
                <th style={{ padding: '8px', borderBottom: '1px solid var(--border-color)', fontSize: '0.75rem', color: '#10b981' }}>Not Rdy</th>
                <th style={{ padding: '8px', borderBottom: '1px solid var(--border-color)', fontSize: '0.75rem', color: '#f59e0b' }}>Busy</th>
                <th style={{ padding: '8px', borderBottom: '1px solid var(--border-color)', fontSize: '0.75rem', color: '#f59e0b' }}>Sw Off</th>
                <th style={{ padding: '8px', borderBottom: '1px solid var(--border-color)', fontSize: '0.75rem', color: '#f59e0b' }}>No Ans</th>
                <th style={{ padding: '8px', borderBottom: '1px solid var(--border-color)', fontSize: '0.75rem', color: '#ef4444' }}>Not Int</th>
                <th style={{ padding: '8px', borderBottom: '1px solid var(--border-color)', fontSize: '0.75rem', color: '#ef4444' }}>Wrng #</th>
              </tr>
            </thead>
            <tbody>
              {reportStats.map(agent => {
                 const pos = (agent.statuses['INTERESTED'] || 0) + (agent.statuses['POTENTIAL'] || 0) + (agent.statuses['NOT READY YET'] || 0);
                 const unreach = (agent.statuses['BUSY'] || 0) + (agent.statuses['SWITCH OFF'] || 0) + (agent.statuses['NOT ANSWERING'] || 0);
                 const neg = (agent.statuses['NOT INTERESTED'] || 0) + (agent.statuses['WRONG NUMBER'] || 0);
                 
                 return (
                   <tr key={agent.agentId}>
                     <td style={{ padding: '8px', borderBottom: '1px solid var(--border-color)', fontWeight: 'bold' }}>{agent.agentName}</td>
                     <td style={{ textAlign: 'center', padding: '8px', borderBottom: '1px solid var(--border-color)' }}>{agent.totalCalls}</td>
                     <td style={{ textAlign: 'center', padding: '8px', borderBottom: '1px solid var(--border-color)', color: '#10b981', fontWeight: 'bold' }}>{pos}</td>
                     <td style={{ textAlign: 'center', padding: '8px', borderBottom: '1px solid var(--border-color)', color: '#f59e0b', fontWeight: 'bold' }}>{unreach}</td>
                     <td style={{ textAlign: 'center', padding: '8px', borderBottom: '1px solid var(--border-color)', color: '#ef4444', fontWeight: 'bold' }}>{neg}</td>
                     <td style={{ textAlign: 'center', padding: '8px', borderBottom: '1px solid var(--border-color)', color: '#10b981' }}>{agent.statuses['INTERESTED'] || 0}</td>
                     <td style={{ textAlign: 'center', padding: '8px', borderBottom: '1px solid var(--border-color)', color: '#10b981' }}>{agent.statuses['POTENTIAL'] || 0}</td>
                     <td style={{ textAlign: 'center', padding: '8px', borderBottom: '1px solid var(--border-color)', color: '#10b981' }}>{agent.statuses['NOT READY YET'] || 0}</td>
                     <td style={{ textAlign: 'center', padding: '8px', borderBottom: '1px solid var(--border-color)', color: '#f59e0b' }}>{agent.statuses['BUSY'] || 0}</td>
                     <td style={{ textAlign: 'center', padding: '8px', borderBottom: '1px solid var(--border-color)', color: '#f59e0b' }}>{agent.statuses['SWITCH OFF'] || 0}</td>
                     <td style={{ textAlign: 'center', padding: '8px', borderBottom: '1px solid var(--border-color)', color: '#f59e0b' }}>{agent.statuses['NOT ANSWERING'] || 0}</td>
                     <td style={{ textAlign: 'center', padding: '8px', borderBottom: '1px solid var(--border-color)', color: '#ef4444' }}>{agent.statuses['NOT INTERESTED'] || 0}</td>
                     <td style={{ textAlign: 'center', padding: '8px', borderBottom: '1px solid var(--border-color)', color: '#ef4444' }}>{agent.statuses['WRONG NUMBER'] || 0}</td>
                   </tr>
                 );
              })}
            </tbody>
            <tfoot>
              <tr style={{ backgroundColor: 'rgba(255,255,255,0.03)', fontWeight: 'bold' }}>
                <td style={{ padding: '8px', borderTop: '2px solid var(--border-color)' }}>TOTALS</td>
                <td style={{ textAlign: 'center', padding: '8px', borderTop: '2px solid var(--border-color)' }}>{totalCalls}</td>
                <td style={{ textAlign: 'center', padding: '8px', borderTop: '2px solid var(--border-color)', color: '#10b981' }}>{globalPos}</td>
                <td style={{ textAlign: 'center', padding: '8px', borderTop: '2px solid var(--border-color)', color: '#f59e0b' }}>{globalUnreach}</td>
                <td style={{ textAlign: 'center', padding: '8px', borderTop: '2px solid var(--border-color)', color: '#ef4444' }}>{globalNeg}</td>
                <td style={{ textAlign: 'center', padding: '8px', borderTop: '2px solid var(--border-color)' }}>{reportStats.reduce((sum, a) => sum + (a.statuses['INTERESTED'] || 0), 0)}</td>
                <td style={{ textAlign: 'center', padding: '8px', borderTop: '2px solid var(--border-color)' }}>{reportStats.reduce((sum, a) => sum + (a.statuses['POTENTIAL'] || 0), 0)}</td>
                <td style={{ textAlign: 'center', padding: '8px', borderTop: '2px solid var(--border-color)' }}>{reportStats.reduce((sum, a) => sum + (a.statuses['NOT READY YET'] || 0), 0)}</td>
                <td style={{ textAlign: 'center', padding: '8px', borderTop: '2px solid var(--border-color)' }}>{reportStats.reduce((sum, a) => sum + (a.statuses['BUSY'] || 0), 0)}</td>
                <td style={{ textAlign: 'center', padding: '8px', borderTop: '2px solid var(--border-color)' }}>{reportStats.reduce((sum, a) => sum + (a.statuses['SWITCH OFF'] || 0), 0)}</td>
                <td style={{ textAlign: 'center', padding: '8px', borderTop: '2px solid var(--border-color)' }}>{reportStats.reduce((sum, a) => sum + (a.statuses['NOT ANSWERING'] || 0), 0)}</td>
                <td style={{ textAlign: 'center', padding: '8px', borderTop: '2px solid var(--border-color)' }}>{reportStats.reduce((sum, a) => sum + (a.statuses['NOT INTERESTED'] || 0), 0)}</td>
                <td style={{ textAlign: 'center', padding: '8px', borderTop: '2px solid var(--border-color)' }}>{reportStats.reduce((sum, a) => sum + (a.statuses['WRONG NUMBER'] || 0), 0)}</td>
              </tr>
            </tfoot>
          </table>
          ) : (
            <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)' }}>No calls made in this range.</div>
          )}
        </div>
      </>
    );
  };

  return (
    <div style={{ padding: '2rem', display: 'flex', flexDirection: 'column', gap: '2rem', flex: 1, overflowY: 'auto', background: 'var(--bg-body)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <h2>Calling Agent Reports</h2>
        
        <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', background: 'rgba(255,255,255,0.02)', padding: '0.5rem 1rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
          <span style={{ color: 'var(--text-secondary)' }}>From:</span>
          <input type="date" className="input-control select-premium" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          <span style={{ color: 'var(--text-secondary)' }}>To:</span>
          <input type="date" className="input-control select-premium" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </div>

        <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
          <div style={{ minWidth: '250px' }}>
            <select className="input-control select-premium" value={selectedAgentId} onChange={(e) => setSelectedAgentId(e.target.value)}>
              <option value="all">-- All Calling Agents --</option>
              {agents.map(a => (
                <option key={a.id} value={a.id}>{a.username}</option>
              ))}
            </select>
          </div>
          <button className="btn btn-primary" onClick={handleExportNegative} style={{ whiteSpace: 'nowrap', padding: '0.5rem 1rem' }}>
            Download Unreachable/Negative
          </button>
        </div>
      </div>

      {loading && (
        <div style={{ padding: '2rem', textAlign: 'center' }}>Loading reports...</div>
      )}

      {renderContent()}
    </div>
  );
}

export default AgentReports;
