const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
const path = require('path');
const fs = require('fs');
const axios = require('axios');
const Papa = require('papaparse');
const cron = require('node-cron');
const bcrypt = require('bcryptjs');

const app = express();
app.use(cors());
app.use(express.json());

// Prevent browser caching of API responses
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

const connectionString = 'postgresql://neondb_owner:npg_EkLjTYmMGx07@ep-flat-brook-ayxa3lha.c-5.us-east-2.aws.neon.tech/neondb?sslmode=require';
const pool = new Pool({ connectionString });

const db = {
  serialize: (cb) => cb(),
  run: function(query, params, callback) {
    if (typeof params === 'function') {
      callback = params;
      params = [];
    }
    let i = 1;
    let safePgQuery = query.replace(/\?/g, () => '$' + (i++));
    
    if (safePgQuery.trim().toUpperCase().startsWith('INSERT') && safePgQuery.indexOf('RETURNING') === -1) {
       safePgQuery += ' RETURNING id';
    }

    pool.query(safePgQuery, params || [], (err, res) => {
      if (callback) {
        const context = {
          lastID: (res && res.rows && res.rows[0]) ? res.rows[0].id : null,
          changes: (res) ? res.rowCount : 0
        };
        callback.call(context, err);
      }
    });
  },
  get: function(query, params, callback) {
    if (typeof params === 'function') {
      callback = params;
      params = [];
    }
    let i = 1;
    let safePgQuery = query.replace(/\?/g, () => '$' + (i++));
    pool.query(safePgQuery, params || [], (err, res) => {
      if (callback) callback(err, (res && res.rows && res.rows.length > 0) ? res.rows[0] : null);
    });
  },
  all: function(query, params, callback) {
    if (typeof params === 'function') {
      callback = params;
      params = [];
    }
    let i = 1;
    let safePgQuery = query.replace(/\?/g, () => '$' + (i++));
    pool.query(safePgQuery, params || [], (err, res) => {
      if (callback) callback(err, res ? res.rows : []);
    });
  },
  prepare: function(query) {
    return {
      run: (...args) => {
        let callback = null;
        if (typeof args[args.length - 1] === 'function') {
          callback = args.pop();
        }
        db.run(query, args, callback);
      },
      finalize: () => {}
    }
  }
};

// Initialize Database
db.serialize(() => {
  // Users table
  db.run(`CREATE TABLE IF NOT EXISTS Users (
    id SERIAL PRIMARY KEY,
    username TEXT UNIQUE,
    password TEXT,
    role TEXT,
    active INTEGER DEFAULT 1
  )`);

  // Customers table
  db.run(`CREATE TABLE IF NOT EXISTS Customers (
    id SERIAL PRIMARY KEY,
    name TEXT,
    phone TEXT,
    source TEXT,
    status TEXT DEFAULT 'NEW',
    next_call_date TEXT,
    allocated_to INTEGER,
    sales_agent TEXT,
    sheet_date TEXT,
    sheet_id TEXT UNIQUE,
    customer_profile TEXT,
    model TEXT,
    expected_date TEXT,
    branch TEXT,
    customer_feedback TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(allocated_to) REFERENCES Users(id)
  )`);

  // Add sales_agent column if it doesn't exist (for existing databases)
                  
  // AgentAllocations table (Maps Sales Agent Name -> Calling Agent ID)
  db.run(`CREATE TABLE IF NOT EXISTS AgentAllocations (
    id SERIAL PRIMARY KEY,
    sales_agent_name TEXT UNIQUE,
    calling_agent_id INTEGER,
    is_active INTEGER DEFAULT 1,
    FOREIGN KEY(calling_agent_id) REFERENCES Users(id)
  )`);

  // Call Logs table
  db.run(`CREATE TABLE IF NOT EXISTS CallLogs (
    id SERIAL PRIMARY KEY,
    customer_id INTEGER,
    agent_id INTEGER,
    status TEXT,
    remarks TEXT,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(customer_id) REFERENCES Customers(id),
    FOREIGN KEY(agent_id) REFERENCES Users(id)
  )`);

  // Insert default admin if not exists
  db.get("SELECT * FROM Users WHERE username = 'admin'", (err, row) => {
    if (!row) {
      db.run("INSERT INTO Users (username, password, role) VALUES ('admin', 'admin123', 'admin')");
      db.run("INSERT INTO Users (username, password, role) VALUES ('sales1', 'sales123', 'sales')");
      db.run("INSERT INTO Users (username, password, role) VALUES ('agent1', 'agent123', 'calling')");
    }
  });
});

// --- API Endpoints ---

