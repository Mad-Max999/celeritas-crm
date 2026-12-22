import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { 
  Users, 
  PhoneCall, 
  Database, 
  PieChart as PieChartIcon, 
  RefreshCw, 
  ArrowRight,
  TrendingUp,
  UserCheck,
  UserPlus,
  Download,
  Edit2,
  Trash2,
  Save,
  X,
  XCircle,
  Search,
  BarChart2,
  ChevronLeft,
  ChevronRight,
  Calendar,
  MapPin,
  MessageSquare,
  Phone,
  User,
  Clock,
  ClipboardList
} from 'lucide-react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LabelList
} from 'recharts';
import AgentReports from './AgentReports';
import SalesAgentReports from './SalesAgentReports';

const API_URL = '/api';

// Premium Color Palette for Charts
const COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6'];

function AdminDashboard({ user, onLogout }) {
  const [activeTab, setActiveTab] = useState('overview');
  const [globalAgentFilter, setGlobalAgentFilter] = useState('');
  const [overviewStartDate, setOverviewStartDate] = useState('');
  const [overviewEndDate, setOverviewEndDate] = useState('');
  
  // Data State
  const [stats, setStats] = useState({ totalLeads: 0, convertedLeads: 0, statusBreakdown: [], dailyLeads: [], agentLeads: [] });
  const [salesAgents, setSalesAgents] = useState([]);
  const [callingAgents, setCallingAgents] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [customers, setCustomers] = useState([]);
  
  // User Creation State
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState('calling');

  // User Edit State
  const [editingUserId, setEditingUserId] = useState(null);
  const [editUsername, setEditUsername] = useState('');
  const [editPassword, setEditPassword] = useState('');
  
  // Chart Interaction State
  const [selectedDateFilter, setSelectedDateFilter] = useState(null);
  
  // UI State
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  
  // Database Tab State
  const [totalCustomers, setTotalCustomers] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 100;
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [exportStartDate, setExportStartDate] = useState('');
  const [exportEndDate, setExportEndDate] = useState('');
  
  // Lead Details Modal State
  const [selectedLead, setSelectedLead] = useState(null);
  const [leadCallLogs, setLeadCallLogs] = useState([]);

  // Debounce search query
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 500);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  // Reset page to 1 when search changes
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch]);

  const fetchCustomers = async () => {
    try {
      const offset = (page - 1) * pageSize;
      let url = `${API_URL}/customers?role=admin&limit=${pageSize}&offset=${offset}`;
      if (debouncedSearch) {
        url += `&search=${encodeURIComponent(debouncedSearch)}`;
      }
      const custRes = await axios.get(url);
      setCustomers(custRes.data.customers || []);
      setTotalCustomers(custRes.data.totalCount || 0);
    } catch (err) {
      console.error("Error fetching customers:", err);
    }
  };

  useEffect(() => {
    fetchCustomers();
  }, [page, debouncedSearch]);

  const handleDownloadCSV = () => {
    let url = `${API_URL}/export-customers`;
    if (exportStartDate && exportEndDate) {
      url += `?startDate=${exportStartDate}&endDate=${exportEndDate}`;
    }
    const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', '');
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
  };

  const handleLeadClick = async (lead) => {
    setSelectedLead(lead);
    try {
      const res = await axios.get(`${API_URL}/customers/${lead.id}/logs`);
      setLeadCallLogs(res.data || []);
    } catch (err) {
      console.error("Error fetching lead logs:", err);
      setLeadCallLogs([]);
    }
  };

  const fetchData = async () => {
    try {
      // Fetch Stats
      const statsParams = new URLSearchParams();
      if (globalAgentFilter) statsParams.set('agent', globalAgentFilter);
      if (overviewStartDate) statsParams.set('startDate', overviewStartDate);
      if (overviewEndDate) statsParams.set('endDate', overviewEndDate);
      statsParams.set('_t', String(Date.now()));
      const statsUrl = `${API_URL}/stats?${statsParams.toString()}`;
      const statsRes = await axios.get(statsUrl);
      setStats(statsRes.data);

      // Fetch Sales Agents & Allocations
      const salesAgentsRes = await axios.get(`${API_URL}/sales-agents`);
      setSalesAgents(salesAgentsRes.data);

      // Fetch Calling Agents
      const usersRes = await axios.get(`${API_URL}/users`);
      setCallingAgents(usersRes.data.filter(u => u.role === 'calling'));
      setAllUsers(usersRes.data);
      
      // Customers are now fetched separately via fetchCustomers
    } catch (err) {
      console.error("Error fetching admin data:", err);
    }
  };

  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [globalAgentFilter, overviewStartDate, overviewEndDate]);

  const handleFetchGoogleSheets = async () => {
    setLoading(true);
    setMessage('');
    try {
      const res = await axios.post(`${API_URL}/fetch-google-sheets`);
      setMessage(res.data.message);
      fetchData(); // Refresh all data
    } catch (err) {
      setMessage('Error fetching data from Google Sheets.');
    } finally {
      setLoading(false);
      setTimeout(() => setMessage(''), 5000); // Clear message after 5s
    }
  };

  const handleAllocateSalesAgent = async (salesAgentName, callingAgentId) => {
    try {
      await axios.post(`${API_URL}/allocate-sales-agent`, { 
        sales_agent_name: salesAgentName, 
        calling_agent_id: callingAgentId 
      });
      fetchData(); // Refresh to show new allocations
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    try {
      await axios.post(`${API_URL}/users/create`, {
        username: newUsername,
        password: newPassword,
        role: newRole
      });
      setNewUsername('');
      setNewPassword('');
      setNewRole('calling');
      alert("User created successfully!");
      fetchData();
    } catch (err) {
      alert("Error creating user. Username might exist.");
    }
  };

  const handleEditUser = (agent) => {
    setEditingUserId(agent.id);
    setEditUsername(agent.username);
    setEditPassword('');
  };

  const handleSaveUser = async (id) => {
    try {
      await axios.put(`${API_URL}/users/${id}`, {
        username: editUsername,
        password: editPassword
      });
      setEditingUserId(null);
      fetchData();
    } catch (err) {
      alert("Error updating user.");
    }
  };

  const handleDeactivateUser = async (id) => {
    if (window.confirm("Are you sure you want to deactivate this agent? They will lose access to the system, but their call history will remain.")) {
      try {
        await axios.delete(`${API_URL}/users/${id}`);
        fetchData();
      } catch (err) {
        alert("Error deactivating user.");
      }
    }
  };

  const handleReactivateUser = async (id) => {
    if (window.confirm("Are you sure you want to reactivate this agent?")) {
      try {
        await axios.put(`${API_URL}/users/${id}/reactivate`);
        fetchData();
      } catch (err) {
        alert("Error reactivating user.");
      }
    }
  };

  // --- Chart Data Processing ---
  const pieData = stats.statusBreakdown.map((item) => ({
    name: item.status,
    value: item.count
  }));

  // Daily Leads Chart Data
  const dailyChartData = stats.dailyLeads.map(item => ({
    date: item.sheet_date,
    leads: item.count
  }));

  // Interactive Agent Chart Data
  let filteredAgentLeads = stats.agentLeads;
  if (selectedDateFilter) {
    filteredAgentLeads = stats.agentLeads.filter(a => a.sheet_date === selectedDateFilter);
  }
  
  const getCategory = (model) => {
    const m = (model || '').toUpperCase().trim();
    if (m.includes('TVS BIKE') || m.includes('HERO BIKE')) return '2W';
    if (m.includes('PIAGGIO DIESEL') || m.includes('PIAGGIO PETROL') || m.includes('TVS KEKE') || m.includes('PIAGGIO USED KEKE')) return '3W_REFINANCE';
    if (m === 'TV' || m.includes('AIR CONDITIONER') || m.includes('REFRIGERATOR') || m.includes('CHEST FREEZER')) return 'HOME_APPLIANCES';
    return 'OTHER';
  };

  const agentAggregations2W = {};
  const agentAggregations3WRef = {};
  const agentAggregationsAppliances = {};

  filteredAgentLeads.forEach(item => {
    const cat = getCategory(item.model);
    if (cat === '2W') {
      if (!agentAggregations2W[item.sales_agent]) agentAggregations2W[item.sales_agent] = 0;
      agentAggregations2W[item.sales_agent] += item.count;
    } else if (cat === '3W_REFINANCE') {
      if (!agentAggregations3WRef[item.sales_agent]) agentAggregations3WRef[item.sales_agent] = 0;
      agentAggregations3WRef[item.sales_agent] += item.count;
    } else if (cat === 'HOME_APPLIANCES') {
      if (!agentAggregationsAppliances[item.sales_agent]) agentAggregationsAppliances[item.sales_agent] = 0;
      agentAggregationsAppliances[item.sales_agent] += item.count;
    }
  });
  
  const agentChartData2W = Object.keys(agentAggregations2W).map(key => ({
    agent: key,
    leads: agentAggregations2W[key]
  })).sort((a,b) => b.leads - a.leads).slice(0, 8);
  
  const agentChartData3WRef = Object.keys(agentAggregations3WRef).map(key => ({
    agent: key,
    leads: agentAggregations3WRef[key]
  })).sort((a,b) => b.leads - a.leads).slice(0, 8);

  const agentChartDataAppliances = Object.keys(agentAggregationsAppliances).map(key => ({
    agent: key,
    leads: agentAggregationsAppliances[key]
  })).sort((a,b) => b.leads - a.leads).slice(0, 8);

  // Conversion Funnel Data
  const funnelData = [
    { name: 'Total Leads', value: stats.totalLeads || 0 },
    { name: 'Contacted', value: Math.max(0, (stats.totalLeads || 0) - (stats.statusBreakdown?.find(s => s.status === 'NEW')?.count || 0)) },
    { name: 'Interested', value: stats.statusBreakdown?.filter(s => ['INTERESTED', 'POTENTIAL', 'CALL BACK'].includes(s.status)).reduce((sum, s) => sum + s.count, 0) || 0 },
    { name: 'Converted', value: stats.convertedLeads || 0 }
  ];

  return (
    <>
    <div className="crm-container animate-fade-in">
      
      {/* Sidebar Navigation */}
      <div className="crm-sidebar glass-panel">
        <div className="sidebar-brand" style={{ padding: '2rem 1.5rem', display: 'flex', justifyContent: 'center' }}>
          <img src="/logo.png" alt="Celeritas" style={{ height: '80px', objectFit: 'contain' }} />
        </div>
        <nav className="sidebar-nav">
          <button 
            className={`nav-item ${activeTab === 'overview' ? 'active' : ''}`}
            onClick={() => setActiveTab('overview')}
          >
            <PieChartIcon size={18} /> <span>DASHBOARD</span>
          </button>
          <button 
            className={`nav-item ${activeTab === 'allocations' ? 'active' : ''}`}
            onClick={() => setActiveTab('allocations')}
          >
            <Users size={18} /> <span>Portfolio Mapping</span>
          </button>
          <button 
            className={`nav-item ${activeTab === 'users' ? 'active' : ''}`}
            onClick={() => setActiveTab('users')}
          >
            <UserPlus size={18} /> Manage Agents
          </button>
          <button 
            className={`nav-item ${activeTab === 'agent_reports' ? 'active' : ''}`}
            onClick={() => setActiveTab('agent_reports')}
          >
            <BarChart2 size={18} /> <span>Calling Agent Reports</span>
          </button>
          <button
            className={`nav-item ${activeTab === 'sales_agent_reports' ? 'active' : ''}`}
            onClick={() => setActiveTab('sales_agent_reports')}
          >
            <ClipboardList size={18} /> <span>Sales Agent Reports</span>
          </button>
          <button 
            className={`nav-item ${activeTab === 'database' ? 'active' : ''}`}
            onClick={() => setActiveTab('database')}
          >
            <Database size={18} /> <span>Lead Database</span>
          </button>
        </nav>
        
        <div className="sidebar-footer">
          <button className="btn btn-primary w-full flex-center" onClick={handleFetchGoogleSheets} disabled={loading}>
            <RefreshCw size={16} className={loading ? 'spin' : ''} style={{ marginRight: '8px' }} />
            {loading ? 'Syncing...' : 'Sync Sheets'}
          </button>
          {message && <div className="sync-message">{message}</div>}
        </div>
      </div>

      {/* Main Content Area */}
      <div className="crm-main">
        <header className="crm-header flex-between">
          <h1>{
            activeTab === 'overview' ? 'DASHBOARD' : 
            activeTab === 'allocations' ? 'Sales Agent Portfolio Mapping' : 
            activeTab === 'users' ? 'Manage Users & Agents' :
            activeTab === 'agent_reports' ? 'Calling Agent Reports' :
            activeTab === 'sales_agent_reports' ? 'Sales Agent Reports' :
            'Lead Database'
          }</h1>
          <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
            <div className="user-badge glass-panel">
              <UserCheck size={16} /> <span>Admin</span>
            </div>
            <button className="btn btn-warning" onClick={onLogout}>Logout</button>
          </div>
        </header>

        <div className={`crm-content ${activeTab === 'overview' ? 'overview-no-scroll' : ''}`}>
          
          {/* TAB: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="tab-pane animate-slide-up" style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden', gap: '0.65rem' }}>
              
              {/* Top Filter Bar (Agent + Date Range) */}
              <div className="flex-between glass-panel" style={{ padding: '0.5rem 1rem', borderRadius: '10px', border: '1px solid var(--border-color)', background: '#ffffff', flexShrink: 0, gap: '0.75rem', flexWrap: 'wrap' }}>
                <h3 style={{ margin: 0, fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '8px', whiteSpace: 'nowrap' }}>
                  <PieChartIcon size={18} color="var(--primary)" /> Performance Dashboard
                </h3>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.8rem', fontWeight: 500, color: 'var(--text-secondary)' }}>From:</span>
                  <input
                    type="date"
                    className="input-control select-premium"
                    style={{ padding: '0.28rem 0.5rem', fontSize: '0.8rem', width: 'auto' }}
                    value={overviewStartDate}
                    onChange={(e) => {
                      setOverviewStartDate(e.target.value);
                      setSelectedDateFilter(null);
                    }}
                  />
                  <span style={{ fontSize: '0.8rem', fontWeight: 500, color: 'var(--text-secondary)' }}>To:</span>
                  <input
                    type="date"
                    className="input-control select-premium"
                    style={{ padding: '0.28rem 0.5rem', fontSize: '0.8rem', width: 'auto' }}
                    value={overviewEndDate}
                    onChange={(e) => {
                      setOverviewEndDate(e.target.value);
                      setSelectedDateFilter(null);
                    }}
                  />
                  {(overviewStartDate || overviewEndDate) && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ padding: '0.28rem 0.6rem', fontSize: '0.78rem' }}
                      onClick={() => {
                        setOverviewStartDate('');
                        setOverviewEndDate('');
                        setSelectedDateFilter(null);
                      }}
                    >
                      Clear Dates
                    </button>
                  )}
                  <span style={{ fontSize: '0.8rem', fontWeight: 500, color: 'var(--text-secondary)', marginLeft: '0.25rem' }}>Sales Agent:</span>
                  <select 
                    className="input-control select-premium" 
                    style={{ width: '195px', padding: '0.28rem 0.6rem', fontSize: '0.8rem' }}
                    value={globalAgentFilter}
                    onChange={(e) => setGlobalAgentFilter(e.target.value)}
                  >
                    <option value="">All Sales Agents</option>
                    {salesAgents.filter(a => a.is_active === 1).map(a => (
                      <option key={a.sales_agent} value={a.sales_agent}>{a.sales_agent}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Compact Stat Strip */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.75rem', flexShrink: 0 }}>
                <div className="glass-panel" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.5rem 1rem', borderRadius: '10px', background: '#ffffff' }}>
                  <div style={{ width: '36px', height: '36px', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(99, 102, 241, 0.12)', color: '#6366f1', flexShrink: 0 }}>
                    <Users size={18} />
                  </div>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.6rem', minWidth: 0 }}>
                    <span style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1 }}>{stats.totalLeads.toLocaleString()}</span>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', whiteSpace: 'nowrap' }}>Total Leads</span>
                  </div>
                </div>
                
                <div className="glass-panel" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.5rem 1rem', borderRadius: '10px', background: '#ffffff' }}>
                  <div style={{ width: '36px', height: '36px', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(16, 185, 129, 0.12)', color: '#10b981', flexShrink: 0 }}>
                    <TrendingUp size={18} />
                  </div>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.6rem', minWidth: 0 }}>
                    <span style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1 }}>{stats.convertedLeads.toLocaleString()}</span>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', whiteSpace: 'nowrap' }}>Converted (PAID)</span>
                  </div>
                </div>
                
                <div className="glass-panel" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.5rem 1rem', borderRadius: '10px', background: '#ffffff' }}>
                  <div style={{ width: '36px', height: '36px', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(245, 158, 11, 0.12)', color: '#f59e0b', flexShrink: 0 }}>
                    <PhoneCall size={18} />
                  </div>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.6rem', minWidth: 0 }}>
                    <span style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1 }}>{salesAgents.filter(a => a.is_active === 1).length}</span>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', whiteSpace: 'nowrap' }}>Active Sales Agents</span>
                  </div>
                </div>
              </div>

              {/* Daily Total Leads Chart (Top Half) */}
              <div className="glass-panel" style={{ padding: '0.65rem 1rem', borderRadius: '12px', display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, background: '#ffffff' }}>
                <div className="flex-between" style={{ marginBottom: '0.25rem', flexShrink: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.75rem' }}>
                    <h3 style={{ margin: 0, fontSize: '0.95rem' }}>Daily Total Leads</h3>
                    <span className="text-secondary" style={{ fontSize: '0.75rem' }}>Click a bar to filter agent charts by date</span>
                  </div>
                  {selectedDateFilter && (
                    <button className="btn btn-icon" onClick={() => setSelectedDateFilter(null)} style={{ fontSize: '0.75rem', padding: '2px 8px', background: 'var(--primary-accent)', color: 'white', borderRadius: '4px', border: 'none', cursor: 'pointer' }}>
                      Clear Date ({selectedDateFilter})
                    </button>
                  )}
                </div>
                <div style={{ flex: 1, minHeight: 0, width: '100%' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={dailyChartData} margin={{ top: 18, right: 12, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-color)" />
                      <XAxis dataKey="date" tick={{ fill: 'var(--text-secondary)', fontSize: 10 }} />
                      <YAxis tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
                      <Tooltip 
                        cursor={{ fill: 'rgba(15,23,42,0.04)' }}
                        contentStyle={{ borderRadius: '8px', background: '#ffffff', border: '1px solid var(--border-color)' }}
                      />
                      <Bar 
                        dataKey="leads" 
                        fill="#10b981" 
                        radius={[4, 4, 0, 0]} 
                        onClick={(data) => {
                          if (data && data.date) setSelectedDateFilter(data.date);
                        }}
                        style={{ cursor: 'pointer' }}
                      >
                        <LabelList dataKey="leads" position="top" fill="#0f172a" fontSize={10} fontWeight={600} />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Bottom Row: 3 Equal Category Charts (No Overflow / No Scroll) */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.75rem', flex: 1.15, minHeight: 0 }}>
                {[
                  { title: 'Agent Wise 2W Leads', data: agentChartData2W, color: '#6366f1' },
                  { title: 'Agent Wise 3W & Refinance', data: agentChartData3WRef, color: '#10b981' },
                  { title: 'Agent Wise Home Appliances', data: agentChartDataAppliances, color: '#f59e0b' }
                ].map(chart => (
                  <div key={chart.title} className="glass-panel" style={{ padding: '0.65rem 0.9rem', borderRadius: '12px', display: 'flex', flexDirection: 'column', minHeight: 0, minWidth: 0, background: '#ffffff' }}>
                    <h3 style={{ margin: '0 0 0.25rem 0', fontSize: '0.9rem', flexShrink: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {chart.title} {selectedDateFilter && <span className="badge badge-interested">({selectedDateFilter})</span>}
                    </h3>
                    <div style={{ flex: 1, minHeight: 0, width: '100%' }}>
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={chart.data} margin={{ top: 18, right: 8, left: -18, bottom: 2 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-color)" />
                          <XAxis dataKey="agent" interval={0} angle={-22} textAnchor="end" height={42} tick={{ fill: 'var(--text-secondary)', fontSize: 10 }} tickFormatter={(v) => (v && v.length > 10 ? `${v.slice(0, 10)}…` : v)} />
                          <YAxis tick={{ fill: 'var(--text-secondary)', fontSize: 10 }} />
                          <Tooltip 
                            cursor={{ fill: 'rgba(15,23,42,0.04)' }}
                            contentStyle={{ borderRadius: '8px', background: '#ffffff', border: '1px solid var(--border-color)' }}
                          />
                          <Bar dataKey="leads" fill={chart.color} radius={[4, 4, 0, 0]}>
                            <LabelList dataKey="leads" position="top" fill="#0f172a" fontSize={10} fontWeight={600} />
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB: ALLOCATIONS (LIST VIEW) */}
          {activeTab === 'allocations' && (
            <div className="tab-pane animate-slide-up">
              <div className="glass-panel p-6">
                <div className="flex-between mb-4">
                  <div>
                    <h3 style={{ marginBottom: '0.25rem' }}>Portfolio Mapping (List View)</h3>
                    <p className="text-secondary" style={{ fontSize: '0.9rem' }}>Assign all leads from a Field Sales Agent directly to an internal Calling Agent.</p>
                  </div>
                </div>
                
                <div style={{ overflowX: 'auto' }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Sales Agent Name</th>
                        <th>Total Leads Uploaded</th>
                        <th>Assigned Calling Agent</th>
                        <th>Sales Agent Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {salesAgents.map((agent) => {
                        const assignedAgent = callingAgents.find(a => a.id === agent.calling_agent_id);
                        return (
                        <tr key={agent.sales_agent}>
                          <td style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{agent.sales_agent}</td>
                          <td><span className="badge badge-default">{agent.total_leads}</span></td>
                          <td>
                            <select 
                              className="input-control select-premium"
                              style={{ width: '250px' }}
                              value={agent.calling_agent_id || ''}
                              onChange={(e) => handleAllocateSalesAgent(agent.sales_agent, e.target.value)}
                            >
                              <option value="">-- Unassigned --</option>
                              {callingAgents.map(c => (
                                <option key={c.id} value={c.id} disabled={c.active === 0 && agent.calling_agent_id !== c.id}>
                                  {c.username} {c.active === 0 ? '(Inactive)' : ''}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td>
                            <button 
                              className={`btn ${agent.is_active === 1 ? 'btn-success' : 'btn-danger'}`} 
                              onClick={async () => {
                                try {
                                  await axios.post(`${API_URL}/sales-agent-status`, {
                                    sales_agent_name: agent.sales_agent,
                                    is_active: agent.is_active === 1 ? 0 : 1
                                  });
                                  fetchData();
                                } catch (e) {
                                  alert('Error updating status: ' + (e.response ? JSON.stringify(e.response.data) : e.message));
                                }
                              }}
                              style={{ padding: '6px 12px', fontSize: '0.85rem' }}
                            >
                              {agent.is_active === 1 ? 'Active' : 'Inactive'}
                            </button>
                          </td>
                        </tr>
                        );
                      })}
                      {salesAgents.length === 0 && (
                        <tr>
                          <td colSpan="4" style={{ textAlign: 'center', padding: '2rem' }}>No Sales Agents found. Sync Sheets first.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB: MANAGE USERS */}
          {activeTab === 'users' && (
            <div className="tab-pane animate-slide-up">
              <div className="grid-2">
                <div className="glass-panel p-6">
                  <h3 style={{ marginBottom: '1.5rem' }}>Create Calling Agent</h3>
                  <form onSubmit={handleCreateUser}>
                    <div className="input-group">
                      <label>Agent Username</label>
                      <input 
                        type="text" 
                        className="input-control select-premium" 
                        value={newUsername}
                        onChange={(e) => setNewUsername(e.target.value)}
                        placeholder="e.g. john_caller"
                        required
                      />
                    </div>
                    <div className="input-group">
                      <label>Agent Password</label>
                      <input 
                        type="text" 
                        className="input-control select-premium" 
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="e.g. secret123"
                        required
                      />
                    </div>
                    <button type="submit" className="btn btn-primary w-full">Create Agent Account</button>
                  </form>
                </div>

                <div className="glass-panel p-6">
                  <h3 style={{ marginBottom: '1.5rem' }}>Manage All Users</h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {allUsers.map(agent => (
                      <div key={agent.id} style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '1rem', background: 'rgba(255,255,255,0.05)', borderRadius: '8px', border: '1px solid var(--border-color)', justifyContent: 'space-between' }}>
                        
                        {editingUserId === agent.id ? (
                          <div style={{ display: 'flex', gap: '1rem', flex: 1, alignItems: 'center' }}>
                            <input 
                              className="input-control select-premium" 
                              value={editUsername} 
                              onChange={e => setEditUsername(e.target.value)} 
                              style={{ width: '150px' }}
                            />
                            <input 
                              type="password"
                              className="input-control select-premium" 
                              placeholder="New password (optional)" 
                              value={editPassword} 
                              onChange={e => setEditPassword(e.target.value)} 
                              style={{ width: '180px' }}
                            />
                            <button className="btn btn-primary" onClick={() => handleSaveUser(agent.id)} style={{ padding: '6px 12px' }}><Save size={16} /></button>
                            <button className="btn btn-secondary" onClick={() => setEditingUserId(null)} style={{ padding: '6px 12px' }}><X size={16} /></button>
                          </div>
                        ) : (
                          <>
                            <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                              <div className="avatar">{agent.username.charAt(0).toUpperCase()}</div>
                              <div>
                                <strong style={{ textDecoration: agent.active === 0 ? 'line-through' : 'none', color: agent.active === 0 ? 'var(--text-secondary)' : 'inherit' }}>{agent.username}</strong>
                                {agent.active === 0 && <span className="badge" style={{ backgroundColor: 'var(--danger)', color: 'white', marginLeft: '8px', fontSize: '0.7rem' }}>Inactive</span>}
                                <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>ID: {agent.id} • Role: {agent.role === 'admin' ? 'Admin' : 'Calling Agent'}</div>
                              </div>
                            </div>
                            <div style={{ display: 'flex', gap: '8px' }}>
                              <button className="btn btn-secondary" onClick={() => handleEditUser(agent)} style={{ padding: '6px 12px' }}><Edit2 size={16} /></button>
                              {agent.active === 0 ? (
                                <button className="btn btn-primary" onClick={() => handleReactivateUser(agent.id)} style={{ padding: '6px 12px', backgroundColor: 'var(--success)', border: 'none' }}>Reactivate</button>
                              ) : (
                                <button className="btn btn-warning" onClick={() => handleDeactivateUser(agent.id)} style={{ padding: '6px 12px' }}><XCircle size={16} /></button>
                              )}
                            </div>
                          </>
                        )}
                        
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB: AGENT REPORTS */}
          {activeTab === 'agent_reports' && (
            <div className="tab-pane animate-slide-up" style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
              <AgentReports />
            </div>
          )}

          {/* TAB: SALES AGENT REPORTS */}
          {activeTab === 'sales_agent_reports' && (
            <div className="tab-pane animate-slide-up" style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
              <SalesAgentReports />
            </div>
          )}

          {/* TAB: DATABASE */}
          {activeTab === 'database' && (
            <div className="tab-pane animate-slide-up" style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
              <div className="glass-panel p-6" style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
                <div className="flex-between mb-4" style={{ alignItems: 'flex-start', flexShrink: 0 }}>
                  <div>
                    <h3 style={{ marginBottom: '12px' }}>Lead Database</h3>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', background: 'rgba(255,255,255,0.02)', padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', width: '350px' }}>
                      <Search size={16} className="text-secondary" />
                      <input 
                        type="text" 
                        placeholder="Search by name, phone, status, or agent..." 
                        style={{ background: 'transparent', border: 'none', color: 'var(--text-primary)', outline: 'none', width: '100%' }}
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                      />
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', alignItems: 'flex-end' }}>
                    <p className="text-secondary" style={{ fontSize: '0.85rem', margin: 0 }}>Total System Leads: {totalCustomers.toLocaleString()}</p>
                    <div style={{ display: 'flex', gap: '10px', alignItems: 'center', background: 'rgba(255,255,255,0.02)', padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                      <span style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--text-secondary)' }}>Export Range:</span>
                      <input type="date" className="input-control select-premium" style={{ padding: '6px', fontSize: '0.85rem', height: '32px' }} value={exportStartDate} onChange={e => setExportStartDate(e.target.value)} />
                      <span className="text-secondary" style={{ fontSize: '0.85rem' }}>to</span>
                      <input type="date" className="input-control select-premium" style={{ padding: '6px', fontSize: '0.85rem', height: '32px' }} value={exportEndDate} onChange={e => setExportEndDate(e.target.value)} />
                      <button className="btn btn-primary" style={{ padding: '6px 12px', height: '32px', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '6px' }} onClick={handleDownloadCSV}>
                        <Download size={14} /> Export CSV
                      </button>
                    </div>
                  </div>
                </div>
                <div className="data-table-container" style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Name</th>
                        <th>Phone</th>
                        <th>Status</th>
                        <th>Sales Agent</th>
                        <th>Source</th>
                      </tr>
                    </thead>
                    <tbody>
                      {customers.map(c => (
                        <tr key={c.id} onClick={() => handleLeadClick(c)} style={{ cursor: 'pointer' }}>
                          <td>{c.sheet_date || 'N/A'}</td>
                          <td style={{ fontWeight: 500 }}>{c.name}</td>
                          <td>{c.phone}</td>
                          <td><span className={`badge badge-${(c.status || 'NEW').toLowerCase().replace(' ', '-')}`}>{c.status}</span></td>
                          <td>{c.sales_agent}</td>
                          <td className="text-secondary">{c.source}</td>
                        </tr>
                      ))}
                      {customers.length === 0 && (
                        <tr>
                          <td colSpan="6" style={{ textAlign: 'center', padding: '3rem' }}>
                            No customers found.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                  
                  {totalCustomers > pageSize && (
                    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '1rem', marginTop: '1.5rem', padding: '1rem', flexShrink: 0 }}>
                      <button 
                        className="btn btn-secondary" 
                        disabled={page === 1}
                        onClick={() => setPage(p => Math.max(1, p - 1))}
                      >
                        <ChevronLeft size={16} /> Previous
                      </button>
                      <span className="text-secondary" style={{ fontSize: '0.9rem' }}>
                        Page {page} of {Math.ceil(totalCustomers / pageSize)}
                      </span>
                      <button 
                        className="btn btn-secondary" 
                        disabled={page >= Math.ceil(totalCustomers / pageSize)}
                        onClick={() => setPage(p => p + 1)}
                      >
                        Next <ChevronRight size={16} />
                      </button>
                    </div>
                  )}
                  
                </div>
              </div>
            </div>
          )}

        </div>
      </div>

      {/* Lead Details Modal */}
      </div>
      {selectedLead && (
        <div className="modal-overlay" onClick={() => setSelectedLead(null)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2 style={{ marginBottom: '4px', fontSize: '1.5rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <User size={24} color="var(--primary-accent)" /> {selectedLead?.name}
                </h2>
                <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Phone size={14} /> {selectedLead?.phone}
                  </span>
                  <span className={`badge badge-${(selectedLead?.status || 'NEW').toLowerCase().replace(' ', '-')}`}>
                    {selectedLead?.status}
                  </span>
                </div>
              </div>
              <button className="btn btn-secondary" onClick={() => setSelectedLead(null)} style={{ padding: '8px' }}>
                <X size={20} />
              </button>
            </div>
            
            <div className="modal-body">
              <div className="grid-2" style={{ gap: '2rem' }}>
                
                {/* Left Column: Lead Details */}
                <div>
                  <h3 style={{ fontSize: '1.1rem', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <ClipboardList size={18} /> Profile Details
                  </h3>
                  
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    <div className="detail-card">
                      <div className="detail-icon"><Calendar size={20} /></div>
                      <div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Sheet Date</div>
                        <div style={{ fontWeight: 500 }}>{selectedLead.sheet_date || 'N/A'}</div>
                      </div>
                    </div>
                    
                    <div className="detail-card">
                      <div className="detail-icon"><User size={20} /></div>
                      <div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Sales Agent</div>
                        <div style={{ fontWeight: 500 }}>{selectedLead.sales_agent || 'Unassigned'}</div>
                      </div>
                    </div>

                    <div className="detail-card">
                      <div className="detail-icon"><MapPin size={20} /></div>
                      <div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Branch & Source</div>
                        <div style={{ fontWeight: 500 }}>{selectedLead.branch || 'Unknown'} • {selectedLead.source || 'Unknown'}</div>
                      </div>
                    </div>

                    <div className="detail-card">
                      <div className="detail-icon"><Clock size={20} /></div>
                      <div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Important Dates</div>
                        <div style={{ fontWeight: 500, fontSize: '0.9rem' }}>
                          Next Call: {selectedLead.next_call_date ? new Date(selectedLead.next_call_date).toLocaleDateString() : 'N/A'}
                          <br />
                          Expected: {selectedLead.expected_date ? new Date(selectedLead.expected_date).toLocaleDateString() : 'N/A'}
                        </div>
                      </div>
                    </div>
                    
                    <div className="detail-card" style={{ flexDirection: 'column', gap: '8px' }}>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <MessageSquare size={14} /> Customer Feedback
                      </div>
                      <div style={{ fontWeight: 500, fontSize: '0.95rem', fontStyle: selectedLead.customer_feedback ? 'normal' : 'italic', color: selectedLead.customer_feedback ? 'inherit' : 'var(--text-secondary)' }}>
                        {selectedLead.customer_feedback || 'No initial feedback recorded.'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right Column: Call History Timeline */}
                <div>
                  <h3 style={{ fontSize: '1.1rem', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <PhoneCall size={18} /> Call History Timeline
                  </h3>
                  
                  {leadCallLogs.length > 0 ? (
                    <div className="timeline">
                      {leadCallLogs.map((log) => (
                        <div key={log.id} className="timeline-item">
                          <div className="timeline-date">
                            {new Date(log.timestamp).toLocaleString(undefined, {
                              year: 'numeric', month: 'short', day: 'numeric', 
                              hour: '2-digit', minute: '2-digit'
                            })} 
                            &nbsp;•&nbsp; <span style={{ color: 'var(--primary-accent)' }}>{log.agent_name}</span>
                          </div>
                          <div className="timeline-content">
                            <div style={{ marginBottom: '6px' }}>
                              <span className={`badge badge-${(log.status || '').toLowerCase().replace(' ', '-')}`}>
                                {log.status}
                              </span>
                            </div>
                            <div style={{ fontSize: '0.95rem', color: 'var(--text-primary)' }}>
                              {log.remarks || 'No remarks provided.'}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="glass-panel" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                      <PhoneCall size={32} style={{ opacity: 0.2, margin: '0 auto 1rem' }} />
                      <p>No call history available for this lead.</p>
                    </div>
                  )}
                </div>

              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default AdminDashboard;