const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgresql://neondb_owner:npg_EkLjTYmMGx07@ep-flat-brook-ayxa3lha.c-5.us-east-2.aws.neon.tech/neondb?sslmode=require' });

async function test() {
  try {
    const res = await pool.query(`SELECT c.*, a.calling_agent_id FROM Customers c LEFT JOIN AgentAllocations a ON c.sales_agent = a.sales_agent_name WHERE a.calling_agent_id = '1' ORDER BY c.sheet_date DESC, c.id DESC LIMIT 5`);
    console.log(res.rows);
  } catch(e) {
    console.error("ERROR", e);
  }
  process.exit(0);
}
test();
