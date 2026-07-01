import { useEffect, useState } from "react";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../../firebase/config";
import Swal from "sweetalert2";
import { Link } from "react-router-dom";

export default function DashboardAdmin() {
  const [loading, setLoading] = useState(false);
  const [tahunAktif, setTahunAktif] = useState("");
  const [prodiStats, setProdiStats] = useState([]);

  const loadData = async () => {
    try {
      setLoading(true);

      // Fetch Firestore collections
      const [penugasanSnap, prodiSnap, jadwalSnap, penugasanJadwalSnap] = await Promise.all([
        getDocs(collection(db, "penugasan")),
        getDocs(collection(db, "prodi")),
        getDocs(collection(db, "jadwal")),
        getDocs(collection(db, "penugasan_jadwal"))
      ]);

      const penugasanList = penugasanSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      const prodiList = prodiSnap.docs.map(doc => ({ ...doc.data(), id: doc.id })).filter(p => p.na !== "Y" && p.na !== "y");
      const jadwalList = jadwalSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      const penugasanJadwalList = penugasanJadwalSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));

      // Find active academic year where na === 'N'
      const activePen = penugasanList.find(p => String(p.na).toUpperCase() === "N");
      const activeTahun = activePen ? (activePen.tahunid !== undefined ? String(activePen.tahunid) : String(activePen.TahunID || "")) : "";
      setTahunAktif(activeTahun);

      // Calculate stats per prodi
      const computedStats = prodiList.map(prod => {
        const prodId = prod.prodiid !== undefined ? String(prod.prodiid) : String(prod.id);

        // Filter jadwal matching this prodi and active year
        const matchingJadwals = jadwalList.filter(j => {
          const jProdi = j.prodiid !== undefined ? String(j.prodiid) : String(j.ProdiID || "");
          const jTahun = j.tahunid !== undefined ? String(j.tahunid) : String(j.TahunID || "");
          return jProdi === prodId && jTahun === activeTahun;
        });

        const jumlahJadwal = matchingJadwals.length;

        // Filter penugasan_jadwal with Status === 'S' and linked to matchingJadwals
        const matchingJadwalIds = new Set(matchingJadwals.map(j => String(j.jadwalevaluasiid !== undefined ? j.jadwalevaluasiid : j.id)));

        const jmlSudahNilai = penugasanJadwalList.filter(pj => {
          const pjJadwalId = pj.jadwalevaluasiid !== undefined ? String(pj.jadwalevaluasiid) : String(pj.JadwalEvaluasiID || "");
          const pjStatus = String(pj.status || "").toUpperCase();
          return pjStatus === "S" && matchingJadwalIds.has(pjJadwalId);
        }).length;

        return {
          ...prod,
          prodId,
          jumlahJadwal,
          jmlSudahNilai
        };
      });

      // Sort by ProdiID ascending
      computedStats.sort((a, b) => {
        const aVal = isNaN(a.prodId) ? a.prodId : Number(a.prodId);
        const bVal = isNaN(b.prodId) ? b.prodId : Number(b.prodId);
        if (typeof aVal === "number" && typeof bVal === "number") {
          return aVal - bVal;
        }
        return String(aVal).localeCompare(String(bVal));
      });

      setProdiStats(computedStats);
    } catch (error) {
      console.error("Gagal memuat data dashboard:", error);
      Swal.fire("Error", "Gagal memuat data dashboard: " + error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const getBgStyle = (ket) => {
    const k = String(ket || "").toLowerCase();
    if (k.includes("success") || k.includes("green")) {
      return "linear-gradient(135deg, #66bb6a 0%, #28a745 100%)";
    }
    if (k.includes("warning") || k.includes("yellow") || k.includes("orange")) {
      return "linear-gradient(135deg, #ffa726 0%, #f57c00 100%)";
    }
    if (k.includes("danger") || k.includes("red")) {
      return "linear-gradient(135deg, #ef5350 0%, #dc3545 100%)";
    }
    if (k.includes("info") || k.includes("blue")) {
      return "linear-gradient(135deg, #26c6da 0%, #00acc1 100%)";
    }
    if (k.includes("primary")) {
      return "linear-gradient(135deg, #42a5f5 0%, #1e88e5 100%)";
    }
    // Fallback using nice palette gradients
    return "linear-gradient(135deg, #5c6bc0 0%, #3f51b5 100%)";
  };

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
      {/* Header */}
      <div className="row mb-4">
        <div className="col-12">
          <h2 className="fs-3 fw-bold text-dark d-flex align-items-center" style={{ letterSpacing: "-0.5px" }}>
            <i className="fa-solid fa-square-poll-vertical text-danger me-2"></i>
            Evaluasi Pembelajaran Dosen Tahun Akademik : <span className="ms-2 text-danger fw-semibold">{tahunAktif || "-"}</span>
          </h2>
        </div>
      </div>

      {/* Grid of Prodi Cards */}
      <div className="row g-4">
        {prodiStats.map((prod) => {
          const bgGradient = getBgStyle(prod.keterangan || prod.Keterangan);
          return (
            <div key={prod.id} className="col-12 col-sm-6 col-lg-3">
              <div 
                className="card border-0 text-white h-100 shadow-sm"
                style={{
                  background: bgGradient,
                  borderRadius: "12px",
                  transition: "transform 0.2s, box-shadow 0.2s",
                  cursor: "pointer"
                }}
                onMouseOver={(e) => {
                  e.currentTarget.style.transform = "translateY(-3px)";
                  e.currentTarget.style.boxShadow = "0 8px 20px rgba(0,0,0,0.15)";
                }}
                onMouseOut={(e) => {
                  e.currentTarget.style.transform = "translateY(0)";
                  e.currentTarget.style.boxShadow = "none";
                }}
              >
                <div className="card-body p-4 d-flex justify-content-between align-items-center">
                  <div>
                    <h3 className="fw-bold mb-1 fs-3">{prod.jumlahJadwal} Jadwal</h3>
                    <h5 className="mb-0 fw-semibold text-white-50" style={{ fontSize: "14px" }}>
                      {prod.jmlSudahNilai} Sudah Penilaian
                    </h5>
                  </div>
                  <div style={{ opacity: "0.2" }}>
                    <i className="fa-solid fa-chart-simple" style={{ fontSize: "3.2rem" }}></i>
                  </div>
                </div>
                <Link 
                  to="/admin/evaluasi" 
                  className="card-footer text-center text-white-50 text-decoration-none py-2.5 fw-bold"
                  style={{ backgroundColor: "rgba(0, 0, 0, 0.12)", borderTop: "0", borderBottomLeftRadius: "12px", borderBottomRightRadius: "12px", fontSize: "12.5px" }}
                >
                  <sub>{prod.nama}</sub> <i className="fa-solid fa-circle-arrow-right ms-1"></i>
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}