// Login
app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  db.get("SELECT id, username, password as db_pass, role, active FROM Users WHERE username = ?", [username], (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!row) return res.status(401).json({ error: 'Invalid credentials' });
    if (row.active === 0) return res.status(403).json({ error: 'Account deactivated. Please contact an administrator.' });
    
    // Check password
    let passwordMatches = false;
    let needsHashing = false;

    if (row.db_pass.startsWith('$2b$')) {
      // It's a bcrypt hash
      passwordMatches = bcrypt.compareSync(password, row.db_pass);
    } else {
      // It's plain text. If it matches, upgrade it!
      if (row.db_pass === password) {
        passwordMatches = true;
        needsHashing = true;
      }
    }

    if (!passwordMatches) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    if (needsHashing) {
      const hashed = bcrypt.hashSync(password, 10);
      db.run("UPDATE Users SET password = ? WHERE id = ?", [hashed, row.id]);
    }

    // Clean up response
    delete row.db_pass;
    res.json(row);
  });
});

// Create User (Admin only theoretically)
app.post('/api/users/create', (req, res) => {
  const { username, password, role } = req.body;
  if (!username || !password || !role) return res.status(400).json({ error: 'Missing fields' });
  
  const hashed = bcrypt.hashSync(password, 10);
  
  db.run("INSERT INTO Users (username, password, role) VALUES (?, ?, ?)", [username, hashed, role], function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ success: true, id: this.lastID });
  });
});

// Get Users (for allocation)
app.get('/api/users', (req, res) => {
  db.all("SELECT id, username, role, active FROM Users", [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// Edit User
app.put('/api/users/:id', (req, res) => {
  const { username, password } = req.body;
  if (!username) return res.status(400).json({ error: 'Username is required' });
  
  if (password) {
    const hashed = bcrypt.hashSync(password, 10);
    db.run("UPDATE Users SET username = ?, password = ? WHERE id = ?", [username, hashed, req.params.id], function(err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true });
    });
  } else {
    db.run("UPDATE Users SET username = ? WHERE id = ?", [username, req.params.id], function(err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true });
    });
  }
});

// Soft Delete User (Deactivate)
app.delete('/api/users/:id', (req, res) => {
  db.run("UPDATE Users SET active = 0 WHERE id = ?", [req.params.id], function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ success: true });
  });
});

// Reactivate User
app.put('/api/users/:id/reactivate', (req, res) => {
  db.run("UPDATE Users SET active = 1 WHERE id = ?", [req.params.id], function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ success: true });
  });
});

// Export Customers to CSV with History
app.get('/api/export-customers', (req, res) => {
  const { startDate, endDate, role, userId, userName } = req.query;
  
  let query = "";
  let params = [];
  
  if (role === 'calling' && userId) {
    // Calling Agent: Export Calls Made in the date range
    query = `
      SELECT 
        cl.timestamp as "Call Date",
        c.name as "Customer Name",
        c.phone as "Phone",
        cl.status as "Call Status",
        cl.remarks as "Remarks",
        c.sales_agent as "Sales Agent"
      FROM CallLogs cl
      JOIN Customers c ON cl.customer_id = c.id
      WHERE cl.agent_id = ?
    `;
    params.push(userId);
    
    if (startDate && endDate) {
      query += " AND DATE(cl.timestamp) >= ? AND DATE(cl.timestamp) <= ?";
      params.push(startDate, endDate);
    }
    
    query += " ORDER BY cl.timestamp DESC";
    
  } else {
    // Admin: Export All Leads with Call History
    query = `
      SELECT 
        c.sheet_date as "Date", 
        c.id as "ID", 
        c.name as "Name", 
        c.phone as "Phone", 
        c.status as "Status", 
        c.sales_agent as "Sales Agent", 
        a.calling_agent_id as "Calling Agent ID", 
        c.source as "Source",
        (
          SELECT STRING_AGG('[' || DATE(cl.timestamp) || '] ' || COALESCE(u.username, 'Agent') || ' - ' || cl.status || ': ' || COALESCE(cl.remarks, ''), ' | ')
          FROM CallLogs cl
          LEFT JOIN Users u ON cl.agent_id = u.id
          WHERE cl.customer_id = c.id
        ) as "Call History"
      FROM Customers c 
      LEFT JOIN AgentAllocations a ON c.sales_agent = a.sales_agent_name
      WHERE 1=1
    `;
    
    if (startDate && endDate) {
      query += " AND c.sheet_date >= ? AND c.sheet_date <= ?";
      params.push(startDate, endDate);
    }
    
    query += " ORDER BY c.sheet_date DESC";
  }

  db.all(query, params, (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    
    const csv = Papa.unparse(rows);
    res.header('Content-Type', 'text/csv');
    
    let filename = 'Lead_Database_Export.csv';
    if (role === 'calling') {
      const namePart = userName ? userName : 'Agent';
      const datePart = (startDate && endDate) ? `${startDate} TO ${endDate}` : 'ALL DATES';
      filename = `CALL LOG ${namePart} ${datePart}.csv`;
    }
    
    res.attachment(filename);
    res.send(csv);
  });
});


  // Export Negative/Unreachable Data
  app.get('/api/export-negative', (req, res) => {
    const { startDate, endDate, agentId } = req.query;
    
    let query = `
      SELECT 
        c.sheet_date as "Lead Date",
        c.name as "Customer Name",
        c.phone as "Phone",
        c.sales_agent as "Sales Agent Name",
        cl.status as "Call Status",
        cl.remarks as "Feedback"
      FROM CallLogs cl
      JOIN Customers c ON cl.customer_id = c.id
      WHERE cl.status IN ('BUSY', 'SWITCH OFF', 'NOT ANSWERING', 'NOT INTERESTED', 'WRONG NUMBER')
    `;
    let params = [];
    
    if (startDate && endDate) {
      query += " AND DATE(cl.timestamp) >= ? AND DATE(cl.timestamp) <= ?";
      params.push(startDate, endDate);
    }
    
    if (agentId && agentId !== 'all') {
      query += " AND cl.agent_id = ?";
      params.push(agentId);
    }
    
    query += " ORDER BY cl.timestamp DESC";
    
    db.all(query, params, (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      
      const csv = Papa.unparse(rows);
      res.header('Content-Type', 'text/csv');
      res.attachment(`Negative_Unreachable_Data_${startDate}_TO_${endDate}.csv`);
      res.send(csv);
    });
  });

  // Get Customers (Admin sees all, Agent sees only those belonging to assigned Sales Agents)
