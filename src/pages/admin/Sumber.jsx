import { useEffect, useState } from "react";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../../firebase/config";
import Swal from "sweetalert2";

export default function Sumber() {
  const [loading, setLoading] = useState(false);
  const [students, setStudents] = useState([]);
  const [prodi, setProdi] = useState([]);
  const [periods, setPeriods] = useState([]);
  const [years, setYears] = useState([]);
  const [fakultas, setFakultas] = useState([]);
  const [sumbers, setSumbers] = useState([]);
  
  // Selection filters
  const [selectedTahun, setSelectedTahun] = useState("");
  const [selectedProdiId, setSelectedProdiId] = useState("");

  // Interactive chart state
  const [activeHoverIndex, setActiveHoverIndex] = useState(null);
  const [hoverCoords, setHoverCoords] = useState({ x: 0, y: 0 });

  // Standard fallback sources of information (from database or standard PMB media)
  const fallbackSumbers = [
    { id: "1", sumberid: "1", nama: "Website Unipdu" },
    { id: "2", sumberid: "2", nama: "Brosur" },
    { id: "3", sumberid: "3", nama: "Expo" },
    { id: "4", sumberid: "4", nama: "Orang Tua" },
    { id: "5", sumberid: "5", nama: "Guru Sekolah" },
    { id: "6", sumberid: "6", nama: "Teman/Saudara" },
    { id: "7", sumberid: "7", nama: "Facebook" },
    { id: "8", sumberid: "8", nama: "Instagram" },
    { id: "9", sumberid: "9", nama: "X/Twitter" },
    { id: "10", sumberid: "10", nama: "Alumni Unipdu" },
    { id: "11", sumberid: "11", nama: "TikTok" }
  ];

  const loadData = async () => {
    try {
      setLoading(true);

      // 1. Fetch PMB periods
      const periodSnap = await getDocs(collection(db, "pmbperiod"));
      const periodData = periodSnap.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));
      setPeriods(periodData);

      // Extract unique years and sort descending
      const uniqueYearsSet = new Set();
      periodData.forEach((p) => {
        const yr = Number(p.tahun);
        if (yr && !isNaN(yr)) {
          uniqueYearsSet.add(yr);
        }
      });
      const sortedYears = Array.from(uniqueYearsSet).sort((a, b) => b - a);
      setYears(sortedYears);

      // Set default year as the latest available year
      if (sortedYears.length > 0) {
        setSelectedTahun(String(sortedYears[0]));
      } else {
        setSelectedTahun(String(new Date().getFullYear()));
      }

      // 2. Fetch Prodi (where na !== 'Y')
      const prodiSnap = await getDocs(collection(db, "prodi"));
      const prodiData = prodiSnap.docs
        .map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }))
        .filter((p) => (p.na || "N") !== "Y");
      
      prodiData.sort((a, b) => Number(a.prodiid || 0) - Number(b.prodiid || 0));
      setProdi(prodiData);

      // 3. Fetch Fakultas (where na !== 'Y')
      const fakSnap = await getDocs(collection(db, "fakultas"));
      const fakData = fakSnap.docs
        .map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }))
        .filter((f) => (f.na || "N") !== "Y");
      
      fakData.sort((a, b) => Number(a.fakultasid || 0) - Number(b.fakultasid || 0));
      setFakultas(fakData);

      // 4. Fetch Sumber Media
      const sumberSnap = await getDocs(collection(db, "sumber"));
      const sumberData = sumberSnap.docs
        .map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }))
        .filter((s) => (s.na || "N") !== "Y");

      sumberData.sort((a, b) => Number(a.sumberid || a.id || 0) - Number(b.sumberid || b.id || 0));
      
      if (sumberData.length === 0) {
        setSumbers(fallbackSumbers);
      } else {
        setSumbers(sumberData);
      }

      // 5. Fetch PMB students (where kodeid === 'SISFO' and na !== 'Y')
      const pmbSnap = await getDocs(collection(db, "pmb"));
      const pmbData = pmbSnap.docs
        .map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }))
        .filter((student) => student.kodeid === "SISFO" && (student.na || "N") !== "Y");
      setStudents(pmbData);

    } catch (error) {
      console.error("Gagal memuat data analisa sumber:", error);
      Swal.fire("Error", "Gagal memuat data analisa: " + error.message, "error");
      
      // Load fallbacks on error to prevent blank layout
      setSumbers(fallbackSumbers);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Map periods by pmbperiodid for year lookup
  const periodsMap = {};
  periods.forEach((p) => {
    periodsMap[p.pmbperiodid || p.id] = p;
  });

  // Grouped Prodi Helpers
  const getProdisInFakultas = (fakId) => {
    return prodi.filter((p) => String(p.fakultasid) === String(fakId));
  };

  const classifiedProdiIds = new Set();
  fakultas.forEach((fak) => {
    prodi.forEach((p) => {
      if (String(p.fakultasid) === String(fak.fakultasid || fak.id)) {
        classifiedProdiIds.add(p.id || p.prodiid);
      }
    });
  });
  const unclassifiedProdis = prodi.filter((p) => !classifiedProdiIds.has(p.id || p.prodiid));

  // Filter students matching selections
  const filteredStudents = students.filter((s) => {
    let studentYear = null;
    if (s.tanggalbuat) {
      if (s.tanggalbuat.seconds) {
        studentYear = new Date(s.tanggalbuat.seconds * 1000).getFullYear();
      } else if (s.tanggalbuat.toDate) {
        studentYear = s.tanggalbuat.toDate().getFullYear();
      } else {
        studentYear = new Date(s.tanggalbuat).getFullYear();
      }
    }

    if (!studentYear && s.pmbperiodid) {
      const prd = periodsMap[s.pmbperiodid];
      if (prd && prd.tahun) {
        studentYear = Number(prd.tahun);
      }
    }

    const matchesYear = studentYear === Number(selectedTahun);
    const matchesProdi = selectedProdiId === "" || String(s.pilihan1) === String(selectedProdiId);

    return matchesYear && matchesProdi;
  });

  const totalFilteredCount = filteredStudents.length;

  // Calculate statistics per information source
  const dataPoints = sumbers.map((src, idx) => {
    const srcId = String(src.sumberid || src.id);
    const matchedCount = filteredStudents.filter((s) => 
      String(s.sumberid || "").includes(srcId)
    ).length;

    const rate = totalFilteredCount > 0 ? Math.round((matchedCount / totalFilteredCount) * 100) : 0;

    return {
      index: idx,
      sumberid: srcId,
      nama: src.nama,
      count: matchedCount,
      rate
    };
  });

  // Cumulative sum of counts (can exceed totalFilteredCount if multiple sources are checked per student)
  const totalCountAccum = dataPoints.reduce((sum, d) => sum + d.count, 0);

  // SVG Bar Chart Dimensions
  const svgWidth = 1000;
  const svgHeight = 360;
  const paddingLeft = 50;
  const paddingRight = 40;
  const paddingTop = 30;
  const paddingBottom = 60; // Extra room for rotated labels

  const chartWidth = svgWidth - paddingLeft - paddingRight;
  const chartHeight = svgHeight - paddingTop - paddingBottom;
  const bottomY = paddingTop + chartHeight;

  // Find max value for Y-scaling
  const maxDataVal = Math.max(...dataPoints.map((d) => d.count), 10);
  const maxValue = Math.ceil(maxDataVal * 1.15); // Add 15% buffer

  // Calculate coordinates and bar widths
  const barWidth = Math.min(45, (chartWidth / Math.max(sumbers.length, 1)) - 12);

  const points = dataPoints.map((pt, idx) => {
    const x = paddingLeft + (idx / Math.max(sumbers.length - 1, 1)) * chartWidth;
    const h = (pt.count / maxValue) * chartHeight;
    const y = bottomY - h;
    return { x, y, h };
  });

  // Y-axis grids
  const gridCount = 5;
  const yGrids = Array.from({ length: gridCount }).map((_, idx) => {
    const y = paddingTop + (idx / (gridCount - 1)) * chartHeight;
    const val = Math.round(((gridCount - 1 - idx) / (gridCount - 1)) * maxValue);
    return { y, val };
  });

  if (loading) {
    return (
      <div className="d-flex flex-column justify-content-center align-items-center py-5" style={{ minHeight: "300px" }}>
        <div className="spinner-border text-danger" role="status" style={{ width: "3rem", height: "3rem" }}>
          <span className="visually-hidden">Loading...</span>
        </div>
        <p className="mt-3 text-muted fw-semibold">Memuat data analisa...</p>
      </div>
    );
  }

  return (
    <div className="container-fluid py-2">
      {/* Title Header */}
      <div className="row mb-3">
        <div className="col-12">
          <h1 className="fs-3 fw-bold text-dark d-flex align-items-center">
            <i className="fa-solid fa-home text-danger me-2"></i>
            Analisa Data Mahasiswa Baru <b className="ms-1 text-danger"><i>PMB Unipdu</i></b>
          </h1>
        </div>
      </div>

      {/* Main Container Card */}
      <div className="card shadow-sm border-0 mb-4">
        {/* Dropdown Filters and Header */}
        <div className="card-header bg-white py-3 border-0">
          <div className="row align-items-center g-3">
            <div className="col-12 col-md-6">
              <h5 className="mb-0 fw-bold text-dark fs-5" style={{ letterSpacing: "-0.2px" }}>
                Analisa Sumber Informasi PMB (Tahun {selectedTahun || "-"})
              </h5>
            </div>
            {/* Dropdown selectors */}
            <div className="col-12 col-md-6 d-flex flex-column flex-sm-row gap-2.5 justify-content-md-end">
              {/* Program Studi grouped by Faculty */}
              <div style={{ minWidth: "220px" }}>
                <select 
                  name="ProdiID" 
                  id="ProdiID" 
                  className="form-select form-select-sm text-sm fw-medium border-secondary-subtle"
                  value={selectedProdiId}
                  onChange={(e) => setSelectedProdiId(e.target.value)}
                >
                  <option value="">Semua Program Studi</option>
                  {fakultas.map((fak) => {
                    const prodis = getProdisInFakultas(fak.fakultasid || fak.id);
                    if (prodis.length === 0) return null;
                    return (
                      <optgroup key={fak.id} label={fak.nama.toUpperCase()}>
                        {prodis.map((prd) => (
                          <option key={prd.id} value={prd.prodiid || prd.id}>
                            {prd.nama}
                          </option>
                        ))}
                      </optgroup>
                    );
                  })}
                  {unclassifiedProdis.length > 0 && (
                    <optgroup label="LAINNYA / TANPA FAKULTAS">
                      {unclassifiedProdis.map((prd) => (
                        <option key={prd.id} value={prd.prodiid || prd.id}>
                          {prd.nama}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>

              {/* Tahun Select */}
              <div style={{ minWidth: "120px" }}>
                <select 
                  name="Tahun" 
                  id="Tahun" 
                  className="form-select form-select-sm text-sm fw-medium border-secondary-subtle"
                  value={selectedTahun}
                  onChange={(e) => setSelectedTahun(e.target.value)}
                >
                  <option value="">Pilih Tahun</option>
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>

        <div className="card-body" style={{ position: "relative" }}>
          {/* Inner Card Info matching style */}
          <div className="card card-info border-0 shadow-none mb-0">
            <div className="card-header rounded-top-3 text-white py-3 px-4 d-flex justify-content-between align-items-center" style={{ backgroundColor: "#A01E32" }}>
              <h3 className="card-title mb-0 fs-6 fw-bold">
                Analisa Sumber Informasi Mahasiswa Baru (Tahun {selectedTahun})
              </h3>
            </div>
            <div className="card-body border border-top-0 rounded-bottom-3 p-4">
              {/* Legends */}
              <div className="d-flex justify-content-center gap-4 mb-3">
                <div className="d-flex align-items-center gap-2">
                  <span style={{ display: "inline-block", width: "20px", height: "10px", backgroundColor: "#bc0a8e", borderRadius: "3px" }}></span>
                  <span className="text-muted fw-semibold" style={{ fontSize: "12px" }}>Sumber Media</span>
                </div>
              </div>

              {/* Bar Chart Graphics */}
              <div className="table-responsive" style={{ overflowY: "hidden" }}>
                <svg 
                  viewBox={`0 0 ${svgWidth} ${svgHeight}`} 
                  width="100%" 
                  height="100%" 
                  style={{ minWidth: "800px", overflow: "visible" }}
                >
                  {/* Linear gradient definition for Purple/Magenta bars */}
                  <defs>
                    <linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#bc0a8e" stopOpacity="0.85" />
                      <stop offset="100%" stopColor="#d83a9e" stopOpacity="0.5" />
                    </linearGradient>
                  </defs>

                  {/* Horizontal Grid lines */}
                  {yGrids.map((grid, idx) => (
                    <g key={idx}>
                      <line 
                        x1={paddingLeft} 
                        y1={grid.y} 
                        x2={svgWidth - paddingRight} 
                        y2={grid.y} 
                        stroke="#eaeaea" 
                        strokeWidth={1} 
                        strokeDasharray="4 4"
                      />
                      <text 
                        x={paddingLeft - 10} 
                        y={grid.y + 4} 
                        textAnchor="end" 
                        fill="#888" 
                        style={{ fontSize: "11px", fontWeight: "600" }}
                      >
                        {grid.val}
                      </text>
                    </g>
                  ))}

                  {/* Draw Rect Bars */}
                  {points.map((pt, idx) => {
                    const isHovered = activeHoverIndex === idx;
                    return (
                      <g key={idx}>
                        <rect
                          x={pt.x - barWidth / 2}
                          y={pt.y}
                          width={barWidth}
                          height={pt.h}
                          fill="url(#barGrad)"
                          rx={3}
                          ry={3}
                          style={{
                            transition: "all 0.2s ease",
                            opacity: activeHoverIndex === null || isHovered ? 1 : 0.65
                          }}
                        />
                        {/* Value overlay on top of bar */}
                        {pt.h > 12 && (
                          <text
                            x={pt.x}
                            y={pt.y - 6}
                            textAnchor="middle"
                            fill={isHovered ? "#bc0a8e" : "#555"}
                            style={{ fontSize: "10px", fontWeight: "bold" }}
                          >
                            {dataPoints[idx].count}
                          </text>
                        )}
                      </g>
                    );
                  })}

                  {/* X-axis labels rotated by -15 degrees */}
                  {dataPoints.map((pt, idx) => {
                    const x = points[idx].x;
                    const y = bottomY + 18;
                    return (
                      <text 
                        key={idx}
                        x={x} 
                        y={y} 
                        textAnchor="end" 
                        transform={`rotate(-15, ${x}, ${y})`}
                        fill="#555" 
                        style={{ fontSize: "11px", fontWeight: "bold" }}
                      >
                        {pt.nama}
                      </text>
                    );
                  })}

                  {/* Zero baseline axis line */}
                  <line 
                    x1={paddingLeft} 
                    y1={bottomY} 
                    x2={svgWidth - paddingRight} 
                    y2={bottomY} 
                    stroke="#bbb" 
                    strokeWidth={1.5} 
                  />

                  {/* Interactive column triggers */}
                  {points.map((pt, idx) => {
                    const colWidth = chartWidth / Math.max(sumbers.length - 1, 1);
                    return (
                      <rect
                        key={idx}
                        x={pt.x - colWidth / 2}
                        y={paddingTop}
                        width={colWidth}
                        height={chartHeight}
                        fill="transparent"
                        style={{ cursor: "pointer" }}
                        onMouseEnter={() => {
                          setActiveHoverIndex(idx);
                          setHoverCoords({ x: pt.x, y: pt.y });
                        }}
                        onMouseLeave={() => {
                          setActiveHoverIndex(null);
                        }}
                      />
                    );
                  })}
                </svg>
              </div>

              {/* Floating Tooltip information details */}
              {activeHoverIndex !== null && dataPoints[activeHoverIndex] && (
                <div 
                  className="position-absolute shadow-sm border p-3 rounded"
                  style={{
                    left: `${hoverCoords.x + 20}px`,
                    top: `${hoverCoords.y - 10}px`,
                    zIndex: 100,
                    pointerEvents: "none",
                    minWidth: "220px",
                    borderLeft: "4px solid #bc0a8e",
                    backdropFilter: "blur(6px)",
                    backgroundColor: "rgba(255, 255, 255, 0.95)"
                  }}
                >
                  <div className="fw-bold text-dark mb-1.5" style={{ fontSize: "13px" }}>
                    <i className="fa-solid fa-square-rss me-1.5" style={{ color: "#bc0a8e" }}></i>
                    {dataPoints[activeHoverIndex].nama}
                  </div>
                  <div className="d-flex justify-content-between text-muted mb-1" style={{ fontSize: "12px" }}>
                    <span>Pendaftar:</span>
                    <span className="fw-bold text-dark">{dataPoints[activeHoverIndex].count} Mhs</span>
                  </div>
                  <div className="d-flex justify-content-between text-muted" style={{ fontSize: "12px" }}>
                    <span>Rasio Kontribusi:</span>
                    <span className="fw-bold text-primary">{dataPoints[activeHoverIndex].rate}%</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Table Data Summary */}
      <div className="card shadow-sm border-0">
        <div className="card-header bg-white py-3 border-0">
          <h4 className="card-title mb-0 fw-bold text-dark d-flex align-items-center fs-5">
            <i className="fa-solid fa-list-check text-danger me-2"></i>
            Tabel Analisa Media Asal Informasi Pendaftaran (Tahun {selectedTahun})
          </h4>
        </div>
        <div className="card-body p-0">
          <div className="table-responsive">
            <table className="table table-hover table-striped mb-0 align-middle">
              <thead>
                <tr className="table-dark text-nowrap">
                  <th className="py-3 px-4 border-0" style={{ width: "80px", backgroundColor: "#A01E32" }}>No</th>
                  <th className="py-3 border-0" style={{ backgroundColor: "#A01E32" }}>Media Sumber Informasi</th>
                  <th className="text-center py-3 border-0" style={{ width: "240px", backgroundColor: "#A01E32" }}>Jumlah Pendaftar</th>
                  <th className="text-center py-3 px-4 border-0" style={{ width: "240px", backgroundColor: "#A01E32" }}>Kontribusi (%)</th>
                </tr>
              </thead>
              <tbody>
                {dataPoints.map((pt, idx) => (
                  <tr key={pt.sumberid}>
                    <td className="py-3 px-4 fw-semibold text-muted">{idx + 1}</td>
                    <td className="fw-bold text-dark">{pt.nama}</td>
                    <td className="text-center fw-bold text-dark">{pt.count}</td>
                    <td className="text-center py-3 px-4">
                      <span className="badge bg-primary-subtle text-primary px-3 py-1.5 fw-bold" style={{ fontSize: "12px" }}>
                        {pt.rate}%
                      </span>
                    </td>
                  </tr>
                ))}
                {/* Total row accumulation */}
                <tr className="table-secondary fw-bold align-middle">
                  <td colSpan={2} className="py-3 px-4 text-uppercase border-0">Total Pendaftar Teranalisis</td>
                  <td className="text-center border-0 fs-5 text-dark">{totalFilteredCount}</td>
                  <td className="text-center py-3 px-4 border-0">
                    <span className="badge bg-primary text-white px-3.5 py-1.5 fw-bold fs-6">
                      100%
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
