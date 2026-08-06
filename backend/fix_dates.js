const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('sales_data.db');

db.all("SELECT id, sheet_date FROM Customers WHERE sheet_date LIKE '%/%'", (err, rows) => {
  if (err) return console.error(err);
  console.log('Found', rows.length, 'rows to update');
  
  db.serialize(() => {
    db.run('BEGIN TRANSACTION');
    let count = 0;
    const stmt = db.prepare('UPDATE Customers SET sheet_date = ? WHERE id = ?');
    for (const row of rows) {
      if (row.sheet_date && row.sheet_date.includes('/')) {
        let sheetDate = row.sheet_date.split(' ')[0];
        const d = new Date(sheetDate);
        if (!isNaN(d.getTime())) {
          sheetDate = d.toISOString().split('T')[0];
          stmt.run(sheetDate, row.id);
          count++;
        }
      }
    }
    stmt.finalize();
    db.run('COMMIT', () => {
      console.log('Successfully updated', count, 'rows');
    });
  });
});
