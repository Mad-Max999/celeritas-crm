import React, { useState } from 'react';
import axios from 'axios';
import { LogIn, Lock, User } from 'lucide-react';

const API_URL = '/api';

function Login({ onLogin }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await axios.post(`${API_URL}/login`, { username, password });
      onLogin(res.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', height: '100vh', width: '100vw', overflow: 'hidden' }}>
      {/* Left Branding Panel */}
      <div style={{ 
        flex: 1, 
        background: 'linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%)', 
        display: 'flex', 
        flexDirection: 'column', 
        justifyContent: 'center', 
        alignItems: 'center', 
        color: 'var(--text-primary)', 
        padding: '3rem',
        position: 'relative',
        overflow: 'hidden'
      }}>
        {/* Subtle decorative circles */}
        <div style={{ position: 'absolute', top: '-10%', left: '-10%', width: '300px', height: '300px', borderRadius: '50%', background: 'rgba(239, 68, 68, 0.1)', filter: 'blur(40px)' }}></div>
        <div style={{ position: 'absolute', bottom: '-10%', right: '-10%', width: '400px', height: '400px', borderRadius: '50%', background: 'rgba(16, 185, 129, 0.1)', filter: 'blur(60px)' }}></div>
        
        <img src="/logo.png" alt="Celeritas" style={{ width: '280px', marginBottom: '1.5rem', zIndex: 1, mixBlendMode: 'multiply' }} />
        <p style={{ fontSize: '1.25rem', opacity: 0.8, textAlign: 'center', maxWidth: '450px', lineHeight: 1.6, zIndex: 1, fontWeight: 500, letterSpacing: '0.5px' }}>
          Enterprise Lead Allocation & Sales Management
        </p>
      </div>

      {/* Right Login Panel */}
      <div style={{ flex: 1, display: 'flex', justifyContent: 'center', alignItems: 'center', background: 'var(--bg-body)' }}>
        <div className="glass-panel animate-fade-in" style={{ width: '100%', maxWidth: '420px', padding: '3rem', border: 'none', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.05)' }}>
          <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
            <h2 style={{ fontSize: '1.8rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>Welcome Back</h2>
            <p style={{ color: 'var(--text-secondary)' }}>Sign in to continue to your dashboard</p>
          </div>
          
          {error && <div style={{ color: 'var(--danger)', background: 'rgba(220, 38, 38, 0.1)', padding: '12px', borderRadius: '8px', marginBottom: '1.5rem', textAlign: 'center', fontSize: '0.9rem', fontWeight: 500 }}>{error}</div>}
          
          <form onSubmit={handleSubmit}>
            <div className="input-group" style={{ marginBottom: '1.5rem' }}>
              <label style={{ fontWeight: 600, color: 'var(--text-primary)', marginBottom: '8px' }}>Username</label>
              <div style={{ position: 'relative' }}>
                <User size={18} style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }} />
                <input 
                  type="text" 
                  className="input-control select-premium" 
                  value={username} 
                  onChange={e => setUsername(e.target.value)} 
                  required 
                  style={{ paddingLeft: '40px', height: '48px' }}
                  placeholder="Enter your username"
                />
              </div>
            </div>
            
            <div className="input-group" style={{ marginBottom: '2rem' }}>
              <label style={{ fontWeight: 600, color: 'var(--text-primary)', marginBottom: '8px' }}>Password</label>
              <div style={{ position: 'relative' }}>
                <Lock size={18} style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }} />
                <input 
                  type="password" 
                  className="input-control select-premium" 
                  value={password} 
                  onChange={e => setPassword(e.target.value)} 
                  required 
                  style={{ paddingLeft: '40px', height: '48px' }}
                  placeholder="••••••••"
                />
              </div>
            </div>
            
            <button type="submit" className="btn btn-primary" style={{ width: '100%', height: '48px', fontSize: '1rem', fontWeight: 600, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }} disabled={loading}>
              {loading ? 'Authenticating...' : <>Sign In <LogIn size={18} /></>}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export default Login;
