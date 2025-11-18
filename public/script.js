// Helper: ubah format angka IPM (gantikan koma -> titik)
function parseIPM(v) {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  if (s === "-" || s === "") return null;
  return Number(s.replace(",", "."));
}

function uniq(arr) { return Array.from(new Set(arr)); }

async function loadAndRender() {
  const res = await fetch("/data");
  let rows = await res.json();

  // Normalisasi kolom dataset agar seragam
  rows = rows.map(r => ({
    region: r["Nama Provinsi Kabupaten Kota"] ??
            r["Nama Provinsi / Kabupaten / Kota"] ??
            r["Nama"] ??
            r["Nama Provinsi Kabupaten Kota"],
    gender: (r["Jenis Kelamin"] ?? r["Jenis"] ?? r["Gender"] ?? "").trim(),
    ipm: parseIPM(r["IPM"] ?? r["Nilai IPM"] ?? r["IPM (Score)"] ?? r["Value"]),
    year: r["Tahun"] ?? r["Year"]
  })).filter(r => r.region && r.year);

  // Preview tabel
  const tbody = document.querySelector("#ipmTable tbody");
  tbody.innerHTML = "";
  rows.slice(0, 200).forEach(r => {
    const tr = document.createElement("tr");
    tr.innerHTML = `<td>${r.region}</td><td>${r.gender}</td><td>${r.ipm ?? "-"}</td><td>${r.year}</td>`;
    tbody.appendChild(tr);
  });

  // Hitung metrik
  const allIPM = rows.map(r => r.ipm).filter(v => v !== null);
  const avgAll = (allIPM.reduce((s, v) => s + v, 0) / allIPM.length) || 0;
  const maxVal = Math.max(...allIPM);
  const minVal = Math.min(...allIPM);

  const years = uniq(rows.map(r => r.year)).sort((a, b) => a - b);
  const latest = String(years[years.length - 1]);
  const rowsLatest = rows.filter(r => String(r.year) === latest && r.ipm !== null);

  // ✅ Normalisasi gender agar fleksibel
  const isMale = g => {
    const s = g.toLowerCase();
    return s.includes("laki") || s.includes("pria") || s.includes("cowok") || s.includes("lelaki");
  };
  const isFemale = g => {
    const s = g.toLowerCase();
    return s.includes("perem") || s.includes("wanita") || s.includes("cewek");
  };

  console.log("Daftar gender unik dalam data:", uniq(rowsLatest.map(r => r.gender)));

  const groupedByGender = { male: [], female: [] };
  rowsLatest.forEach(r => {
    if (isMale(r.gender)) groupedByGender.male.push(r.ipm);
    else if (isFemale(r.gender)) groupedByGender.female.push(r.ipm);
  });

  const avgMale = groupedByGender.male.length
    ? groupedByGender.male.reduce((s, v) => s + v, 0) / groupedByGender.male.length
    : 0;
  const avgFemale = groupedByGender.female.length
    ? groupedByGender.female.reduce((s, v) => s + v, 0) / groupedByGender.female.length
    : 0;
  const genderGap = (avgMale && avgFemale) ? (avgMale - avgFemale).toFixed(2) : "N/A";

  // Peningkatan tercepat
  const firstYear = String(years[0]);
  const avgByRegion = (year) => {
    const byRegion = {};
    rows.filter(r => String(r.year) === String(year) && r.ipm !== null).forEach(r => {
      byRegion[r.region] = byRegion[r.region] || [];
      byRegion[r.region].push(r.ipm);
    });
    const avg = {};
    Object.keys(byRegion).forEach(k => {
      avg[k] = byRegion[k].reduce((s, v) => s + v, 0) / byRegion[k].length;
    });
    return avg;
  };

  const avgFirst = avgByRegion(firstYear);
  const avgLatest = avgByRegion(latest);
  const diffs = [];
  Object.keys(avgLatest).forEach(region => {
    if (avgFirst[region] !== undefined) {
      diffs.push({ region, diff: avgLatest[region] - avgFirst[region] });
    }
  });
  diffs.sort((a, b) => b.diff - a.diff);
  const fastestImprove = diffs[0] ? `${diffs[0].region} (+${diffs[0].diff.toFixed(2)})` : "-";

  // Render metrik
  const metrics = [
    { title: "IPM Rata-rata (semua)", value: avgAll.toFixed(2) },
    { title: `IPM Tertinggi`, value: maxVal.toFixed(2) },
    { title: `IPM Terendah`, value: minVal.toFixed(2) },
    { title: `Avg Laki (tahun ${latest})`, value: avgMale ? avgMale.toFixed(2) : "-" },
    { title: `Avg Perempuan (tahun ${latest})`, value: avgFemale ? avgFemale.toFixed(2) : "-" },
    { title: `Gap Gender (M-F)`, value: genderGap },
    { title: `Peningkatan Tercepat`, value: fastestImprove }
  ];

  const metricsDiv = document.getElementById("metrics");
  metricsDiv.innerHTML = "";
  metrics.forEach(m => {
    const el = document.createElement("div");
    el.className = "metric";
    el.innerHTML = `<h3>${m.title}</h3><p>${m.value}</p>`;
    metricsDiv.appendChild(el);
  });

  // 🎨 Warna dasar
  const warnaHijauMerah = ["#66bb6a", "#ef5350", "#81c784", "#e57373"];
  const warnaHijauGradient = ["#4CAF50", "#66bb6a", "#81c784", "#a5d6a7", "#c8e6c9"];

  // === Chart 1: Line Chart (Rata-rata IPM per Tahun)
  const avgPerYear = years.map(y => {
    const vals = rows.filter(r => String(r.year) === String(y) && r.ipm !== null).map(r => r.ipm);
    const avg = vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : null;
    return avg ? +avg.toFixed(2) : null;
  });

  new Chart(document.getElementById("chartLine"), {
    type: "line",
    data: {
      labels: years,
      datasets: [{
        label: "IPM Rata-rata per Tahun",
        data: avgPerYear,
        borderColor: "#388e3c",
        backgroundColor: "rgba(102,187,106,0.6)",
        fill: true
      }]
    },
    options: { responsive: true, maintainAspectRatio: false }
  });

  // === Chart 2: Bar Chart (Avg Laki vs Perempuan)
  const malePerYear = years.map(y => {
    const vals = rows.filter(r => String(r.year) === String(y) && isMale(r.gender) && r.ipm !== null).map(r => r.ipm);
    return vals.length ? +(vals.reduce((s, v) => s + v, 0) / vals.length).toFixed(2) : null;
  });
  const femalePerYear = years.map(y => {
    const vals = rows.filter(r => String(r.year) === String(y) && isFemale(r.gender) && r.ipm !== null).map(r => r.ipm);
    return vals.length ? +(vals.reduce((s, v) => s + v, 0) / vals.length).toFixed(2) : null;
  });

  new Chart(document.getElementById("chartBarGender"), {
    type: "bar",
    data: {
      labels: years,
      datasets: [
        { label: "Laki - Laki", data: malePerYear, backgroundColor: "#66bb6a" },
        { label: "Perempuan", data: femalePerYear, backgroundColor: "#ef5350" }
      ]
    },
    options: { responsive: true, maintainAspectRatio: false }
  });

  // === Chart 3: Stacked Bar (IPM per Region)
  const uniqRegions = uniq(rowsLatest.map(r => r.region));
  const maleByRegion = uniqRegions.map(reg => {
    const vals = rowsLatest.filter(r => r.region === reg && isMale(r.gender)).map(r => r.ipm);
    return vals.length ? +(vals.reduce((s, v) => s + v, 0) / vals.length).toFixed(2) : 0;
  });
  const femaleByRegion = uniqRegions.map(reg => {
    const vals = rowsLatest.filter(r => r.region === reg && isFemale(r.gender)).map(r => r.ipm);
    return vals.length ? +(vals.reduce((s, v) => s + v, 0) / vals.length).toFixed(2) : 0;
  });

  new Chart(document.getElementById("chartStacked"), {
    type: "bar",
    data: {
      labels: uniqRegions,
      datasets: [
        { label: "Laki - Laki", data: maleByRegion, backgroundColor: "#81c784" },
        { label: "Perempuan", data: femaleByRegion, backgroundColor: "#ef5350" }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: "top" } },
      scales: { x: { stacked: true }, y: { stacked: false } }
    }
  });

  // === Chart 4: Pie Chart (Rata-rata IPM Laki vs Perempuan)
  const maleData = rows.filter(r => isMale(r.gender) && r.ipm);
  const femaleData = rows.filter(r => isFemale(r.gender) && r.ipm);
  const avgMaleAll = maleData.reduce((s, r) => s + r.ipm, 0) / maleData.length;
  const avgFemaleAll = femaleData.reduce((s, r) => s + r.ipm, 0) / femaleData.length;

  new Chart(document.getElementById("chartPieRegion"), {
    type: "pie",
    data: {
      labels: ["Laki - Laki", "Perempuan"],
      datasets: [{
        data: [avgMaleAll, avgFemaleAll],
        backgroundColor: ["#66bb6a", "#ef5350"],
        borderColor: ["#388e3c", "#c62828"],
        borderWidth: 1
      }]
    },
    options: { responsive: true, maintainAspectRatio: false }
  });

  // === Chart 5: Horizontal Bar (Top 5)
  const avgRegionLatest = uniqRegions.map((reg, i) => ({
    region: reg,
    val: (maleByRegion[i] + femaleByRegion[i]) / ((maleByRegion[i] ? 1 : 0) + (femaleByRegion[i] ? 1 : 0)) || 0
  }));
  avgRegionLatest.sort((a, b) => b.val - a.val);
  const top5 = avgRegionLatest.slice(0, 5);

  new Chart(document.getElementById("chartHorizontalTop5"), {
    type: "bar",
    data: {
      labels: top5.map(t => t.region),
      datasets: [{
        label: `Top 5 IPM (${latest})`,
        data: top5.map(t => t.val.toFixed(2)),
        backgroundColor: warnaHijauGradient,
        borderColor: "#388e3c"
      }]
    },
    options: { indexAxis: "y", responsive: true, maintainAspectRatio: false }
  });

  // === Chart 6: Radar Chart
  new Chart(document.getElementById("chartRadar"), {
    type: "radar",
    data: {
      labels: uniqRegions,
      datasets: [{
        label: `IPM ${latest}`,
        data: uniqRegions.map((r, i) => (maleByRegion[i] + femaleByRegion[i]) / 2 || 0),
        backgroundColor: "rgba(102,187,106,0.5)",
        borderColor: "#388e3c"
      }]
    },
    options: { responsive: true, maintainAspectRatio: false }
  });
}

loadAndRender();
