const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('database.sqlite');
db.all("SELECT c.agent_id, u.username as agentName, c.status FROM CallLogs c LEFT JOIN Users u ON c.agent_id = u.id LIMIT 5", (err, rows) => {
  console.log('CallLogs with Calling Agents (Users):', rows);
});
db.all("SELECT c.id, c.sales_agent_id, sa.name as salesAgentName, c.status FROM CallLogs c LEFT JOIN SalesAgents sa ON c.sales_agent_id = sa.id LIMIT 5", (err, rows) => {
  console.log('CallLogs with Sales Agents:', rows);
});