app.get('/api/customers', (req, res) => {
  const { userId, role, limit, offset, search } = req.query;
  
  let baseQuery = `
    FROM Customers c 
    LEFT JOIN AgentAllocations a ON c.sales_agent = a.sales_agent_name
  `;
  
  let whereClauses = [];
  let countParams = [];
  
  if (role === 'calling') {
    whereClauses.push("a.calling_agent_id = ?");
    countParams.push(userId);
  }
  
  if (search) {
    const searchPattern = `%${search}%`;
    whereClauses.push(`(
      c.name ILIKE ? OR 
      c.phone ILIKE ? OR 
      c.sales_agent ILIKE ? OR 
      c.status ILIKE ? OR 
      c.sheet_date ILIKE ?
    )`);
    countParams.push(searchPattern, searchPattern, searchPattern, searchPattern, searchPattern);
  }
  
  const whereSql = whereClauses.length > 0 ? " WHERE " + whereClauses.join(" AND ") : "";

  // 1. Get total count for pagination
  db.get(`SELECT COUNT(*) as total ${baseQuery} ${whereSql}`, countParams, (err, countRow) => {
    if (err) return res.status(500).json({ error: err.message });
    
    const totalCount = countRow ? parseInt(countRow.total, 10) : 0;
    
    // 2. Get data
    let dataQuery = `SELECT c.*, a.calling_agent_id ${baseQuery} ${whereSql} ORDER BY c.sheet_date DESC, c.id DESC`;
    let dataParams = [...countParams];
    
    if (limit) {
      dataQuery += " LIMIT ?";
      dataParams.push(parseInt(limit, 10));
    }
    if (offset) {
      dataQuery += " OFFSET ?";
      dataParams.push(parseInt(offset, 10));
    }

    db.all(dataQuery, dataParams, (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ customers: rows, totalCount });
    });
  });
});

// Admin: Get Sales Agents Summary
app.get('/api/sales-agents', (req, res) => {
  db.all(`
    SELECT 
      c.sales_agent, 
      COUNT(c.id) as total_leads, 
      MAX(a.calling_agent_id) as calling_agent_id,
      COALESCE(MAX(a.is_active), 1) as is_active
    FROM Customers c
    LEFT JOIN AgentAllocations a ON c.sales_agent = a.sales_agent_name
    WHERE c.sales_agent IS NOT NULL AND c.sales_agent != ''
    GROUP BY c.sales_agent
    ORDER BY COALESCE(MAX(a.is_active), 1) DESC, c.sales_agent ASC
  `, [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// Admin: Allocate Sales Agent to Calling Agent
app.post('/api/allocate-sales-agent', (req, res) => {
  const { sales_agent_name, calling_agent_id } = req.body;
  
  if (!calling_agent_id) {
    // Unassign but keep the active status
    db.run(`
      INSERT INTO AgentAllocations (sales_agent_name, calling_agent_id) 
      VALUES (?, NULL) 
      ON CONFLICT(sales_agent_name) DO UPDATE SET calling_agent_id = NULL
    `, [sales_agent_name], (err) => {
      if (err) return res.status(500).json({ error: err.message });
      return res.json({ success: true });
    });
  } else {
    // Insert or Replace
    db.run(`
      INSERT INTO AgentAllocations (sales_agent_name, calling_agent_id) 
      VALUES (?, ?) 
      ON CONFLICT(sales_agent_name) DO UPDATE SET calling_agent_id = excluded.calling_agent_id
    `, [sales_agent_name, calling_agent_id], (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true });
    });
  }
});

// Admin: Toggle Sales Agent Active Status
app.post('/api/sales-agent-status', (req, res) => {
  const { sales_agent_name, is_active } = req.body;
  
  db.run(`
    INSERT INTO AgentAllocations (sales_agent_name, is_active) 
    VALUES (?, ?) 
    ON CONFLICT(sales_agent_name) DO UPDATE SET is_active = excluded.is_active
  `, [sales_agent_name, is_active ? 1 : 0], (err) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ success: true });
  });
});

