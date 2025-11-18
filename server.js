// server.js
const express = require("express");
const cors = require("cors");
const xlsx = require("xlsx");
const path = require("path");

const app = express();
app.use(cors());
app.use(express.static("public"));

app.get("/data", (req, res) => {
  try {
    const filePath = path.join(__dirname, "dataset", "ipm.xlsx");
    const workbook = xlsx.readFile(filePath);
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = xlsx.utils.sheet_to_json(sheet, { defval: null });
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Gagal membaca file Excel" });
  }
});

const PORT = 3000;
app.listen(PORT, () => console.log(`Server berjalan di http://localhost:${PORT}`));
