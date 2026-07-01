import { useEffect, useState } from "react";
import { Link, useLocation, useParams, useNavigate } from "react-router-dom";
import { collection, updateDoc, doc, onSnapshot } from "firebase/firestore";
import { db } from "../firebase/config";
import Swal from "sweetalert2";
import "./AdminLayout.css";

// Import admin sub-pages
import MenuManagement from "../pages/admin/MenuManagement";
import MasterUser from "../pages/admin/MasterUser";
import ImportCSV from "../pages/admin/ImportCSV";
import DashboardAdmin from "../pages/admin/DashboardAdmin";
import Periode from "../pages/admin/Periode";
import Fakultas from "../pages/admin/Fakultas";
import Faq from "../pages/admin/Faq";
import Soal from "../pages/admin/Soal";
import Kelulusan from "../pages/admin/Kelulusan";
import Token from "../pages/admin/Token";
import AfiliasiToken from "../pages/admin/AfiliasiToken";
import BannerAfiliasi from "../pages/admin/BannerAfiliasi";
import Mahasiswa from "../pages/admin/Mahasiswa";
import Ujian from "../pages/admin/Ujian";
import Maba from "../pages/admin/Maba";
import Laporan from "../pages/admin/Laporan";
import Tahunan from "../pages/admin/Tahunan";
import Analisis from "../pages/admin/Analisis";
import Sumber from "../pages/admin/Sumber";
import VerifikasiPembayaran from "../pages/admin/VerifikasiPembayaran";
import Kuisioner from "../pages/admin/Kuisioner";
import Dosen from "../pages/admin/Dosen";
import JadwalKuliah from "../pages/admin/JadwalKuliah";
import Penugasan from "../pages/admin/Penugasan";
import Evaluasi from "../pages/admin/Evaluasi";
import Hasil from "../pages/admin/Hasil";
import Rekap from "../pages/admin/Rekap";

