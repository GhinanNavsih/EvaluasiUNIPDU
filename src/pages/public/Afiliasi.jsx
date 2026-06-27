import { useEffect, useState } from "react";
import { collection, getDocs, getDoc, doc, query, where } from "firebase/firestore";
import { db } from "../../firebase/config";
import Swal from "sweetalert2";
import { 
  FaGraduationCap, FaEnvelope, FaKey, FaArrowRight, FaUsers, 
  FaWallet, FaInfoCircle, FaCopy, FaImage, FaDownload, 
  FaWhatsapp, FaClipboard, FaCheck, FaExclamationCircle, 
  FaShieldAlt, FaList, FaSignOutAlt, FaClock, FaFacebook,
  FaPhoneAlt, FaMapMarkerAlt, FaFileAlt
} from "react-icons/fa";
import "../auth/Login.css";

export default function Afiliasi() {
  const [isLogin, setIsLogin] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  
  // Login Form State
  const [loginForm, setLoginForm] = useState({
    email: "",
    code: ""
  });
  const [loginError, setLoginError] = useState("");
  const [loading, setLoading] = useState(false);

  // Dashboard Data State
  const [students, setStudents] = useState([]);
  const [sisaSaldo, setSisaSaldo] = useState(0);
  const [banner, setBanner] = useState(null);
  const [bannerPreview, setBannerPreview] = useState("");
  
  // Maps to resolve prodi/period names
  const [prodiMap, setProdiMap] = useState({});
  const [periodMap, setPeriodMap] = useState({});
  
  // UI States
  const [showModal, setShowModal] = useState(false);
  const [copiedStates, setCopiedStates] = useState({
    code: false,
    link: false,
    caption: false
  });

  // Check login state on mount
  useEffect(() => {
    const cachedUser = localStorage.getItem("affiliateUser");
    if (cachedUser) {
      const parsed = JSON.parse(cachedUser);
      setCurrentUser(parsed);
      setIsLogin(true);
    }
  }, []);

  // Fetch data when logged in
  useEffect(() => {
    if (!isLogin || !currentUser) return;

    const loadDashboardData = async () => {
      setLoading(true);
      const affCode = String(currentUser.tokenid || "").toUpperCase();

      try {
        // 1. Fetch Prodi & Period Maps (to resolve names in student table)
        const prodiSnap = await getDocs(collection(db, "prodi"));
        const pMap = {};
        prodiSnap.docs.forEach(doc => {
          const data = doc.data();
          pMap[doc.id] = data.nama || data.Nama || "Program Studi";
        });
        setProdiMap(pMap);

        const periodSnap = await getDocs(collection(db, "pmbperiod"));
        const peMap = {};
        periodSnap.docs.forEach(doc => {
          const data = doc.data();
          peMap[doc.id] = {
            nama: data.nama || data.Nama || "Periode",
            tahun: data.tahun || data.Tahun || ""
          };
        });
        setPeriodMap(peMap);

        // 2. Fetch referred students (where pmb.tokenid matches affCode)
        const pmbSnap = await getDocs(collection(db, "pmb"));
        const filteredStudents = pmbSnap.docs
          .map(doc => ({ id: doc.id, ...doc.data() }))
          .filter(s => {
            if (s.na === "Y") return false;
            const tkn = String(s.tokenid || s.TokenID || "").toUpperCase();
            return tkn === affCode;
          });
        
        filteredStudents.sort((a, b) => {
          const tA = a.tanggalbuat?.seconds || new Date(a.tanggalbuat).getTime() || 0;
          const tB = b.tanggalbuat?.seconds || new Date(b.tanggalbuat).getTime() || 0;
          return tB - tA;
        });
        setStudents(filteredStudents);

        // 3. Fetch bayar_afiliasi for Saldo calculation (JmlSaldo - JmlBayar)
        const bayarSnap = await getDocs(collection(db, "bayar_afiliasi"));
        const filteredBayar = bayarSnap.docs
          .map(doc => doc.data())
          .filter(b => {
            if (b.na === "Y") return false;
            const tkn = String(b.tokenid || "").toUpperCase();
            return tkn === affCode;
          });
        
        const sumSaldo = filteredBayar.reduce((acc, b) => acc + Number(b.jumlahsaldo || 0), 0);
        const sumBayar = filteredBayar.reduce((acc, b) => acc + Number(b.jumlahbayar || 0), 0);
        setSisaSaldo(Math.max(0, sumSaldo - sumBayar));

        // 4. Fetch Banner
        const bannerSnap = await getDocs(collection(db, "banner"));
        if (!bannerSnap.empty) {
          const bDoc = bannerSnap.docs[0].data();
          setBanner(bDoc);
          if (bDoc.gambar) {
            setBannerPreview(binaryToBase64(bDoc.gambar));
          }
        }
      } catch (err) {
        console.error("Gagal memuat data dashboard afiliasi:", err);
        Swal.fire("Error", "Gagal memuat data dashboard: " + err.message, "error");
      } finally {
        setLoading(false);
      }
    };

    loadDashboardData();
  }, [isLogin, currentUser]);

  // Convert binary to base64 for display
  const binaryToBase64 = (str) => {
    if (!str) return "";
    if (str.startsWith("data:image")) return str;
    try {
      let binary = "";
      const len = str.length;
      for (let i = 0; i < len; i++) {
        binary += String.fromCharCode(str.charCodeAt(i) & 0xff);
      }
      return "data:image/jpeg;base64," + btoa(binary);
    } catch (e) {
      console.error("Gagal convert binary ke base64:", e);
      return "";
    }
  };

  // Login handler
  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setLoginError("");

    const inputEmail = loginForm.email.trim();
    const inputCode = loginForm.code.trim().toUpperCase();

    try {
      const q = query(
        collection(db, "token_afiliasi"),
        where("email", "==", inputEmail)
      );
      const snap = await getDocs(q);

      if (snap.empty) {
        setLoginError("Email atau kode pendaftaran tidak valid.");
        setLoading(false);
        return;
      }

      let matchedUser = null;
      snap.docs.forEach(doc => {
        const data = doc.data();
        if (data.na !== "Y" && String(data.tokenid || "").toUpperCase() === inputCode) {
          matchedUser = { docId: doc.id, ...data };
        }
      });

      if (matchedUser) {
        localStorage.setItem("affiliateUser", JSON.stringify(matchedUser));
        setCurrentUser(matchedUser);
        setIsLogin(true);
        Swal.fire({
          icon: "success",
          title: "Selamat Datang!",
          text: `Halo ${matchedUser.nama || "Afiliator"}, berhasil masuk ke portal.`,
          timer: 1500,
          showConfirmButton: false
        });
      } else {
        setLoginError("Email atau kode pendaftaran tidak valid.");
      }
    } catch (err) {
      console.error(err);
      setLoginError("Koneksi gagal: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  // Logout handler
  const handleLogout = () => {
    localStorage.removeItem("affiliateUser");
    setCurrentUser(null);
    setIsLogin(false);
    setLoginForm({ email: "", code: "" });
    setStudents([]);
    setSisaSaldo(0);
    setBanner(null);
    setBannerPreview("");
  };

  // Format IDR currency
  const formatRupiah = (number) => {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      minimumFractionDigits: 0
    }).format(number || 0);
  };

  // Format Date for UI
  const formatDate = (dateVal) => {
    if (!dateVal) return "-";
    let d = dateVal;
    if (dateVal.seconds) {
      d = new Date(dateVal.seconds * 1000);
    } else if (typeof dateVal === "string" || typeof dateVal === "number") {
      d = new Date(dateVal);
    }
    if (isNaN(d.getTime())) return String(dateVal);
    return d.toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric"
    });
  };

  // Copy helpers
  const handleCopy = (text, type) => {
    navigator.clipboard.writeText(text);
    setCopiedStates(prev => ({ ...prev, [type]: true }));
    setTimeout(() => {
      setCopiedStates(prev => ({ ...prev, [type]: false }));
    }, 2000);
  };

  // Share Whatsapp
  const handleShareWA = async () => {
    if (!currentUser) return;
    const affLink = `${window.location.origin}/register?refid=${currentUser.tokenid}`;
    const caption = banner?.deskripsi || "";
    const messageText = `Yuk daftar kuliah sekarang di:\n${affLink}\n\n${caption}`;

    try {
      if (bannerPreview && navigator.canShare) {
        const response = await fetch(bannerPreview);
        const blob = await response.blob();
        const file = new File([blob], "banner-sosialisasi.jpg", { type: blob.type });

        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            text: messageText
          });
          return;
        }
      }
      window.open(`https://wa.me/?text=${encodeURIComponent(messageText)}`, "_blank");
    } catch (err) {
      window.open(`https://wa.me/?text=${encodeURIComponent(messageText)}`, "_blank");
    }
  };

  const handleShareFB = () => {
    if (!currentUser) return;
    const affLink = `${window.location.origin}/register?refid=${currentUser.tokenid}`;
    window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(affLink)}`, "_blank");
  };

  return (
    <div 
      className="afiliasi-page-wrapper"
      style={{
        background: "#FFF8F9",
        color: "#1A070B",
        minHeight: "100vh",
        position: "relative",
        fontFamily: "Segoe UI Historic, Segoe UI, Helvetica, Arial, sans-serif",
        overflowX: "hidden"
      }}
    >
      {/* Background Decorative Blobs */}
      <div 
        style={{
          position: "fixed",
          top: "-80px",
          left: "-80px",
          width: "420px",
          height: "420px",
          borderRadius: "50%",
          background: "radial-gradient(circle at 40% 40%, rgba(242,144,156,0.20) 0%, rgba(242,144,156,0.06) 45%, transparent 70%)",
          pointerEvents: "none",
          zIndex: 0
        }}
      />
      <div 
        style={{
          position: "fixed",
          bottom: "-100px",
          right: "-80px",
          width: "480px",
          height: "480px",
          borderRadius: "50%",
          background: "radial-gradient(circle at 60% 60%, rgba(139,26,44,0.18) 0%, rgba(139,26,44,0.05) 45%, transparent 70%)",
          pointerEvents: "none",
          zIndex: 0
        }}
      />

      {/* 1. LOGIN SCREEN */}
      {!isLogin ? (
        <div className="d-flex align-items-center justify-content-center" style={{ minHeight: "100vh", position: "relative", zIndex: 1, padding: "20px" }}>
          {/* Centered Glowing Glow behind the login card */}
          <div 
            style={{
              position: "absolute",
              width: "360px",
              height: "360px",
              borderRadius: "50%",
              background: "rgba(242, 144, 156, 0.4)",
              filter: "blur(70px)",
              pointerEvents: "none",
              zIndex: -1
            }}
          />

          <div style={{ width: "100%", maxWidth: "440px", position: "relative" }}>
            <div 
              className="p-4 p-sm-5 border" 
              style={{ 
                background: "rgba(255, 255, 255, 0.95)", 
                backdropFilter: "blur(20px)",
                borderRadius: "28px", 
                border: "1px solid rgba(200, 40, 64, 0.12)",
                boxShadow: "0 20px 45px rgba(140, 20, 40, 0.08)" 
              }}
            >
              <div className="text-center mb-4">
                {/* Brand Icon Box */}
                <div 
                  className="mx-auto mb-3 d-flex align-items-center justify-content-center text-white" 
                  style={{
                    width: "56px",
                    height: "56px",
                    borderRadius: "16px",
                    background: "linear-gradient(135deg, #F2909C 0%, #C82840 50%, #8B1A2C 100%)",
                    boxShadow: "0 8px 24px rgba(200, 40, 64, 0.25)"
                  }}
                >
                  <FaGraduationCap size={26} />
                </div>
                
                {/* Elegant Gradient Title */}
                <h3 
                  className="fw-bold mb-1" 
                  style={{ 
                    fontSize: "24px", 
                    fontWeight: "800",
                    background: "linear-gradient(135deg, #8B1A2C 0%, #C82840 100%)",
                    WebkitBackgroundClip: "text",
                    WebkitTextFillColor: "transparent",
                    letterSpacing: "-0.5px"
                  }}
                >
                  Portal Afiliator
                </h3>
                <p className="text-secondary small mt-2 px-1" style={{ lineHeight: "1.5" }}>
                  Masuk untuk mengelola komisi, memantau pendaftar, dan menyebarkan link promosi Anda.
                </p>
              </div>
              
              {loginError && (
                <div className="alert alert-danger d-flex align-items-center gap-2 py-2 px-3 small border-0 mb-3" style={{ borderRadius: "10px", backgroundColor: "rgba(220,38,38,0.06)", color: "#DC2626" }}>
                  <FaExclamationCircle className="flex-shrink-0" />
                  <span>{loginError}</span>
                </div>
              )}
              
              <form onSubmit={handleLoginSubmit} autoComplete="off">
                {/* Input Email */}
                <div className="login-form-group mb-3">
                  <label className="text-secondary fw-bold mb-1 d-block" style={{ fontSize: "11px", letterSpacing: "0.08em" }}>EMAIL</label>
                  <div className="login-input-wrapper position-relative">
                    <input
                      type="email"
                      className="form-control px-3 py-2 border-secondary border-opacity-25"
                      style={{
                        backgroundColor: "#FCF6F7",
                        borderRadius: "10px",
                        paddingRight: "40px",
                        fontSize: "14px",
                        color: "#1A070B"
                      }}
                      placeholder="Masukkan email Anda"
                      value={loginForm.email}
                      onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })}
                      required
                    />
                    <span className="position-absolute top-50 translate-middle-y end-0 pe-3 text-secondary text-opacity-70" style={{ pointerEvents: "none" }}>
                      <FaEnvelope size={14} />
                    </span>
                  </div>
                </div>

                {/* Input Token Pendaftaran */}
                <div className="login-form-group mb-4">
                  <label className="text-secondary fw-bold mb-1 d-block" style={{ fontSize: "11px", letterSpacing: "0.08em" }}>KODE AFILIASI</label>
                  <div className="login-input-wrapper position-relative">
                    <input
                      type="text"
                      className="form-control px-3 py-2 border-secondary border-opacity-25"
                      style={{
                        backgroundColor: "#FCF6F7",
                        borderRadius: "10px",
                        paddingRight: "40px",
                        fontSize: "14px",
                        color: "#1A070B"
                      }}
                      placeholder="Masukkan kode pendaftaran"
                      value={loginForm.code}
                      onChange={(e) => setLoginForm({ ...loginForm, code: e.target.value })}
                      required
                    />
                    <span className="position-absolute top-50 translate-middle-y end-0 pe-3 text-secondary text-opacity-70" style={{ pointerEvents: "none" }}>
                      <FaKey size={14} />
                    </span>
                  </div>
                </div>

                {/* Submit Button */}
                <button 
                  type="submit" 
                  className="btn btn-danger w-100 py-3 text-white border-0 fw-bold d-flex align-items-center justify-content-center gap-2" 
                  style={{ 
                    background: "linear-gradient(135deg, #C82840 0%, #8B1A2C 100%)", 
                    borderRadius: "12px", 
                    boxShadow: "0 6px 20px rgba(200, 40, 64, 0.25)",
                    fontSize: "14px",
                    transition: "all 0.2s"
                  }} 
                  disabled={loading}
                >
                  {loading ? (
                    <>
                      <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span>
                      <span>Memproses...</span>
                    </>
                  ) : (
                    <>
                      <span>Masuk ke Portal</span>
                      <FaArrowRight size={12} />
                    </>
                  )}
                </button>
              </form>
            </div>
          </div>
        </div>
      ) : (
        /* 2. DASHBOARD SCREEN */
        <div style={{ position: "relative", zIndex: 1 }}>
          {/* Topbar */}
          <div 
            className="topbar border-bottom sticky-top d-flex align-items-center justify-content-between px-4 py-3" 
            style={{ 
              backgroundColor: "rgba(255, 248, 249, 0.92)", 
              backdropFilter: "blur(16px)",
              boxShadow: "0 1px 8px rgba(190, 36, 60, 0.05)"
            }}
          >
            <div className="topbar-brand d-flex align-items-center gap-2">
              <div 
                className="topbar-icon d-flex align-items-center justify-content-center text-white" 
                style={{
                  width: "36px",
                  height: "36px",
                  borderRadius: "10px",
                  background: "linear-gradient(135deg, #F2909C, #C82840)",
                  boxShadow: "0 2px 8px rgba(200, 40, 64, 0.15)"
                }}
              >
                <FaGraduationCap size={18} />
              </div>
              <span className="topbar-name fw-bold text-dark" style={{ fontSize: "16px" }}>Portal Afiliator</span>
            </div>
            
            <div className="topbar-right d-flex align-items-center gap-3">
              <div 
                className="topbar-user d-flex align-items-center gap-2 px-3 py-1 bg-white border border-secondary border-opacity-10" 
                style={{ borderRadius: "99px", boxShadow: "0 1px 3px rgba(140,20,40,0.05)" }}
              >
                <div 
                  className="topbar-avatar d-flex align-items-center justify-content-center text-white fw-bold small" 
                  style={{
                    width: "26px",
                    height: "26px",
                    borderRadius: "50%",
                    background: "linear-gradient(135deg, #F2909C, #C82840)",
                    fontSize: "12px"
                  }}
                >
                  {String(currentUser?.nama || "A").charAt(0).toUpperCase()}
                </div>
                <span className="topbar-uname text-secondary fw-semibold" style={{ fontSize: "13px" }}>{currentUser?.nama || "Afiliator"}</span>
              </div>
              <button 
                onClick={handleLogout} 
                className="btn btn-outline-danger btn-sm px-3 py-1 d-flex align-items-center gap-1"
                style={{ borderRadius: "99px" }}
              >
                <FaSignOutAlt size={12} /> Keluar
              </button>
            </div>
          </div>

          <div className="dash-wrap py-4 px-3 mx-auto" style={{ maxWidth: "1200px" }}>
            {/* Header */}
            <div className="dash-header mb-4">
              <h1 className="fw-extrabold text-dark" style={{ fontSize: "28px", fontWeight: "800" }}>Dashboard</h1>
              <p className="text-secondary small mt-1">Pantau perkembangan sosialisasi dan apresiasi Anda secara real-time.</p>
            </div>

            {/* Grid Layout */}
            <div className="row g-3">
              {/* Left Column Stack */}
              <div className="col-lg-7">
                <div className="row g-3 mb-3">
                  {/* Total Students Card */}
                  <div className="col-md-6">
                    <div className="card border-0 shadow-sm rounded-4 bg-white h-100">
                      <div className="card-body p-4">
                        <div className="text-uppercase text-secondary fw-bold small mb-2" style={{ letterSpacing: "0.06em", color: "#B08898" }}>
                          <FaUsers className="me-2 text-danger" /> Total Mahasiswa
                        </div>
                        <div className="fw-extrabold text-danger" style={{ fontSize: "36px", fontWeight: "850" }}>{students.length}</div>
                        <div className="text-muted small mt-2">calon mahasiswa terdaftar</div>
                      </div>
                    </div>
                  </div>

                  {/* Saldo Apresiasi Card */}
                  <div className="col-md-6">
                    <div className="card border-0 shadow-sm rounded-4 bg-white h-100 position-relative overflow-hidden">
                      <div className="card-body p-4">
                        <div className="d-flex align-items-center justify-content-between mb-2">
                          <div className="text-uppercase text-secondary fw-bold small" style={{ letterSpacing: "0.06em", color: "#B08898" }}>
                            <FaWallet className="me-2 text-danger" /> Saldo Apresiasi
                          </div>
                          <button 
                            className="btn btn-link text-danger text-decoration-none fw-bold p-0 d-flex align-items-center gap-1 small" 
                            onClick={() => setShowModal(true)}
                          >
                            <FaInfoCircle /> S&K
                          </button>
                        </div>
                        
                        <div className="fw-extrabold text-danger" style={{ fontSize: "26px", fontWeight: "850", lineHeight: "1.2" }}>
                          {formatRupiah(sisaSaldo)}
                        </div>

                        {sisaSaldo < 100000 ? (
                          <div 
                            className="badge py-2 px-3 mt-3 text-danger fw-semibold d-inline-flex align-items-center gap-1"
                            style={{ backgroundColor: "rgba(200, 40, 64, 0.08)", border: "1px solid rgba(200, 40, 64, 0.20)", borderRadius: "99px", fontSize: "11px" }}
                          >
                            <FaClock size={10} />
                            Belum mencapai minimum Rp100.000
                          </div>
                        ) : (
                          <div 
                            className="badge py-2 px-3 mt-3 text-success fw-semibold d-inline-flex align-items-center gap-1"
                            style={{ backgroundColor: "rgba(22, 163, 74, 0.08)", border: "1px solid rgba(22, 163, 74, 0.20)", borderRadius: "99px", fontSize: "11px" }}
                          >
                            <FaCheck size={10} />
                            Siap dicairkan!
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Referral Details Card */}
                <div className="card border-0 shadow-sm rounded-4 bg-white mb-3">
                  <div className="card-body p-4">
                    <div className="text-uppercase text-secondary fw-bold small mb-3" style={{ letterSpacing: "0.06em", color: "#B08898" }}>
                      <FaClipboard className="me-2 text-danger" /> Kode & Link Afiliasi
                    </div>
                    
                    <div>
                      <div className="text-muted fw-semibold small mb-1" style={{ fontSize: "11px", letterSpacing: "0.03em" }}>KODE PENDAFTARAN</div>
                      <div className="d-flex align-items-center justify-content-between p-3 mb-3 border border-secondary border-opacity-10" style={{ backgroundColor: "#FEF1F3", borderRadius: "10px" }}>
                        <span className="fw-bold text-dark font-monospace" style={{ fontSize: "14px" }}>{currentUser?.tokenid}</span>
                        <button 
                          className="btn btn-link text-secondary p-0" 
                          onClick={() => handleCopy(currentUser?.tokenid, "code")} 
                          title="Salin kode"
                        >
                          {copiedStates.code ? <FaCheck className="text-success" /> : <FaCopy />}
                        </button>
                      </div>

                      <div className="text-muted fw-semibold small mb-1" style={{ fontSize: "11px", letterSpacing: "0.03em" }}>LINK AFILIASI</div>
                      <div className="d-flex align-items-center justify-content-between p-3 border border-secondary border-opacity-10" style={{ backgroundColor: "#FEF1F3", borderRadius: "10px" }}>
                        <a 
                          href={`${window.location.origin}/register?refid=${currentUser?.tokenid}`} 
                          target="_blank" 
                          rel="noreferrer"
                          className="text-danger fw-semibold text-truncate me-2 small text-decoration-none"
                        >
                          {window.location.host}/register?refid={currentUser?.tokenid}
                        </a>
                        <button 
                          className="btn btn-link text-secondary p-0" 
                          onClick={() => handleCopy(`${window.location.origin}/register?refid=${currentUser?.tokenid}`, "link")} 
                          title="Salin link"
                        >
                          {copiedStates.link ? <FaCheck className="text-success" /> : <FaCopy />}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column Stack: Banner Media */}
              <div className="col-lg-5">
                <div className="card border-0 shadow-sm rounded-4 bg-white h-100">
                  <div className="card-body p-4 d-flex flex-column h-100">
                    <div className="text-uppercase text-secondary fw-bold small mb-3" style={{ letterSpacing: "0.06em", color: "#B08898" }}>
                      <FaImage className="me-2 text-danger" /> Banner Sosialisasi
                    </div>

                    {bannerPreview ? (
                      <div className="d-flex flex-column flex-grow-1">
                        {/* Banner Preview Frame */}
                        <div 
                          className="d-flex align-items-center justify-content-center p-3 mb-3 border border-secondary border-opacity-10" 
                          style={{ backgroundColor: "#FEF1F3", borderRadius: "12px", height: "240px", overflow: "hidden" }}
                        >
                          <img src={bannerPreview} className="img-fluid" style={{ maxHeight: "100%", objectFit: "contain", borderRadius: "8px" }} alt="Banner Afiliator" />
                        </div>

                        {/* Download & Share Actions */}
                        <div className="row g-2 mb-3">
                          <div className="col-4">
                            <a href={bannerPreview} download="banner-afiliator.jpg" className="btn btn-outline-danger btn-sm w-100 py-2 fw-semibold d-flex align-items-center justify-content-center gap-1" style={{ borderRadius: "8px", fontSize: "12px" }}>
                              <FaDownload /> Unduh
                            </a>
                          </div>
                          <div className="col-4">
                            <button className="btn btn-success btn-sm w-100 py-2 fw-semibold text-white d-flex align-items-center justify-content-center gap-1" style={{ borderRadius: "8px", fontSize: "12px", backgroundColor: "#16a34a", borderColor: "#16a34a" }} onClick={handleShareWA}>
                              <FaWhatsapp /> WhatsApp
                            </button>
                          </div>
                          <div className="col-4">
                            <button className="btn btn-primary btn-sm w-100 py-2 fw-semibold text-white d-flex align-items-center justify-content-center gap-1" style={{ borderRadius: "8px", fontSize: "12px", backgroundColor: "#1877f2", borderColor: "#1877f2" }} onClick={handleShareFB}>
                              <FaFacebook /> Facebook
                            </button>
                          </div>
                        </div>

                        {/* Caption Copy Box */}
                        <div className="border-top border-dashed border-secondary border-opacity-25 pt-3 flex-grow-1">
                          <div className="d-flex align-items-center justify-content-between mb-2">
                            <span className="fw-bold text-secondary small text-uppercase" style={{ letterSpacing: "0.04em", fontSize: "11px" }}>CAPTION MEDIA SOSIAL</span>
                            <button 
                              className="btn btn-light btn-sm px-3 d-flex align-items-center gap-1" 
                              style={{ borderRadius: "6px", fontSize: "11px" }}
                              onClick={() => handleCopy(banner?.deskripsi || "", "caption")}
                            >
                              {copiedStates.caption ? <FaCheck className="text-success" /> : <FaCopy />}
                              <span>{copiedStates.caption ? "Tersalin!" : "Salin"}</span>
                            </button>
                          </div>
                          <div 
                            className="p-3 text-secondary border border-secondary border-opacity-10 overflow-auto small text-justify" 
                            style={{ backgroundColor: "#FEF1F3", borderRadius: "8px", height: "110px", whiteSpace: "pre-wrap", lineHeight: "1.6" }}
                          >
                            {banner?.deskripsi || "Belum ada deskripsi."}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="text-center py-5 text-muted flex-grow-1 d-flex flex-column align-items-center justify-content-center">
                        <FaImage className="mb-2 opacity-25" size={36} />
                        <span>Gambar tidak tersedia</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Candidate Log Table */}
            <div className="card border-0 shadow-sm rounded-4 bg-white mt-4">
              <div className="table-header d-flex align-items-center justify-content-between p-4 border-bottom">
                <div className="table-title fw-bold text-dark mb-0" style={{ fontSize: "16px" }}>Data Calon Mahasiswa</div>
                <div 
                  className="badge py-2 px-3 fw-bold text-danger"
                  style={{ backgroundColor: "rgba(200, 40, 64, 0.08)", border: "1px solid rgba(200, 40, 64, 0.20)", borderRadius: "99px", fontSize: "11.5px" }}
                >
                  {students.length} Terdaftar
                </div>
              </div>
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0" style={{ fontSize: "13.5px" }}>
                  <thead className="table-light text-uppercase text-secondary" style={{ fontSize: "11px", letterSpacing: "0.07em" }}>
                    <tr>
                      <th className="ps-4 py-3">No</th>
                      <th className="py-3">Periode</th>
                      <th className="py-3">Nama</th>
                      <th className="py-3">Program Studi</th>
                      <th className="py-3 pe-4">Tanggal Daftar</th>
                    </tr>
                  </thead>
                  <tbody>
                    {students.length === 0 ? (
                      <tr>
                        <td colSpan="5" className="text-center py-5 text-muted">
                          <FaUsers className="d-block mx-auto mb-2 opacity-25" size={32} />
                          Belum ada calon mahasiswa terdaftar
                        </td>
                      </tr>
                    ) : (
                      students.map((m, index) => {
                        const periodInfo = periodMap[m.pmbperiodid] || { nama: m.pmbperiodid || "N/A", tahun: "" };
                        const prodiName = prodiMap[m.pilihan1] || "Belum Memilih";
                        return (
                          <tr key={m.id}>
                            <td className="ps-4 text-muted fw-bold">{index + 1}</td>
                            <td>
                              <span className="fw-semibold text-dark d-block">{periodInfo.nama}</span>
                              {periodInfo.tahun && <span className="text-muted small" style={{ fontSize: "11px" }}>Tahun {periodInfo.tahun}</span>}
                            </td>
                            <td>
                              <strong className="text-dark">{m.Nama || m.nama || "Pendaftar"}</strong>
                            </td>
                            <td>
                              <span 
                                className="badge py-1 px-3 border border-secondary border-opacity-10 text-secondary fw-semibold"
                                style={{ backgroundColor: "#FEF1F3", borderRadius: "6px", fontSize: "11.5px" }}
                              >
                                {prodiName}
                              </span>
                            </td>
                            <td className="text-muted pe-4">
                              {formatDate(m.TanggalBuat || m.tanggalbuat)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* S&K Modal (Fully utilizing existing Bootstrap modal classes) */}
          {showModal && (
            <div 
              className="modal show d-block" 
              tabIndex="-1" 
              style={{ backgroundColor: "rgba(26, 7, 11, 0.50)", backdropFilter: "blur(6px)", zIndex: 1050 }}
              onClick={(e) => e.target === e.currentTarget && setShowModal(false)}
            >
              <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable" style={{ maxWidth: "520px" }}>
                <div className="modal-content border-0 shadow-lg" style={{ borderRadius: "18px" }}>
                  <div className="modal-header border-bottom-0 d-block position-relative p-4" style={{ background: "linear-gradient(135deg, #fdf0f3 0%, #fce4e9 100%)", borderRadius: "18px 18px 0 0" }}>
                    <button 
                      type="button" 
                      className="btn-close position-absolute top-0 end-0 mt-3 me-3 border p-2 bg-white rounded-circle" 
                      style={{ fontSize: "12px" }}
                      onClick={() => setShowModal(false)}
                      aria-label="Close"
                    />
                    
                    <div 
                      className="badge px-3 py-1 fw-bold text-danger text-uppercase mb-2"
                      style={{ backgroundColor: "rgba(200, 40, 64, 0.10)", border: "1px solid rgba(200, 40, 64, 0.22)", borderRadius: "99px", fontSize: "10px", letterSpacing: "0.08em" }}
                    >
                      Program Afiliasi
                    </div>
                    <h2 className="modal-title fw-bold text-dark fs-4 mb-1">Syarat &amp; Ketentuan</h2>
                    <p className="text-secondary small mb-0 mt-1" style={{ lineHeight: "1.5" }}>Terima kasih telah membantu kami mensosialisasikan program studi di Unipdu.</p>
                  </div>

                  <div className="modal-body p-4" style={{ backgroundColor: "#ffffff" }}>
                    {/* SK Saldo Info */}
                    <div className="p-3 mb-3" style={{ backgroundColor: "#FEF1F3", border: "1px solid rgba(200, 40, 64, 0.18)", borderRadius: "14px" }}>
                      <div className="text-danger fw-bold small text-uppercase mb-1" style={{ fontSize: "11px", letterSpacing: "0.08em" }}>Apa itu Saldo Apresiasi?</div>
                      <p className="text-secondary small mb-0" style={{ lineHeight: "1.6" }}>
                        Saldo apresiasi adalah bentuk <strong>ucapan terima kasih</strong> dari kami atas kontribusi Anda dalam mensosialisasikan Unipdu Jombang. Saldo dikreditkan otomatis setiap kali mahasiswa yang Anda referensikan menyelesaikan pembayaran pendaftaran dan juga heregistrasi.
                      </p>
                    </div>

                    {/* SK Percent Pill */}
                    <div className="d-flex align-items-center gap-3 p-3 mb-3 border border-secondary border-opacity-10" style={{ background: "linear-gradient(135deg, rgba(242,144,156,0.14), rgba(200,40,64,0.06))", borderRadius: "10px" }}>
                      <div className="fw-extrabold text-danger" style={{ fontSize: "30px", fontWeight: "900", lineHeight: "1" }}>10%</div>
                      <div className="text-secondary small" style={{ lineHeight: "1.4" }}>
                        apresiasi dari setiap nominal pembayaran (pendaftaran dan heregistrasi) yang dilakukan oleh mahasiswa referensi Anda
                      </div>
                    </div>

                    <div className="d-flex align-items-center gap-2 mb-3">
                      <div className="flex-grow-1" style={{ height: "1px", backgroundColor: "rgba(190, 36, 60, 0.15)" }}></div>
                      <span className="text-secondary fw-bold text-uppercase" style={{ fontSize: "11px", letterSpacing: "0.08em" }}>Ketentuan</span>
                      <div className="flex-grow-1" style={{ height: "1px", backgroundColor: "rgba(190, 36, 60, 0.15)" }}></div>
                    </div>

                    {/* SK Items */}
                    <div className="d-flex flex-column gap-3">
                      <div className="d-flex gap-3 align-items-start">
                        <div 
                          className="d-flex align-items-center justify-content-center text-danger fw-bold flex-shrink-0" 
                          style={{ width: "26px", height: "26px", borderRadius: "50%", backgroundColor: "rgba(200, 40, 64, 0.10)", border: "1px solid rgba(200, 40, 64, 0.22)", fontSize: "12px" }}
                        >
                          1
                        </div>
                        <div>
                          <h5 className="fw-bold text-dark mb-1" style={{ fontSize: "13.5px" }}>Perolehan saldo</h5>
                          <p className="text-secondary small mb-1" style={{ lineHeight: "1.6" }}>Saldo akan dikreditkan ke akun Anda secara otomatis setelah calon mahasiswa yang Anda referensikan melakukan pembayaran.</p>
                          <p className="text-secondary small mb-0" style={{ lineHeight: "1.6" }}>Besaran yang diterima adalah <strong>10% dari biaya pendaftaran dan 10% (maksimal Rp. 200.000)</strong> dari biaya heregistrasi yang dibayarkan oleh mahasiswa.</p>
                        </div>
                      </div>

                      <div className="d-flex gap-3 align-items-start">
                        <div 
                          className="d-flex align-items-center justify-content-center text-danger fw-bold flex-shrink-0" 
                          style={{ width: "26px", height: "26px", borderRadius: "50%", backgroundColor: "rgba(200, 40, 64, 0.10)", border: "1px solid rgba(200, 40, 64, 0.22)", fontSize: "12px" }}
                        >
                          2
                        </div>
                        <div>
                          <h5 className="fw-bold text-dark mb-1" style={{ fontSize: "13.5px" }}>Batas minimum pencairan</h5>
                          <p className="text-secondary small mb-0" style={{ lineHeight: "1.6" }}>
                            Saldo dapat dicairkan apabila akumulasi total telah <strong>melebihi Rp100.000,-</strong>. Saldo yang belum mencapai batas minimum akan terus terakumulasi hingga memenuhi syarat.
                          </p>
                        </div>
                      </div>

                      <div className="d-flex gap-3 align-items-start">
                        <div 
                          className="d-flex align-items-center justify-content-center text-danger fw-bold flex-shrink-0" 
                          style={{ width: "26px", height: "26px", borderRadius: "50%", backgroundColor: "rgba(200, 40, 64, 0.10)", border: "1px solid rgba(200, 40, 64, 0.22)", fontSize: "12px" }}
                        >
                          3
                        </div>
                        <div>
                          <h5 className="fw-bold text-dark mb-1" style={{ fontSize: "13.5px" }}>Transfer ke rekening terdaftar</h5>
                          <p className="text-secondary small mb-1" style={{ lineHeight: "1.6" }}>
                            Pencairan dilakukan ke nomor rekening yang telah Anda daftarkan. Pastikan data rekening <strong>sudah benar dan aktif</strong> sebelum proses pencairan dijalankan.
                          </p>
                          <div 
                            className="badge py-2 px-3 mt-1 text-warning fw-semibold d-inline-flex align-items-center gap-1"
                            style={{ backgroundColor: "rgba(217, 119, 6, 0.10)", border: "1px solid rgba(217, 119, 6, 0.22)", borderRadius: "8px", fontSize: "12px", color: "#D97706" }}
                          >
                            <FaExclamationCircle />
                            Kesalahan data rekening bukan tanggung jawab sistem
                          </div>
                        </div>
                      </div>

                      <div className="d-flex gap-3 align-items-start">
                        <div 
                          className="d-flex align-items-center justify-content-center text-danger fw-bold flex-shrink-0" 
                          style={{ width: "26px", height: "26px", borderRadius: "50%", backgroundColor: "rgba(200, 40, 64, 0.10)", border: "1px solid rgba(200, 40, 64, 0.22)", fontSize: "12px" }}
                        >
                          4
                        </div>
                        <div>
                          <h5 className="fw-bold text-dark mb-1" style={{ fontSize: "13.5px" }}>Persetujuan ketentuan</h5>
                          <p className="text-secondary small mb-0" style={{ lineHeight: "1.6" }}>
                            Dengan menerima saldo apresiasi, Anda dianggap telah <strong>membaca, memahami, dan menyetujui</strong> seluruh syarat dan ketentuan program afiliasi ini.
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Agree box */}
                    <div className="d-flex gap-2 p-3 mt-3 border border-secondary border-opacity-10" style={{ backgroundColor: "#FEF1F3", borderRadius: "14px" }}>
                      <FaShieldAlt className="text-danger mt-1 flex-shrink-0" size={14} />
                      <span className="text-secondary small" style={{ lineHeight: "1.6" }}>
                        Kami berkomitmen memproses setiap pencairan yang memenuhi syarat secara <strong>tepat waktu dan transparan</strong> sebagai bentuk apresiasi nyata kami.
                      </span>
                    </div>
                  </div>

                  <div className="modal-footer border-top-0 p-3">
                    <button 
                      type="button" 
                      className="btn text-white fw-bold d-flex align-items-center gap-1 px-4 py-2" 
                      style={{ background: "linear-gradient(135deg, #C82840, #8B1A2C)", borderRadius: "10px", boxShadow: "0 4px 14px rgba(200, 40, 64, 0.15)", border: "none" }}
                      onClick={() => setShowModal(false)}
                    >
                      <FaCheck /> Mengerti
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
