import { useEffect, useState } from "react";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../../firebase/config";
import Swal from "sweetalert2";

export default function Tahunan() {
  const [loading, setLoading] = useState(false);
  const [students, setStudents] = useState([]);
  const [periods, setPeriods] = useState([]);
  const [years, setYears] = useState([]);
  const [dataPoints, setDataPoints] = useState([]);
  
  // Interactive chart state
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

      // 2. Fetch PMB students (where kodeid === 'SISFO' and na !== 'Y')
      const pmbSnap = await getDocs(collection(db, "pmb"));
      const pmbData = pmbSnap.docs
        .map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }))
        .filter((student) => student.kodeid === "SISFO" && (student.na || "N") !== "Y");
      setStudents(pmbData);

      // Build period lookup dictionary
      const periodsMap = {};
      periodData.forEach((p) => {
        periodsMap[p.pmbperiodid || p.id] = p;
      });

      // Extract unique years from periods
      const uniqueYearsSet = new Set();
      periodData.forEach((p) => {
        const yr = Number(p.tahun);
        if (yr && !isNaN(yr)) {
          uniqueYearsSet.add(yr);
        }
      });

      let sortedYears = Array.from(uniqueYearsSet).sort((a, b) => a - b);
      
      // Fallback: If periods contain no years, extract years from student records directly
      if (sortedYears.length === 0) {
        const studentYears = new Set();
        pmbData.forEach((s) => {
          let y = null;
          if (s.tanggalbuat) {
            if (s.tanggalbuat.seconds) {
              y = new Date(s.tanggalbuat.seconds * 1000).getFullYear();
            } else if (s.tanggalbuat.toDate) {
              y = s.tanggalbuat.toDate().getFullYear();
            } else {
              y = new Date(s.tanggalbuat).getFullYear();
            }
          }
          if (y && !isNaN(y)) studentYears.add(y);
        });
        sortedYears = Array.from(studentYears).sort((a, b) => a - b);
      }

      // Default fallback if still empty (past 6 years)
      if (sortedYears.length === 0) {
        const cur = new Date().getFullYear();
        sortedYears = [cur - 5, cur - 4, cur - 3, cur - 2, cur - 1, cur];
      }
      setYears(sortedYears);

      // Calculate annual stats
      const yearStats = sortedYears.map((yr) => {
        const yrStudents = pmbData.filter((s) => {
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
          return studentYear === yr;
        });

        const pendaftar = yrStudents.length;
        const heregistrasi = yrStudents.filter((s) => Number(s.totalbayar || 0) > 0).length;
        const rate = pendaftar > 0 ? Math.round((heregistrasi / pendaftar) * 100) : 0;

        return {
          year: yr,
          pendaftar,
          heregistrasi,
          rate,
        };
      });

      setDataPoints(yearStats);

    } catch (error) {
      console.error("Gagal memuat data analisa:", error);
      Swal.fire("Error", "Gagal memuat data analisa: " + error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Summary indicators
  const totalPendaftarHistoris = dataPoints.reduce((sum, d) => sum + d.pendaftar, 0);
  const totalHeregHistoris = dataPoints.reduce((sum, d) => sum + d.heregistrasi, 0);
  const rasioKonversiHistoris = totalPendaftarHistoris > 0 ? Math.round((totalHeregHistoris / totalPendaftarHistoris) * 100) : 0;
  
  let peakYear = "-";
  let peakVal = 0;
  dataPoints.forEach((d) => {
    if (d.pendaftar > peakVal) {
      peakVal = d.pendaftar;
      peakYear = d.year;
    }
  });

  // SVG Chart Computations
  const svgWidth = 1000;
  const svgHeight = 350;
  const paddingLeft = 60;
  const paddingRight = 40;
  const paddingTop = 30;
  const paddingBottom = 40;

  const chartWidth = svgWidth - paddingLeft - paddingRight;
  const chartHeight = svgHeight - paddingTop - paddingBottom;
  const bottomY = paddingTop + chartHeight;

  // Find max value for Y-scaling (min limit is 100 for empty stats)
  const maxDataVal = Math.max(...dataPoints.map((d) => Math.max(d.pendaftar, d.heregistrasi, 50)));
  const maxValue = Math.ceil(maxDataVal * 1.15); // Add 15% buffer

  // Calculate coordinates for points
  const points = dataPoints.map((pt, idx) => {
    const x = paddingLeft + (idx / Math.max(dataPoints.length - 1, 1)) * chartWidth;
    const yPendaftar = bottomY - (pt.pendaftar / maxValue) * chartHeight;
    const yHereg = bottomY - (pt.heregistrasi / maxValue) * chartHeight;
    return { x, yPendaftar, yHereg };
  });

  // Helper to generate bezier curves
  const getBezierPath = (pts, key) => {
    if (pts.length === 0) return "";
    let path = `M ${pts[0].x} ${pts[0][key]}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      // Control points at 1/3 and 2/3 of X-distance
      const cp1x = p0.x + (p1.x - p0.x) / 3;
      const cp1y = p0[key];
      const cp2x = p0.x + 2 * (p1.x - p0.x) / 3;
      const cp2y = p1[key];
      path += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p1.x} ${p1[key]}`;
    }
    return path;
  };

  // Paths for Pendaftar (Gray/Blue)
  const pendaftarLine = getBezierPath(points, "yPendaftar");
  const pendaftarArea = points.length > 0 
    ? `${pendaftarLine} L ${points[points.length - 1].x} ${bottomY} L ${points[0].x} ${bottomY} Z`
    : "";

  // Paths for Heregistrasi (Deep Blue)
  const heregLine = getBezierPath(points, "yHereg");
  const heregArea = points.length > 0
    ? `${heregLine} L ${points[points.length - 1].x} ${bottomY} L ${points[0].x} ${bottomY} Z`
    : "";

  // Y-axis grid counts
  const gridCount = 5;
  const yGrids = Array.from({ length: gridCount }).map((_, idx) => {
    const y = paddingTop + (idx / (gridCount - 1)) * chartHeight;
    const val = Math.round(((gridCount - 1 - idx) / (gridCount - 1)) * maxValue);
    return { y, val };
  });

  const getGrowth = (current, previous) => {
    if (previous === undefined || previous === 0) return null;
    const diff = current - previous;
    return Math.round((diff / previous) * 100);
  };

  if (loading) {
    return (
      <div className="d-flex flex-column justify-content-center align-items-center py-5" style={{ minHeight: "300px" }}>
        <div className="spinner-border text-danger" role="status" style={{ width: "3rem", height: "3rem" }}>
          <span className="visually-hidden">Loading...</span>
        </div>
        <p className="mt-3 text-muted fw-semibold">Memuat data analisis...</p>
      </div>
    );
  }

  return (
    <div className="container-fluid py-2">
      {/* Header */}
      <div className="row mb-3">
        <div className="col-12">
          <h1 className="fs-3 fw-bold text-dark d-flex align-items-center">
            <i className="fa-solid fa-home text-danger me-2"></i>
            Analisa Data Mahasiswa Baru <b className="ms-1 text-danger"><i>PMB Unipdu</i></b>
          </h1>
        </div>
      </div>

      {/* Metrics Cards row */}
      <div className="row g-4 mb-4">
        {/* Card 1: Pendaftar Historis */}
        <div className="col-12 col-md-6 col-lg-3">
          <div 
            className="card border-0 shadow-sm text-white h-100" 
            style={{ 
              background: "linear-gradient(135deg, #1e3c72 0%, #2a5298 100%)",
              transition: "transform 0.2s, box-shadow 0.2s",
              borderRadius: "12px",
              cursor: "default"
            }}
            onMouseOver={(e) => {
              e.currentTarget.style.transform = "translateY(-4px)";
              e.currentTarget.style.boxShadow = "0 8px 20px rgba(30, 60, 114, 0.3)";
            }}
            onMouseOut={(e) => {
              e.currentTarget.style.transform = "translateY(0)";
              e.currentTarget.style.boxShadow = "none";
            }}
          >
            <div className="card-body d-flex align-items-center justify-content-between p-4">
              <div>
                <h6 className="card-subtitle mb-1 text-white-50 text-uppercase fw-semibold" style={{ fontSize: '11px', letterSpacing: '0.5px' }}>
                  Pendaftar Historis
                </h6>
                <h2 className="card-title mb-0 fw-bold">{totalPendaftarHistoris}</h2>
                <small className="text-white-50">Total pendaftaran masuk</small>
              </div>
              <div className="rounded-circle d-flex justify-content-center align-items-center" style={{ width: "52px", height: "52px", backgroundColor: "rgba(255, 255, 255, 0.15)" }}>
                <i className="fa-solid fa-users-line fs-4 text-white"></i>
              </div>
            </div>
          </div>
        </div>

        {/* Card 2: Heregistrasi Historis */}
        <div className="col-12 col-md-6 col-lg-3">
          <div 
            className="card border-0 shadow-sm text-white h-100" 
            style={{ 
              background: "linear-gradient(135deg, #11998e 0%, #38ef7d 100%)",
              transition: "transform 0.2s, box-shadow 0.2s",
              borderRadius: "12px",
              cursor: "default"
            }}
            onMouseOver={(e) => {
              e.currentTarget.style.transform = "translateY(-4px)";
              e.currentTarget.style.boxShadow = "0 8px 20px rgba(17, 153, 142, 0.3)";
            }}
            onMouseOut={(e) => {
              e.currentTarget.style.transform = "translateY(0)";
              e.currentTarget.style.boxShadow = "none";
            }}
          >
            <div className="card-body d-flex align-items-center justify-content-between p-4">
              <div>
                <h6 className="card-subtitle mb-1 text-white-50 text-uppercase fw-semibold" style={{ fontSize: '11px', letterSpacing: '0.5px' }}>
                  Heregistrasi Historis
                </h6>
                <h2 className="card-title mb-0 fw-bold">{totalHeregHistoris}</h2>
                <small className="text-white-50">Telah bayar / her-registrasi</small>
              </div>
              <div className="rounded-circle d-flex justify-content-center align-items-center" style={{ width: "52px", height: "52px", backgroundColor: "rgba(255, 255, 255, 0.15)" }}>
                <i className="fa-solid fa-user-shield fs-4 text-white"></i>
              </div>
            </div>
          </div>
        </div>

        {/* Card 3: Conversion Rate */}
        <div className="col-12 col-md-6 col-lg-3">
          <div 
            className="card border-0 shadow-sm text-white h-100" 
            style={{ 
              background: "linear-gradient(135deg, #f39c12 0%, #d35400 100%)",
              transition: "transform 0.2s, box-shadow 0.2s",
              borderRadius: "12px",
              cursor: "default"
            }}
            onMouseOver={(e) => {
              e.currentTarget.style.transform = "translateY(-4px)";
              e.currentTarget.style.boxShadow = "0 8px 20px rgba(243, 156, 18, 0.3)";
            }}
            onMouseOut={(e) => {
              e.currentTarget.style.transform = "translateY(0)";
              e.currentTarget.style.boxShadow = "none";
            }}
          >
            <div className="card-body d-flex align-items-center justify-content-between p-4">
              <div>
                <h6 className="card-subtitle mb-1 text-white-50 text-uppercase fw-semibold" style={{ fontSize: '11px', letterSpacing: '0.5px' }}>
                  Rasio Her Rata-rata
                </h6>
                <h2 className="card-title mb-0 fw-bold">{rasioKonversiHistoris}%</h2>
                <small className="text-white-50">Tingkat konversi rata-rata</small>
              </div>
              <div className="rounded-circle d-flex justify-content-center align-items-center" style={{ width: "52px", height: "52px", backgroundColor: "rgba(255, 255, 255, 0.15)" }}>
                <i className="fa-solid fa-chart-pie fs-4 text-white"></i>
              </div>
            </div>
          </div>
        </div>

        {/* Card 4: Peak Year */}
        <div className="col-12 col-md-6 col-lg-3">
          <div 
            className="card border-0 shadow-sm text-white h-100" 
            style={{ 
              background: "linear-gradient(135deg, #8e2de2 0%, #4a00e0 100%)",
              transition: "transform 0.2s, box-shadow 0.2s",
              borderRadius: "12px",
              cursor: "default"
            }}
            onMouseOver={(e) => {
              e.currentTarget.style.transform = "translateY(-4px)";
              e.currentTarget.style.boxShadow = "0 8px 20px rgba(142, 45, 226, 0.3)";
            }}
            onMouseOut={(e) => {
              e.currentTarget.style.transform = "translateY(0)";
              e.currentTarget.style.boxShadow = "none";
            }}
          >
            <div className="card-body d-flex align-items-center justify-content-between p-4">
              <div>
                <h6 className="card-subtitle mb-1 text-white-50 text-uppercase fw-semibold" style={{ fontSize: '11px', letterSpacing: '0.5px' }}>
                  Tahun Puncak Pendaftar
                </h6>
                <h2 className="card-title mb-0 fw-bold">{peakYear}</h2>
                <small className="text-white-50">Puncak: {peakVal} mahasiswa</small>
              </div>
              <div className="rounded-circle d-flex justify-content-center align-items-center" style={{ width: "52px", height: "52px", backgroundColor: "rgba(255, 255, 255, 0.15)" }}>
                <i className="fa-solid fa-ranking-star fs-4 text-white"></i>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Line Chart Card */}
      <div className="card shadow-sm border-0 mb-4">
        <div className="card-header bg-white py-3 border-0">
          <h4 className="card-title mb-0 fw-bold text-dark d-flex align-items-center fs-5">
            <i className="fa-solid fa-chart-line text-danger me-2"></i>
            Analisa Pendaftaran/Heregistrasi Mahasiswa Baru Tahunan
          </h4>
        </div>
        <div className="card-body" style={{ position: "relative" }}>
          {/* Chart Legends */}
          <div className="d-flex justify-content-center gap-4 mb-3">
            <div className="d-flex align-items-center gap-2">
              <span style={{ display: "inline-block", width: "20px", height: "10px", backgroundColor: "rgba(60, 141, 188, 0.75)", border: "2px solid #3b8bba", borderRadius: "3px" }}></span>
              <span className="text-muted fw-semibold" style={{ fontSize: "12px" }}>Heregistrasi (FIX)</span>
            </div>
            <div className="d-flex align-items-center gap-2">
              <span style={{ display: "inline-block", width: "20px", height: "10px", backgroundColor: "rgba(210, 214, 222, 0.45)", border: "2px solid #c1c7d1", borderRadius: "3px" }}></span>
              <span className="text-muted fw-semibold" style={{ fontSize: "12px" }}>Pendaftaran</span>
            </div>
          </div>

          {/* SVG Canvas Area */}
          <div className="table-responsive" style={{ overflowY: "hidden" }}>
            <svg 
              viewBox={`0 0 ${svgWidth} ${svgHeight}`} 
              width="100%" 
              height="100%" 
              style={{ minWidth: "800px", overflow: "visible" }}
            >
              {/* Definitions for Gradients */}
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

              {/* Grid Lines */}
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

              {/* Draw Lines */}
              {pendaftarLine && (
                <path d={pendaftarLine} fill="none" stroke="#c1c7d1" strokeWidth={3} strokeLinecap="round" />
              )}
              {heregLine && (
                <path d={heregLine} fill="none" stroke="#3b8bba" strokeWidth={3} strokeLinecap="round" />
              )}

              {/* Draw Circles and Interaction Points */}
              {points.map((pt, idx) => {
                const isHovered = activeHoverIndex === idx;
                return (
                  <g key={idx}>
                    {/* Background Dot Pendaftar */}
                    <circle 
                      cx={pt.x} 
                      cy={pt.yPendaftar} 
                      r={isHovered ? 7 : 4} 
                      fill="#fff" 
                      stroke="#c1c7d1" 
                      strokeWidth={isHovered ? 4 : 2} 
                      transition="all 0.1s"
                    />
                    {/* Background Dot Heregistrasi */}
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

              {/* Draw vertical hover indicator line */}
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

              {/* X-axis labels */}
              {dataPoints.map((pt, idx) => (
                <text 
                  key={idx}
                  x={points[idx].x} 
                  y={bottomY + 22} 
                  textAnchor="middle" 
                  fill="#555" 
                  style={{ fontSize: "11px", fontWeight: "bold" }}
                >
                  {pt.year}
                </text>
              ))}

              {/* Interactive Hover Areas */}
              {points.map((pt, idx) => {
                const rectWidth = chartWidth / Math.max(dataPoints.length - 1, 1);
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

          {/* Floating Interactive Tooltip */}
          {activeHoverIndex !== null && dataPoints[activeHoverIndex] && (
            <div 
              className="position-absolute shadow-sm border p-3 rounded"
              style={{
                left: `${hoverCoords.x + 20}px`,
                top: `${hoverCoords.y - 20}px`,
                zIndex: 100,
                pointerEvents: "none",
                minWidth: "220px",
                borderLeft: "4px solid #A01E32",
                backdropFilter: "blur(6px)",
                backgroundColor: "rgba(255, 255, 255, 0.95)"
              }}
            >
              <div className="fw-bold text-dark mb-1.5" style={{ fontSize: "13px" }}>
                <i className="fa-solid fa-calendar me-1.5 text-danger"></i>
                Tahun {dataPoints[activeHoverIndex].year}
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
                <span>Rasio Registrasi:</span>
                <span className="fw-bold text-primary">{dataPoints[activeHoverIndex].rate}%</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Annual Summary Table Card */}
      <div className="card shadow-sm border-0">
        <div className="card-header bg-white py-3 border-0">
          <h4 className="card-title mb-0 fw-bold text-dark d-flex align-items-center fs-5">
            <i className="fa-solid fa-list-check text-danger me-2"></i>
            Tabel Analisa Pendaftaran Tahunan
          </h4>
        </div>
        <div className="card-body p-0">
          <div className="table-responsive">
            <table className="table table-hover table-striped mb-0 align-middle">
              <thead>
                <tr className="table-dark text-nowrap">
                  <th className="py-3 px-4 border-0" style={{ backgroundColor: "#A01E32" }}>Tahun Akademik</th>
                  <th className="text-center py-3 border-0" style={{ backgroundColor: "#A01E32" }}>Jumlah Pendaftaran</th>
                  <th className="text-center py-3 border-0" style={{ backgroundColor: "#A01E32" }}>Heregistrasi (FIX)</th>
                  <th className="text-center py-3 border-0" style={{ backgroundColor: "#A01E32" }}>Belum Registrasi</th>
                  <th className="text-center py-3 border-0" style={{ backgroundColor: "#A01E32" }}>Rasio Registrasi (%)</th>
                  <th className="text-center py-3 px-4 border-0" style={{ backgroundColor: "#A01E32" }}>Tren Pendaftaran</th>
                </tr>
              </thead>
              <tbody>
                {dataPoints.map((pt, idx) => {
                  const prevPoint = dataPoints[idx - 1];
                  const growth = getGrowth(pt.pendaftar, prevPoint?.pendaftar);
                  
                  return (
                    <tr key={pt.year}>
                      <td className="py-3 px-4 fw-bold text-dark fs-6">
                        Tahun {pt.year}
                      </td>
                      <td className="text-center fw-semibold text-dark">{pt.pendaftar}</td>
                      <td className="text-center text-success fw-bold">{pt.heregistrasi}</td>
                      <td className="text-center text-danger fw-semibold">{pt.pendaftar - pt.heregistrasi}</td>
                      <td className="text-center">
                        <span className="badge bg-primary-subtle text-primary px-3 py-1.5 fw-bold fs-6">
                          {pt.rate}%
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        {growth === null ? (
                          <span className="badge bg-secondary-subtle text-secondary px-2.5 py-1.5 fw-medium">Base Year</span>
                        ) : growth > 0 ? (
                          <span className="badge bg-success-subtle text-success px-2.5 py-1.5 fw-bold">
                            <i className="fa-solid fa-arrow-trend-up me-1"></i> +{growth}%
                          </span>
                        ) : growth < 0 ? (
                          <span className="badge bg-danger-subtle text-danger px-2.5 py-1.5 fw-bold">
                            <i className="fa-solid fa-arrow-trend-down me-1"></i> {growth}%
                          </span>
                        ) : (
                          <span className="badge bg-secondary-subtle text-secondary px-2.5 py-1.5 fw-bold">
                            0%
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
