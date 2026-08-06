const fs = require('fs');
const Papa = require('papaparse'); // We can just use papaparse because it handles commas inside quotes correctly

const csvText = fs.readFileSync('leads.csv', 'utf8');

Papa.parse(csvText, {
  header: true,
  skipEmptyLines: true,
  complete: function(results) {
    let missingNameAndPhone = 0;
    for (const row of results.data) {
      if (!row['CUSTOMER NAME'] && !row['CUSTOMER CONTACT NO']) {
        missingNameAndPhone++;
      }
    }
    console.log(`Missing Name & Phone: ${missingNameAndPhone}`);
    console.log(`Total rows parsed: ${results.data.length}`);
  }
});
