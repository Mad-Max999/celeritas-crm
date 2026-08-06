const fs = require('fs');
const Papa = require('papaparse'); // We can just use papaparse because it handles commas inside quotes correctly

const csvText = fs.readFileSync('leads.csv', 'utf8');

Papa.parse(csvText, {
  header: true,
  skipEmptyLines: true,
  complete: function(results) {
    let ids = new Set();
    let duplicates = 0;
    for (const row of results.data) {
      const id = row['ID'];
      if (ids.has(id)) {
        duplicates++;
      } else {
        ids.add(id);
      }
    }
    console.log(`Duplicate IDs: ${duplicates}`);
    console.log(`Unique IDs: ${ids.size}`);
    console.log(`Total rows parsed: ${results.data.length}`);
  }
});
