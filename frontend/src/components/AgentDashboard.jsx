import React, { useState, useEffect } from 'react';
import axios from 'axios';
import CustomerTimeline from './CustomerTimeline';
import { Phone, Calendar, Clock, DollarSign, XCircle, CheckCircle, ChevronRight, User, Search } from 'lucide-react';

const API_URL = '/api';
const CALL_STATUSES = [
  'NEW', 'BUSY', 'INTERESTED', 'NOT ANSWERING', 'NOT INTERESTED', 
  'NOT READY YET', 'PAID', 'POTENTIAL', 'SWITCH OFF', 'WRONG NUMBER'
];

// Kanban Groups
const KANBAN_COLUMNS = [
  { id: 'new', title: 'New Leads', statuses: ['NEW'] },
  { id: 'contacting', title: 'Trying to Reach', statuses: ['BUSY', 'NOT ANSWERING', 'SWITCH OFF'] },
  { id: 'progress', title: 'In Progress', statuses: ['NOT READY YET', 'INTERESTED'] },
  { id: 'potential', title: 'Potential', statuses: ['POTENTIAL'] },
  { id: 'closed', title: 'Closed', statuses: ['PAID'] },
  { id: 'lost', title: 'Lost', statuses: ['NOT INTERESTED', 'WRONG NUMBER'] }
];

