import { useEffect, useState } from "react";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../../firebase/config";
import Swal from "sweetalert2";
import { Link } from "react-router-dom";

export default function DashboardAdmin() {
  const user = JSON.parse(localStorage.getItem("adminUser"));
  const [loading, setLoading] = useState(false);
  const [students, setStudents] = useState([]);
  const [prodi, setProdi] = useState([]);
  const [sumbers, setSumbers] = useState([]);

  // Fallback sources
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

      // 1. Fetch PMB students (where kodeid === 'SISFO' and na !== 'Y')
      const pmbSnap = await getDocs(collection(db, "pmb"));
      const pmbData = pmbSnap.docs
        .map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }))
        .filter((student) => student.kodeid === "SISFO" && (student.na || "N") !== "Y");
      setStudents(pmbData);

      // 2. Fetch Prodi (where na !== 'Y')
      const prodiSnap = await getDocs(collection(db, "prodi"));
      const prodiData = prodiSnap.docs
        .map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }))
        .filter((p) => (p.na || "N") !== "Y");
      setProdi(prodiData);

      // 3. Fetch Sumber
      const sumberSnap = await getDocs(collection(db, "sumber"));
      const sumberData = sumberSnap.docs
        .map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }))
        .filter((s) => (s.na || "N") !== "Y");
      
      if (sumberData.length === 0) {
        setSumbers(fallbackSumbers);
      } else {
        setSumbers(sumberData);
      }

    } catch (error) {
      console.error("Gagal memuat data dashboard:", error);
      Swal.fire("Error", "Gagal memuat data dashboard: " + error.message, "error");
      setSumbers(fallbackSumbers);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Get current date string helpers
  const getTodayStr = () => {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, "0");
    const dd = String(today.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  };

  const getThisMonthStr = () => {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, "0");
    return `${yyyy}-${mm}`;
  };

  const getStudentDateStr = (timestamp) => {
    if (!timestamp) return "";
    let date = null;
    if (timestamp.seconds) {
      date = new Date(timestamp.seconds * 1000);
    } else if (timestamp.toDate) {
      date = timestamp.toDate();
    } else {
      date = new Date(timestamp);
    }
    if (date && !isNaN(date.getTime())) {
      const yyyy = date.getFullYear();
      const mm = String(date.getMonth() + 1).padStart(2, "0");
      const dd = String(date.getDate()).padStart(2, "0");
      return `${yyyy}-${mm}-${dd}`;
    }
    return "";
  };

  const getTodayIndonesian = () => {
    const today = new Date();
    const day = today.getDate();
    const months = [
      "Januari", "Februari", "Maret", "April", "Mei", "Juni",
      "Juli", "Agustus", "September", "Oktober", "November", "Desember"
    ];
    return `${day} ${months[today.getMonth()]} ${today.getFullYear()}`;
  };

  const todayStr = getTodayStr();
  const thisMonthStr = getThisMonthStr();

  // Metrics filtering
  const mhsHariIni = students.filter((s) => getStudentDateStr(s.tanggalbuat) === todayStr);
  const mhsBulanIni = students.filter((s) => getStudentDateStr(s.tanggalbuat).substring(0, 7) === thisMonthStr);
  
  const mhsRegHariIni = mhsHariIni.filter((s) => s.sudahbayar === "Y");
  const mhsRegBulanIni = mhsBulanIni.filter((s) => s.sudahbayar === "Y");

  // Summary counts
  const totalHariIni = mhsHariIni.length;
  const totalBulanIni = mhsBulanIni.length;
  const regHariIni = mhsRegHariIni.length;
  const regBulanIni = mhsRegBulanIni.length;

  // Color progress helper
  const getProgressBarColor = (pct) => {
    if (pct <= 10) return "bg-danger";
    if (pct <= 50) return "bg-warning";
    if (pct <= 100) return "bg-primary";
    return "bg-success";
  };

  // Prodi Graph Computations (This Month)
  const prodiStats = prodi.map((p) => {
    const prodiId = String(p.prodiid || p.id);
    const count = mhsBulanIni.filter((s) => String(s.pilihan1) === prodiId).length;
    const rate = totalBulanIni > 0 ? (count / totalBulanIni) * 100 : 0;
    return {
      id: p.id,
      nama: p.nama,
      count,
      rate,
      color: getProgressBarColor(rate)
    };
  }).filter((d) => d.count > 0).sort((a, b) => b.count - a.count);

  // Sumber Info Graph Computations (This Month)
  const sumberStats = sumbers.map((src) => {
    const srcId = String(src.sumberid || src.id);
    const count = mhsBulanIni.filter((s) => String(s.sumberid || "").includes(srcId)).length;
    const rate = totalBulanIni > 0 ? (count / totalBulanIni) * 100 : 0;
    return {
      id: src.id,
      nama: src.nama,
      count,
      rate,
      color: getProgressBarColor(rate)
    };
  }).filter((d) => d.count > 0).sort((a, b) => b.count - a.count);

  if (loading) {
    return (
      <div className="d-flex flex-column justify-content-center align-items-center py-5" style={{ minHeight: "300px" }}>
        <div className="spinner-border text-danger" role="status" style={{ width: "3rem", height: "3rem" }}>
          <span className="visually-hidden">Loading...</span>
        </div>
        <p className="mt-3 text-muted fw-semibold">Memuat data dashboard...</p>
      </div>
    );
  }

  return (
    <div className="container-fluid py-2">
      {/* Date Header */}
      <div className="row mb-4">
        <div className="col-12">
          <h2 className="fs-3 fw-bold text-dark d-flex align-items-center" style={{ letterSpacing: "-0.5px" }}>
            <i className="fa-solid fa-graduation-cap text-danger me-2"></i>
            Penerimaan Mahasiswa Baru : <span className="ms-2 text-danger fw-semibold">{getTodayIndonesian()}</span>
          </h2>
        </div>
      </div>

      {/* Stat Boxes Row */}
      <div className="row g-4 mb-4">
        {/* Box 1: Pendaftar Hari Ini (Pink/Magenta) */}
        <div className="col-12 col-sm-6 col-lg-3">
          <div 
            className="card border-0 text-white h-100 shadow-sm"
            style={{
              background: "linear-gradient(135deg, #ec407a 0%, #d81b60 100%)",
              borderRadius: "12px",
              transition: "transform 0.2s, box-shadow 0.2s"
            }}
            onMouseOver={(e) => {
              e.currentTarget.style.transform = "translateY(-3px)";
              e.currentTarget.style.boxShadow = "0 8px 20px rgba(216, 27, 96, 0.3)";
            }}
            onMouseOut={(e) => {
              e.currentTarget.style.transform = "translateY(0)";
              e.currentTarget.style.boxShadow = "none";
            }}
          >
            <div className="card-body p-4 d-flex justify-content-between align-items-center">
              <div>
                <h2 className="fw-bold mb-1 fs-1">{totalHariIni}</h2>
                <p className="card-text mb-0 fw-semibold text-white-50" style={{ fontSize: "14px" }}>Pendaftar Hari Ini</p>
              </div>
              <div style={{ opacity: "0.2" }}>
                <i className="fa-solid fa-user-plus" style={{ fontSize: "3.2rem" }}></i>
              </div>
            </div>
            <Link 
              to="/admin/mahasiswa" 
              className="card-footer text-center text-white-50 text-decoration-none py-2.5 fw-bold"
              style={{ backgroundColor: "rgba(0, 0, 0, 0.12)", borderTop: "0", borderBottomLeftRadius: "12px", borderBottomRightRadius: "12px", fontSize: "12.5px" }}
            >
              Selengkapnya <i className="fa-solid fa-circle-arrow-right ms-1"></i>
            </Link>
          </div>
        </div>

        {/* Box 2: Pendaftar Bulan Ini (Success Green) */}
        <div className="col-12 col-sm-6 col-lg-3">
          <div 
            className="card border-0 text-white h-100 shadow-sm"
            style={{
              background: "linear-gradient(135deg, #66bb6a 0%, #28a745 100%)",
              borderRadius: "12px",
              transition: "transform 0.2s, box-shadow 0.2s"
            }}
            onMouseOver={(e) => {
              e.currentTarget.style.transform = "translateY(-3px)";
              e.currentTarget.style.boxShadow = "0 8px 20px rgba(40, 167, 69, 0.3)";
            }}
            onMouseOut={(e) => {
              e.currentTarget.style.transform = "translateY(0)";
              e.currentTarget.style.boxShadow = "none";
            }}
          >
            <div className="card-body p-4 d-flex justify-content-between align-items-center">
              <div>
                <h2 className="fw-bold mb-1 fs-1">{totalBulanIni}</h2>
                <p className="card-text mb-0 fw-semibold text-white-50" style={{ fontSize: "14px" }}>Pendaftar Bulan Ini</p>
              </div>
              <div style={{ opacity: "0.2" }}>
                <i className="fa-solid fa-chart-simple" style={{ fontSize: "3.2rem" }}></i>
              </div>
            </div>
            <Link 
              to="/admin/mahasiswa" 
              className="card-footer text-center text-white-50 text-decoration-none py-2.5 fw-bold"
              style={{ backgroundColor: "rgba(0, 0, 0, 0.12)", borderTop: "0", borderBottomLeftRadius: "12px", borderBottomRightRadius: "12px", fontSize: "12.5px" }}
            >
              Selengkapnya <i className="fa-solid fa-circle-arrow-right ms-1"></i>
            </Link>
          </div>
        </div>

        {/* Box 3: Biaya Daftar Hari Ini (Purple) */}
        <div className="col-12 col-sm-6 col-lg-3">
          <div 
            className="card border-0 text-white h-100 shadow-sm"
            style={{
              background: "linear-gradient(135deg, #8553e2 0%, #6f42c1 100%)",
              borderRadius: "12px",
              transition: "transform 0.2s, box-shadow 0.2s"
            }}
            onMouseOver={(e) => {
              e.currentTarget.style.transform = "translateY(-3px)";
              e.currentTarget.style.boxShadow = "0 8px 20px rgba(111, 66, 193, 0.3)";
            }}
            onMouseOut={(e) => {
              e.currentTarget.style.transform = "translateY(0)";
              e.currentTarget.style.boxShadow = "none";
            }}
          >
            <div className="card-body p-4 d-flex justify-content-between align-items-center">
              <div>
                <h2 className="fw-bold mb-1 fs-1">{regHariIni}</h2>
                <p className="card-text mb-0 fw-semibold text-white-50" style={{ fontSize: "14px" }}>Biaya Daftar Hari Ini</p>
              </div>
              <div style={{ opacity: "0.2" }}>
                <i className="fa-solid fa-wallet" style={{ fontSize: "3.2rem" }}></i>
              </div>
            </div>
            <Link 
              to="/admin/mahasiswa" 
              className="card-footer text-center text-white-50 text-decoration-none py-2.5 fw-bold"
              style={{ backgroundColor: "rgba(0, 0, 0, 0.12)", borderTop: "0", borderBottomLeftRadius: "12px", borderBottomRightRadius: "12px", fontSize: "12.5px" }}
            >
              Selengkapnya <i className="fa-solid fa-circle-arrow-right ms-1"></i>
            </Link>
          </div>
        </div>

        {/* Box 4: Biaya Daftar Bulan Ini (Danger Red) */}
        <div className="col-12 col-sm-6 col-lg-3">
          <div 
            className="card border-0 text-white h-100 shadow-sm"
            style={{
              background: "linear-gradient(135deg, #ef5350 0%, #dc3545 100%)",
              borderRadius: "12px",
              transition: "transform 0.2s, box-shadow 0.2s"
            }}
            onMouseOver={(e) => {
              e.currentTarget.style.transform = "translateY(-3px)";
              e.currentTarget.style.boxShadow = "0 8px 20px rgba(220, 53, 69, 0.3)";
            }}
            onMouseOut={(e) => {
              e.currentTarget.style.transform = "translateY(0)";
              e.currentTarget.style.boxShadow = "none";
            }}
          >
            <div className="card-body p-4 d-flex justify-content-between align-items-center">
              <div>
                <h2 className="fw-bold mb-1 fs-1">{regBulanIni}</h2>
                <p className="card-text mb-0 fw-semibold text-white-50" style={{ fontSize: "14px" }}>Biaya Daftar Bulan Ini</p>
              </div>
              <div style={{ opacity: "0.2" }}>
                <i className="fa-solid fa-chart-pie" style={{ fontSize: "3.2rem" }}></i>
              </div>
            </div>
            <Link 
              to="/admin/mahasiswa" 
              className="card-footer text-center text-white-50 text-decoration-none py-2.5 fw-bold"
              style={{ backgroundColor: "rgba(0, 0, 0, 0.12)", borderTop: "0", borderBottomLeftRadius: "12px", borderBottomRightRadius: "12px", fontSize: "12.5px" }}
            >
              Selengkapnya <i className="fa-solid fa-circle-arrow-right ms-1"></i>
            </Link>
          </div>
        </div>
      </div>

      {/* Main Analysis Progress Bars Row */}
      <div className="row g-4">
        {/* Left Column: Prodi Distribution */}
        <div className="col-12 col-lg-7">
          <div className="card shadow-sm border-0 h-100">
            <div className="card-header bg-white py-3 border-0">
              <h5 className="card-title mb-0 fw-bold text-dark d-flex align-items-center" style={{ fontSize: "15px" }}>
                <i className="fa-solid fa-cubes text-danger me-2"></i>
                Rekapitulasi Jumlah Pendaftar Bulan Ini (Pilihan Prodi Utama)
              </h5>
            </div>
            <div className="card-body py-2 px-4">
              {prodiStats.length === 0 ? (
                <div className="text-center py-5 text-muted">
                  <i className="fa-solid fa-circle-exclamation fs-3 mb-2 d-block text-warning"></i>
                  Tidak ada data pendaftaran program studi bulan ini.
                </div>
              ) : (
                prodiStats.map((item) => (
                  <div key={item.id} className="mb-3.5">
                    <div className="d-flex justify-content-between align-items-center mb-1.5" style={{ fontSize: "13px" }}>
                      <span className="fw-semibold text-dark text-uppercase">{item.nama} ({item.count})</span>
                      <span className="text-muted fw-bold">{Math.round(item.rate)}%</span>
                    </div>
                    <div className="progress" style={{ height: "14px", borderRadius: "8px" }}>
                      <div 
                        className={`progress-bar progress-bar-striped progress-bar-animated ${item.color}`}
                        role="progressbar" 
                        style={{ width: `${item.rate}%`, borderRadius: "8px" }} 
                        aria-valuenow={item.rate} 
                        aria-valuemin="0" 
                        aria-valuemax="100"
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Source Information Distribution */}
        <div className="col-12 col-lg-5">
          <div className="card shadow-sm border-0 h-100">
            <div className="card-header bg-white py-3 border-0">
              <h5 className="card-title mb-0 fw-bold text-dark d-flex align-items-center" style={{ fontSize: "15px" }}>
                <i className="fa-solid fa-share-nodes text-danger me-2"></i>
                Sumber Informasi Pendaftar Bulan Ini
              </h5>
            </div>
            <div className="card-body py-2 px-4">
              {sumberStats.length === 0 ? (
                <div className="text-center py-5 text-muted">
                  <i className="fa-solid fa-circle-exclamation fs-3 mb-2 d-block text-warning"></i>
                  Tidak ada data sumber informasi bulan ini.
                </div>
              ) : (
                sumberStats.map((item) => (
                  <div key={item.id} className="mb-3.5">
                    <div className="d-flex justify-content-between align-items-center mb-1.5" style={{ fontSize: "13px" }}>
                      <span className="fw-semibold text-dark text-uppercase">{item.nama} ({item.count})</span>
                      <span className="text-muted fw-bold">{Math.round(item.rate)}%</span>
                    </div>
                    <div className="progress" style={{ height: "14px", borderRadius: "8px" }}>
                      <div 
                        className={`progress-bar progress-bar-striped progress-bar-animated ${item.color}`}
                        role="progressbar" 
                        style={{ width: `${item.rate}%`, borderRadius: "8px" }} 
                        aria-valuenow={item.rate} 
                        aria-valuemin="0" 
                        aria-valuemax="100"
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}