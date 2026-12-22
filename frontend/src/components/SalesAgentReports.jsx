import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Download } from 'lucide-react';

const API_URL = '/api';

const GROUP_STYLES = {
  '3w_keke': { color: '#b45309', headerBg: '#fef3c7', subBg: '#fffbeb' },
  '2w_bike': { color: '#4338ca', headerBg: '#e0e7ff', subBg: '#eef2ff' },
  'appliances': { color: '#047857', headerBg: '#d1fae5', subBg: '#ecfdf5' },
  'other': { color: '#475569', headerBg: '#e2e8f0', subBg: '#f8fafc' }
};

function SalesAgentReports() {
  const [salesAgents, setSalesAgents] = useState([]);
  const [selectedAgent, setSelectedAgent] = useState('all');

  const todayStr = new Date().toISOString().split('T')[0];
  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(todayStr);

  const [reportData, setReportData] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchSalesAgents = async () => {
      try {
        const res = await axios.get(`${API_URL}/sales-agents?_t=${Date.now()}`);
        setSalesAgents(res.data || []);
      } catch (err) {
        console.error('Failed to fetch sales agents:', err);
      }
    };
    fetchSalesAgents();
  }, []);

  useEffect(() => {
    const fetchReports = async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          startDate,
          endDate,
          salesAgent: selectedAgent,
          _t: String(Date.now())
        });
        const res = await axios.get(`${API_URL}/sales-agent-reports?${params.toString()}`);
        setReportData(res.data);
      } catch (err) {
        console.error('Failed to fetch sales agent reports:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchReports();
  }, [selectedAgent, startDate, endDate]);

  const handleDownload = (type) => {
    const params = new URLSearchParams({
      startDate,
      endDate,
      salesAgent: selectedAgent,
      type
    });
    const url = `${API_URL}/export-sales-agent-reports?${params.toString()}`;
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', '');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const renderContent = () => {
    if (loading || !reportData) return null;

    const { models = [], modelGroups = [], agents = [], modelTotals = {}, totalLeads = 0, totalConverted = 0 } = reportData;
    const paidPct = totalLeads > 0 ? Math.round((totalConverted / totalLeads) * 100) : 0;
    const activeGroups = modelGroups.length > 0 ? modelGroups : [{ key: 'other', label: 'MODELS', models, total: totalLeads }];

    const orderedColumns = [];
    activeGroups.forEach(group => {
      const style = GROUP_STYLES[group.key] || GROUP_STYLES.other;
      group.models.forEach((model, idx) => {
        orderedColumns.push({
          model,
          groupKey: group.key,
          color: style.color,
          headerBg: style.headerBg,
          subBg: style.subBg,
          isGroupEnd: idx === group.models.length - 1
        });
      });
    });

    const cellBorder = '1px solid #e2e8f0';
    const headerBorder = '1px solid #cbd5e1';
    const dividerBorder = '2px solid #94a3b8';

    return (
      <>
        {/* Compact Totals Summary Strip */}
        <div
          className="glass-panel"
          style={{
            padding: '0.65rem 1.25rem',
            display: 'flex',
            justifyContent: 'space-around',
            alignItems: 'center',
            flexShrink: 0,
            background: '#ffffff'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
            <span style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--primary-accent)' }}>{totalLeads}</span>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 500 }}>Total Leads</span>
          </div>
          <div style={{ width: '1px', height: '24px', background: '#cbd5e1' }} />
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
            <span style={{ fontSize: '1.35rem', fontWeight: 700, color: '#4338ca' }}>{agents.length}</span>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 500 }}>Sales Agents</span>
          </div>
          <div style={{ width: '1px', height: '24px', background: '#cbd5e1' }} />
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
            <span style={{ fontSize: '1.35rem', fontWeight: 700, color: '#b45309' }}>{orderedColumns.length}</span>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 500 }}>Models</span>
          </div>
          <div style={{ width: '1px', height: '24px', background: '#cbd5e1' }} />
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
            <span style={{ fontSize: '1.35rem', fontWeight: 700, color: '#047857' }}>{totalConverted}</span>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 500 }}>Paid ({paidPct}%)</span>
          </div>
        </div>

        {/* Expanded Table Container */}
        <div
          className="glass-panel"
          style={{
            padding: '1rem 1.25rem',
            display: 'flex',
            flexDirection: 'column',
            flex: 1,
            minHeight: '420px',
            overflow: 'hidden',
            background: '#ffffff'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexShrink: 0 }}>
            <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Agent &amp; Model Wise Leads Breakdown</h3>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              {startDate} to {endDate}
            </span>
          </div>

          {agents.length > 0 ? (
            <div style={{ flex: 1, minHeight: 0, overflow: 'auto', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
              <table className="sales-report-table">
                <thead>
                  <tr>
                    <th
                      rowSpan={2}
                      className="sticky-agent-col"
                      style={{
                        textAlign: 'left',
                        padding: '10px 12px',
                        borderBottom: '2px solid #94a3b8',
                        borderRight: cellBorder,
                        whiteSpace: 'nowrap',
                        verticalAlign: 'middle',
                        fontWeight: 700,
                        fontSize: '0.82rem',
                        color: 'var(--text-primary)',
                        minWidth: '175px'
                      }}
                    >
                      SALES AGENT
                    </th>
                    <th
                      rowSpan={2}
                      style={{
                        textAlign: 'center',
                        padding: '10px 10px',
                        borderBottom: '2px solid #94a3b8',
                        borderRight: cellBorder,
                        whiteSpace: 'nowrap',
                        verticalAlign: 'middle',
                        fontWeight: 700,
                        fontSize: '0.82rem',
                        color: 'var(--primary-accent)',
                        background: '#f8fafc',
                        minWidth: '64px'
                      }}
                    >
                      TOTAL
                    </th>
                    <th
                      rowSpan={2}
                      style={{
                        textAlign: 'center',
                        padding: '10px 10px',
                        borderBottom: '2px solid #94a3b8',
                        borderRight: dividerBorder,
                        whiteSpace: 'nowrap',
                        verticalAlign: 'middle',
                        fontWeight: 700,
                        fontSize: '0.82rem',
                        color: '#047857',
                        background: '#f8fafc',
                        minWidth: '60px'
                      }}
                    >
                      PAID
                    </th>
                    {activeGroups.map(group => {
                      const style = GROUP_STYLES[group.key] || GROUP_STYLES.other;
                      return (
                        <th
                          key={group.key}
                          colSpan={group.models.length}
                          style={{
                            textAlign: 'center',
                            padding: '8px 10px',
                            borderBottom: headerBorder,
                            borderRight: dividerBorder,
                            backgroundColor: style.headerBg,
                            color: style.color,
                            fontWeight: 700,
                            fontSize: '0.8rem',
                            letterSpacing: '0.04em',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          {group.label} ({group.total})
                        </th>
                      );
                    })}
                  </tr>
                  <tr>
                    {orderedColumns.map(col => (
                      <th
                        key={col.model}
                        style={{
                          textAlign: 'center',
                          padding: '8px 10px',
                          borderBottom: '2px solid #94a3b8',
                          borderRight: col.isGroupEnd ? dividerBorder : headerBorder,
                          backgroundColor: col.subBg,
                          color: col.color,
                          fontWeight: 700,
                          fontSize: '0.74rem',
                          lineHeight: 1.25,
                          whiteSpace: 'nowrap',
                          minWidth: '92px'
                        }}
                      >
                        {col.model}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {agents.map(agent => (
                    <tr key={agent.salesAgent}>
                      <td
                        className="sticky-agent-col"
                        style={{
                          padding: '9px 12px',
                          borderBottom: cellBorder,
                          borderRight: cellBorder,
                          fontWeight: 600,
                          whiteSpace: 'nowrap',
                          color: 'var(--text-primary)'
                        }}
                      >
                        {agent.salesAgent}
                      </td>
                      <td
                        style={{
                          textAlign: 'center',
                          padding: '9px 10px',
                          borderBottom: cellBorder,
                          borderRight: cellBorder,
                          fontWeight: 700,
                          color: 'var(--text-primary)'
                        }}
                      >
                        {agent.totalLeads}
                      </td>
                      <td
                        style={{
                          textAlign: 'center',
                          padding: '9px 10px',
                          borderBottom: cellBorder,
                          borderRight: dividerBorder,
                          color: '#047857',
                          fontWeight: 700
                        }}
                      >
                        {agent.convertedLeads}
                      </td>
                      {orderedColumns.map(col => {
                        const val = agent.models[col.model] || 0;
                        return (
                          <td
                            key={col.model}
                            style={{
                              textAlign: 'center',
                              padding: '9px 10px',
                              borderBottom: cellBorder,
                              borderRight: col.isGroupEnd ? dividerBorder : cellBorder,
                              color: val > 0 ? '#0f172a' : '#94a3b8',
                              fontWeight: val > 0 ? 600 : 400
                            }}
                          >
                            {val}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr style={{ backgroundColor: '#f1f5f9', fontWeight: 700 }}>
                    <td
                      className="sticky-agent-col"
                      style={{
                        padding: '10px 12px',
                        borderTop: '2px solid #94a3b8',
                        borderRight: cellBorder,
                        color: 'var(--text-primary)'
                      }}
                    >
                      TOTALS
                    </td>
                    <td
                      style={{
                        textAlign: 'center',
                        padding: '10px 10px',
                        borderTop: '2px solid #94a3b8',
                        borderRight: cellBorder,
                        color: 'var(--primary-accent)'
                      }}
                    >
                      {totalLeads}
                    </td>
                    <td
                      style={{
                        textAlign: 'center',
                        padding: '10px 10px',
                        borderTop: '2px solid #94a3b8',
                        borderRight: dividerBorder,
                        color: '#047857'
                      }}
                    >
                      {totalConverted}
                    </td>
                    {orderedColumns.map(col => (
                      <td
                        key={col.model}
                        style={{
                          textAlign: 'center',
                          padding: '10px 10px',
                          borderTop: '2px solid #94a3b8',
                          borderRight: col.isGroupEnd ? dividerBorder : cellBorder,
                          backgroundColor: col.subBg,
                          color: col.color
                        }}
                      >
                        {modelTotals[col.model] || 0}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              </table>
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)' }}>
              No leads generated in this date range.
            </div>
          )}
        </div>
      </>
    );
  };

  return (
    <div style={{ padding: '0.25rem 0.5rem', display: 'flex', flexDirection: 'column', gap: '0.85rem', flex: 1, minHeight: 0, overflow: 'hidden', background: 'var(--bg-body)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', flexShrink: 0 }}>
        <h2 style={{ margin: 0, fontSize: '1.25rem' }}>Sales Agent Reports</h2>

        <div style={{ display: 'flex', gap: '0.65rem', alignItems: 'center', background: '#ffffff', padding: '0.35rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
          <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>From:</span>
          <input type="date" className="input-control select-premium" style={{ padding: '0.35rem 0.6rem', fontSize: '0.85rem' }} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>To:</span>
          <input type="date" className="input-control select-premium" style={{ padding: '0.35rem 0.6rem', fontSize: '0.85rem' }} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </div>

        <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ minWidth: '200px' }}>
            <select className="input-control select-premium" style={{ padding: '0.4rem 0.75rem', fontSize: '0.85rem' }} value={selectedAgent} onChange={(e) => setSelectedAgent(e.target.value)}>
              <option value="all">-- All Sales Agents --</option>
              {salesAgents.map(a => (
                <option key={a.sales_agent} value={a.sales_agent}>{a.sales_agent}</option>
              ))}
            </select>
          </div>
          <button
            className="btn btn-primary"
            onClick={() => handleDownload('matrix')}
            style={{ whiteSpace: 'nowrap', padding: '0.45rem 0.9rem', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            <Download size={15} /> Download Report CSV
          </button>
          <button
            className="btn btn-secondary"
            onClick={() => handleDownload('leads')}
            style={{ whiteSpace: 'nowrap', padding: '0.45rem 0.9rem', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            <Download size={15} /> Download Leads Data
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

export default SalesAgentReports;
