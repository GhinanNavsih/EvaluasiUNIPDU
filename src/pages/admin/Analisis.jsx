import { useEffect, useState } from "react";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../../firebase/config";
import Swal from "sweetalert2";

export default function Analisis() {
  const [loading, setLoading] = useState(false);
  const [students, setStudents] = useState([]);
  const [prodi, setProdi] = useState([]);
  const [periods, setPeriods] = useState([]);
  const [years, setYears] = useState([]);
  const [fakultas, setFakultas] = useState([]);
  
  // Selection filters
  const [selectedTahun, setSelectedTahun] = useState("");
  const [selectedProdiId, setSelectedProdiId] = useState("");

  // Chart interactivity state
  const [activeHoverIndex, setActiveHoverIndex] = useState(null);
  const [hoverCoords, setHoverCoords] = useState({ x: 0, y: 0 });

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

      // Extract unique years and sort descending so latest is at the top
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

      // 4. Fetch Fakultas (where na !== 'Y')
      const fakSnap = await getDocs(collection(db, "fakultas"));
      const fakData = fakSnap.docs
        .map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }))
        .filter((f) => (f.na || "N") !== "Y");
      fakData.sort((a, b) => Number(a.fakultasid || 0) - Number(b.fakultasid || 0));
      setFakultas(fakData);

      // 3. Fetch PMB students (where kodeid === 'SISFO' and na !== 'Y')
      const pmbSnap = await getDocs(collection(db, "pmb"));
      const pmbData = pmbSnap.docs
        .map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }))
        .filter((student) => student.kodeid === "SISFO" && (student.na || "N") !== "Y");
      setStudents(pmbData);

    } catch (error) {
      console.error("Gagal memuat data analisis bulanan:", error);
      Swal.fire("Error", "Gagal memuat data analisis: " + error.message, "error");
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

  const months = [
    "Januari", "Pebruari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "Nopember", "Desember"
  ];

  // Calculate monthly stats based on selections
  const dataPoints = months.map((mName, idx) => {
    const monthStr = String(idx + 1).padStart(2, "0"); // "01", "02", ..., "12"

    const filtered = students.filter((s) => {
      let sYear = null;
      let sMonth = null;

      if (s.tanggalbuat) {
        let date = null;
        if (s.tanggalbuat.seconds) {
          date = new Date(s.tanggalbuat.seconds * 1000);
        } else if (s.tanggalbuat.toDate) {
          date = s.tanggalbuat.toDate();
        } else {
          date = new Date(s.tanggalbuat);
        }
        if (date && !isNaN(date.getTime())) {
          sYear = date.getFullYear();
          sMonth = String(date.getMonth() + 1).padStart(2, "0");
        }
      }

      // Fallback year lookup
      if (!sYear && s.pmbperiodid) {
        const prd = periodsMap[s.pmbperiodid];
        if (prd && prd.tahun) {
          sYear = Number(prd.tahun);
        }
      }

      const matchesYear = sYear === Number(selectedTahun);
      const matchesMonth = sMonth === monthStr;
      const matchesProdi = selectedProdiId === "" || String(s.pilihan1) === String(selectedProdiId);

      return matchesYear && matchesMonth && matchesProdi;
    });

    const pendaftar = filtered.length;
    const heregistrasi = filtered.filter((s) => Number(s.totalbayar || 0) > 0).length;
    const rate = pendaftar > 0 ? Math.round((heregistrasi / pendaftar) * 100) : 0;

    return {
      monthIndex: idx,
      monthName: mName,
      pendaftar,
      heregistrasi,
      rate
    };
  });

  // Accumulative totals
  const totalPendaftar = dataPoints.reduce((sum, d) => sum + d.pendaftar, 0);
  const totalHereg = dataPoints.reduce((sum, d) => sum + d.heregistrasi, 0);
  const rasioTotal = totalPendaftar > 0 ? Math.round((totalHereg / totalPendaftar) * 100) : 0;

  // SVG Chart Dimensions
  const svgWidth = 1000;
  const svgHeight = 350;
  const paddingLeft = 50;
  const paddingRight = 40;
  const paddingTop = 30;
  const paddingBottom = 40;

  const chartWidth = svgWidth - paddingLeft - paddingRight;
  const chartHeight = svgHeight - paddingTop - paddingBottom;
  const bottomY = paddingTop + chartHeight;

  // Find max value for Y-scaling
  const maxDataVal = Math.max(...dataPoints.map((d) => Math.max(d.pendaftar, d.heregistrasi, 10)));
  const maxValue = Math.ceil(maxDataVal * 1.15); // Add 15% buffer

  // Calculate coordinates
  const points = dataPoints.map((pt, idx) => {
    const x = paddingLeft + (idx / 11) * chartWidth;
    const yPendaftar = bottomY - (pt.pendaftar / maxValue) * chartHeight;
    const yHereg = bottomY - (pt.heregistrasi / maxValue) * chartHeight;
    return { x, yPendaftar, yHereg };
  });

  // Cubic bezier path generator
  const getBezierPath = (pts, key) => {
    if (pts.length === 0) return "";
    let path = `M ${pts[0].x} ${pts[0][key]}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cp1x = p0.x + (p1.x - p0.x) / 3;
      const cp1y = p0[key];
      const cp2x = p0.x + 2 * (p1.x - p0.x) / 3;
      const cp2y = p1[key];
      path += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p1.x} ${p1[key]}`;
    }
    return path;
  };

  const pendaftarLine = getBezierPath(points, "yPendaftar");
  const pendaftarArea = points.length > 0 
    ? `${pendaftarLine} L ${points[points.length - 1].x} ${bottomY} L ${points[0].x} ${bottomY} Z`
    : "";

  const heregLine = getBezierPath(points, "yHereg");
  const heregArea = points.length > 0
    ? `${heregLine} L ${points[points.length - 1].x} ${bottomY} L ${points[0].x} ${bottomY} Z`
    : "";

  // Grid lines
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
        {/* Filters and Header Row */}
        <div className="card-header bg-white py-3 border-0">
          <div className="row align-items-center g-3">
            <div className="col-12 col-md-5 col-lg-6">
              <h5 className="mb-0 fw-bold text-dark fs-5" style={{ letterSpacing: "-0.2px" }}>
                Analisa Pendaftaran Mahasiswa Baru (Tahun {selectedTahun || "-"})
              </h5>
            </div>
            {/* Dropdown Filters */}
            <div className="col-12 col-md-7 col-lg-6 d-flex flex-column flex-sm-row gap-2.5 justify-content-md-end">
              {/* Program Studi Select */}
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
          {/* Chart Wrapper Area */}
          <div className="card card-info border-0 shadow-none mb-0">
            <div className="card-header rounded-top-3 text-white py-3 px-4 d-flex justify-content-between align-items-center" style={{ backgroundColor: "#A01E32" }}>
              <h3 className="card-title mb-0 fs-6 fw-bold">
                Analisa Pendaftaran/Heregistrasi Mahasiswa Baru (Tahun {selectedTahun})
              </h3>
            </div>
            <div className="card-body border border-top-0 rounded-bottom-3 p-4">
              {/* Chart Legends */}
              <div className="d-flex justify-content-center gap-4 mb-3">
                <div className="d-flex align-items-center gap-2">
                  <span style={{ display: "inline-block", width: "20px", height: "10px", backgroundColor: "rgba(60, 141, 188, 0.75)", border: "2px solid #3b8bba", borderRadius: "3px" }}></span>
                  <span className="text-muted fw-semibold" style={{ fontSize: "12px" }}>Heregistrasi</span>
                </div>
                <div className="d-flex align-items-center gap-2">
                  <span style={{ display: "inline-block", width: "20px", height: "10px", backgroundColor: "rgba(210, 214, 222, 0.45)", border: "2px solid #c1c7d1", borderRadius: "3px" }}></span>
                  <span className="text-muted fw-semibold" style={{ fontSize: "12px" }}>Pendaftaran</span>
                </div>
              </div>

              {/* Chart Graphics */}
              <div className="table-responsive" style={{ overflowY: "hidden" }}>
                <svg 
                  viewBox={`0 0 ${svgWidth} ${svgHeight}`} 
                  width="100%" 
                  height="100%" 
                  style={{ minWidth: "800px", overflow: "visible" }}
                >
                  <defs>
                    <linearGradient id="pendaftaranGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#c1c7d1" stopOpacity="0.45" />
                      <stop offset="100%" stopColor="#c1c7d1" stopOpacity="0.05" />
                    </linearGradient>
                    <linearGradient id="heregGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#3b8bba" stopOpacity="0.6" />
                      <stop offset="100%" stopColor="#3b8bba" stopOpacity="0.05" />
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

                  {/* Draw Areas */}
                  {pendaftarArea && (
                    <path d={pendaftarArea} fill="url(#pendaftaranGrad)" />
                  )}
                  {heregArea && (
                    <path d={heregArea} fill="url(#heregGrad)" />
                  )}

                  {/* Draw Curves */}
                  {pendaftarLine && (
                    <path d={pendaftarLine} fill="none" stroke="#c1c7d1" strokeWidth={3} strokeLinecap="round" />
                  )}
                  {heregLine && (
                    <path d={heregLine} fill="none" stroke="#3b8bba" strokeWidth={3} strokeLinecap="round" />
                  )}

                  {/* Intersect Dots */}
                  {points.map((pt, idx) => {
                    const isHovered = activeHoverIndex === idx;
                    return (
                      <g key={idx}>
                        <circle 
                          cx={pt.x} 
                          cy={pt.yPendaftar} 
                          r={isHovered ? 7 : 4} 
                          fill="#fff" 
                          stroke="#c1c7d1" 
                          strokeWidth={isHovered ? 4 : 2} 
                          transition="all 0.1s"
                        />
                        <circle 
                          cx={pt.x} 
                          cy={pt.yHereg} 
                          r={isHovered ? 7 : 4} 
                          fill="#fff" 
                          stroke="#3b8bba" 
                          strokeWidth={isHovered ? 4 : 2} 
                          transition="all 0.1s"
                        />
                      </g>
                    );
                  })}

                  {/* Verticals cursor indicator */}
                  {activeHoverIndex !== null && points[activeHoverIndex] && (
                    <line
                      x1={points[activeHoverIndex].x}
                      y1={paddingTop}
                      x2={points[activeHoverIndex].x}
                      y2={bottomY}
                      stroke="#A01E32"
                      strokeWidth={1}
                      strokeDasharray="4 4"
                    />
                  )}

                  {/* X-axis Month Label */}
                  {months.map((mName, idx) => (
                    <text 
                      key={idx}
                      x={points[idx].x} 
                      y={bottomY + 22} 
                      textAnchor="middle" 
                      fill="#555" 
                      style={{ fontSize: "10.5px", fontWeight: "bold" }}
                    >
                      {mName}
                    </text>
                  ))}

                  {/* Interactive trigger areas */}
                  {points.map((pt, idx) => {
                    const rectWidth = chartWidth / 11;
                    return (
                      <rect
                        key={idx}
                        x={pt.x - rectWidth / 2}
                        y={paddingTop}
                        width={rectWidth}
                        height={chartHeight}
                        fill="transparent"
                        style={{ cursor: "pointer" }}
                        onMouseEnter={() => {
                          setActiveHoverIndex(idx);
                          setHoverCoords({ x: pt.x, y: pt.yHereg });
                        }}
                        onMouseLeave={() => {
                          setActiveHoverIndex(null);
                        }}
                      />
                    );
                  })}
                </svg>
              </div>

              {/* Floating Tooltip details */}
              {activeHoverIndex !== null && dataPoints[activeHoverIndex] && (
                <div 
                  className="position-absolute shadow-sm border p-3 rounded"
                  style={{
                    left: `${hoverCoords.x + 20}px`,
                    top: `${hoverCoords.y - 10}px`,
                    zIndex: 100,
                    pointerEvents: "none",
                    minWidth: "220px",
                    borderLeft: "4px solid #A01E32",
                    backdropFilter: "blur(6px)",
                    backgroundColor: "rgba(255, 255, 255, 0.95)"
                  }}
                >
                  <div className="fw-bold text-dark mb-1.5" style={{ fontSize: "13px" }}>
                    <i className="fa-solid fa-calendar-days me-1.5 text-danger"></i>
                    Bulan {dataPoints[activeHoverIndex].monthName} {selectedTahun}
                  </div>
                  <div className="d-flex justify-content-between text-muted mb-1" style={{ fontSize: "12px" }}>
                    <span>Pendaftaran:</span>
                    <span className="fw-bold text-dark">{dataPoints[activeHoverIndex].pendaftar} Mhs</span>
                  </div>
                  <div className="d-flex justify-content-between text-muted mb-1" style={{ fontSize: "12px" }}>
                    <span>Heregistrasi (FIX):</span>
                    <span className="fw-bold text-success">{dataPoints[activeHoverIndex].heregistrasi} Mhs</span>
                  </div>
                  <div className="d-flex justify-content-between text-muted" style={{ fontSize: "12px" }}>
                    <span>Konversi:</span>
                    <span className="fw-bold text-primary">{dataPoints[activeHoverIndex].rate}%</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Numeric Table Summary */}
      <div className="card shadow-sm border-0">
        <div className="card-header bg-white py-3 border-0">
          <h4 className="card-title mb-0 fw-bold text-dark d-flex align-items-center fs-5">
            <i className="fa-solid fa-list-check text-danger me-2"></i>
            Tabel Analisa Pendaftaran Bulanan (Tahun {selectedTahun})
          </h4>
        </div>
        <div className="card-body p-0">
          <div className="table-responsive">
            <table className="table table-hover table-striped mb-0 align-middle">
              <thead>
                <tr className="table-dark text-nowrap">
                  <th className="py-3 px-4 border-0" style={{ backgroundColor: "#A01E32" }}>Bulan</th>
                  <th className="text-center py-3 border-0" style={{ backgroundColor: "#A01E32" }}>Pendaftaran</th>
                  <th className="text-center py-3 border-0" style={{ backgroundColor: "#A01E32" }}>Heregistrasi (FIX)</th>
                  <th className="text-center py-3 border-0" style={{ backgroundColor: "#A01E32" }}>Belum Registrasi</th>
                  <th className="text-center py-3 px-4 border-0" style={{ backgroundColor: "#A01E32" }}>Rasio Registrasi (%)</th>
                </tr>
              </thead>
              <tbody>
                {dataPoints.map((pt) => (
                  <tr key={pt.monthIndex}>
                    <td className="py-3 px-4 fw-semibold text-dark">
                      {pt.monthName}
                    </td>
                    <td className="text-center fw-medium text-dark">{pt.pendaftar}</td>
                    <td className="text-center text-success fw-bold">{pt.heregistrasi}</td>
                    <td className="text-center text-danger fw-medium">{pt.pendaftar - pt.heregistrasi}</td>
                    <td className="text-center py-3 px-4">
                      <span className="badge bg-primary-subtle text-primary px-3 py-1.5 fw-bold" style={{ fontSize: "12px" }}>
                        {pt.rate}%
                      </span>
                    </td>
                  </tr>
                ))}
                {/* Total row accumulation */}
                <tr className="table-secondary fw-bold align-middle">
                  <td className="py-3 px-4 text-uppercase border-0">Total Akumulasi</td>
                  <td className="text-center border-0 fs-6">{totalPendaftar}</td>
                  <td className="text-center border-0 text-success fs-5">{totalHereg}</td>
                  <td className="text-center border-0 text-danger fs-6">{totalPendaftar - totalHereg}</td>
                  <td className="text-center py-3 px-4 border-0">
                    <span className="badge bg-primary text-white px-3.5 py-1.5 fw-bold fs-6">
                      {rasioTotal}%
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