// Admin: Dashboard Stats
app.get('/api/stats', (req, res) => {
  const { agent, startDate, endDate } = req.query;
  const conditions = [];
  const params = [];

  if (agent) {
    conditions.push("sales_agent = ?");
    params.push(agent);
  }
  if (startDate) {
    conditions.push("sheet_date >= ?");
    params.push(startDate);
  }
  if (endDate) {
    conditions.push("sheet_date <= ?");
    params.push(endDate);
  }

  const filterClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : "WHERE 1=1";
  const filterClauseAnd = conditions.length > 0 ? `AND ${conditions.join(' AND ')}` : "";
  const hasDateRange = Boolean(startDate || endDate);

  const stats = {};
  db.get(`SELECT COUNT(*) as total FROM Customers ${filterClause}`, params, (err, row) => {
    stats.totalLeads = row ? parseInt(row.total, 10) : 0;
    db.get(`SELECT COUNT(*) as converted FROM Customers ${filterClause} AND status = 'PAID'`, params, (err, row) => {
      stats.convertedLeads = row ? parseInt(row.converted, 10) : 0;
      db.all(`SELECT status, COUNT(*) as count FROM Customers ${filterClause} GROUP BY status`, params, (err, rows) => {
        stats.statusBreakdown = (rows || []).map(r => ({ ...r, count: parseInt(r.count, 10) }));
        // Daily leads (all days in selected range, or latest 30 days by default)
        const dailyLimit = hasDateRange ? "ORDER BY sheet_date ASC" : "ORDER BY sheet_date DESC LIMIT 30";
        db.all(`SELECT sheet_date, COUNT(*) as count FROM Customers WHERE sheet_date IS NOT NULL ${filterClauseAnd} GROUP BY sheet_date ${dailyLimit}`, params, (err, rows) => {
          const mappedDaily = (rows || []).map(r => ({ ...r, count: parseInt(r.count, 10) }));
          stats.dailyLeads = hasDateRange ? mappedDaily : mappedDaily.reverse();
          // Agent leads grouped by date, agent, and model
          db.all(`SELECT sales_agent, sheet_date, model, COUNT(*) as count FROM Customers WHERE sales_agent IS NOT NULL ${filterClauseAnd} GROUP BY sales_agent, sheet_date, model`, params, (err, rows) => {
            stats.agentLeads = (rows || []).map(r => ({ ...r, count: parseInt(r.count, 10) }));
            // Leaderboard
            db.all(`
              SELECT 
                sales_agent, 
                COUNT(*) as total_leads,
                SUM(CASE WHEN status = 'PAID' THEN 1 ELSE 0 END) as converted_leads
              FROM Customers
              WHERE sales_agent IS NOT NULL ${filterClauseAnd}
              GROUP BY sales_agent
              ORDER BY converted_leads DESC, total_leads DESC
              LIMIT 10
            `, params, (err, lbRows) => {
              stats.leaderboard = (lbRows || []).map(r => ({
                sales_agent: r.sales_agent,
                total_leads: parseInt(r.total_leads, 10),
                converted_leads: parseInt(r.converted_leads, 10) || 0
              }));
              res.json(stats);
            });
          });
        });
      });
    });
  });
});

