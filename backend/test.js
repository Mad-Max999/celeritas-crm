const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('sales_data.db');
const today = new Date().toISOString().split('T')[0];
db.all("SELECT c.id, c.name, c.status, c.next_call_date FROM Customers c WHERE c.next_call_date < ? AND (c.status IS NULL OR c.status NOT IN ('PAID', 'NOT INTERESTED', 'WRONG NUMBER'))", [today], (err, rows) => { console.log(rows); });