export default function AdminLayout() {
  const navigate = useNavigate();
  const user = JSON.parse(localStorage.getItem("adminUser"));
  const location = useLocation();
  const { mdl } = useParams();

  const [mainMenus, setMainMenus] = useState([]);
  const [subMenus, setSubMenus] = useState([]);

  // Check if a submenu is currently active
  const isActive = (sub) => {
    return location.pathname === sub.link;
  };

  useEffect(() => {
    // Real-time listener for Main Menus
    const unsubscribeMain = onSnapshot(
      collection(db, "mainmenu"),
      (snapshot) => {
        const mainData = snapshot.docs
          .map((doc) => ({ ...doc.data(), id: doc.id }))
          .filter((m) => m.na !== "Y")
          .sort((a, b) => Number(a.urutan || 0) - Number(b.urutan || 0));
        setMainMenus(mainData);
      },
      (error) => {
        console.error("Gagal memuat mainmenu:", error);
      }
    );

    // Real-time listener for Sub Menus (with auto-migration on the fly if needed)
    const unsubscribeSub = onSnapshot(
      collection(db, "menu"),
      async (snapshot) => {
        const subData = snapshot.docs.map((doc) => ({ ...doc.data(), id: doc.id }));

        // Auto-migration logic for old link formats in Firestore database
        for (const sub of subData) {
          let targetLink = sub.link || "";
          let needsUpdate = false;

          if (targetLink.startsWith("?mdl=")) {
            const moduleName = targetLink.replace("?mdl=", "");
            if (moduleName === "menu-management" || moduleName === "menu") {
              targetLink = "/admin/menu";
            } else if (moduleName === "master-user" || moduleName === "pengguna") {
              targetLink = "/admin/pengguna";
            } else if (moduleName === "import-csv" || moduleName === "import_csv" || moduleName === "csv") {
              targetLink = "/admin/csv";
            } else {
              targetLink = `/admin/${moduleName}`;
            }
            needsUpdate = true;
          } else if (targetLink === "menu-management") {
            targetLink = "/admin/menu";
            needsUpdate = true;
          } else if (targetLink === "master-user") {
            targetLink = "/admin/pengguna";
            needsUpdate = true;
          } else if (targetLink === "import-csv") {
            targetLink = "/admin/csv";
            needsUpdate = true;
          }

          if (needsUpdate) {
            try {
              await updateDoc(doc(db, "menu", sub.id), { link: targetLink });
              console.log(`Auto-migrated menu link for ${sub.nama} to ${targetLink}`);
              sub.link = targetLink;
            } catch (err) {
              console.error(`Error migrating link for ${sub.nama}:`, err);
            }
          }
        }

        // Apply filters and sorting after migration checks
        const filteredSubData = subData
          .filter((s) => s.na !== "Y")
          .sort((a, b) => Number(a.urutan || 0) - Number(b.urutan || 0));

        setSubMenus(filteredSubData);
      },
      (error) => {
        console.error("Gagal memuat menu:", error);
      }
    );

    return () => {
      unsubscribeMain();
      unsubscribeSub();
    };
  }, []);

  useEffect(() => {
    const isPublicModule = mdl === "import-csv" || mdl === "import_csv" || mdl === "csv";
    if (!user && !isPublicModule) {
      navigate("/login");
    }
  }, [user, navigate, mdl]);

  const isPublicModule = mdl === "import-csv" || mdl === "import_csv" || mdl === "csv";
  if (!user && !isPublicModule) {
    return null;
  }

  // Helper to dynamically render implemented modules or placeholders
  const renderModule = (moduleName) => {
    switch (moduleName) {
      case "dashboard":
        return <DashboardAdmin />;
      case "menu":
      case "menu-management":
        return <MenuManagement />;
      case "pengguna":
      case "master-user":
        return <MasterUser />;
      case "import_csv":
      case "import-csv":
      case "csv":
        return <ImportCSV />;
      case "periode":
      case "setting-pmb":
        return <Periode />;
      case "fakultas":
        return <Fakultas />;
      case "faq":
      case "faq-management":
        return <Faq />;
      case "soal":
      case "soal-management":
        return <Soal />;
      case "ujian":
      case "ujian-online":
        return <Ujian />;
      case "kelulusan":
      case "kelulusan-info":
        return <Kelulusan />;
      case "token":
      case "token-pendaftaran":
        return <Token />;
      case "afiliasi_token":
      case "afiliasi-token":
        return <AfiliasiToken />;
      case "banner_afiliasi":
      case "banner-afiliasi":
        return <BannerAfiliasi />;
      case "maba":
      case "mahasiswa-baru":
        return <Maba />;
      case "mahasiswa":
        return <Mahasiswa />;
      case "laporan":
      case "laporan-pendaftaran":
        return <Laporan />;
      case "tahunan":
      case "analisa-tahunan":
        return <Tahunan />;
      case "analisis":
      case "analisis-pendaftaran":
        return <Analisis />;
      case "sumber":
      case "analisa-sumber":
        return <Sumber />;
      case "verifikasi-pembayaran":
      case "verifikasi_pembayaran":
        return <VerifikasiPembayaran />;
      case "kuisioner":
        return <Kuisioner />;
      case "dosen":
        return <Dosen />;
      case "jadwalkuliah":
        return <JadwalKuliah />;
      case "penugasan":
        return <Penugasan />;
      case "evaluasi":
        return <Evaluasi />;
      case "hasil":
        return <Hasil />;
      case "rekap":
        return <Rekap />;
      default:
        return (
          <div className="container-fluid">
            <h1 className="mb-4 fs-3 text-capitalize">{moduleName.replace("_", " ")}</h1>
            <div className="card shadow-sm border-0 text-center p-5">
              <div className="card-body">
                <div className="display-4 mb-3">🛠️</div>
                <h5 className="card-title text-capitalize mb-2">Modul {moduleName.replace("_", " ")}</h5>
                <p className="card-text text-muted">
                  Modul ini sedang dalam proses pengembangan dan penyelarasan sistem.
                </p>
              </div>
            </div>
          </div>
        );
    }
  };

  return (
    <div className="admin-layout-wrapper d-flex" style={{ minHeight: "100vh" }}>
      {/* Sidebar - Panel Kiri khusus menampilkan menu */}
      <aside className="admin-sidebar shadow p-3 d-flex flex-column text-white">
        <div className="text-center pb-3 mb-3 border-bottom border-secondary">
          <Link to="/admin" className="text-decoration-none">
            <span className="fs-4 fw-bold text-white" style={{ letterSpacing: "0.5px" }}>Evaluasi Admin</span>
          </Link>
        </div>
        
        {/* User Panel */}
        <div className="pb-3 mb-3 border-bottom border-secondary d-flex align-items-center">
          <div className="rounded-circle bg-secondary text-white d-flex justify-content-center align-items-center fw-bold" style={{ width: '40px', height: '40px', marginRight: '15px' }}>
            {user?.nama?.charAt(0)?.toUpperCase() || 'G'}
          </div>
          <span className="text-white fw-medium">{user?.nama || 'Guest'}</span>
        </div>

        {/* Dynamic Sidebar Menu */}
        <div className="flex-grow-1">
          <ul className="nav nav-pills flex-column mb-auto">
            {mainMenus.map((main) => {
              const childMenus = subMenus.filter(sub => {
                const subParentId = sub.mainMenuId || sub.mainmenuid;
                const mainId = main.mainMenuId || main.mainmenuid || main.id;
                const belongsToMain = subParentId === mainId || subParentId === main.id;
                if (!belongsToMain) return false;

                // Filter by levelid (defensively strip any corrupted Timestamp format)
                if (!sub.levelid) return false;
                const cleanLvlId = String(sub.levelid).replace(/Timestamp\(seconds=\d+,\s*nanoseconds=\d+\)\.?/g, "");
                const allowedLevels = cleanLvlId.split(".").filter(Boolean);
                return allowedLevels.includes(String(user?.levelid));
              });
              if (childMenus.length === 0) return null;
              
              return (
                <li className="nav-item mb-2" key={main.id}>
                  <div className="text-uppercase fw-bold px-2 py-1 mb-1" style={{ fontSize: '14px', letterSpacing: '0.5px', color: 'rgba(255, 255, 255, 0.7)' }}>
                    {main.icon && <i className={`${main.icon} me-2`}></i>}
                    {main.nama}
                  </div>
                  <ul className="nav flex-column ms-2">
                    {childMenus.map((sub) => {
                      return (
                        <li className="nav-item mb-1" key={sub.id}>
                          <Link to={sub.link} className={`nav-link text-white ${isActive(sub) ? 'active' : ''}`}>
                            {sub.icon && <i className={`${sub.icon} me-2`}></i>}
                            {sub.nama}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </li>
              );
            })}
          </ul>
        </div>
      </aside>

      {/* Main Content Wrapper - Panel Kanan menampilkan modul halaman */}
      <div className="flex-grow-1 d-flex flex-column bg-light admin-content-area">
        {/* Top Navbar */}
        <nav className="navbar navbar-expand navbar-white bg-white border-bottom shadow-sm px-4 py-2">
          <ul className="navbar-nav ms-auto">
            <li className="nav-item">
              {user ? (
                <button 
                  className="btn btn-outline-danger btn-sm"
                  onClick={async () => {
                    localStorage.removeItem("adminUser");
                    await Swal.fire({
                      icon: "success",
                      title: "Logout Berhasil",
                      text: "Anda Sudah Log Out",
                      timer: 1500,
                      showConfirmButton: false,
                    });
                    navigate("/login");
                  }}
                >
                  Logout
                </button>
              ) : (
                <Link to="/login" className="btn btn-outline-primary btn-sm">
                  Login
                </Link>
              )}
            </li>
          </ul>
        </nav>

        {/* Main Content Component Area */}
        <main className="p-4 overflow-auto">
          {(() => {
            // Access control guard
            const isPublicModule = mdl === "import-csv" || mdl === "import_csv" || mdl === "csv";
            if (!isPublicModule) {
              const currentSub = subMenus.find(sub => sub.link === location.pathname);
              if (currentSub) {
                const cleanLvlId = String(currentSub.levelid || "").replace(/Timestamp\(seconds=\d+,\s*nanoseconds=\d+\)\.?/g, "");
                const allowedLevels = cleanLvlId.split(".").filter(Boolean);
                if (!allowedLevels.includes(String(user?.levelid))) {
                  return (
                    <div className="container-fluid">
                      <div className="card shadow-sm border-0 text-center p-5">
                        <div className="card-body">
                          <div className="display-4 text-danger mb-3">⚠️</div>
                          <h5 className="card-title text-danger mb-2">Akses Ditolak</h5>
                          <p className="card-text text-muted">
                            Anda tidak memiliki wewenang (Hak Akses) untuk membuka halaman ini.
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                }
              }
            }
            return mdl ? renderModule(mdl) : <DashboardAdmin />;
          })()}
        </main>
      </div>
    </div>
  );
}