const axios = require('axios');
const fs = require('fs');

async function download() {
  const res = await axios.get('https://docs.google.com/spreadsheets/d/14ZaE9-NGDpu9FOehICCLGgxxQswsxw_AB8t8nK_fcJE/export?format=csv&gid=0');
  fs.writeFileSync('leads.csv', res.data);
  console.log("Downloaded, lines:", res.data.split('\n').length);
}
download();