// Agent: Daily Dashboard Stats
app.get('/api/agent-stats', (req, res) => {
  const { userId } = req.query;
  const today = new Date().toISOString().split('T')[0];
  
  db.serialize(() => {
    const stats = { callsMade: 0, leadsClosed: 0, leadsLost: 0, totalAssigned: 0, inProgress: 0, followUpsToday: 0, overdueFollowUps: 0 };
    db.get(`
      SELECT 
        COUNT(*) as "callsMade",
        SUM(CASE WHEN status = 'PAID' THEN 1 ELSE 0 END) as "leadsClosed",
        SUM(CASE WHEN status IN ('POTENTIAL', 'NOT READY YET', 'INTERESTED') THEN 1 ELSE 0 END) as "positive",
        SUM(CASE WHEN status = 'INTERESTED' THEN 1 ELSE 0 END) as "interestedCount",
        SUM(CASE WHEN status = 'POTENTIAL' THEN 1 ELSE 0 END) as "potentialCount",
        SUM(CASE WHEN status = 'NOT READY YET' THEN 1 ELSE 0 END) as "notReadyCount",
        SUM(CASE WHEN status IN ('BUSY', 'SWITCH OFF', 'NOT ANSWERING') THEN 1 ELSE 0 END) as "unreachable",
        SUM(CASE WHEN status = 'BUSY' THEN 1 ELSE 0 END) as "busyCount",
        SUM(CASE WHEN status = 'SWITCH OFF' THEN 1 ELSE 0 END) as "switchOffCount",
        SUM(CASE WHEN status = 'NOT ANSWERING' THEN 1 ELSE 0 END) as "notAnsweringCount",
        SUM(CASE WHEN status IN ('NOT INTERESTED', 'WRONG NUMBER') THEN 1 ELSE 0 END) as "negative",
        SUM(CASE WHEN status = 'NOT INTERESTED' THEN 1 ELSE 0 END) as "notInterestedCount",
        SUM(CASE WHEN status = 'WRONG NUMBER' THEN 1 ELSE 0 END) as "wrongNumberCount"
      FROM CallLogs
      WHERE agent_id = ? AND date(timestamp) = ?
    `, [userId, today], (err, callRow) => {
      if (callRow) {
        Object.assign(stats, {
          callsMade: parseInt(callRow.callsMade, 10) || 0,
          leadsClosed: parseInt(callRow.leadsClosed, 10) || 0,
          leadsLost: parseInt(callRow.negative, 10) || 0, // backwards compatibility
          positive: parseInt(callRow.positive, 10) || 0,
          interestedCount: parseInt(callRow.interestedCount, 10) || 0,
          potentialCount: parseInt(callRow.potentialCount, 10) || 0,
          notReadyCount: parseInt(callRow.notReadyCount, 10) || 0,
          unreachable: parseInt(callRow.unreachable, 10) || 0,
          busyCount: parseInt(callRow.busyCount, 10) || 0,
          switchOffCount: parseInt(callRow.switchOffCount, 10) || 0,
          notAnsweringCount: parseInt(callRow.notAnsweringCount, 10) || 0,
          negative: parseInt(callRow.negative, 10) || 0,
          notInterestedCount: parseInt(callRow.notInterestedCount, 10) || 0,
          wrongNumberCount: parseInt(callRow.wrongNumberCount, 10) || 0
        });
      }
          
      db.get(`
        SELECT COUNT(c.id) as total,
               SUM(CASE WHEN c.status IN ('POTENTIAL', 'NOT READY YET', 'INTERESTED') THEN 1 ELSE 0 END) as "inProgress",
               SUM(CASE WHEN c.next_call_date = ? THEN 1 ELSE 0 END) as "followUps",
               SUM(CASE WHEN c.next_call_date < ? AND c.next_call_date != '' AND (c.status IS NULL OR c.status NOT IN ('PAID', 'NOT INTERESTED', 'WRONG NUMBER')) THEN 1 ELSE 0 END) as "overdueFollowUps"
        FROM Customers c
        LEFT JOIN AgentAllocations a ON c.sales_agent = a.sales_agent_name
        WHERE a.calling_agent_id = ?
      `, [today, today, userId], (err, row) => {
        if (row) {
          stats.totalAssigned = parseInt(row.total, 10) || 0;
          stats.inProgress = parseInt(row.inProgress, 10) || 0;
          stats.followUpsToday = parseInt(row.followUps, 10) || 0;
          stats.overdueFollowUps = parseInt(row.overdueFollowUps, 10) || 0;
        }
        res.json(stats);
      });
    });
  });
});

// Agent: Report Screen Stats
app.get('/api/agent-reports', (req, res) => {
  const { userId, startDate, endDate } = req.query;
  const today = new Date().toISOString().split('T')[0];
  const start = startDate || today;
  const end = endDate || today;

  let userFilter = '';
  let params = [start, end];
  if (userId && userId !== 'all' && userId !== '') {
    userFilter = 'AND agent_id = ?';
    params.push(userId);
  }

  db.all(`SELECT cus.sales_agent as agentName, COUNT(*) as count FROM CallLogs c JOIN customers cus ON c.customer_id = cus.id WHERE DATE(c.timestamp) >= ? AND DATE(c.timestamp) <= ? ${userFilter} GROUP BY cus.sales_agent`, params, (err, agentRows) => {
    if (err) return res.status(500).json({ error: err.message });
    
    db.all(`SELECT cus.sales_agent as agentName, c.status, COUNT(*) as count FROM CallLogs c JOIN customers cus ON c.customer_id = cus.id WHERE DATE(c.timestamp) >= ? AND DATE(c.timestamp) <= ? ${userFilter} GROUP BY cus.sales_agent, c.status`, params, (err, statusRows) => {
      if (err) return res.status(500).json({ error: err.message });

      const result = agentRows.map((agent, index) => {
        const aName = agent.agentname || agent.agentName || 'Unknown';
        const statuses = statusRows.filter(s => (s.agentname || s.agentName || 'Unknown') === aName);
        const statusObj = {};
        statuses.forEach(s => { statusObj[s.status.toUpperCase()] = parseInt(s.count, 10); });
        
        return {
          agentId: index,
          agentName: aName,
          totalCalls: parseInt(agent.count, 10),
          statuses: statusObj
        };
      });
      res.json(result);
    });
  });
});

