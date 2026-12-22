import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import Login from './components/Login';
import AdminDashboard from './components/AdminDashboard';
import AgentDashboard from './components/AgentDashboard';
import { Search } from 'lucide-react';
import './index.css';

function App() {
  const [user, setUser] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  
  const [updateInfo, setUpdateInfo] = useState(null);
  const [updateStatus, setUpdateStatus] = useState(''); // 'available', 'downloading', 'downloaded', 'error'
  const [downloadProgress, setDownloadProgress] = useState(0);

  useEffect(() => {
    if (window.electronAPI) {
      window.electronAPI.onUpdateAvailable((info) => {
        setUpdateInfo(info);
        setUpdateStatus('available');
      });
      window.electronAPI.onUpdateDownloaded((info) => {
        setUpdateStatus('downloaded');
        setTimeout(() => {
          if (window.electronAPI) window.electronAPI.installUpdate();
        }, 3000);
      });
      window.electronAPI.onUpdateError((error) => {
        console.error('Update error:', error);
        setUpdateStatus('error');
      });
      window.electronAPI.onDownloadProgress((progressObj) => {
        setUpdateStatus('downloading');
        setDownloadProgress(Math.round(progressObj.percent));
      });
    }

    return () => {
      if (window.electronAPI) {
        window.electronAPI.removeAllUpdateListeners();
      }
    };
  }, []);

  const handleDownloadUpdate = () => {
    if (window.electronAPI) window.electronAPI.downloadUpdate();
  };

  const handleInstallUpdate = () => {
    if (window.electronAPI) window.electronAPI.installUpdate();
  };


  useEffect(() => {
    const loggedInUser = localStorage.getItem('user');
    if (loggedInUser) {
      setUser(JSON.parse(loggedInUser));
    }
  }, []);

  const handleLogin = (userData) => {
    setUser(userData);
    localStorage.setItem('user', JSON.stringify(userData));
  };

  const handleLogout = () => {
    setUser(null);
    localStorage.removeItem('user');
  };

  return (
    <Router>
      <div className="App">
        {updateStatus && (
          <div style={{ background: 'linear-gradient(90deg, var(--primary-accent) 0%, #1a365d 100%)', color: 'white', padding: '12px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', zIndex: 1000, boxShadow: '0 4px 6px rgba(0,0,0,0.1)' }}>
            <div>
              <strong style={{ fontSize: '1.1rem', display: 'block', marginBottom: '4px' }}>✨ Update Available! (v{updateInfo?.version || 'New'})</strong>
              <div style={{ fontSize: '0.9rem', opacity: 0.9 }}>
                {updateStatus === 'available' && 'A new version is available. Click download to get the latest features and bug fixes.'}
                {updateStatus === 'downloading' && `Downloading update... ${downloadProgress}%`}
                {updateStatus === 'downloaded' && 'Download complete! The application is restarting to install the update...'}
                {updateStatus === 'error' && 'An error occurred while checking for or downloading updates. Please try again later.'}
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center' }}>
              {updateStatus === 'available' && (
                <button onClick={handleDownloadUpdate} style={{ background: 'white', color: 'var(--primary-accent)', border: 'none', padding: '8px 20px', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer', transition: 'all 0.2s', boxShadow: '0 2px 4px rgba(0,0,0,0.1)' }}>Download Update</button>
              )}
              {updateStatus === 'downloading' && (
                <div style={{ width: '200px', background: 'rgba(255,255,255,0.2)', height: '10px', borderRadius: '5px', overflow: 'hidden' }}>
                   <div style={{ width: `${downloadProgress}%`, background: 'white', height: '100%', transition: 'width 0.2s' }}></div>
                </div>
              )}
              {updateStatus === 'downloaded' && (
                <button onClick={handleInstallUpdate} style={{ background: '#10B981', color: 'white', border: 'none', padding: '8px 20px', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer', transition: 'all 0.2s', boxShadow: '0 2px 4px rgba(0,0,0,0.1)' }}>Install & Restart Now</button>
              )}
              {updateStatus === 'available' && (
                <button onClick={() => setUpdateStatus('')} style={{ background: 'transparent', color: 'white', border: '1px solid rgba(255,255,255,0.4)', padding: '8px 12px', borderRadius: '6px', marginLeft: '12px', cursor: 'pointer' }}>Dismiss</button>
              )}
            </div>
          </div>
        )}
        {user && user.role === 'calling' && (
          <header style={{ padding: '1rem 2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-color)', background: 'var(--bg-surface)' }}>
            <div style={{ width: '250px' }}>
              <img src="/logo.png" alt="Celeritas" style={{ height: '40px', objectFit: 'contain' }} />
            </div>
            
            {user.role === 'calling' && (
              <div style={{ position: 'relative', flex: 1, maxWidth: '400px', margin: '0 2rem' }}>
                <Search size={18} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }} />
                <input 
                  type="text" 
                  className="input-control" 
                  placeholder="Search Name or Phone..." 
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{ width: '100%', paddingLeft: '2.5rem', borderRadius: '20px', background: 'var(--bg-color)' }}
                />
              </div>
            )}

            <div style={{ width: '250px', textAlign: 'right' }}>
              <span style={{ marginRight: '1rem' }}>Welcome, <b>{user.username}</b> ({user.role})</span>
              <button className="btn btn-warning" onClick={handleLogout}>Logout</button>
            </div>
          </header>
        )}
        <Routes>
          <Route path="/login" element={!user ? <Login onLogin={handleLogin} /> : <Navigate to="/" />} />
          
          <Route path="/" element={
            !user ? <Navigate to="/login" /> :
            (user.role === 'admin' || user.role === 'sales') ? <AdminDashboard user={user} onLogout={handleLogout} /> :
            <AgentDashboard user={user} searchQuery={searchQuery} />
          } />
        </Routes>
      </div>
    </Router>
  );
}

export default App;
