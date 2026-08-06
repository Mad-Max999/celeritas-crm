const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('sales_data.db');

db.run("DELETE FROM Customers WHERE name = 'A' AND phone = 'B' AND sheet_id = 'F'", (err) => {
  if (err) console.error(err);
  else console.log('Successfully deleted the test row');
});