const SALES_MODEL_GROUPS = [
  {
    key: '3w_keke',
    label: '3W / KEKE',
    models: ['PIAGGIO DIESEL', 'PIAGGIO PETROL', 'PIAGGIO USED KEKE', 'TVS KEKE']
  },
  {
    key: '2w_bike',
    label: '2W / BIKE',
    models: ['HERO BIKE', 'TVS BIKE']
  },
  {
    key: 'appliances',
    label: 'HOME APPLIANCES',
    models: ['TV', 'AIR CONDITIONER', 'REFRIGERATOR', 'CHEST FREEZER']
  }
];

// Shared helper to aggregate leads generated by sales agent and normalized model in a date range
function fetchSalesAgentModelReport(startDate, endDate, salesAgent, callback) {
  const today = new Date().toISOString().split('T')[0];
  const start = startDate || today;
  const end = endDate || today;

  let query = `
    SELECT
      COALESCE(NULLIF(TRIM(sales_agent), ''), 'Unknown') AS "salesAgent",
      COALESCE(NULLIF(UPPER(TRIM(model)), ''), 'UNSPECIFIED') AS "modelName",
      COUNT(*) AS "count",
      SUM(CASE WHEN status = 'PAID' THEN 1 ELSE 0 END) AS "convertedCount"
    FROM Customers
    WHERE sheet_date >= ? AND sheet_date <= ?
  `;
  const params = [start, end];

  if (salesAgent && salesAgent !== 'all') {
    query += ` AND COALESCE(NULLIF(TRIM(sales_agent), ''), 'Unknown') = ?`;
    params.push(salesAgent.trim());
  }

  query += `
    GROUP BY
      COALESCE(NULLIF(TRIM(sales_agent), ''), 'Unknown'),
      COALESCE(NULLIF(UPPER(TRIM(model)), ''), 'UNSPECIFIED')
  `;

  db.all(query, params, (err, rows) => {
    if (err) return callback(err);

    const modelSet = new Set();
    const agentMap = {};
    const modelTotals = {};
    let totalLeads = 0;
    let totalConverted = 0;

    (rows || []).forEach(r => {
      const agent = r.salesAgent || r.salesagent || 'Unknown';
      const model = r.modelName || r.modelname || 'UNSPECIFIED';
      const count = parseInt(r.count, 10) || 0;
      const converted = parseInt(r.convertedCount || r.convertedcount, 10) || 0;

      modelSet.add(model);
      if (!agentMap[agent]) {
        agentMap[agent] = { salesAgent: agent, totalLeads: 0, convertedLeads: 0, models: {} };
      }
      agentMap[agent].models[model] = (agentMap[agent].models[model] || 0) + count;
      agentMap[agent].totalLeads += count;
      agentMap[agent].convertedLeads += converted;

      modelTotals[model] = (modelTotals[model] || 0) + count;
      totalLeads += count;
      totalConverted += converted;
    });

    const knownModels = new Set(SALES_MODEL_GROUPS.flatMap(g => g.models));
    const otherModels = Array.from(modelSet)
      .filter(m => !knownModels.has(m))
      .sort((a, b) => {
        if (a === 'UNSPECIFIED') return 1;
        if (b === 'UNSPECIFIED') return -1;
        return a.localeCompare(b);
      });

    const modelGroups = SALES_MODEL_GROUPS.map(g => ({
      key: g.key,
      label: g.label,
      models: g.models,
      total: g.models.reduce((sum, m) => sum + (modelTotals[m] || 0), 0)
    }));

    if (otherModels.length > 0) {
      modelGroups.push({
        key: 'other',
        label: 'OTHER',
        models: otherModels,
        total: otherModels.reduce((sum, m) => sum + (modelTotals[m] || 0), 0)
      });
    }

    const models = modelGroups.flatMap(g => g.models);

    const agents = Object.values(agentMap).sort((a, b) => {
      if (b.totalLeads !== a.totalLeads) return b.totalLeads - a.totalLeads;
      return a.salesAgent.localeCompare(b.salesAgent);
    });

    callback(null, {
      startDate: start,
      endDate: end,
      models,
      modelGroups,
      agents,
      modelTotals,
      totalLeads,
      totalConverted
    });
  });
}

// Admin: Sales Agent Model-Wise Report Stats
app.get('/api/sales-agent-reports', (req, res) => {
  const { startDate, endDate, salesAgent } = req.query;
  fetchSalesAgentModelReport(startDate, endDate, salesAgent, (err, report) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(report);
  });
});

