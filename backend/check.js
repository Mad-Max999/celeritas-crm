const { Pool } = require('pg');
const pool = new Pool({ 
    connectionString: 'postgresql://neondb_owner:npg_EkLjTYmMGx07@ep-flat-brook-ayxa3lha.c-5.us-east-2.aws.neon.tech/neondb?sslmode=require' 
});

async function run() {
    const userId = 1;
    const today = new Date().toISOString().split('T')[0];
    
    // 1. Daily total calls attempted (today)
    const callsToday = await pool.query("SELECT COUNT(*) as count FROM CallLogs WHERE agent_id = $1 AND DATE(timestamp) = $2", [userId, today]);
    
    // 2. Last 30 day chart
    const last30 = await pool.query("SELECT DATE(timestamp) as date, COUNT(*) as calls FROM CallLogs WHERE agent_id = $1 AND DATE(timestamp) >= CURRENT_DATE - INTERVAL '30 days' GROUP BY DATE(timestamp) ORDER BY DATE(timestamp) ASC", [userId]);
    
    // 3. Status count for today
    const statusCount = await pool.query("SELECT status, COUNT(*) as count FROM CallLogs WHERE agent_id = $1 AND DATE(timestamp) = $2 GROUP BY status", [userId, today]);
    
    console.log("Today calls:", callsToday.rows[0].count);
    console.log("Last 30:", last30.rows);
    console.log("Status today:", statusCount.rows);
    
    pool.end();
}
run();