function AgentDashboard({ user, searchQuery }) {
  const [customers, setCustomers] = useState([]);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [visibleCounts, setVisibleCounts] = useState({ new: 20, contacting: 20, progress: 20, potential: 20, closed: 20, lost: 20 });
  const [statFilter, setStatFilter] = useState('ALL');
  
  // Call Action Form State
  const [status, setStatus] = useState('');
  const [remarks, setRemarks] = useState('');
  const [nextCallDate, setNextCallDate] = useState('');
  const [updating, setUpdating] = useState(false);
  
  const [exportStartDate, setExportStartDate] = useState('');
  const [exportEndDate, setExportEndDate] = useState('');

  const handleDownloadCSV = () => {
    let url = `${API_URL}/export-customers?role=calling&userId=${user.id}&userName=${encodeURIComponent(user.username || 'Agent')}`;
    if (exportStartDate && exportEndDate) {
      url += `&startDate=${exportStartDate}&endDate=${exportEndDate}`;
    }
    window.open(url, '_blank');
  };

  const [stats, setStats] = useState({ callsMade: 0, leadsClosed: 0, leadsLost: 0 });

  const fetchAllocatedCustomers = async () => {
    try {
      const res = await axios.get(`${API_URL}/customers?role=calling&userId=${user.id}&_t=${Date.now()}`);
      setCustomers(res.data.customers || []);
      // Reset visible counts when fetching fresh data
      setVisibleCounts({ new: 20, contacting: 20, progress: 20, potential: 20, closed: 20, lost: 20 });
    } catch (err) {
      console.error(err);
    }
  };

  const handleLoadMore = (colId) => {
    setVisibleCounts(prev => ({
      ...prev,
      [colId]: (prev[colId] || 20) + 20
    }));
  };

  const fetchAgentStats = async () => {
    try {
      const res = await axios.get(`${API_URL}/agent-stats?userId=${user.id}&_t=${Date.now()}`);
      setStats(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchAllocatedCustomers();
    fetchAgentStats();
  }, [user.id]);

  const handleUpdateCall = async (e) => {
    e.preventDefault();
    if (!selectedCustomer) return;
    
    setUpdating(true);
    try {
      await axios.post(`${API_URL}/customers/${selectedCustomer.id}/call`, {
        agentId: user.id,
        status,
        remarks,
        nextCallDate
      });
      
      setStatus('');
      setRemarks('');
      setNextCallDate('');
      
      // Refresh list & stats
      fetchAllocatedCustomers();
      fetchAgentStats();
      
      // Update selected
      setSelectedCustomer(prev => ({ ...prev, status, next_call_date: nextCallDate }));
    } catch (err) {
      console.error(err);
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div className="crm-container animate-fade-in" style={{ flexDirection: 'column' }}>
      {/* Daily Report Card */}
      <div className="glass-panel" style={{ padding: '1rem 2rem', margin: '0 1.5rem 1rem 1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '1.2rem' }}>My Daily Report Card</h3>
          <p className="text-secondary" style={{ margin: '0.2rem 0 0 0', fontSize: '0.9rem' }}>Real-time performance for today</p>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.8rem' }}>
            <input 
              type="date" 
              className="input-control" 
              style={{ padding: '0.2rem 0.5rem', fontSize: '0.8rem', width: '120px' }} 
              value={exportStartDate} 
              onChange={e => setExportStartDate(e.target.value)} 
            />
            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>to</span>
            <input 
              type="date" 
              className="input-control" 
              style={{ padding: '0.2rem 0.5rem', fontSize: '0.8rem', width: '120px' }} 
              value={exportEndDate} 
              onChange={e => setExportEndDate(e.target.value)} 
            />
            <button className="btn btn-primary" style={{ padding: '0.2rem 0.8rem', fontSize: '0.8rem' }} onClick={handleDownloadCSV}>
              Export CSV
            </button>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', flex: 1, marginLeft: '1rem', justifyContent: 'flex-end', alignItems: 'center' }}>
            
            <div onClick={() => setStatFilter('ALL')} style={{ padding: '0.75rem 1.5rem', borderRight: '1px solid var(--border-color)', minWidth: '160px', cursor: 'pointer', background: statFilter === 'ALL' ? 'rgba(255,255,255,0.05)' : 'transparent', borderRadius: '8px' }}>
              <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Total Calls</div>
              <div style={{ fontSize: '2rem', fontWeight: '800', color: 'var(--text-primary)', marginTop: '4px' }}>{stats.callsMade || 0}</div>
            </div>

            <div onClick={() => setStatFilter(statFilter === 'POSITIVE' ? 'ALL' : 'POSITIVE')} style={{ padding: '0.75rem 1.5rem', borderRight: '1px solid var(--border-color)', minWidth: '180px', cursor: 'pointer', background: statFilter === 'POSITIVE' ? 'rgba(255,255,255,0.05)' : 'transparent', borderRadius: '8px' }}>
              <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--success)', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'flex', gap: '8px', alignItems: 'center' }}>
                Positive <span className="badge badge-interested" style={{ padding: '2px 6px', fontSize: '0.7rem' }}>{stats.callsMade > 0 ? Math.round((stats.positive / stats.callsMade) * 100) : 0}%</span>
              </div>
              <div style={{ fontSize: '2rem', fontWeight: '800', color: 'var(--success)', marginTop: '4px' }}>{stats.positive || 0}</div>
              <div style={{ display: 'flex', gap: '12px', fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '6px' }}>
                <span>Int: <strong style={{color: 'var(--text-primary)'}}>{stats.interestedCount || 0}</strong></span>
                <span>Pot: <strong style={{color: 'var(--text-primary)'}}>{stats.potentialCount || 0}</strong></span>
                <span>NRY: <strong style={{color: 'var(--text-primary)'}}>{stats.notReadyCount || 0}</strong></span>
              </div>
            </div>

            <div onClick={() => setStatFilter(statFilter === 'UNREACHABLE' ? 'ALL' : 'UNREACHABLE')} style={{ padding: '0.75rem 1.5rem', borderRight: '1px solid var(--border-color)', minWidth: '180px', cursor: 'pointer', background: statFilter === 'UNREACHABLE' ? 'rgba(255,255,255,0.05)' : 'transparent', borderRadius: '8px' }}>
              <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--warning)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Unreachable</div>
              <div style={{ fontSize: '2rem', fontWeight: '800', color: 'var(--warning)', marginTop: '4px' }}>{stats.unreachable || 0}</div>
              <div style={{ display: 'flex', gap: '12px', fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '6px' }}>
                <span>Busy: <strong style={{color: 'var(--text-primary)'}}>{stats.busyCount || 0}</strong></span>
                <span>Off: <strong style={{color: 'var(--text-primary)'}}>{stats.switchOffCount || 0}</strong></span>
                <span>NoAns: <strong style={{color: 'var(--text-primary)'}}>{stats.notAnsweringCount || 0}</strong></span>
              </div>
            </div>

            <div onClick={() => setStatFilter(statFilter === 'NEGATIVE' ? 'ALL' : 'NEGATIVE')} style={{ padding: '0.75rem 1.5rem', borderRight: '1px solid var(--border-color)', minWidth: '160px', cursor: 'pointer', background: statFilter === 'NEGATIVE' ? 'rgba(255,255,255,0.05)' : 'transparent', borderRadius: '8px' }}>
              <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--danger)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Negative</div>
              <div style={{ fontSize: '2rem', fontWeight: '800', color: 'var(--danger)', marginTop: '4px' }}>{stats.negative || 0}</div>
              <div style={{ display: 'flex', gap: '12px', fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '6px' }}>
                <span>NotInt: <strong style={{color: 'var(--text-primary)'}}>{stats.notInterestedCount || 0}</strong></span>
                <span>Wrong: <strong style={{color: 'var(--text-primary)'}}>{stats.wrongNumberCount || 0}</strong></span>
              </div>
            </div>

            <div style={{ padding: '0.75rem 1.5rem', borderRight: '1px solid var(--border-color)', minWidth: '160px' }}>
              <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Follow-ups</div>
              <div style={{ display: 'flex', gap: '20px', marginTop: '4px' }}>
                <div onClick={() => setStatFilter(statFilter === 'TODAY' ? 'ALL' : 'TODAY')} style={{ cursor: 'pointer', padding: '0 4px', background: statFilter === 'TODAY' ? 'rgba(255,255,255,0.05)' : 'transparent', borderRadius: '4px' }}>
                  <div style={{ fontSize: '1.5rem', fontWeight: '800', color: 'var(--warning)' }}>{stats.followUpsToday || 0}</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Today</div>
                </div>
                <div onClick={() => setStatFilter(statFilter === 'OVERDUE' ? 'ALL' : 'OVERDUE')} style={{ cursor: 'pointer', padding: '0 4px', background: statFilter === 'OVERDUE' ? 'rgba(255,255,255,0.05)' : 'transparent', borderRadius: '4px' }}>
                  <div style={{ fontSize: '1.5rem', fontWeight: '800', color: 'var(--danger)' }}>{stats.overdueFollowUps || 0}</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Overdue</div>
                </div>
              </div>
            </div>

            <div onClick={() => setStatFilter(statFilter === 'CLOSED' ? 'ALL' : 'CLOSED')} style={{ padding: '0.75rem 1.5rem', minWidth: '140px', cursor: 'pointer', background: statFilter === 'CLOSED' ? 'rgba(255,255,255,0.05)' : 'transparent', borderRadius: '8px' }}>
              <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--primary-accent)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Closed Today</div>
              <div style={{ fontSize: '2rem', fontWeight: '800', color: 'var(--primary-accent)', marginTop: '4px' }}>{stats.leadsClosed || 0}</div>
            </div>

          </div>
      </div>

      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
      {/* Kanban Board Area */}
      <div className="kanban-area" style={{ flex: selectedCustomer ? '0 0 65%' : '1', overflowX: 'auto', padding: '0 1.5rem 1.5rem 1.5rem', display: 'flex', gap: '1.5rem', background: 'var(--bg-body)', transition: 'all 0.3s ease' }}>
        
        {KANBAN_COLUMNS.map(col => {
          const todayStr = new Date().toISOString().split('T')[0];
          const columnCustomers = customers.filter(c => {
            const matchesStatus = col.statuses.includes(c.status || 'NEW');
            const matchesSearch = c.name?.toLowerCase().includes(searchQuery.toLowerCase()) || 
                                  c.phone?.includes(searchQuery);
            
            let matchesFilter = true;
            if (statFilter === 'OVERDUE') {
              matchesFilter = c.next_call_date && c.next_call_date !== '' && c.next_call_date < todayStr && !['PAID', 'NOT INTERESTED', 'WRONG NUMBER'].includes(c.status);
            } else if (statFilter === 'TODAY') {
              matchesFilter = c.next_call_date === todayStr;
            } else if (statFilter === 'POSITIVE') {
              matchesFilter = ['POTENTIAL', 'NOT READY YET', 'INTERESTED'].includes(c.status);
            } else if (statFilter === 'UNREACHABLE') {
              matchesFilter = ['BUSY', 'SWITCH OFF', 'NOT ANSWERING'].includes(c.status);
            } else if (statFilter === 'NEGATIVE') {
              matchesFilter = ['NOT INTERESTED', 'WRONG NUMBER'].includes(c.status);
            } else if (statFilter === 'CLOSED') {
              matchesFilter = c.status === 'PAID';
            }
            
            return matchesStatus && matchesSearch && matchesFilter;
          });
          if (['contacting', 'progress', 'potential'].includes(col.id)) {
            columnCustomers.sort((a, b) => {
              const dateA = a.next_call_date ? new Date(a.next_call_date) : new Date('9999-12-31');
              const dateB = b.next_call_date ? new Date(b.next_call_date) : new Date('9999-12-31');
              return dateA - dateB;
            });
          }
          
          const visibleCount = visibleCounts[col.id] || 20;
          const renderedCustomers = columnCustomers.slice(0, visibleCount);
          
          return (
            <div key={col.id} className="kanban-column" style={{ minWidth: '150px', flex: 1, display: 'flex', flexDirection: 'column' }}>
              <div className="kanban-col-header" style={{ marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ fontSize: '1.1rem', margin: 0 }}>{col.title}</h3>
                <span className="badge badge-default">{columnCustomers.length}</span>
              </div>
              
              <div className="kanban-col-body" style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {renderedCustomers.map(c => (
                  <div 
                    key={c.id} 
                    className={`kanban-card glass-panel \${selectedCustomer?.id === c.id ? 'active' : ''}`}
                    onClick={() => {
                      setSelectedCustomer(c);
                      setStatus(c.status || 'NEW');
                    }}
                    style={{
                      padding: '1rem',
                      cursor: 'pointer',
                      border: selectedCustomer?.id === c.id ? '2px solid var(--primary)' : '1px solid var(--border-color)',
                      borderRadius: '8px'
                    }}
                  >
                    <div className="flex-between mb-2">
                      <strong style={{ fontSize: '1.05rem' }}>{c.name}</strong>
                      <span className={`badge badge-\${(c.status || 'NEW').toLowerCase().replace(' ', '-')}`}>{c.status || 'NEW'}</span>
                    </div>
                    
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-secondary)', fontSize: '0.85rem', marginBottom: '8px' }}>
                      <Phone size={14} /> {c.phone}
                    </div>
                    
                    {c.sheet_date && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-secondary)', fontSize: '0.85rem', marginBottom: c.next_call_date ? '8px' : '0' }}>
                        <Clock size={14} /> Lead Date: {c.sheet_date}
                      </div>
                    )}
                    
                    {c.next_call_date && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--warning)', fontSize: '0.85rem' }}>
                        <Calendar size={14} /> Next: {new Date(c.next_call_date).toLocaleDateString()}
                      </div>
                    )}
                  </div>
                ))}
                {renderedCustomers.length === 0 && (
                  <div style={{ textAlign: 'center', padding: '2rem 1rem', color: 'var(--text-secondary)', border: '1px dashed var(--border-color)', borderRadius: '8px' }}>
                    No leads in this stage
                  </div>
                )}
                
                {columnCustomers.length > visibleCount && (
                  <button 
                    className="btn btn-primary" 
                    onClick={() => handleLoadMore(col.id)}
                    style={{ width: '100%', marginTop: '0.5rem', padding: '0.5rem', fontSize: '0.85rem' }}
                  >
                    Load More ({columnCustomers.length - visibleCount} remaining)
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Side Panel for Customer Details */}
      {selectedCustomer && (
        <div className="side-panel glass-panel animate-slide-up" style={{ width: '35%', borderLeft: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', height: '100%', overflowY: 'auto' }}>
          
          <div className="panel-header" style={{ padding: '1.5rem', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <h2 style={{ margin: '0 0 0.5rem 0' }}>{selectedCustomer.name}</h2>
              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><Phone size={16}/> {selectedCustomer.phone}</span>
                <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><User size={16}/> From: {selectedCustomer.sales_agent}</span>
              </div>
              
              {/* Full Customer Data from Sheet */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', fontSize: '0.85rem', background: 'rgba(255,255,255,0.03)', padding: '1rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                <div><strong>Profile:</strong> {selectedCustomer.customer_profile || 'N/A'}</div>
                <div><strong>Model:</strong> {selectedCustomer.model || 'N/A'}</div>
                <div><strong>Branch:</strong> {selectedCustomer.branch || 'N/A'}</div>
                <div><strong>Expected:</strong> {selectedCustomer.expected_date || 'N/A'}</div>
                <div style={{ gridColumn: 'span 2' }}><strong>Agent Feedback:</strong> {selectedCustomer.customer_feedback || 'N/A'}</div>
              </div>
            </div>
            <button className="btn btn-icon" onClick={() => setSelectedCustomer(null)} style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}>
              <XCircle size={24} />
            </button>
          </div>

          {selectedCustomer.status !== 'PAID' ? (
            <div style={{ padding: '1.5rem', borderBottom: '1px solid var(--border-color)' }}>
              <form onSubmit={handleUpdateCall}>
                <h4 style={{ marginBottom: '1rem' }}>Update Lead Status</h4>
                
                <div className="input-group">
                  <label>Call Status</label>
                  <select className="input-control select-premium" value={status} onChange={e => setStatus(e.target.value)} required>
                    <option value="">Select Status...</option>
                    {CALL_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                
                <div className="input-group">
                  <label>Calling Remarks</label>
                  <textarea className="input-control" rows="3" value={remarks} onChange={e => setRemarks(e.target.value)} placeholder="Enter notes from the call..." required />
                </div>
                
                <div className="input-group">
                  <label>Next Call Reschedule Date</label>
                  <input type="date" className="input-control select-premium" value={nextCallDate} onChange={e => setNextCallDate(e.target.value)} disabled={status === 'PAID'} />
                </div>
                
                <button type="submit" className="btn btn-primary w-full flex-center" disabled={updating}>
                  {updating ? 'Saving...' : 'Save Update'} <ChevronRight size={18} style={{ marginLeft: '8px' }} />
                </button>
              </form>
            </div>
          ) : (
            <div style={{ padding: '1.5rem', borderBottom: '1px solid var(--border-color)', background: 'rgba(16, 185, 129, 0.05)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--success)' }}>
                <CheckCircle size={20} />
                <h4 style={{ margin: 0 }}>Lead Closed (Paid)</h4>
              </div>
              <p style={{ margin: '0.5rem 0 0 0', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                This lead has been marked as paid and is now read-only.
              </p>
            </div>
          )}

          <div style={{ padding: '1.5rem', flex: 1 }}>
            <h4 style={{ marginBottom: '1rem' }}>Interaction Timeline</h4>
            <CustomerTimeline customerId={selectedCustomer.id} key={selectedCustomer.id + (updating ? 'u' : '')} />
          </div>

        </div>
      )}
      </div>
    </div>
  );
}

export default AgentDashboard;