// Admin: Export Sales Agent Reports (matrix summary or raw leads in date range)
app.get('/api/export-sales-agent-reports', (req, res) => {
  const { startDate, endDate, salesAgent, type } = req.query;
  const today = new Date().toISOString().split('T')[0];
  const start = startDate || today;
  const end = endDate || today;

  if (type === 'leads') {
    let query = `
      SELECT
        sheet_date AS "Sheet Date",
        sheet_id AS "Lead ID",
        name AS "Customer Name",
        phone AS "Phone",
        COALESCE(NULLIF(TRIM(sales_agent), ''), 'Unknown') AS "Sales Agent",
        COALESCE(NULLIF(UPPER(TRIM(model)), ''), 'UNSPECIFIED') AS "Model",
        customer_profile AS "Profile",
        branch AS "Branch",
        expected_date AS "Expected Date",
        status AS "Status",
        customer_feedback AS "Customer Feedback"
      FROM Customers
      WHERE sheet_date >= ? AND sheet_date <= ?
    `;
    const params = [start, end];
    if (salesAgent && salesAgent !== 'all') {
      query += ` AND COALESCE(NULLIF(TRIM(sales_agent), ''), 'Unknown') = ?`;
      params.push(salesAgent.trim());
    }
    query += ` ORDER BY sheet_date DESC, sales_agent ASC, id DESC`;

    return db.all(query, params, (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      const csv = Papa.unparse(rows || []);
      res.header('Content-Type', 'text/csv');
      res.attachment(`Sales_Agent_Leads_${start}_TO_${end}.csv`);
      res.send(csv);
    });
  }

  fetchSalesAgentModelReport(start, end, salesAgent, (err, report) => {
    if (err) return res.status(500).json({ error: err.message });

    const matrixRows = report.agents.map(agent => {
      const row = {
        'Sales Agent': agent.salesAgent,
        'Total Leads': agent.totalLeads,
        'Paid': agent.convertedLeads
      };
      report.models.forEach(model => {
        row[model] = agent.models[model] || 0;
      });
      return row;
    });

    if (matrixRows.length > 0) {
      const totalsRow = {
        'Sales Agent': 'TOTALS',
        'Total Leads': report.totalLeads,
        'Paid': report.totalConverted
      };
      report.models.forEach(model => {
        totalsRow[model] = report.modelTotals[model] || 0;
      });
      matrixRows.push(totalsRow);
    }

    const csv = Papa.unparse(matrixRows);
    res.header('Content-Type', 'text/csv');
    res.attachment(`Sales_Agent_Model_Report_${start}_TO_${end}.csv`);
    res.send(csv);
  });
});

// Upload/Add Customers (Sales Agent or Admin)
app.post('/api/customers', (req, res) => {
  const customers = req.body; // Expecting array of objects
  if (!Array.isArray(customers)) return res.status(400).json({ error: 'Expected an array of customers' });

  const stmt = db.prepare("INSERT INTO Customers (name, phone, source) VALUES (?, ?, ?)");
  customers.forEach(c => {
    stmt.run(c.name, c.phone, c.source);
  });
  stmt.finalize();
  res.json({ success: true, count: customers.length });
});

// Allocate Customer
app.put('/api/customers/:id/allocate', (req, res) => {
  const { agentId } = req.body;
  db.run("UPDATE Customers SET allocated_to = ? WHERE id = ?", [agentId, req.params.id], function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ success: true });
  });
});

