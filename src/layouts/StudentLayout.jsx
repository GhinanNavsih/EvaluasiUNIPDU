import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { doc, onSnapshot, collection, getDocs, getDoc, updateDoc } from "firebase/firestore";
import { db } from "../firebase/config";
import Swal from "sweetalert2";
import { 
  FaUser, FaClock, FaCheckCircle, FaTimesCircle, FaBook, FaSearch, FaBan, FaCalendarAlt,
  FaMoneyBillWave, FaCopy, FaInfoCircle, FaFileAlt, FaCheck, FaExclamationTriangle, FaGraduationCap,
  FaArrowRight, FaCreditCard, FaLock, FaUserGraduate
} from "react-icons/fa";

export default function StudentLayout() {
  const navigate = useNavigate();
  const user = JSON.parse(localStorage.getItem("studentUser"));

  // State mimicking PHP's ?gos= parameter
  const [gos, setGOS] = useState("home");
  
  // Real-time student details sync
  const [studentData, setStudentData] = useState(null);
  const [prodis, setProdis] = useState([]);
  const [periods, setPeriods] = useState([]);
  const [sources, setSources] = useState([]);
  
  // Quiz state
  const [soalList, setSoalList] = useState([]);
  const [userAnswers, setUserAnswers] = useState({});

  // Loading states
  const [loading, setLoading] = useState(true);
  const [loadingPayment, setLoadingPayment] = useState(false);
  const [submittingQuiz, setSubmittingQuiz] = useState(false);

  // Modal active state: 'pribadi' | 'biaya-belum' | 'biaya-sudah' | 'ijazah-belum' | 'ijazah-sudah' | 'foto-belum' | 'foto-sudah' | null
  const [activeModal, setActiveModal] = useState(null);

  // Load Midtrans Client SDK dynamically
  useEffect(() => {
    const script = document.createElement("script");
    script.src = "https://app.midtrans.com/snap/snap.js";
    script.setAttribute("data-client-key", "Mid-client-eh9DAanUxQsLYuy4");
    document.body.appendChild(script);

    return () => {
      document.body.removeChild(script);
    };
  }, []);

  const pmbid = user?.pmbid;

  // Sync student data in real-time
  useEffect(() => {
    if (!pmbid) {
      navigate("/login");
      return;
    }

    const unsubscribe = onSnapshot(doc(db, "pmb", pmbid), (docSnap) => {
      if (docSnap.exists()) {
        const rawData = docSnap.data();
        const normalizedData = {
          ...rawData,
          SudahBayar: rawData.sudahbayar || rawData.SudahBayar || "N",
          sudahbayar: rawData.sudahbayar || rawData.SudahBayar || "N",
          SudahUjian: rawData.sudahujian || rawData.SudahUjian || "N",
          sudahujian: rawData.sudahujian || rawData.SudahUjian || "N",
          LulusUjian: rawData.lulusujian || rawData.LulusUjian || "P",
          lulusujian: rawData.lulusujian || rawData.LulusUjian || "P",
          Syarat: rawData.syarat || rawData.Syarat || "N",
          syarat: rawData.syarat || rawData.Syarat || "N",
          SyaratLengkap: rawData.syaratlengkap || rawData.SyaratLengkap || "N",
          syaratlengkap: rawData.syaratlengkap || rawData.SyaratLengkap || "N",
          Nama: rawData.nama || rawData.Nama || "",
          nama: rawData.nama || rawData.Nama || "",
          Telepon: rawData.telepon || rawData.Telepon || "",
          telepon: rawData.telepon || rawData.Telepon || "",
          Email: rawData.email || rawData.Email || "",
          email: rawData.email || rawData.Email || "",
          Alamat: rawData.alamat || rawData.Alamat || "",
          alamat: rawData.alamat || rawData.Alamat || "",
          AsalSekolah: rawData.asalsekolah || rawData.AsalSekolah || "",
          asalsekolah: rawData.asalsekolah || rawData.AsalSekolah || "",
          ReferenceID: rawData.referenceid || rawData.ReferenceID || "NULL",
          referenceid: rawData.referenceid || rawData.ReferenceID || "NULL",
          SnapToken: rawData.snaptoken || rawData.SnapToken || "NULL",
          snaptoken: rawData.snaptoken || rawData.SnapToken || "NULL",
          WaktuSnapToken: rawData.waktusnaptoken || rawData.WaktuSnapToken || "NULL",
          waktusnaptoken: rawData.waktusnaptoken || rawData.WaktuSnapToken || "NULL"
        };
        setStudentData(normalizedData);
      } else {
        console.error("Data PMB tidak ditemukan");
      }
      setLoading(false);
    }, (error) => {
      console.error(error);
      setLoading(false);
    });

    // Fetch lists
    getDocs(collection(db, "prodi")).then((snap) => {
      setProdis(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    });
    getDocs(collection(db, "pmbperiod")).then((snap) => {
      setPeriods(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    });

    // Sources list mapping
    setSources([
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
    ]);

    return () => unsubscribe();
  }, [pmbid, navigate]);

  // Load questions when user enters exam screen
  useEffect(() => {
    if (gos === "ujian") {
      getDocs(collection(db, "soal")).then((snap) => {
        setSoalList(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      });
    }
  }, [gos]);

  if (!user) return null;

  if (loading) {
    return (
      <div className="d-flex flex-column justify-content-center align-items-center bg-light" style={{ minHeight: "100vh", width: "100vw" }}>
        <div className="spinner-border text-danger" role="status" style={{ width: "3.5rem", height: "3.5rem" }}>
          <span className="visually-hidden">Loading...</span>
        </div>
        <p className="mt-3 text-muted fw-bold">Memuat portal mahasiswa baru...</p>
      </div>
    );
  }

  // Helper formats
  const formatIndoDate = (dateVal) => {
    if (!dateVal) return "-";
    let d = dateVal;
    if (dateVal.seconds) {
      d = new Date(dateVal.seconds * 1000);
    } else {
      d = new Date(dateVal);
    }
    if (isNaN(d.getTime())) return String(dateVal);
    const months = [
      "Januari", "Februari", "Maret", "April", "Mei", "Juni",
      "Juli", "Agustus", "September", "Oktober", "November", "Desember"
    ];
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
  };

  const formatRupiah = (number) => {
    if (number === undefined || number === null) return "Rp 0";
    return "Rp " + Number(number).toLocaleString("id-ID");
  };

  const getProdiName = (id) => {
    if (!id || id === "NULL") return "-";
    const found = prodis.find(p => p.prodiid === id || p.id === id);
    return found ? found.nama : id;
  };

  const getPeriodName = (id) => {
    if (!id) return "-";
    const found = periods.find(p => p.pmbperiodid === id || p.id === id);
    return found ? found.nama : id;
  };

  const isSumberChecked = (id) => {
    if (!studentData?.sumberid) return false;
    const clean = studentData.sumberid.split(".").filter(Boolean);
    return clean.includes(String(id));
  };

  const getBirthDayParts = () => {
    const dob = studentData?.tanggallahir;
    if (!dob) return { day: "", month: "", year: "" };
    let dateObj;
    if (dob.seconds) {
      dateObj = new Date(dob.seconds * 1000);
    } else {
      dateObj = new Date(dob);
    }
    if (isNaN(dateObj.getTime())) return { day: "", month: "", year: "" };
    return {
      day: String(dateObj.getDate()),
      month: String(dateObj.getMonth() + 1),
      year: String(dateObj.getFullYear())
    };
  };

  const monthNames = {
    "1": "Januari", "2": "Februari", "3": "Maret", "4": "April", "5": "Mei", "6": "Juni",
    "7": "Juli", "8": "Agustus", "9": "September", "10": "Oktober", "11": "November", "12": "Desember"
  };

  const handleLogout = () => {
    localStorage.removeItem("studentUser");
    Swal.fire({
      icon: "success",
      title: "Logout Berhasil",
      text: "Sampai jumpa kembali!",
      timer: 1500,
      showConfirmButton: false
    });
    navigate("/login");
  };

  const handleCopyText = (text) => {
    navigator.clipboard.writeText(text);
    Swal.fire({
      icon: "success",
      title: "Disalin!",
      text: "PMBID berhasil disalin.",
      timer: 1000,
      showConfirmButton: false
    });
  };

  // Midtrans payment trigger flow
  const handlePaymentInit = async () => {
    setGOS("bayar");
    await generateOrRetrieveSnapToken();
  };

  const generateOrRetrieveSnapToken = async () => {
    const waktuSnapToken = studentData?.WaktuSnapToken;
    const snapToken = studentData?.SnapToken;
    
    let isExpired = true;
    if (waktuSnapToken && snapToken && snapToken !== "NULL") {
      const snapTime = new Date(waktuSnapToken).getTime();
      const now = Date.now();
      const hoursPassed = (now - snapTime) / (1000 * 60 * 60);
      if (hoursPassed < 23) {
        isExpired = false;
      }
    }

    if (!isExpired && snapToken && snapToken !== "NULL") {
      return;
    }

    // Generate new token via CORS proxy
    setLoadingPayment(true);
    try {
      let potongan = 0;
      if (studentData?.tokenid) {
        const tokDoc = await getDoc(doc(db, "token", studentData.tokenid.toUpperCase()));
        if (tokDoc.exists()) {
          potongan = Number(tokDoc.data().potongan || 0);
        }
      }
      
      const finalAmount = Math.max(0, Number(studentData?.biayadaftar || 0) - potongan);
      const randNum = Math.floor(10 + Math.random() * 90);
      const referenceId = `REG${studentData?.pmbid}${randNum}`;
      
      const transactionData = {
        transaction_details: {
          order_id: referenceId,
          gross_amount: finalAmount
        },
        item_details: [
          {
            id: referenceId,
            price: finalAmount,
            quantity: 1,
            name: "BIAYA PENDAFTARAN"
          }
        ],
        customer_details: {
          first_name: studentData?.Nama,
          email: studentData?.Email || "pendaftar@unipdu.ac.id",
          phone: studentData?.Telepon
        }
      };

      const serverKey = import.meta.env.VITE_MIDTRANS_SERVER_KEY;
      const authHeader = "Basic " + btoa(serverKey + ":");
      const url = "https://app.midtrans.com/snap/v1/transactions";
      const proxyUrl = `https://corsproxy.io/?${encodeURIComponent(url)}`;
      
      const res = await fetch(proxyUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json",
          "Authorization": authHeader
        },
        body: JSON.stringify(transactionData)
      });

      if (!res.ok) {
        throw new Error("Failed to contact Midtrans Snap server");
      }

      const resultJson = await res.json();
      const newToken = resultJson.token;
      
       // Update Firestore record
      await updateDoc(doc(db, "pmb", studentData.pmbid), {
        referenceid: referenceId,
        ReferenceID: referenceId,
        snaptoken: newToken,
        SnapToken: newToken,
        waktusnaptoken: new Date().toISOString(),
        WaktuSnapToken: new Date().toISOString()
      });
    } catch (err) {
      console.error(err);
      Swal.fire("Error", "Gagal memulai transaksi Midtrans: " + err.message, "error");
    } finally {
      setLoadingPayment(false);
    }
  };

  const openSnapWidget = (token) => {
    if (!window.snap) {
      Swal.fire("Error", "Midtrans SDK gagal dimuat. Muat ulang halaman.", "error");
      return;
    }
    
    window.snap.pay(token, {
      onSuccess: async (result) => {
        await updateDoc(doc(db, "pmb", studentData.pmbid), {
          sudahbayar: "Y",
          SudahBayar: "Y",
          payment_type: result.payment_type || "qris",
          trxid: result.transaction_id || "NULL"
        });
        Swal.fire("Sukses", "Pembayaran biaya pendaftaran berhasil diverifikasi!", "success");
        setGOS("home");
      },
      onPending: async (result) => {
        await updateDoc(doc(db, "pmb", studentData.pmbid), {
          sudahbayar: "P",
          SudahBayar: "P",
          payment_type: result.payment_type || "qris",
          trxid: result.transaction_id || "NULL"
        });
        Swal.fire("Info", "Transaksi tertunda (Pending). Selesaikan pembayaran sesuai petunjuk Midtrans.", "info");
        setGOS("home");
      },
      onError: (result) => {
        Swal.fire("Error", "Transaksi gagal dilakukan atau dibatalkan.", "error");
      },
      onClose: () => {
        console.log("Snap widget closed");
      }
    });
  };

  // Submit online quiz answers
  const handleSubmitQuiz = async (e) => {
    e.preventDefault();
    if (soalList.length === 0) return;

    setSubmittingQuiz(true);
    let score = 0;
    let correctCount = 0;
    const details = {};

    soalList.forEach((q, idx) => {
      const ansKey = `jawaban${idx}`;
      const selected = userAnswers[ansKey] || "";
      details[q.id] = selected;
      if (selected === q.jawaban) {
        correctCount++;
      }
    });

    score = (correctCount / soalList.length) * 100;

    try {
      await updateDoc(doc(db, "pmb", studentData.pmbid), {
        nilaiujian: score,
        NilaiUjian: score,
        hasilujian: JSON.stringify(details),
        HasilUjian: JSON.stringify(details),
        sudahujian: "Y",
        SudahUjian: "Y",
        lulusujian: "P",
        LulusUjian: "P",
        loginedit: studentData.pmbid,
        LoginEdit: studentData.pmbid,
        tanggaledit: new Date().toISOString(),
        TanggalEdit: new Date().toISOString()
      });

      Swal.fire({
        icon: "success",
        title: "Ujian Selesai",
        text: "Jawaban ujian Anda berhasil dikirim!",
        confirmButtonColor: "#C82840"
      });

      setGOS("home");
    } catch (err) {
      console.error(err);
      Swal.fire("Error", "Gagal menyimpan jawaban: " + err.message, "error");
    } finally {
      setSubmittingQuiz(false);
    }
  };

  const handleAnswerSelect = (ansKey, val) => {
    setUserAnswers(prev => ({
      ...prev,
      [ansKey]: val
    }));
  };

  // Render modal content overlay
  const renderActiveModal = () => {
    if (!activeModal) return null;

    let modalTitle = "";
    let modalBody = null;

    switch (activeModal) {
      case "pribadi":
        const birthParts = getBirthDayParts();
        const genderLabel = studentData?.kelamin === "P" ? "Laki-Laki" : studentData?.kelamin === "W" ? "Wanita" : studentData?.kelamin || "-";

        modalTitle = "Pendaftaran | PMB Unipdu Jombang";
        modalBody = (
          <div className="card border-0 shadow-xs mb-0 bg-white">
            <div className="card-header bg-dark text-white py-3 px-4 border-0 d-flex align-items-center" style={{ borderRadius: "8px 8px 0 0" }}>
              <h6 className="mb-0 fw-bold d-flex align-items-center text-white" style={{ fontSize: "14.5px" }}>
                <FaLock className="text-warning me-2" /> Pilihan Jalur, Program Studi, & Data Pribadi
              </h6>
            </div>
            <div className="card-body text-dark p-4 border" style={{ borderRadius: "0 0 8px 8px" }}>
              <form onSubmit={(e) => e.preventDefault()}>
                <div className="row g-4">
                  
                  {/* LEFT COLUMN: Jalur, Prodi & Sumber Info */}
                  <div className="col-12 col-lg-6 pr-lg-4" style={{ borderRight: "1px solid #f1f3f5" }}>
                    <h6 className="fw-bold text-dark mb-3.5 pb-2 border-bottom d-flex align-items-center" style={{ fontSize: "13.5px" }}>
                      <span className="bg-danger text-white rounded-circle d-inline-flex justify-content-center align-items-center me-2" style={{ width: "18px", height: "18px", fontSize: "10px" }}>1</span>
                      Pilihan Pendaftaran
                    </h6>

                    {/* Pilihan Jalur */}
                    <div className="mb-3">
                      <label className="form-label fw-bold text-muted small mb-1">JALUR PENDAFTARAN</label>
                      <input type="text" className="form-control py-2 form-control-sm fw-semibold" value={getPeriodName(studentData?.pmbperiodid)} readOnly />
                    </div>

                    {/* Prodi Pilihan 1 */}
                    <div className="mb-3">
                      <label className="form-label fw-bold text-muted small mb-1">PROGRAM STUDI PILIHAN PERTAMA</label>
                      <input type="text" className="form-control py-2 form-control-sm fw-semibold" value={getProdiName(studentData?.pilihan1)} readOnly />
                    </div>

                    {/* Prodi Pilihan 2 */}
                    <div className="mb-3">
                      <label className="form-label fw-bold text-muted small mb-1">PROGRAM STUDI PILIHAN KEDUA</label>
                      <input type="text" className="form-control py-2 form-control-sm fw-semibold" value={getProdiName(studentData?.pilihan2)} readOnly />
                    </div>

                    {/* Sumber Informasi */}
                    <div className="mb-3">
                      <label className="form-label fw-bold text-muted small mb-1.5">
                        DARI MANAKAH ANDA MENGETAHUI UNIPDU JOMBANG?
                      </label>
                      <div className="p-2.5 bg-light rounded" style={{ maxHeight: "150px", overflowY: "auto" }}>
                        <div className="row g-2">
                          {sources.map((src) => {
                            const isChecked = isSumberChecked(src.sumberid || src.id);
                            return (
                              <div key={src.id} className="col-6">
                                <div className="form-check">
                                  <input className="form-check-input" type="checkbox" checked={isChecked} disabled />
                                  <label className="form-check-label text-dark small" style={{ fontSize: "11px", userSelect: "none" }}>
                                    {src.nama}
                                  </label>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                  </div>

                  {/* RIGHT COLUMN: Data Pribadi */}
                  <div className="col-12 col-lg-6 pl-lg-4">
                    <h6 className="fw-bold text-dark mb-3.5 pb-2 border-bottom d-flex align-items-center" style={{ fontSize: "13.5px" }}>
                      <span className="bg-danger text-white rounded-circle d-inline-flex justify-content-center align-items-center me-2" style={{ width: "18px", height: "18px", fontSize: "10px" }}>2</span>
                      Data Pribadi Calon Mahasiswa
                    </h6>

                    {/* Nama Lengkap & Gender */}
                    <div className="row g-3 mb-3">
                      <div className="col-8">
                        <label className="form-label fw-bold text-muted small mb-1">NAMA LENGKAP</label>
                        <input type="text" className="form-control py-2 form-control-sm fw-bold" value={studentData?.nama || ""} readOnly />
                      </div>
                      <div className="col-4">
                        <label className="form-label fw-bold text-muted small mb-1">GENDER</label>
                        <input type="text" className="form-control py-2 form-control-sm" value={genderLabel} readOnly />
                      </div>
                    </div>

                    {/* Tempat Lahir & Tanggal Lahir */}
                    <div className="row g-3 mb-3">
                      <div className="col-4">
                        <label className="form-label fw-bold text-muted small mb-1">TEMPAT LAHIR</label>
                        <input type="text" className="form-control py-2 form-control-sm" value={studentData?.tempatlahir || ""} readOnly />
                      </div>
                      <div className="col-8">
                        <label className="form-label fw-bold text-muted small mb-1">TANGGAL LAHIR</label>
                        <div className="row g-2">
                          <div className="col-4">
                            <input type="text" className="form-control py-2 form-control-sm text-center" value={birthParts.day || "-"} readOnly />
                          </div>
                          <div className="col-4">
                            <input type="text" className="form-control py-2 form-control-sm text-center" value={monthNames[birthParts.month] || "-"} readOnly />
                          </div>
                          <div className="col-4">
                            <input type="text" className="form-control py-2 form-control-sm text-center" value={birthParts.year || "-"} readOnly />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Alamat Rumah */}
                    <div className="mb-3">
                      <label className="form-label fw-bold text-muted small mb-1">ALAMAT RUMAH LENGKAP</label>
                      <input type="text" className="form-control py-2 form-control-sm" value={studentData?.alamat || ""} readOnly />
                    </div>

                    {/* Telepon & Email */}
                    <div className="row g-3 mb-3">
                      <div className="col-6">
                        <label className="form-label fw-bold text-muted small mb-1">NO TELEPON / WA</label>
                        <input type="text" className="form-control py-2 form-control-sm" value={studentData?.telepon || ""} readOnly />
                      </div>
                      <div className="col-6">
                        <label className="form-label fw-bold text-muted small mb-1">ALAMAT EMAIL</label>
                        <input type="email" className="form-control py-2 form-control-sm" value={studentData?.email || ""} readOnly />
                      </div>
                    </div>

                    {/* Asal Sekolah */}
                    <div className="mb-3">
                      <label className="form-label fw-bold text-muted small mb-1">ASAL SEKOLAH</label>
                      <input type="text" className="form-control py-2 form-control-sm" value={studentData?.asalsekolah || ""} readOnly />
                    </div>
                  </div>

                </div>
              </form>
            </div>
          </div>
        );
        break;

      case "biaya-belum":
        modalTitle = "Petunjuk Pembayaran Biaya Pendaftaran";
        modalBody = (
          <div className="p-1.5 text-dark">
            <h6 className="fw-bold mb-3 d-flex align-items-center gap-2 text-danger">
              <FaExclamationTriangle /> Langkah Penyelesaian Pembayaran
            </h6>
            <p className="text-secondary small mb-3">
              Halo <strong>{studentData?.nama}</strong>, Anda belum menyelesaikan transaksi biaya pendaftaran Anda. Silakan ikuti instruksi pembayaran berikut:
            </p>
            <div className="card bg-light border-0 p-3 mb-2.5 rounded-3">
              <div className="d-flex align-items-start gap-3 mb-3">
                <div className="bg-danger text-white rounded-circle d-flex align-items-center justify-content-center flex-shrink-0" style={{ width: "22px", height: "22px", fontSize: "11px" }}>1</div>
                <div>
                  <strong className="d-block text-dark small" style={{ fontSize: "12px" }}>Bayar Langsung Di Kantor</strong>
                  <span className="small text-muted" style={{ fontSize: "11.5px" }}>Biaya Pendaftaran sebesar <strong>{formatRupiah(studentData?.biayadaftar)}</strong> dapat diserahkan langsung ke Kantor PMB Unipdu.</span>
                </div>
              </div>
              <div className="d-flex align-items-start gap-3 mb-3">
                <div className="bg-danger text-white rounded-circle d-flex align-items-center justify-content-center flex-shrink-0" style={{ width: "22px", height: "22px", fontSize: "11px" }}>2</div>
                <div>
                  <strong className="d-block text-dark small" style={{ fontSize: "12px" }}>Bayar Melalui Midtrans (E-Wallet/Bank Transfer)</strong>
                  <span className="small text-muted" style={{ fontSize: "11.5px" }}>Klik tombol <b>LENGKAPI BIAYA PENDAFTARAN</b> di halaman utama untuk memproses pembayaran instan Anda secara online.</span>
                </div>
              </div>
              <div className="d-flex align-items-start gap-3">
                <div className="bg-danger text-white rounded-circle d-flex align-items-center justify-content-center flex-shrink-0" style={{ width: "22px", height: "22px", fontSize: "11px" }}>3</div>
                <div>
                  <strong className="d-block text-dark small" style={{ fontSize: "12px" }}>Verifikasi Admin</strong>
                  <span className="small text-muted" style={{ fontSize: "11.5px" }}>Setelah pembayaran diterima, admin PMB Unipdu akan langsung memproses status akun Anda menjadi AKTIF.</span>
                </div>
              </div>
            </div>
          </div>
        );
        break;

      case "biaya-sudah":
        modalTitle = "Status Persyaratan Pembayaran";
        modalBody = (
          <div className="p-4 text-center text-dark">
            <div className="text-success display-6 mb-2"><FaCheckCircle /></div>
            <h6 className="fw-bold mb-1.5">Persyaratan Pembayaran Selesai!</h6>
            <p className="text-muted small mb-0">
              Terima kasih <strong>{studentData?.Nama}</strong>, Anda telah melengkapi biaya pendaftaran. Admin PMB telah sukses melakukan verifikasi transaksi pembayaran Anda.
            </p>
          </div>
        );
        break;

      case "ijazah-belum":
        modalTitle = "Syarat Kelengkapan Fotokopi / Scan IJAZAH";
        modalBody = (
          <div className="p-1.5 text-dark">
            <h6 className="fw-bold text-danger mb-2.5 small"><FaInfoCircle className="me-1.5" /> Kelengkapan Dokumen Ijazah</h6>
            <p className="small text-secondary mb-2.5">
              Anda belum menyerahkan kelengkapan berkas fotokopi atau hasil pemindaian (Scan) Ijazah Anda. Silakan selesaikan melalui jalur berikut:
            </p>
            <ul className="list-group list-group-flush mb-0 small">
              <li className="list-group-item d-flex gap-2 align-items-center border-0 px-0 py-1.5" style={{ fontSize: "11.5px" }}>
                <FaCheck className="text-success flex-shrink-0" />
                <span>Serahkan salinan fotokopi ijazah fisik langsung ke <strong>Kantor Sekretariat PMB Unipdu Jombang</strong>.</span>
              </li>
              <li className="list-group-item d-flex gap-2 align-items-center border-0 px-0 py-1.5" style={{ fontSize: "11.5px" }}>
                <FaCheck className="text-success flex-shrink-0" />
                <span>Atau kirim berkas hasil scan PDF ijazah Anda ke email resmi: <strong>pmb@unipdu.ac.id</strong></span>
              </li>
            </ul>
          </div>
        );
        break;

      case "ijazah-sudah":
        modalTitle = "Status Kelengkapan Dokumen Ijazah";
        modalBody = (
          <div className="p-4 text-center text-dark">
            <div className="text-success display-6 mb-2"><FaCheckCircle /></div>
            <h6 className="fw-bold mb-1.5">Dokumen Ijazah Lengkap!</h6>
            <p className="text-muted small mb-0">
              Terima kasih <strong>{studentData?.Nama}</strong>, dokumen ijazah Anda telah berhasil diverifikasi oleh panitia dan tersimpan dengan baik di sistem.
            </p>
          </div>
        );
        break;

      case "foto-belum":
        modalTitle = "Syarat Kelengkapan Foto Pribadi";
        modalBody = (
          <div className="p-1.5 text-dark">
            <h6 className="fw-bold text-danger mb-2.5 small"><FaInfoCircle className="me-1.5" /> Kelengkapan Foto Pribadi</h6>
            <p className="small text-secondary mb-2.5">
              Anda belum menyerahkan pasfoto formal untuk berkas administrasi PMB Unipdu. Silakan melengkapinya dengan cara:
            </p>
            <ul className="list-group list-group-flush mb-0 small">
              <li className="list-group-item d-flex gap-2 align-items-center border-0 px-0 py-1.5" style={{ fontSize: "11.5px" }}>
                <FaCheck className="text-success flex-shrink-0" />
                <span>Kumpulkan pasfoto fisik (ukuran 3x4 atau 4x6) secara langsung ke <strong>Sekretariat PMB Unipdu</strong>.</span>
              </li>
              <li className="list-group-item d-flex gap-2 align-items-center border-0 px-0 py-1.5" style={{ fontSize: "11.5px" }}>
                <FaCheck className="text-success flex-shrink-0" />
                <span>Atau kirimkan berkas file foto digital (JPG/PNG) Anda ke email resmi: <strong>pmb@unipdu.ac.id</strong></span>
              </li>
            </ul>
          </div>
        );
        break;

      case "foto-sudah":
        modalTitle = "Status Kelengkapan Foto Pribadi";
        modalBody = (
          <div className="p-4 text-center text-dark">
            <div className="text-success display-6 mb-2"><FaCheckCircle /></div>
            <h6 className="fw-bold mb-1.5">Foto Pribadi Lengkap!</h6>
            <p className="text-muted small mb-0">
              Pasfoto resmi Anda telah tersimpan dan diverifikasi di dalam pangkalan data PMB Unipdu Jombang.
            </p>
          </div>
        );
        break;

      default:
        break;
    }

    return (
      <div className="modal show d-block" tabIndex="-1" role="dialog" style={{ backgroundColor: "rgba(0,0,0,0.6)", backdropFilter: "blur(3px)", zIndex: 1050, overflowY: "auto" }}>
        <div className="modal-dialog modal-dialog-centered modal-lg" role="document">
          <div className="modal-content border-0 shadow-lg" style={{ borderRadius: "14px", overflow: "hidden" }}>
            <div className="modal-header text-white p-3 border-0" style={{ background: "linear-gradient(135deg, #C82840 0%, #A01E32 100%)" }}>
              <h6 className="modal-title fw-bold d-flex align-items-center gap-2 m-0 fs-6">
                <FaUser /> {modalTitle}
              </h6>
              <button type="button" className="close text-white border-0 bg-transparent fs-4 p-0 leading-none" onClick={() => setActiveModal(null)} aria-label="Close" style={{ opacity: 0.85 }}>
                <span aria-hidden="true">&times;</span>
              </button>
            </div>
            <div className="modal-body p-3.5 bg-white">
              {modalBody}
            </div>
            <div className="modal-footer p-3 border-top bg-light justify-content-end">
              <button type="button" className="btn btn-danger py-2 px-3 fw-bold small shadow-xs border-0" style={{ borderRadius: "6px", backgroundColor: "#C82840", fontSize: "12px" }} onClick={() => setActiveModal(null)}>
                Tutup Halaman
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // -------------------------------------------------------------
  // VIEW 1: HOME (MODERN WIDGET/CARD BASED DASHBOARD)
  // -------------------------------------------------------------
  const renderHomeView = () => {
    const sudahBayar = studentData?.SudahBayar || "N";
    const sudahUjian = studentData?.SudahUjian || "N";
    const lulusUjian = studentData?.LulusUjian || "P";
    const syaratIjazah = studentData?.Syarat || "N";
    const syaratFoto = studentData?.SyaratLengkap || "N";

    // Dynamic Step Progress Status
    const stepsData = [
      {
        id: 1,
        title: "1. Biodata & Dokumen",
        icon: <FaUser />,
        desc: "Lengkapi data pribadi dan berkas fisik/scan persyaratan ijazah serta foto pribadi.",
        status: syaratIjazah === "Y" && syaratFoto === "Y" ? "success" : "pending",
        statusText: syaratIjazah === "Y" && syaratFoto === "Y" ? "Berkas Lengkap" : "Dokumen Belum Lengkap",
        badge: (
          <div className="row g-2 mt-2">
            <div className="col-6">
              {syaratIjazah === "Y" ? (
                <div onClick={() => setActiveModal("ijazah-sudah")} className="p-2.5 px-3 text-center rounded border border-success-subtle bg-success-subtle text-success d-flex align-items-center justify-content-center gap-2 btn-hover-scale text-nowrap" style={{ cursor: "pointer", transition: "all 0.2s" }}>
                  <FaCheckCircle style={{ fontSize: "15px" }} />
                  <span className="fw-bold" style={{ fontSize: "13px" }}>Ijazah: LENGKAP</span>
                </div>
              ) : (
                <div onClick={() => setActiveModal("ijazah-belum")} className="p-2.5 px-3 text-center rounded border border-danger-subtle bg-danger-subtle text-danger d-flex align-items-center justify-content-center gap-2 btn-hover-scale text-nowrap" style={{ cursor: "pointer", transition: "all 0.2s" }}>
                  <FaTimesCircle style={{ fontSize: "15px" }} />
                  <span className="fw-bold" style={{ fontSize: "13px" }}>Ijazah: BELUM</span>
                </div>
              )}
            </div>
            <div className="col-6">
              {syaratFoto === "Y" ? (
                <div onClick={() => setActiveModal("foto-sudah")} className="p-2.5 px-3 text-center rounded border border-success-subtle bg-success-subtle text-success d-flex align-items-center justify-content-center gap-2 btn-hover-scale text-nowrap" style={{ cursor: "pointer", transition: "all 0.2s" }}>
                  <FaCheckCircle style={{ fontSize: "15px" }} />
                  <span className="fw-bold" style={{ fontSize: "13px" }}>Foto: LENGKAP</span>
                </div>
              ) : (
                <div onClick={() => setActiveModal("foto-belum")} className="p-2.5 px-3 text-center rounded border border-danger-subtle bg-danger-subtle text-danger d-flex align-items-center justify-content-center gap-2 btn-hover-scale text-nowrap" style={{ cursor: "pointer", transition: "all 0.2s" }}>
                  <FaTimesCircle style={{ fontSize: "15px" }} />
                  <span className="fw-bold" style={{ fontSize: "13px" }}>Foto: BELUM</span>
                </div>
              )}
            </div>
          </div>
        ),
        action: (
          <button onClick={() => setActiveModal("pribadi")} className="btn btn-outline-primary btn-sm w-100 fw-bold border-1 py-2 mt-2" style={{ borderRadius: "8px" }}>
            Lihat Biodata Lengkap
          </button>
        )
      },
      {
        id: 2,
        title: "2. Biaya Pendaftaran",
        icon: <FaMoneyBillWave />,
        desc: "Kewajiban melunasi biaya administrasi registrasi PMB Unipdu Jombang.",
        status: sudahBayar === "Y" ? "success" : sudahBayar === "P" ? "pending" : "danger",
        statusText: sudahBayar === "Y" ? "Sudah Lunas" : sudahBayar === "P" ? "Menunggu Validasi" : "Belum Lunas",
        badge: (
          <div className="mt-2 text-dark font-monospace small">
            Tagihan: <strong className="text-danger">{formatRupiah(studentData?.biayadaftar)}</strong>
          </div>
        ),
        action: sudahBayar === "Y" ? (
          <button onClick={() => setActiveModal("biaya-sudah")} className="btn btn-success btn-sm w-100 fw-bold py-2 mt-2 border-0" style={{ borderRadius: "8px" }}>
            Kuitansi Pembayaran
          </button>
        ) : sudahBayar === "P" ? (
          <button className="btn btn-warning text-dark btn-sm w-100 fw-bold py-2 mt-2 border-0 disabled" style={{ borderRadius: "8px", opacity: 0.85 }}>
            Menunggu Validasi Admin
          </button>
        ) : (
          <button onClick={handlePaymentInit} className="btn btn-danger btn-sm w-100 fw-bold py-2 mt-2 border-0 btn-hover-scale" style={{ borderRadius: "8px", backgroundColor: "#C82840" }}>
            Lengkapi Biaya (Midtrans) <FaArrowRight className="ms-1" style={{ fontSize: "10px" }} />
          </button>
        )
      },
      {
        id: 3,
        title: "3. Tes Masuk",
        icon: <FaBook />,
        desc: "Melaksanakan evaluasi tes masuk di portal mahasiswa.",
        status: sudahUjian === "Y" ? "success" : sudahBayar === "Y" ? "pending" : "locked",
        statusText: sudahUjian === "Y" ? "Sudah Tes" : sudahBayar === "Y" ? "Siap Melaksanakan" : "Terkunci (Belum Lunas)",
        badge: sudahUjian === "Y" ? (
          <div className="mt-2 text-success fw-bold small">
            Anda telah menyelesaikan tes masuk.
          </div>
        ) : (
          <div className="mt-2 text-muted small">
            Evaluasi dibuka setelah status biaya pendaftaran Lunas.
          </div>
        ),
        action: sudahUjian === "Y" ? (
          <button className="btn btn-success btn-sm w-100 fw-bold py-2 mt-2 border-0 disabled" style={{ borderRadius: "8px" }}>
            Sudah Mengikuti Tes Masuk
          </button>
        ) : sudahBayar === "Y" ? (
          <button onClick={() => setGOS("ujian")} className="btn btn-warning text-dark btn-sm w-100 fw-bold py-2 mt-2 border-0 btn-hover-scale" style={{ borderRadius: "8px" }}>
            Mulai Tes Masuk <FaArrowRight className="ms-1" style={{ fontSize: "10px" }} />
          </button>
        ) : (
          <button className="btn btn-light btn-sm w-100 fw-semibold py-2 mt-2 border disabled text-muted" style={{ borderRadius: "8px" }}>
            <FaLock className="me-1" style={{ fontSize: "11px" }} /> Bayar Dulu Untuk Tes Masuk
          </button>
        )
      },
      {
        id: 4,
        title: "4. Pengumuman Kelulusan",
        icon: <FaGraduationCap />,
        desc: "Informasi final hasil seleksi serta penerbitan Nomor Induk Mahasiswa (NIM) resmi.",
        status: sudahUjian === "Y" && lulusUjian === "L" ? "success" : sudahUjian === "Y" && lulusUjian === "P" ? "pending" : "locked",
        statusText: sudahUjian === "Y" && lulusUjian === "L" ? "Dinyatakan Lulus" : sudahUjian === "Y" && lulusUjian === "P" ? "Validasi Kelulusan" : "Menunggu Evaluasi",
        badge: sudahUjian === "Y" && lulusUjian === "L" ? (
          <div className="mt-2 text-dark small font-monospace">
            NIM: <strong className="text-danger">{studentData?.mhswid || "-"}</strong><br />
            Prodi: <span className="text-secondary fw-semibold">{getProdiName(studentData?.pilihan1)}</span>
          </div>
        ) : (
          <div className="mt-2 text-muted small">
            {sudahUjian === "Y" && lulusUjian === "P" ? "Data kelulusan sedang diproses oleh sekretariat." : "Tersedia setelah Anda melaksanakan tes kuis ujian."}
          </div>
        ),
        action: sudahUjian === "Y" && lulusUjian === "L" ? (
          <a href="https://pmb.unipdu.ac.id/biaya-pendidikan/" target="_blank" rel="noopener noreferrer" className="btn btn-info text-white btn-sm w-100 fw-bold py-2 mt-2 border-0 text-center d-block" style={{ borderRadius: "8px" }}>
            Lihat Rincian Biaya Kuliah
          </a>
        ) : (
          <button className="btn btn-light btn-sm w-100 fw-semibold py-2 mt-2 border disabled text-muted" style={{ borderRadius: "8px" }}>
            {sudahUjian === "Y" && lulusUjian === "P" ? "Menunggu Verifikasi" : "Belum Tersedia"}
          </button>
        )
      }
    ];

    return (
      <div className="content text-dark px-2">
        <div className="container px-0" style={{ maxWidth: "1000px" }}>
          
          {/* Compact Student Identity Details Table */}
          <div className="card border-0 shadow-sm mb-4 bg-white overflow-hidden" style={{ borderRadius: "14px" }}>
            <div className="card-header border-0 py-2.5 px-4 text-white d-flex justify-content-between align-items-center" style={{ background: "linear-gradient(135deg, #C82840 0%, #B02035 100%)" }}>
              <div className="d-flex align-items-center gap-2">
                <FaUserGraduate style={{ fontSize: "14px" }} />
                <span className="fw-bold small">Identitas Calon Mahasiswa</span>
              </div>
              <button onClick={handleLogout} className="btn btn-light btn-sm fw-bold px-3 py-1 text-danger border-0 shadow-xs btn-hover-scale" style={{ borderRadius: "6px", fontSize: "11px" }}>
                <FaBan className="me-1" /> Log Out
              </button>
            </div>
            <div className="card-body p-3.5 px-4">
              <div className="row g-3">
                <div className="col-md-4">
                  <span className="text-muted d-block" style={{ fontSize: "10.5px" }}>Nama Pendaftar</span>
                  <span className="fw-bold text-dark" style={{ fontSize: "14px" }}>{studentData?.nama || studentData?.Nama || "-"}</span>
                </div>
                <div className="col-md-4">
                  <span className="text-muted d-block" style={{ fontSize: "10.5px" }}>Nomor Registrasi (PMBID)</span>
                  <span className="fw-bold text-dark font-monospace d-inline-flex align-items-center gap-1.5" style={{ fontSize: "14px" }}>
                    {studentData?.pmbid}
                    <button type="button" className="btn btn-link p-0 text-secondary leading-none border-0 align-middle" onClick={() => handleCopyText(studentData?.pmbid)} title="Salin PMBID" style={{ outline: "none" }}>
                      <FaCopy style={{ fontSize: "12px" }} />
                    </button>
                  </span>
                </div>
                <div className="col-md-4">
                  <span className="text-muted d-block" style={{ fontSize: "10.5px" }}>Jalur</span>
                  <span className="fw-bold text-dark" style={{ fontSize: "14px" }}>{getPeriodName(studentData?.pmbperiodid)}</span>
                </div>
                <div className="col-md-6 border-top pt-2">
                  <span className="text-muted d-block" style={{ fontSize: "10.5px" }}>Pilihan Prodi 1</span>
                  <span className="fw-semibold text-secondary" style={{ fontSize: "13px" }}>{getProdiName(studentData?.pilihan1)}</span>
                </div>
                <div className="col-md-6 border-top pt-2">
                  <span className="text-muted d-block" style={{ fontSize: "10.5px" }}>Pilihan Prodi 2</span>
                  <span className="fw-semibold text-secondary" style={{ fontSize: "13px" }}>{getProdiName(studentData?.pilihan2)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Section Divider & Activity Instruction */}
          <div className="mb-3 mt-4">
            <h6 className="fw-extrabold text-dark tracking-tight mb-1" style={{ fontSize: "14px" }}>URUTAN KEGIATAN & SYARAT MASUK</h6>
            <p className="text-muted small mb-0">Silakan pantau status aktivitas kualifikasi Anda pada kartu-kartu kendali di bawah ini:</p>
          </div>

          {/* Activity/Requirements Control Grid */}
          <div className="row g-4 mb-5">
            {stepsData.map((step) => {
              // Status Styling Determinator
              let statusHeaderColor = "bg-light border-bottom";
              let statusBadgeColor = "bg-secondary text-white";
              let iconBgColor = "bg-secondary-subtle text-secondary";
              let borderStyle = "";

              if (step.status === "success") {
                statusHeaderColor = "bg-success-subtle border-bottom border-success-subtle";
                statusBadgeColor = "bg-success text-white";
                iconBgColor = "bg-success text-white";
                borderStyle = "border-success-subtle";
              } else if (step.status === "pending") {
                statusHeaderColor = "bg-warning-subtle border-bottom border-warning-subtle";
                statusBadgeColor = "bg-warning text-dark";
                iconBgColor = "bg-warning text-dark";
                borderStyle = "border-warning-subtle";
              } else if (step.status === "danger") {
                statusHeaderColor = "bg-danger-subtle border-bottom border-danger-subtle";
                statusBadgeColor = "bg-danger text-white";
                iconBgColor = "bg-danger text-white";
                borderStyle = "border-danger-subtle";
              }

              return (
                <div key={step.id} className="col-md-6">
                  <div className={`card h-100 border shadow-sm transition-card ${borderStyle}`} style={{ borderRadius: "16px", overflow: "hidden", backgroundColor: "#ffffff" }}>
                    {/* Card Header Status Indicator */}
                    <div className={`d-flex justify-content-between align-items-center px-4 py-3 ${statusHeaderColor}`}>
                      <span className="fw-extrabold text-dark" style={{ fontSize: "14px" }}>{step.title}</span>
                      <span className={`badge px-2.5 py-1 rounded-pill fw-bold ${statusBadgeColor}`} style={{ fontSize: "10px" }}>
                        {step.statusText}
                      </span>
                    </div>

                    {/* Card Body */}
                    <div className="card-body p-4 d-flex flex-column justify-content-between">
                      <div>
                        <div className="d-flex align-items-start gap-3 mb-3">
                          <div className={`rounded-circle d-flex align-items-center justify-content-center flex-shrink-0 shadow-xs ${iconBgColor}`} style={{ width: "40px", height: "40px", fontSize: "16px" }}>
                            {step.icon}
                          </div>
                          <p className="text-secondary small mb-0 leading-relaxed" style={{ fontSize: "12.5px" }}>
                            {step.desc}
                          </p>
                        </div>
                        {step.badge}
                      </div>
                      <div className="mt-4">
                        {step.action}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

        </div>
      </div>
    );
  };

  // -------------------------------------------------------------
  // VIEW 2: EXAM (UJIAN ONLINE)
  // -------------------------------------------------------------
  const renderUjianView = () => {
    return (
      <div className="content text-dark px-2">
        <div className="container px-0" style={{ maxWidth: "800px" }}>
          <section className="mb-3">
            <div className="d-flex flex-row justify-content-between align-items-center border-bottom pb-2">
              <div>
                <h5 className="fw-extrabold text-dark mb-0" style={{ fontSize: "16px" }}>
                  <FaBook className="me-1.5 text-danger" style={{ color: "#C82840" }} /> Pelaksanaan Tes Masuk
                </h5>
                <p className="text-muted mb-0" style={{ fontSize: "12px" }}>Hai, {studentData?.Nama}, kerjakan soal-soal seleksi masuk berikut dengan cermat.</p>
              </div>
              <button onClick={() => setGOS("home")} className="btn btn-secondary btn-sm fw-bold px-3 py-1.5 border-0" style={{ borderRadius: "8px", fontSize: "12px" }}>
                Kembali ke Beranda
              </button>
            </div>
          </section>

          <div className="row mt-3">
            <div className="col-12">
              
              <div className="card border-0 shadow-sm mb-4" style={{ borderRadius: "12px", overflow: "hidden" }}>
                <div className="card-header bg-warning py-2.5 px-4 text-white border-0 d-flex align-items-center gap-2">
                  <FaBook style={{ fontSize: "13px" }} /> <h6 className="card-title fw-bold mb-0 small">Soal Tes Masuk</h6>
                </div>
                <div className="card-body p-3.5 bg-white">
                  <form onSubmit={handleSubmitQuiz}>
                    {soalList.map((item, idx) => (
                      <div key={item.id} className="form-group mb-4 pb-3 border-bottom">
                        <div className="mb-2">
                          <span className="badge bg-danger-subtle text-danger px-3 py-1.5 fw-bold text-uppercase" style={{ borderRadius: "6px", fontSize: "10.5px" }}>
                            Soal {idx + 1}
                          </span>
                        </div>
                        <label className="control-label w-100 fw-extrabold text-dark mb-3" style={{ fontSize: "15px", lineHeight: "1.45" }}>
                          {item.soal}
                        </label>
                        
                        <div className="w-100 px-1">
                          <div className="form-check p-2 rounded mb-2 border hover-bg-light" style={{ cursor: "pointer" }}>
                            <input 
                              type="radio" 
                              className="form-check-input ms-0"
                              name={`jawaban${idx}`} 
                              id={`jawaban${idx}-A`}
                              value="A" 
                              required 
                              checked={userAnswers[`jawaban${idx}`] === "A"}
                              onChange={() => handleAnswerSelect(`jawaban${idx}`, "A")}
                            />
                            <label htmlFor={`jawaban${idx}-A`} className="form-check-label ms-3 w-100 text-secondary small" style={{ cursor: "pointer", fontSize: "13px" }}>
                              <strong>A.</strong> {item.opsi_a}
                            </label>
                          </div>
                          <div className="form-check p-2 rounded mb-2 border hover-bg-light" style={{ cursor: "pointer" }}>
                            <input 
                              type="radio" 
                              className="form-check-input ms-0"
                              name={`jawaban${idx}`} 
                              id={`jawaban${idx}-B`}
                              value="B" 
                              required 
                              checked={userAnswers[`jawaban${idx}`] === "B"}
                              onChange={() => handleAnswerSelect(`jawaban${idx}`, "B")}
                            />
                            <label htmlFor={`jawaban${idx}-B`} className="form-check-label ms-3 w-100 text-secondary small" style={{ cursor: "pointer", fontSize: "13px" }}>
                              <strong>B.</strong> {item.opsi_b}
                            </label>
                          </div>
                          <div className="form-check p-2 rounded mb-2 border hover-bg-light" style={{ cursor: "pointer" }}>
                            <input 
                              type="radio" 
                              className="form-check-input ms-0"
                              name={`jawaban${idx}`} 
                              id={`jawaban${idx}-C`}
                              value="C" 
                              required 
                              checked={userAnswers[`jawaban${idx}`] === "C"}
                              onChange={() => handleAnswerSelect(`jawaban${idx}`, "C")}
                            />
                            <label htmlFor={`jawaban${idx}-C`} className="form-check-label ms-3 w-100 text-secondary small" style={{ cursor: "pointer", fontSize: "13px" }}>
                              <strong>C.</strong> {item.opsi_c}
                            </label>
                          </div>
                          <div className="form-check p-2 rounded mb-2 border hover-bg-light" style={{ cursor: "pointer" }}>
                            <input 
                              type="radio" 
                              className="form-check-input ms-0"
                              name={`jawaban${idx}`} 
                              id={`jawaban${idx}-D`}
                              value="D" 
                              required 
                              checked={userAnswers[`jawaban${idx}`] === "D"}
                              onChange={() => handleAnswerSelect(`jawaban${idx}`, "D")}
                            />
                            <label htmlFor={`jawaban${idx}-D`} className="form-check-label ms-3 w-100 text-secondary small" style={{ cursor: "pointer", fontSize: "13px" }}>
                              <strong>D.</strong> {item.opsi_d}
                            </label>
                          </div>
                        </div>
                      </div>
                    ))}

                    <div className="form-group mt-4">
                      <button type="submit" className="btn btn-primary py-2.5 px-5 fw-bold shadow-sm border-0 small" disabled={submittingQuiz} style={{ borderRadius: "8px", backgroundColor: "#C82840", fontSize: "13px" }}>
                        {submittingQuiz ? "Mengirim..." : "Simpan Jawaban Tes Masuk"}
                      </button>
                    </div>
                  </form>
                </div>
              </div>

            </div>
          </div>
        </div>
      </div>
    );
  };

  // -------------------------------------------------------------
  // VIEW 3: BAYAR (MIDTRANS BILLING DETAIL)
  // -------------------------------------------------------------
  const renderBayarView = () => {
    const snapToken = studentData?.SnapToken;
    const amount = Number(studentData?.biayadaftar || 350000);

    return (
      <div className="content text-dark px-2">
        <div className="container px-0" style={{ maxWidth: "800px" }}>
          
          <section className="mb-3">
            <h5 className="fw-extrabold text-dark mb-0" style={{ fontSize: "16px" }}>
              <FaMoneyBillWave className="me-1.5 text-danger" style={{ color: "#C82840" }} /> Rincian Tagihan Pembayaran
            </h5>
            <p className="text-muted mb-0" style={{ fontSize: "12px" }}>Hai, {studentData?.Nama}, silakan selesaikan tagihan biaya registrasi Anda.</p>
          </section>

          <div className="row mt-3">
            <div className="col-12">
              <div className="card border-0 shadow-sm mb-4" style={{ borderRadius: "12px", overflow: "hidden" }}>
                <div className="card-header bg-danger-emphasis py-2.5 px-4 border-0 d-flex justify-content-between align-items-center" style={{ backgroundColor: "#FDF2F4" }}>
                  <button onClick={() => setGOS("home")} className="btn btn-light btn-sm fw-bold border" style={{ borderRadius: "8px", fontSize: "12px" }}>
                    <i className="fa fa-home me-1.5"></i> Kembali ke Beranda
                  </button>
                  <span className="badge bg-danger px-3 py-2 text-white fw-bold d-inline-flex align-items-center gap-1.5" style={{ borderRadius: "6px", backgroundColor: "#C82840", fontSize: "11.5px" }}>
                    <FaCalendarAlt /> {formatIndoDate(new Date())}
                  </span>
                </div>
                
                <div className="card-body p-4 bg-white">
                  <div className="table-responsive">
                    <table className="table table-bordered align-middle text-dark mb-0" style={{ fontSize: "13px" }}>
                      <tbody>
                        <tr>
                          <th className="bg-light text-secondary fw-semibold" style={{ width: "220px", padding: "10px 14px" }}>Nama Lengkap Pendaftar</th>
                          <td className="fw-bold text-dark" style={{ padding: "10px 14px" }}>{studentData?.Nama}</td>
                        </tr>
                        <tr>
                          <th className="bg-light text-secondary fw-semibold" style={{ padding: "10px 14px" }}>Nomor Registrasi (PMBID)</th>
                          <td className="fw-bold font-monospace text-dark" style={{ padding: "10px 14px" }}>{studentData?.pmbid}</td>
                        </tr>
                        <tr>
                          <th className="bg-light text-secondary fw-semibold" style={{ padding: "10px 14px" }}>Program Studi Pilihan</th>
                          <td className="fw-semibold text-secondary" style={{ padding: "10px 14px" }}>{getProdiName(studentData?.pilihan1)}</td>
                        </tr>
                        <tr>
                          <th className="bg-light text-secondary fw-semibold" style={{ padding: "10px 14px" }}>Jalur Pendaftaran</th>
                          <td className="fw-semibold text-secondary" style={{ padding: "10px 14px" }}>{getPeriodName(studentData?.pmbperiodid)}</td>
                        </tr>
                        <tr>
                          <th className="bg-light text-secondary fw-semibold" style={{ padding: "10px 14px" }}>Nomor Telepon/WA</th>
                          <td className="fw-semibold text-secondary" style={{ padding: "10px 14px" }}>{studentData?.Telepon}</td>
                        </tr>
                        <tr>
                          <th className="bg-light text-secondary fw-semibold" style={{ padding: "10px 14px" }}>Alamat Email</th>
                          <td className="fw-semibold text-secondary" style={{ padding: "10px 14px" }}>{studentData?.Email}</td>
                        </tr>
                        <tr>
                          <th className="bg-light text-secondary fw-semibold" style={{ padding: "10px 14px" }}>Total Tagihan Pembayaran</th>
                          <td className="fw-extrabold text-danger fs-6" style={{ padding: "10px 14px", color: "#C82840" }}>{formatRupiah(amount)}</td>
                        </tr>
                        <tr>
                          <th className="bg-light text-secondary fw-semibold" style={{ padding: "10px 14px" }}>Catatan Penting</th>
                          <td className="text-secondary small" style={{ padding: "10px 14px", fontSize: "12px" }}>
                            <strong>Silahkan Klik Tombol "BAYAR SEKARANG", dan PASTIKAN dalam memilih metode pembayaran (<i>Jika ada Perubahan metode pembayaran harus menunggu 23 Jam</i>)</strong>
                          </td>
                        </tr>
                        <tr>
                          <th className="bg-light text-secondary fw-semibold" style={{ padding: "10px 14px" }}>Saran Pembayaran</th>
                          <td className="text-success small fw-bold" style={{ padding: "10px 14px", fontSize: "12px" }}>
                            Kami menyarankan untuk menggunakan metode QRIS (Verifikasi Otomatis Instan)
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  <div className="mt-4 text-center">
                    <button 
                      onClick={() => openSnapWidget(snapToken)} 
                      className="btn btn-success btn-lg px-5 py-3 fw-extrabold shadow-sm border-0 btn-hover-scale"
                      style={{ borderRadius: "8px", fontSize: "14px" }}
                      disabled={!snapToken || snapToken === "NULL"}
                    >
                      BAYAR SEKARANG
                    </button>
                    {!snapToken && (
                      <p className="text-danger small fw-semibold mt-3 mb-0" style={{ fontSize: "12px" }}>
                        Memproses token pendaftaran Midtrans... Silakan tunggu sejenak atau refresh halaman.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

        </div>
      </div>
    );
  };

  // -------------------------------------------------------------
  // MAIN PORTAL WRAPPER
  // -------------------------------------------------------------
  return (
    <div className="hold-transition layout-top-nav" style={{ backgroundColor: "#f8fafc", minHeight: "100vh", width: "100vw", fontFamily: "'Inter', sans-serif" }}>
      <div className="wrapper">
        <div className="content-wrapper bg-light pb-5" style={{ minHeight: "100vh" }}>
          
          {/* Top Spacer to replace deleted banner */}
          <div className="pt-4"></div>

          {/* Sub-views routing renderer */}
          {gos === "home" && renderHomeView()}
          {gos === "ujian" && renderUjianView()}
          {gos === "bayar" && renderBayarView()}

          {/* Dynamic modal render overlays */}
          {renderActiveModal()}

        </div>
      </div>
      
      {/* Dynamic hover styles for clean interactive feedback */}
      <style>{`
        .hover-bg-light:hover {
          background-color: #f8fafc !important;
          border-color: #cbd5e1 !important;
        }
        .btn-hover-scale {
          transition: all 0.2s ease-in-out;
        }
        .btn-hover-scale:hover {
          transform: translateY(-1.5px);
          filter: brightness(1.05);
        }
        .transition-card {
          transition: transform 0.22s cubic-bezier(0.4, 0, 0.2, 1), box-shadow 0.22s cubic-bezier(0.4, 0, 0.2, 1);
        }
        .transition-card:hover {
          transform: translateY(-4px);
          box-shadow: 0 10px 20px -5px rgba(0, 0, 0, 0.08), 0 8px 16px -6px rgba(0, 0, 0, 0.08) !important;
        }
      `}</style>
    </div>
  );
}
