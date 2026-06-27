import { useEffect, useState } from "react";
import { collection, getDocs, getDoc, doc, updateDoc, setDoc, query, where, onSnapshot } from "firebase/firestore";
import { db } from "../../firebase/config";
import Swal from "sweetalert2";
import { FaSync, FaCheckCircle, FaClock, FaTimesCircle, FaSearch, FaDollarSign, FaHistory, FaList, FaUserShield } from "react-icons/fa";

export default function VerifikasiPembayaran() {
  const [activeTab, setActiveTab] = useState("maba"); // maba, token, log_bayar, log_afiliasi
  const [students, setStudents] = useState([]);
  const [tokens, setTokens] = useState([]);
  const [bayarLogs, setBayarLogs] = useState([]);
  const [afiliasiLogs, setAfiliasiLogs] = useState([]);
  
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  
  // Midtrans credentials (extracted from student payment flow)
  const MIDTRANS_SERVER_KEY = import.meta.env.VITE_MIDTRANS_SERVER_KEY;
  const currentUser = JSON.parse(localStorage.getItem("adminUser")) || {};

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 8;

  // Real-time synchronization of data
  useEffect(() => {
    setLoading(true);

    // 1. Fetch Students
    const unsubscribeStudents = onSnapshot(
      collection(db, "pmb"),
      (snapshot) => {
        const data = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }));
        setStudents(data);
      },
      (error) => console.error("Gagal memuat mahasiswa:", error)
    );

    // 2. Fetch Tokens
    const unsubscribeTokens = onSnapshot(
      collection(db, "token"),
      (snapshot) => {
        const data = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }));
        setTokens(data);
      },
      (error) => console.error("Gagal memuat token:", error)
    );

    // 3. Fetch Bayar Logs
    const unsubscribeBayar = onSnapshot(
      collection(db, "bayar"),
      (snapshot) => {
        const data = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }));
        // Sort by tanggalbuat DESC
        data.sort((a, b) => {
          const tA = a.tanggalbuat?.seconds || new Date(a.tanggalbuat).getTime() || 0;
          const tB = b.tanggalbuat?.seconds || new Date(b.tanggalbuat).getTime() || 0;
          return tB - tA;
        });
        setBayarLogs(data);
      },
      (error) => console.error("Gagal memuat log pembayaran:", error)
    );

    // 4. Fetch Afiliasi Logs
    const unsubscribeAfiliasi = onSnapshot(
      collection(db, "bayar_afiliasi"),
      (snapshot) => {
        const data = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }));
        // Sort by tanggalbuat DESC
        data.sort((a, b) => {
          const tA = a.tanggalbuat?.seconds || new Date(a.tanggalbuat).getTime() || 0;
          const tB = b.tanggalbuat?.seconds || new Date(b.tanggalbuat).getTime() || 0;
          return tB - tA;
        });
        setAfiliasiLogs(data);
        setLoading(false);
      },
      (error) => {
        console.error("Gagal memuat log afiliasi:", error);
        setLoading(false);
      }
    );

    return () => {
      unsubscribeStudents();
      unsubscribeTokens();
      unsubscribeBayar();
      unsubscribeAfiliasi();
    };
  }, []);

  // Format IDR currency
  const formatRupiah = (number) => {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      minimumFractionDigits: 0,
    }).format(number || 0);
  };

  // Format Date for UI display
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
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  // Helper to fetch transaction status from Midtrans API using proxy
  const checkMidtransStatus = async (orderId) => {
    if (!orderId) {
      Swal.fire("Peringatan", "Reference ID / Order ID tidak ditemukan.", "warning");
      return null;
    }

    try {
      const authHeader = "Basic " + btoa(MIDTRANS_SERVER_KEY + ":");
      const url = `https://api.midtrans.com/v2/${orderId}/status`;
      const proxyUrl = `https://corsproxy.io/?${encodeURIComponent(url)}`;

      const res = await fetch(proxyUrl, {
        method: "GET",
        headers: {
          "Accept": "application/json",
          "Content-Type": "application/json",
          "Authorization": authHeader,
        },
      });

      if (!res.ok) {
        if (res.status === 404) {
          throw new Error("Transaksi belum terdaftar di server Midtrans. Pendaftar mungkin belum membuka halaman pembayaran.");
        }
        throw new Error(`Midtrans API mengembalikan status ${res.status}`);
      }

      const data = await res.json();
      return data;
    } catch (err) {
      console.error(err);
      Swal.fire("Error Midtrans", err.message, "error");
      return null;
    }
  };

  // Core callback processor logic mimicking the legacy PHP code
  const processCallbackLogic = async (callbackData, sourceName = "Midtrans API Sync") => {
    const order_id = callbackData.order_id;
    const transaction_id = callbackData.transaction_id;
    const payment_type = callbackData.payment_type || "unknown";
    const transaction_time = callbackData.transaction_time || new Date().toISOString();
    const transaction_status = callbackData.transaction_status;
    const statusCode = Number(callbackData.status_code);

    const prefix = String(order_id || "").substring(0, 3);
    const today = new Date().toISOString().split("T")[0]; // YYYY-MM-DD

    let updateCount = 0;

    // A. Pending Status Code 201
    if (statusCode === 201 && transaction_status === "pending") {
      if (prefix === "REG") {
        // Query student from 'pmb' collection where referenceid == order_id
        const pmbQuery = query(collection(db, "pmb"), where("referenceid", "==", order_id));
        const querySnap = await getDocs(pmbQuery);
        
        let pmbId = "";
        let docId = "";
        if (!querySnap.empty) {
          docId = querySnap.docs[0].id;
          pmbId = querySnap.docs[0].data().pmbid || docId;
        } else {
          // fallback query by pmbid (in case referenceid format is REG<pmbid><rand>)
          const possiblePmbId = order_id.substring(3, order_id.length - 2);
          const docRef = doc(db, "pmb", possiblePmbId);
          const docSnap = await getDoc(docRef);
          if (docSnap.exists()) {
            docId = docSnap.id;
            pmbId = docSnap.data().pmbid || docId;
          }
        }

        if (docId) {
          await updateDoc(doc(db, "pmb", docId), {
            trxid: transaction_id,
            tanggaledit: today,
            waktusnaptoken: transaction_time,
            payment_type: payment_type,
            transaction_status: transaction_status
          });
          updateCount++;
        }
      } else if (prefix === "TKN") {
        const tokenRef = doc(db, "token", order_id);
        const tokenSnap = await getDoc(tokenRef);
        if (tokenSnap.exists()) {
          await updateDoc(tokenRef, {
            trxid: transaction_id,
            tanggalbuat: today
          });
          updateCount++;
        }
      }
      
      Swal.fire({
        title: "Transaksi Tertunda",
        text: `Status transaksi ${order_id} disinkronkan sebagai PENDING.`,
        icon: "info",
        confirmButtonText: "OK"
      });
    }

    // B. Settlement Status Code 200
    else if ((statusCode === 200 || statusCode === 201) && transaction_status === "settlement") {
      if (prefix === "REG") {
        // Query student from 'pmb'
        let pmbDoc = null;
        let pmbQuery = query(collection(db, "pmb"), where("referenceid", "==", order_id));
        let querySnap = await getDocs(pmbQuery);
        
        if (querySnap.empty) {
          pmbQuery = query(collection(db, "pmb"), where("trxid", "==", transaction_id));
          querySnap = await getDocs(pmbQuery);
        }

        let docId = "";
        let studentData = null;
        if (!querySnap.empty) {
          pmbDoc = querySnap.docs[0];
          docId = pmbDoc.id;
          studentData = pmbDoc.data();
        } else {
          // fallback query parsing pmbid
          const possiblePmbId = order_id.substring(3, order_id.length - 2);
          const docRef = doc(db, "pmb", possiblePmbId);
          const docSnap = await getDoc(docRef);
          if (docSnap.exists()) {
            pmbDoc = docSnap;
            docId = docSnap.id;
            studentData = docSnap.data();
          }
        }

        if (docId && studentData) {
          // Check if already paid to avoid duplicate log entry
          if (studentData.sudahbayar === "Y") {
            Swal.fire("Informasi", `Transaksi ${order_id} sudah pernah diverifikasi lunas sebelumnya.`, "info");
            return;
          }

          // 1. Update Student Table (pmb)
          await updateDoc(doc(db, "pmb", docId), {
            sudahbayar: "Y",
            tanggaledit: today,
            transaction_status: "settlement"
          });

          // 2. simpanAfiliasi logic
          const PMBID = studentData.pmbid || docId;
          const TokenID = studentData.tokenid || "";
          const BiayaDaftar = Number(studentData.biayadaftar || 0);
          const Terhitung = BiayaDaftar * 0.1;

          // 2.a Insert into 'bayar'
          const newBayarId = "BYR_" + Date.now() + "_" + Math.random().toString(36).substring(2, 9).toUpperCase();
          await setDoc(doc(db, "bayar", newBayarId), {
            bayarid: newBayarId,
            pmbid: PMBID,
            tokenid: TokenID,
            tanggalbayar: today,
            jumlah: BiayaDaftar,
            loginbuat: PMBID,
            tanggalbuat: today,
            jenisbayar: "D",
            keterangan: "Bayar"
          });

          // 2.b Insert into 'bayar_afiliasi'
          if (TokenID) {
            const newBayarAffId = "BYR" + Date.now() + "_" + Math.random().toString(36).substring(2, 9).toUpperCase();
            await setDoc(doc(db, "bayar_afiliasi", newBayarAffId), {
              bayarafiliasiid: newBayarAffId,
              pmbid: PMBID,
              tokenid: TokenID,
              jumlahsaldo: Terhitung,
              loginbuat: PMBID,
              tanggalbuat: today,
              jenisbayar: "S",
              keterangan: "Bayar"
            });
          }

          updateCount++;
        }
      } else if (prefix === "TKN") {
        const tokenRef = doc(db, "token", order_id);
        const tokenSnap = await getDoc(tokenRef);
        if (tokenSnap.exists()) {
          const tknData = tokenSnap.data();
          if (tknData.status === "N") {
            Swal.fire("Informasi", `Token ${order_id} sudah lunas terverifikasi.`, "info");
            return;
          }

          await updateDoc(tokenRef, {
            status: "N",
            tanggalbuat: today
          });
          updateCount++;
        }
      }

      Swal.fire({
        title: "Transaksi Berhasil",
        text: `Transaksi ${order_id} telah LUNAS terverifikasi. Log bayar & afiliasi berhasil disimpan!`,
        icon: "success",
        confirmButtonText: "Selesai"
      });
    }

    // C. Deny, Cancel, Expire status
    else if (["deny", "cancel", "expire"].includes(transaction_status)) {
      if (prefix === "REG") {
        const pmbQuery = query(collection(db, "pmb"), where("referenceid", "==", order_id));
        const querySnap = await getDocs(pmbQuery);
        if (!querySnap.empty) {
          const docId = querySnap.docs[0].id;
          await updateDoc(doc(db, "pmb", docId), {
            transaction_status: transaction_status,
            sudahbayar: "N",
            tanggaledit: today
          });
          updateCount++;
        }
      } else if (prefix === "TKN") {
        const tokenRef = doc(db, "token", order_id);
        const tokenSnap = await getDoc(tokenRef);
        if (tokenSnap.exists()) {
          await updateDoc(tokenRef, {
            trxid: 0,
            status: "Y"
          });
          updateCount++;
        }
      }

      Swal.fire({
        title: "Transaksi Gagal/Batal",
        text: `Status transaksi ${order_id} diupdate menjadi ${transaction_status.toUpperCase()}.`,
        icon: "warning",
        confirmButtonText: "OK"
      });
    } else {
      Swal.fire("Info Status", `Transaksi ${order_id} memiliki status: ${transaction_status?.toUpperCase() || "TIDAK DIKETAHUI"}.`, "info");
    }
  };

  // Handle manual trigger synchronization for a specific transaction
  const handleSyncStatus = async (item, type = "maba") => {
    let orderId = "";
    if (type === "maba") {
      orderId = item.ReferenceID || item.referenceid;
    } else {
      orderId = item.tokenid || item.id;
    }

    if (!orderId) {
      Swal.fire("Gagal", "Tidak ada Reference ID / Order ID yang terasosiasi.", "error");
      return;
    }

    Swal.fire({
      title: "Menghubungi Midtrans",
      text: "Sedang mengambil data status transaksi terbaru...",
      allowOutsideClick: false,
      didOpen: () => {
        Swal.showLoading();
      }
    });

    const callbackData = await checkMidtransStatus(orderId);
    Swal.close();

    if (callbackData) {
      await processCallbackLogic(callbackData);
    }
  };

  // Force Manual Override (In case of cash payments or backend mismatch)
  const handleManualVerification = async (item, type = "maba") => {
    const title = type === "maba" ? "Verifikasi Lunas Manual Mahasiswa" : "Verifikasi Lunas Manual Token";
    const text = type === "maba" 
      ? `Apakah Anda yakin ingin memverifikasi lunas pendaftaran mahasiswa ${item.Nama || item.id} secara manual? Tindakan ini akan mengupdate pmb, bayar, dan bayar_afiliasi.`
      : `Apakah Anda yakin ingin mengaktifkan token ${item.tokenid || item.id} secara manual?`;

    const result = await Swal.fire({
      title: title,
      text: text,
      icon: "question",
      showCancelButton: true,
      confirmButtonColor: "#3085d6",
      cancelButtonColor: "#d33",
      confirmButtonText: "Ya, Lunas!",
      cancelButtonText: "Batal"
    });

    if (result.isConfirmed) {
      try {
        Swal.fire({
          title: "Memproses data",
          text: "Menyimpan data pembayaran...",
          allowOutsideClick: false,
          didOpen: () => {
            Swal.showLoading();
          }
        });

        const orderId = type === "maba" ? (item.ReferenceID || item.referenceid || `REG${item.pmbid || item.id}`) : (item.tokenid || item.id);
        const transactionId = "MANUAL_" + Date.now();

        // Mocks standard Midtrans response structure to reuse the same robust verification logic
        const mockCallback = {
          order_id: orderId,
          transaction_id: transactionId,
          payment_type: "manual_override",
          transaction_time: new Date().toISOString(),
          transaction_status: "settlement",
          status_code: "200"
        };

        await processCallbackLogic(mockCallback, `Manual Override by ${currentUser.username || "Admin"}`);
        Swal.close();
      } catch (err) {
        console.error(err);
        Swal.fire("Error", "Gagal melakukan verifikasi manual: " + err.message, "error");
      }
    }
  };

  // Filter lists based on search queries and status filters
  const getFilteredMaba = () => {
    return students.filter((item) => {
      // Must have a referenceid to represent a Midtrans intent
      if (!item.ReferenceID && !item.referenceid && !item.snaptoken && !item.SnapToken) return false;
      
      const q = searchQuery.toLowerCase();
      const matchSearch = 
        String(item.Nama || "").toLowerCase().includes(q) || 
        String(item.pmbid || "").toLowerCase().includes(q) || 
        String(item.ReferenceID || item.referenceid || "").toLowerCase().includes(q);

      if (!matchSearch) return false;

      const currentStatus = item.SudahBayar || item.sudahbayar || "N";
      if (statusFilter === "settlement" && currentStatus !== "Y") return false;
      if (statusFilter === "pending" && currentStatus !== "P") return false;
      if (statusFilter === "failed" && !["expire", "cancel", "deny"].includes(item.transaction_status)) return false;
      if (statusFilter === "not_paid" && currentStatus !== "N" && currentStatus !== "") return false;

      return true;
    });
  };

  const getFilteredTokens = () => {
    return tokens.filter((item) => {
      const q = searchQuery.toLowerCase();
      const matchSearch = 
        String(item.tokenid || "").toLowerCase().includes(q) || 
        String(item.nama || "").toLowerCase().includes(q);

      if (!matchSearch) return false;

      const currentStatus = item.Status || item.status || "Y";
      if (statusFilter === "settlement" && currentStatus !== "N") return false; // N means paid/used/active
      if (statusFilter === "pending" && !item.trxid) return false;
      if (statusFilter === "not_paid" && currentStatus !== "Y") return false;

      return true;
    });
  };

  const getFilteredBayar = () => {
    return bayarLogs.filter((item) => {
      const q = searchQuery.toLowerCase();
      return (
        String(item.pmbid || "").toLowerCase().includes(q) || 
        String(item.tokenid || "").toLowerCase().includes(q) ||
        String(item.bayarid || "").toLowerCase().includes(q)
      );
    });
  };

  const getFilteredAfiliasi = () => {
    return afiliasiLogs.filter((item) => {
      const q = searchQuery.toLowerCase();
      return (
        String(item.pmbid || "").toLowerCase().includes(q) || 
        String(item.tokenid || "").toLowerCase().includes(q) ||
        String(item.bayarafiliasiid || "").toLowerCase().includes(q)
      );
    });
  };

  // Get UI Status badges
  const renderStatusBadge = (statusValue, transactionStatus) => {
    if (statusValue === "Y") {
      return <span className="badge bg-success"><FaCheckCircle className="me-1" /> Lunas / Selesai</span>;
    }
    if (statusValue === "P" || transactionStatus === "pending") {
      return <span className="badge bg-warning text-dark"><FaClock className="me-1" /> Pending / Menunggu</span>;
    }
    if (["expire", "cancel", "deny"].includes(transactionStatus)) {
      return <span className="badge bg-danger"><FaTimesCircle className="me-1" /> Gagal ({transactionStatus})</span>;
    }
    return <span className="badge bg-secondary">Belum Bayar</span>;
  };

  // Pagination Logic
  const getPagedData = (dataList) => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    return dataList.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  };

  const totalPages = (dataList) => {
    return Math.ceil(dataList.length / ITEMS_PER_PAGE);
  };

  const renderPagination = (dataList) => {
    const count = totalPages(dataList);
    if (count <= 1) return null;
    return (
      <nav className="mt-3">
        <ul className="pagination pagination-sm justify-content-center">
          <li className={`page-item ${currentPage === 1 ? "disabled" : ""}`}>
            <button className="page-link" onClick={() => setCurrentPage(currentPage - 1)}>Sebelumnya</button>
          </li>
          {[...Array(count).keys()].map((p) => (
            <li key={p} className={`page-item ${currentPage === p + 1 ? "active" : ""}`}>
              <button className="page-link" onClick={() => setCurrentPage(p + 1)}>{p + 1}</button>
            </li>
          ))}
          <li className={`page-item ${currentPage === count ? "disabled" : ""}`}>
            <button className="page-link" onClick={() => setCurrentPage(currentPage + 1)}>Berikutnya</button>
          </li>
        </ul>
      </nav>
    );
  };

  // Compute metrics for overview cards
  const getOverviewMetrics = () => {
    const settledMaba = students.filter(s => s.SudahBayar === "Y" || s.sudahbayar === "Y");
    const pendingMaba = students.filter(s => s.SudahBayar === "P" || s.sudahbayar === "P");
    const failedMaba = students.filter(s => ["expire", "cancel", "deny"].includes(s.transaction_status));
    
    // Sum of amounts from the 'bayar' log collection
    const totalRev = bayarLogs
      .filter(l => l.keterangan === "Bayar" || l.jenisbayar === "D")
      .reduce((sum, item) => sum + Number(item.jumlah || 0), 0);

    return {
      totalRevenue: totalRev,
      settledCount: settledMaba.length,
      pendingCount: pendingMaba.length,
      failedCount: failedMaba.length
    };
  };

  const metrics = getOverviewMetrics();

  return (
    <div className="container-fluid py-4" style={{ fontFamily: "'Inter', sans-serif" }}>
      {/* Title Header */}
      <div className="d-flex align-items-center justify-content-between mb-4">
        <div>
          <h1 className="h3 mb-1 text-dark fw-bold">Verifikasi Pembayaran Midtrans</h1>
          <p className="text-muted mb-0 small">
            Manajemen verifikasi callback, status pembayaran real-time, pencatatan log transaksi, dan afiliasi saldo.
          </p>
        </div>
        <div className="text-end text-muted small">
          <span className="badge bg-light text-dark border p-2">
            <FaUserShield className="me-1 text-primary" /> Admin: <strong>{currentUser.username || "Sistem"}</strong>
          </span>
        </div>
      </div>

      {/* Overview Cards */}
      <div className="row g-3 mb-4">
        <div className="col-md-3">
          <div className="card border-0 shadow-sm rounded-3 h-100" style={{ background: "linear-gradient(135deg, #4f46e5, #6366f1)" }}>
            <div className="card-body text-white d-flex align-items-center">
              <div className="rounded-circle bg-white bg-opacity-20 p-3 me-3 text-white">
                <FaDollarSign size={24} />
              </div>
              <div>
                <small className="text-white-50 d-block text-uppercase fw-bold" style={{ fontSize: "10px", letterSpacing: "0.5px" }}>Total Pendapatan</small>
                <h4 className="fw-bold mb-0" style={{ fontSize: "1.3rem" }}>{formatRupiah(metrics.totalRevenue)}</h4>
              </div>
            </div>
          </div>
        </div>
        <div className="col-md-3">
          <div className="card border-0 shadow-sm rounded-3 h-100" style={{ background: "linear-gradient(135deg, #10b981, #059669)" }}>
            <div className="card-body text-white d-flex align-items-center">
              <div className="rounded-circle bg-white bg-opacity-20 p-3 me-3 text-white">
                <FaCheckCircle size={24} />
              </div>
              <div>
                <small className="text-white-50 d-block text-uppercase fw-bold" style={{ fontSize: "10px", letterSpacing: "0.5px" }}>Pembayaran Lunas</small>
                <h4 className="fw-bold mb-0" style={{ fontSize: "1.4rem" }}>{metrics.settledCount} Siswa</h4>
              </div>
            </div>
          </div>
        </div>
        <div className="col-md-3">
          <div className="card border-0 shadow-sm rounded-3 h-100" style={{ background: "linear-gradient(135deg, #f59e0b, #d97706)" }}>
            <div className="card-body text-white d-flex align-items-center">
              <div className="rounded-circle bg-white bg-opacity-20 p-3 me-3 text-white">
                <FaClock size={24} />
              </div>
              <div>
                <small className="text-white-50 d-block text-uppercase fw-bold" style={{ fontSize: "10px", letterSpacing: "0.5px" }}>Menunggu Pembayaran</small>
                <h4 className="fw-bold mb-0" style={{ fontSize: "1.4rem" }}>{metrics.pendingCount} Transaksi</h4>
              </div>
            </div>
          </div>
        </div>
        <div className="col-md-3">
          <div className="card border-0 shadow-sm rounded-3 h-100" style={{ background: "linear-gradient(135deg, #ef4444, #dc2626)" }}>
            <div className="card-body text-white d-flex align-items-center">
              <div className="rounded-circle bg-white bg-opacity-20 p-3 me-3 text-white">
                <FaTimesCircle size={24} />
              </div>
              <div>
                <small className="text-white-50 d-block text-uppercase fw-bold" style={{ fontSize: "10px", letterSpacing: "0.5px" }}>Kedaluwarsa/Batal</small>
                <h4 className="fw-bold mb-0" style={{ fontSize: "1.4rem" }}>{metrics.failedCount} Transaksi</h4>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs Layout */}
      <ul className="nav nav-tabs border-bottom-0 mb-3" style={{ fontSize: "14px" }}>
        <li className="nav-item">
          <button 
            className={`nav-link border-0 fw-semibold px-4 py-2 me-1 rounded-top-3 ${activeTab === "maba" ? "active bg-white shadow-sm text-primary" : "text-secondary"}`}
            onClick={() => { setActiveTab("maba"); setCurrentPage(1); }}
          >
            <FaList className="me-1" /> Transaksi Pendaftar (Maba)
          </button>
        </li>
        <li className="nav-item">
          <button 
            className={`nav-link border-0 fw-semibold px-4 py-2 me-1 rounded-top-3 ${activeTab === "token" ? "active bg-white shadow-sm text-primary" : "text-secondary"}`}
            onClick={() => { setActiveTab("token"); setCurrentPage(1); }}
          >
            <FaSync className="me-1" /> Transaksi Pembelian Token
          </button>
        </li>
        <li className="nav-item">
          <button 
            className={`nav-link border-0 fw-semibold px-4 py-2 me-1 rounded-top-3 ${activeTab === "log_bayar" ? "active bg-white shadow-sm text-primary" : "text-secondary"}`}
            onClick={() => { setActiveTab("log_bayar"); setCurrentPage(1); }}
          >
            <FaHistory className="me-1" /> Log Pembayaran (bayar)
          </button>
        </li>
        <li className="nav-item">
          <button 
            className={`nav-link border-0 fw-semibold px-4 py-2 rounded-top-3 ${activeTab === "log_afiliasi" ? "active bg-white shadow-sm text-primary" : "text-secondary"}`}
            onClick={() => { setActiveTab("log_afiliasi"); setCurrentPage(1); }}
          >
            <FaHistory className="me-1" /> Log Afiliasi (bayar_afiliasi)
          </button>
        </li>
      </ul>

      {/* Search and Filters Card */}
      <div className="card border-0 shadow-sm rounded-3 mb-4">
        <div className="card-body p-3">
          <div className="row g-2 align-items-center">
            {/* Search Input */}
            <div className="col-md-5">
              <div className="input-group input-group-sm">
                <span className="input-group-text bg-white border-end-0">
                  <FaSearch className="text-muted" />
                </span>
                <input
                  type="text"
                  className="form-control form-control-sm border-start-0 ps-0"
                  placeholder={
                    activeTab === "maba" ? "Cari berdasarkan Nama, PMBID, atau Reference ID..." :
                    activeTab === "token" ? "Cari berdasarkan Token ID atau Nama Pembeli..." : "Cari berdasarkan PMBID / Token ID..."
                  }
                  value={searchQuery}
                  onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
                />
              </div>
            </div>

            {/* Status Filter (only shown on transaction tabs) */}
            {(activeTab === "maba" || activeTab === "token") && (
              <div className="col-md-3">
                <select
                  className="form-select form-select-sm"
                  value={statusFilter}
                  onChange={(e) => { setStatusFilter(e.target.value); setCurrentPage(1); }}
                >
                  <option value="">Semua Status Pembayaran</option>
                  <option value="settlement">Lunas / Settlement</option>
                  <option value="pending">Tertunda / Pending</option>
                  <option value="not_paid">Belum Bayar</option>
                  {activeTab === "maba" && <option value="failed">Gagal / Expired</option>}
                </select>
              </div>
            )}

            {/* Clear Filter Button */}
            <div className="col-md-2">
              <button 
                className="btn btn-outline-secondary btn-sm w-100" 
                onClick={() => { setSearchQuery(""); setStatusFilter(""); setCurrentPage(1); }}
              >
                Reset Filter
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Content Area */}
      <div className="card border-0 shadow-sm rounded-3">
        <div className="card-body p-0">
          {loading ? (
            <div className="text-center py-5">
              <div className="spinner-border text-primary" role="status">
                <span className="visually-hidden">Loading...</span>
              </div>
              <p className="text-muted mt-2 small">Memuat data, harap tunggu...</p>
            </div>
          ) : (
            <div className="table-responsive">
              {/* TAB 1: TRANSAKSI MAHASISWA */}
              {activeTab === "maba" && (
                <>
                  <table className="table table-hover align-middle mb-0" style={{ fontSize: "13px" }}>
                    <thead className="table-light text-uppercase text-secondary" style={{ fontSize: "11px" }}>
                      <tr>
                        <th className="ps-4 py-3">PMBID & Reference ID</th>
                        <th className="py-3">Nama Lengkap</th>
                        <th className="py-3">Metode / ID Transaksi</th>
                        <th className="py-3">Nominal Biaya</th>
                        <th className="py-3">Status</th>
                        <th className="py-3">Tanggal Token</th>
                        <th className="py-3 text-center pe-4" style={{ width: "240px" }}>Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {getFilteredMaba().length === 0 ? (
                        <tr>
                          <td colSpan="7" className="text-center py-5 text-muted">
                            Tidak ada transaksi pendaftar mahasiswa baru ditemukan.
                          </td>
                        </tr>
                      ) : (
                        getPagedData(getFilteredMaba()).map((item) => (
                          <tr key={item.id}>
                            <td className="ps-4 py-3">
                              <span className="fw-bold text-dark d-block">{item.pmbid || item.id}</span>
                              <span className="text-muted small" style={{ fontSize: "11px" }}>
                                Ref: {item.ReferenceID || item.referenceid || "N/A"}
                              </span>
                            </td>
                            <td className="py-3">
                              <span className="fw-medium text-dark">{item.Nama || "Nama Tidak Diisi"}</span>
                              <span className="text-muted d-block small" style={{ fontSize: "11px" }}>{item.Email || "-"}</span>
                            </td>
                            <td className="py-3">
                              <span className="text-capitalize text-dark d-block">
                                {item.payment_type || "N/A"}
                              </span>
                              <span className="text-muted small" style={{ fontSize: "11px" }}>
                                TrxID: {item.TrxID || item.trxid || "-"}
                              </span>
                            </td>
                            <td className="py-3 fw-bold text-primary">
                              {formatRupiah(item.BiayaDaftar || item.biayadaftar)}
                            </td>
                            <td className="py-3">
                              {renderStatusBadge(item.SudahBayar || item.sudahbayar, item.transaction_status)}
                            </td>
                            <td className="py-3 text-muted">
                              {formatDate(item.WaktuSnapToken || item.waktusnaptoken)}
                            </td>
                            <td className="py-3 pe-4 text-center">
                              <div className="d-flex justify-content-center gap-1">
                                <button
                                  className="btn btn-outline-primary btn-sm px-2 py-1"
                                  style={{ fontSize: "11px" }}
                                  title="Sinkronisasi Status Midtrans"
                                  onClick={() => handleSyncStatus(item, "maba")}
                                  disabled={!(item.ReferenceID || item.referenceid)}
                                >
                                  <FaSync className="me-1" /> Sync Midtrans
                                </button>
                                {(item.SudahBayar !== "Y" && item.sudahbayar !== "Y") && (
                                  <button
                                    className="btn btn-success btn-sm px-2 py-1 text-white"
                                    style={{ fontSize: "11px" }}
                                    title="Verifikasi Manual"
                                    onClick={() => handleManualVerification(item, "maba")}
                                  >
                                    <FaCheckCircle className="me-1" /> Lunas Manual
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                  {renderPagination(getFilteredMaba())}
                </>
              )}

              {/* TAB 2: TRANSAKSI TOKENS */}
              {activeTab === "token" && (
                <>
                  <table className="table table-hover align-middle mb-0" style={{ fontSize: "13px" }}>
                    <thead className="table-light text-uppercase text-secondary" style={{ fontSize: "11px" }}>
                      <tr>
                        <th className="ps-4 py-3">Token ID (Order ID)</th>
                        <th className="py-3">Nama & Kontak Pembeli</th>
                        <th className="py-3">ID Transaksi</th>
                        <th className="py-3">Potongan</th>
                        <th className="py-3">Status</th>
                        <th className="py-3">Tanggal Dibuat</th>
                        <th className="py-3 text-center pe-4" style={{ width: "240px" }}>Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {getFilteredTokens().length === 0 ? (
                        <tr>
                          <td colSpan="7" className="text-center py-5 text-muted">
                            Tidak ada data transaksi pembelian token ditemukan.
                          </td>
                        </tr>
                      ) : (
                        getPagedData(getFilteredTokens()).map((item) => (
                          <tr key={item.id}>
                            <td className="ps-4 py-3 font-monospace fw-bold text-dark">
                              {item.tokenid || item.id}
                            </td>
                            <td className="py-3">
                              <span className="fw-medium text-dark d-block">{item.nama || "Pembelian Anonim"}</span>
                              <span className="text-muted small" style={{ fontSize: "11px" }}>
                                {item.telepon || "-"} {item.email ? `(${item.email})` : ""}
                              </span>
                            </td>
                            <td className="py-3 text-muted">
                              {item.TrxID || item.trxid || "-"}
                            </td>
                            <td className="py-3 text-danger">
                              {formatRupiah(item.potongan)}
                            </td>
                            <td className="py-3">
                              {(item.Status === "N" || item.status === "N") ? (
                                <span className="badge bg-success"><FaCheckCircle className="me-1" /> Aktif / Lunas</span>
                              ) : (
                                <span className="badge bg-warning text-dark"><FaClock className="me-1" /> Tertahan / Belum Bayar</span>
                              )}
                            </td>
                            <td className="py-3 text-muted">
                              {formatDate(item.tanggalbuat)}
                            </td>
                            <td className="py-3 pe-4 text-center">
                              <div className="d-flex justify-content-center gap-1">
                                <button
                                  className="btn btn-outline-primary btn-sm px-2 py-1"
                                  style={{ fontSize: "11px" }}
                                  title="Sinkronisasi Status Midtrans"
                                  onClick={() => handleSyncStatus(item, "token")}
                                >
                                  <FaSync className="me-1" /> Sync Midtrans
                                </button>
                                {(item.Status !== "N" && item.status !== "N") && (
                                  <button
                                    className="btn btn-success btn-sm px-2 py-1 text-white"
                                    style={{ fontSize: "11px" }}
                                    title="Verifikasi Manual"
                                    onClick={() => handleManualVerification(item, "token")}
                                  >
                                    <FaCheckCircle className="me-1" /> Lunas Manual
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                  {renderPagination(getFilteredTokens())}
                </>
              )}

              {/* TAB 3: LOG PEMBAYARAN */}
              {activeTab === "log_bayar" && (
                <>
                  <table className="table table-hover align-middle mb-0" style={{ fontSize: "13px" }}>
                    <thead className="table-light text-uppercase text-secondary" style={{ fontSize: "11px" }}>
                      <tr>
                        <th className="ps-4 py-3">Bayar ID</th>
                        <th className="py-3">PMBID</th>
                        <th className="py-3">Token ID</th>
                        <th className="py-3">Nominal Bayar</th>
                        <th className="py-3">Jenis / Ket</th>
                        <th className="py-3">Tanggal Dibuat</th>
                        <th className="py-3 pe-4">Pembuat</th>
                      </tr>
                    </thead>
                    <tbody>
                      {getFilteredBayar().length === 0 ? (
                        <tr>
                          <td colSpan="7" className="text-center py-5 text-muted">
                            Belum ada log pembayaran tersimpan.
                          </td>
                        </tr>
                      ) : (
                        getPagedData(getFilteredBayar()).map((item) => (
                          <tr key={item.id}>
                            <td className="ps-4 py-3 text-dark fw-bold font-monospace">{item.bayarid}</td>
                            <td className="py-3 text-dark">{item.pmbid}</td>
                            <td className="py-3 font-monospace">{item.tokenid || "-"}</td>
                            <td className="py-3 fw-bold text-success">{formatRupiah(item.jumlah)}</td>
                            <td className="py-3">
                              <span className={`badge ${item.jenisbayar === "D" ? "bg-info" : "bg-secondary"}`}>
                                {item.jenisbayar || "D"}
                              </span>
                              <span className="ms-1 text-dark fw-medium">{item.keterangan || "Bayar"}</span>
                            </td>
                            <td className="py-3 text-muted">{formatDate(item.tanggalbuat)}</td>
                            <td className="py-3 pe-4 text-muted small">{item.loginbuat || "System"}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                  {renderPagination(getFilteredBayar())}
                </>
              )}

              {/* TAB 4: LOG KOMISI AFILIASI */}
              {activeTab === "log_afiliasi" && (
                <>
                  <table className="table table-hover align-middle mb-0" style={{ fontSize: "13px" }}>
                    <thead className="table-light text-uppercase text-secondary" style={{ fontSize: "11px" }}>
                      <tr>
                        <th className="ps-4 py-3">Afiliasi ID</th>
                        <th className="py-3">PMBID</th>
                        <th className="py-3">Token ID</th>
                        <th className="py-3">Saldo Komisi</th>
                        <th className="py-3">Jenis / Ket</th>
                        <th className="py-3">Tanggal Dibuat</th>
                        <th className="py-3 pe-4">Pembuat</th>
                      </tr>
                    </thead>
                    <tbody>
                      {getFilteredAfiliasi().length === 0 ? (
                        <tr>
                          <td colSpan="7" className="text-center py-5 text-muted">
                            Belum ada log saldo komisi afiliasi tersimpan.
                          </td>
                        </tr>
                      ) : (
                        getPagedData(getFilteredAfiliasi()).map((item) => (
                          <tr key={item.id}>
                            <td className="ps-4 py-3 text-dark fw-bold font-monospace">{item.bayarafiliasiid}</td>
                            <td className="py-3 text-dark">{item.pmbid}</td>
                            <td className="py-3 font-monospace">{item.tokenid}</td>
                            <td className="py-3 fw-bold text-primary">{formatRupiah(item.jumlahsaldo)}</td>
                            <td className="py-3">
                              <span className="badge bg-secondary">{item.jenisbayar || "S"}</span>
                              <span className="ms-1 text-dark fw-medium">{item.keterangan || "Bayar"}</span>
                            </td>
                            <td className="py-3 text-muted">{formatDate(item.tanggalbuat)}</td>
                            <td className="py-3 pe-4 text-muted small">{item.loginbuat || "System"}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                  {renderPagination(getFilteredAfiliasi())}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