const syncGoogleSheets = async () => {
  try {
    const sheetUrl = 'https://docs.google.com/spreadsheets/d/14ZaE9-NGDpu9FOehICCLGgxxQswsxw_AB8t8nK_fcJE/export?format=csv&gid=0';
    const response = await axios.get(sheetUrl);
    
    return new Promise((resolve, reject) => {
      Papa.parse(response.data, {
        header: true,
        skipEmptyLines: true,
        complete: async function(results) {
          const rows = results.data;
          let count = 0;
          
          try {
            await pool.query("BEGIN");
            
            const batchSize = 1000;
            for (let i = 0; i < rows.length; i += batchSize) {
              const batch = rows.slice(i, i + batchSize);
              
              let values = [];
              let params = [];
              let paramIndex = 1;
              
              for (const row of batch) {
                const getVal = (possibleKeys) => {
                  for (const key of Object.keys(row)) {
                    if (possibleKeys.includes(key.trim().toUpperCase())) {
                      return row[key];
                    }
                  }
                  return '';
                };

                const sheetId = getVal(['ID']);
                const name = getVal(['NAME', 'CUSTOMER NAME', 'FULL NAME']) || 'Unknown';
                const phone = getVal(['PHONE', 'MOBILE', 'CONTACT', 'CUSTOMER CONTACT NO']) || '';
                const salesAgent = getVal(['AGENT NAME', 'AGENT', 'SALES AGENT']) || '';
                const profile = getVal(['CUSTOMER PROFILE', 'PROFILE']) || '';
                const model = getVal(['MODEL']) || '';
                const expectedDate = getVal(['EXPECTED DATE']) || '';
                const branch = getVal(['BRANCH']) || '';
                const feedback = getVal(['CUSTOMER FEEDBACK', 'FEEDBACK']) || '';
                
                let rawDate = getVal(['DATE', 'ENTRY DATE']) || new Date().toISOString().split('T')[0];
                let sheetDate = rawDate.split(' ')[0];
                
                if (sheetDate.includes('/')) {
                  const d = new Date(sheetDate);
                  if (!isNaN(d.getTime())) {
                    sheetDate = d.toISOString().split('T')[0];
                  }
                }
                
                if (sheetId && (name !== 'Unknown' || phone !== '')) {
                  values.push(`($${paramIndex++}, $${paramIndex++}, 'Google Sheets', $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++})`);
                  params.push(name, phone, salesAgent, sheetDate, sheetId, profile, model, expectedDate, branch, feedback);
                  count++;
                }
              }
              
              if (values.length > 0) {
                const query = `
                  INSERT INTO Customers (
                    name, phone, source, sales_agent, sheet_date, sheet_id,
                    customer_profile, model, expected_date, branch, customer_feedback
                  ) VALUES ${values.join(', ')}
                  ON CONFLICT(sheet_id) DO UPDATE SET
                    customer_profile = excluded.customer_profile,
                    model = excluded.model,
                    expected_date = excluded.expected_date,
                    branch = excluded.branch,
                    customer_feedback = excluded.customer_feedback
                `;
                await pool.query(query, params);
              }
            }
            
            await pool.query("COMMIT");
            resolve(count);
          } catch (err) {
            await pool.query("ROLLBACK");
            reject(err);
          }
        },
        error: (err) => reject(err)
      });
    });
  } catch (error) {
    throw error;
  }
};

// Fetch from Google Sheets endpoint
app.post('/api/fetch-google-sheets', async (req, res) => {
  try {
    const count = await syncGoogleSheets();
    res.json({ success: true, count, message: `Imported ${count} records.` });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update Call Status
app.post('/api/customers/:id/call', (req, res) => {
  const { agentId, status, remarks, nextCallDate } = req.body;
  const customerId = req.params.id;

  db.serialize(() => {
    // 1. Add log
    db.run("INSERT INTO CallLogs (customer_id, agent_id, status, remarks) VALUES (?, ?, ?, ?)",
      [customerId, agentId, status, remarks]);
    
    // 2. Update customer
    db.run("UPDATE Customers SET status = ?, next_call_date = ? WHERE id = ?",
      [status, nextCallDate, customerId], function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ success: true });
      });
  });
});

// Get Timeline/Logs for a Customer
app.get('/api/customers/:id/logs', (req, res) => {
  db.all(`
    SELECT l.*, u.username as agent_name 
    FROM CallLogs l 
    JOIN Users u ON l.agent_id = u.id 
    WHERE l.customer_id = ? 
    ORDER BY l.timestamp DESC`, 
  [req.params.id], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// Google Sheets Webhook
app.post('/api/webhook/google-sheets', (req, res) => {
  const row = req.body;
  if (!row.id) return res.status(400).json({ error: 'Missing ID' });

  const stmt = db.prepare(`
    INSERT INTO Customers (
      name, phone, source, sales_agent, sheet_date, sheet_id,
      customer_profile, model, expected_date, branch, customer_feedback
    ) VALUES (?, ?, 'Google Sheets', ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(sheet_id) DO UPDATE SET
      name = excluded.name,
      phone = excluded.phone,
      sales_agent = excluded.sales_agent,
      customer_profile = excluded.customer_profile,
      model = excluded.model,
      expected_date = excluded.expected_date,
      branch = excluded.branch,
      customer_feedback = excluded.customer_feedback
  `);

  const sheetDate = row.date ? row.date.split(' ')[0] : new Date().toISOString().split('T')[0];
  
  stmt.run(
    row.name || 'Unknown',
    row.phone || '',
    row.agent_name || '',
    sheetDate,
    row.id,
    row.profile || '',
    row.model || '',
    row.expected_date || '',
    row.branch || '',
    row.feedback || '',
    function(err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true, message: 'Row synced' });
    }
  );
  stmt.finalize();
});

// Serve Frontend Static Files
app.use(express.static(path.join(__dirname, '../frontend/dist')));
app.use((req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/dist/index.html'));
});

// --- CRON JOBS ---
// 1. Sync Google Sheets every 30 minutes
cron.schedule('*/30 * * * *', async () => {
  console.log('[CRON] Starting Google Sheets background sync...');
  try {
    const count = await syncGoogleSheets();
    console.log('[CRON] Successfully synced ' + count + ' records from Google Sheets.');
  } catch (err) {
    console.error('[CRON] Failed to sync Google Sheets:', err.message);
  }
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log('Server running on http://localhost:' + PORT);
});
