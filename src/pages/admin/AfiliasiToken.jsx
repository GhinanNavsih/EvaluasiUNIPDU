import { useEffect, useState } from "react";
import { collection, getDocs, setDoc, updateDoc, doc } from "firebase/firestore";
import { db } from "../../firebase/config";
import Swal from "sweetalert2";

const generateTokenAffID = () => {
  return "TKNAFF" + Math.floor(10000 + Math.random() * 90000);
};

export default function AfiliasiToken() {
  const [tokenAffList, setTokenAffList] = useState([]);
  const [pmbList, setPmbList] = useState([]);
  const [bayarList, setBayarList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 6;

  // View state: "periode" (main list) or "daftarafiliator" (active afiliator report)
  const [viewMode, setViewMode] = useState("periode");

  // Search & Filter
  const [search, setSearch] = useState("");

  // Modal visibility states
  const [showFormModal, setShowFormModal] = useState(false);
  const [showPayoutModal, setShowPayoutModal] = useState(false);

  // Active item for payout or edit
  const [selectedItem, setSelectedItem] = useState(null);

  // Form States using lowercase keys to match database schema
  const [form, setForm] = useState({
    tokenid: "",
    id: "", // NIM/KTP Afiliator
    nama: "",
    alamat: "",
    telepon: "",
    email: "",
    norekening: "",
    namabank: "",
    potongan: 0,
  });

  const [isEditMode, setIsEditMode] = useState(false);

  // Payout Form States (lowercase)
  const [payoutForm, setPayoutForm] = useState({
    jumlahbayar: "",
    bank: "",
    tanggalbayar: "",
  });

  const currentUser = JSON.parse(localStorage.getItem("adminUser")) || {};

  const loadData = async () => {
    try {
      setLoading(true);
      
      // 1. Fetch token_afiliasi
      const affSnap = await getDocs(collection(db, "token_afiliasi"));
      const affData = affSnap.docs.map((doc) => ({
        ...doc.data(),
        docId: doc.id, // Store doc ID separately to prevent overwriting NIM/KTP "id" field
      }));
      setTokenAffList(affData);

      // 2. Fetch pmb (for counting registered students)
      const pmbSnap = await getDocs(collection(db, "pmb"));
      const pmbData = pmbSnap.docs.map((doc) => doc.data());
      setPmbList(pmbData);

      // 3. Fetch bayar_afiliasi (for calculating saldos & payouts)
      const bayarSnap = await getDocs(collection(db, "bayar_afiliasi"));
      const bayarData = bayarSnap.docs.map((doc) => doc.data());
      setBayarList(bayarData);

    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal memuat data: " + error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // --- REKAP CALCULATIONS (CLIENT SIDE) ---
  const getRekapMhswCount = (tokenid) => {
    return pmbList.filter(
      (p) => (p.tokenid === tokenid || p.TokenID === tokenid) && (p.na || p.NA || "N") !== "Y"
    ).length;
  };

  const getRekapSaldo = (tokenid) => {
    return bayarList
      .filter((b) => b.tokenid === tokenid && (b.na || "N") !== "Y")
      .reduce((sum, b) => sum + (Number(b.jumlahsaldo || 0) - Number(b.jumlahbayar || 0)), 0);
  };

  const getRekapTerbayar = (tokenid) => {
    return bayarList
      .filter((b) => b.tokenid === tokenid && (b.na || "N") !== "Y")
      .reduce((sum, b) => sum + Number(b.jumlahbayar || 0), 0);
  };

  // --- SORT DATA BY SALDO DESC, TANGGALBUAT DESC ---
  const getSortedData = (dataList) => {
    return [...dataList].sort((a, b) => {
      const saldoA = getRekapSaldo(a.tokenid);
      const saldoB = getRekapSaldo(b.tokenid);
      if (saldoB !== saldoA) return saldoB - saldoA;
      
      const timeA = a.tanggalbuat?.seconds || 0;
      const timeB = b.tanggalbuat?.seconds || 0;
      return timeB - timeA;
    });
  };

  const handleOpenAdd = () => {
    setIsEditMode(false);
    setForm({
      tokenid: generateTokenAffID(),
      id: "",
      nama: "",
      alamat: "",
      telepon: "",
      email: "",
      norekening: "",
      namabank: "",
      potongan: 0,
    });
    setShowFormModal(true);
  };

  const handleOpenEdit = (item) => {
    setIsEditMode(true);
    setSelectedItem(item);
    setForm({
      tokenid: item.tokenid || "",
      id: item.id || "",
      nama: item.nama || "",
      alamat: item.alamat || "",
      telepon: item.telepon || "",
      email: item.email || "",
      norekening: item.norekening || "",
      namabank: item.namabank || "",
      potongan: item.potongan || 0,
    });
    setShowFormModal(true);
  };

  // --- SAVE / UPDATE AFILIATOR ---
  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.id || !form.nama.trim()) {
      Swal.fire("Peringatan", "ID Afiliator dan Nama wajib diisi", "warning");
      return;
    }

    try {
      const editor = currentUser.username || "admin";

      if (isEditMode && selectedItem) {
        // Edit Mode
        const docRef = doc(db, "token_afiliasi", selectedItem.docId);
        await updateDoc(docRef, {
          id: form.id,
          nama: form.nama.trim(),
          alamat: form.alamat.trim(),
          telepon: form.telepon,
          email: form.email.trim(),
          norekening: form.norekening.trim(),
          namabank: form.namabank.trim(),
          potongan: Number(form.potongan || 0),
          loginedit: editor,
          tanggaledit: new Date(),
        });
        Swal.fire("Berhasil", "Data afiliator berhasil diperbarui", "success");
      } else {
        // Tambah Mode
        const payload = {
          tokenid: form.tokenid,
          id: form.id,
          nama: form.nama.trim(),
          alamat: form.alamat.trim(),
          telepon: form.telepon,
          email: form.email.trim(),
          norekening: form.norekening.trim(),
          namabank: form.namabank.trim(),
          potongan: Number(form.potongan || 0),
          na: "N", // Default active
          loginbuat: editor,
          tanggalbuat: new Date(),
          saldo: 0,
          penarikan: 0,
          kodeid: "SISFO",
        };
        await setDoc(doc(db, "token_afiliasi", form.tokenid), payload);
        Swal.fire("Berhasil", "Afiliator baru berhasil ditambahkan", "success");
      }

      setShowFormModal(false);
      loadData();
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal menyimpan data: " + error.message, "error");
    }
  };

  // --- TOGGLE STATUS HANDLER ---
  const toggleActiveStatus = async (item) => {
    const currentNa = item.na || "N";
    const newNa = currentNa === "Y" ? "N" : "Y";

    try {
      const docRef = doc(db, "token_afiliasi", item.docId);
      await updateDoc(docRef, {
        na: newNa,
      });

      Swal.fire({
        title: "Berhasil",
        text: `Status Afiliator diubah menjadi ${newNa === "Y" ? "Tidak Aktif" : "Aktif"}`,
        icon: "success",
        timer: 1500,
        showConfirmButton: false,
      });
      loadData();
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal mengubah status: " + error.message, "error");
    }
  };

  // --- PAYOUT (TRANSFER) HANDLER ---
  const handleOpenPayout = (item) => {
    setSelectedItem(item);
    setPayoutForm({
      jumlahbayar: "",
      bank: "",
      tanggalbayar: "",
    });
    setShowPayoutModal(true);
  };

  const handleSavePayout = async (e) => {
    e.preventDefault();
    if (!payoutForm.jumlahbayar || !payoutForm.bank.trim() || !payoutForm.tanggalbayar) {
      Swal.fire("Peringatan", "Semua field pembayaran wajib diisi", "warning");
      return;
    }

    try {
      const editor = currentUser.username || "admin";
      // Generate standard random document name for bayar_afiliasi
      const newBayarId = "BYR" + Date.now() + "_" + Math.random().toString(36).substring(2, 9).toUpperCase();

      const payload = {
        bayarafiliasiid: newBayarId,
        tokenid: selectedItem.tokenid,
        pmbid: selectedItem.tokenid, // Matches PHP logic: $data['PMBID'] = $_REQUEST['TokenID']
        jumlahbayar: Number(payoutForm.jumlahbayar),
        jumlahsaldo: 0,
        bank: payoutForm.bank.trim(),
        tanggalbayar: payoutForm.tanggalbayar,
        jenisbayar: "B", // Type payout
        na: "N",
        loginbuat: editor,
        tanggalbuat: new Date(),
        keterangan: "Bayar Payout Transfer",
        kodeid: "SISFO",
      };

      await setDoc(doc(db, "bayar_afiliasi", newBayarId), payload);
      Swal.fire("Berhasil", "Pembayaran transfer berhasil disimpan", "success");
      setShowPayoutModal(false);
      loadData();
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal memproses pembayaran: " + error.message, "error");
    }
  };

  // --- FILTERED DATA LIST ---
  const filteredData = tokenAffList.filter((item) => {
    // 1. Filter by KodeID === "SISFO"
    if (item.kodeid !== "SISFO") return false;

    // 2. Filter by search query (tokenid or nama)
    if (search.trim()) {
      const query = search.toLowerCase();
      const tknId = String(item.tokenid || "").toLowerCase();
      const affNama = String(item.nama || "").toLowerCase();
      if (!tknId.includes(query) && !affNama.includes(query)) return false;
    }

    return true;
  });

  // Split active / inactive for button counters
  const activeCount = tokenAffList.filter(
    (item) => item.kodeid === "SISFO" && (item.na || "N") !== "Y"
  ).length;

  const inactiveCount = tokenAffList.filter(
    (item) => item.kodeid === "SISFO" && (item.na || "N") === "Y"
  ).length;

  // Active Afiliators list for "daftarafiliator" view
  const activeAfiliators = filteredData.filter((item) => (item.na || "N") !== "Y");

  // Sorted list for main table and active table
  const sortedMainData = getSortedData(filteredData);
  const sortedActiveData = getSortedData(activeAfiliators);

  // Pagination calculation
  const currentList = viewMode === "periode" ? sortedMainData : sortedActiveData;
  const totalPages = Math.ceil(currentList.length / ITEMS_PER_PAGE);
  const indexOfLastItem = currentPage * ITEMS_PER_PAGE;
  const indexOfFirstItem = indexOfLastItem - ITEMS_PER_PAGE;
  const currentItems = currentList.slice(indexOfFirstItem, indexOfLastItem);

  const handlePageChange = (pageNumber) => {
    if (pageNumber >= 1 && pageNumber <= totalPages) {
      setCurrentPage(pageNumber);
    }
  };

  const getPageNumbers = () => {
    const pages = [];
    pages.push(1);
    if (currentPage > 3) {
      pages.push("...");
    }
    const start = Math.max(2, currentPage - 1);
    const end = Math.min(totalPages - 1, currentPage + 1);
    for (let i = start; i <= end; i++) {
      if (!pages.includes(i)) {
        pages.push(i);
      }
    }
    if (currentPage < totalPages - 2) {
      pages.push("...");
    }
    if (totalPages > 1 && !pages.includes(totalPages)) {
      pages.push(totalPages);
    }
    return pages;
  };

  const formatIndonesiaDate = (timestamp) => {
    if (!timestamp) return "-";
    try {
      const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp.seconds * 1000);
      const dd = String(date.getDate()).padStart(2, "0");
      const mm = String(date.getMonth() + 1).padStart(2, "0");
      const yyyy = date.getFullYear();
      return `${dd}/${mm}/${yyyy}`;
    } catch (e) {
      return "-";
    }
  };

  return (
    <div className="container-fluid">
      <h1 className="mb-4 fs-3">Kode Afiliasi Pendaftaran PMB</h1>

      {/* HEADER CONTROL PANEL */}
      <div className="card shadow-sm border-0 mb-4">
        <div className="card-body">
          <div className="row g-2 align-items-center">
            {/* Buttons */}
            <div className="col-lg-6 d-flex flex-wrap gap-1">
              <button className="btn btn-info btn-sm text-white" onClick={handleOpenAdd}>
                <i className="fa fa-plus"></i> Tambah
              </button>
              <button
                className={`btn btn-sm ${viewMode === "daftarafiliator" ? "btn-success" : "btn-outline-success"}`}
                onClick={() => {
                  setViewMode("daftarafiliator");
                  setCurrentPage(1);
                }}
              >
                <i className="fa fa-eye"></i> {activeCount} Afiliator Aktif
              </button>
              <button
                className="btn btn-outline-danger btn-sm"
                onClick={() => {
                  setViewMode("periode");
                  setCurrentPage(1);
                }}
              >
                <i className="fa fa-eye-slash"></i> {inactiveCount} Afiliator Belum Aktif
              </button>
            </div>

            {/* Search filter input */}
            <div className="col-lg-5">
              <input
                type="text"
                className="form-control form-control-sm"
                placeholder="TOKEN / NAMA AFILIATOR"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }}
              />
            </div>

            {/* Clear filter */}
            <div className="col-lg-1">
              <button
                className="btn btn-outline-secondary btn-sm w-100"
                onClick={() => {
                  setSearch("");
                  setViewMode("periode");
                  setCurrentPage(1);
                }}
              >
                Reset
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* MODAL TAMBAH / EDIT AFILIATOR */}
      {showFormModal && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-lg modal-dialog-centered">
            <div className="modal-content border-0 shadow">
              <div className="modal-header admin-modal-header text-white">
                <h5 className="modal-title">
                  {isEditMode ? "Edit Data Afiliator" : "Tambah Afiliator Baru"}
                </h5>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  onClick={() => setShowFormModal(false)}
                ></button>
              </div>
              <form onSubmit={handleSave}>
                <div className="modal-body">
                  <div className="row">
                    {/* Kode Token */}
                    <div className="col-md-6 mb-3">
                      <label className="form-label fw-semibold">Kode Token</label>
                      <input
                        type="text"
                        className="form-control bg-light"
                        value={form.tokenid}
                        readOnly
                      />
                    </div>

                    {/* NIM/KTP */}
                    <div className="col-md-6 mb-3">
                      <label className="form-label fw-semibold">NIM/KTP Afiliator</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="NIM / KTP"
                        value={form.id}
                        onChange={(e) => setForm({ ...form, id: e.target.value })}
                        required
                      />
                    </div>

                    {/* Nama */}
                    <div className="col-12 mb-3">
                      <label className="form-label fw-semibold">Nama Afiliator</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="Nama Lengkap"
                        value={form.nama}
                        onChange={(e) => setForm({ ...form, nama: e.target.value })}
                        required
                      />
                    </div>

                    {/* Alamat */}
                    <div className="col-12 mb-3">
                      <label className="form-label fw-semibold">Alamat</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="Alamat Lengkap"
                        value={form.alamat}
                        onChange={(e) => setForm({ ...form, alamat: e.target.value })}
                      />
                    </div>

                    {/* Telepon & Email */}
                    <div className="col-md-6 mb-3">
                      <label className="form-label fw-semibold">Telepon</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="Nomor Telepon"
                        value={form.telepon}
                        onChange={(e) => setForm({ ...form, telepon: e.target.value })}
                      />
                    </div>
                    <div className="col-md-6 mb-3">
                      <label className="form-label fw-semibold">Email</label>
                      <input
                        type="email"
                        className="form-control"
                        placeholder="Alamat Email"
                        value={form.email}
                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                      />
                    </div>

                    {/* No Rekening & Bank */}
                    <div className="col-md-6 mb-3">
                      <label className="form-label fw-semibold">Nomor Rekening</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="Nomor Rekening"
                        value={form.norekening}
                        onChange={(e) => setForm({ ...form, norekening: e.target.value })}
                      />
                    </div>
                    <div className="col-md-6 mb-3">
                      <label className="form-label fw-semibold">Nama Bank</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="Nama Bank"
                        value={form.namabank}
                        onChange={(e) => setForm({ ...form, namabank: e.target.value })}
                      />
                    </div>

                    {/* Potongan */}
                    <div className="col-12 mb-3">
                      <label className="form-label fw-semibold">Potongan Pendaftaran</label>
                      <div className="input-group">
                        <span className="input-group-text">Rp.</span>
                        <input
                          type="text"
                          className="form-control"
                          placeholder="Potongan Biaya"
                          value={form.potongan}
                          onChange={(e) =>
                            setForm({ ...form, potongan: e.target.value.replace(/[^0-9]/g, "") })
                          }
                        />
                      </div>
                    </div>
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-secondary" onClick={() => setShowFormModal(false)}>
                    Batal
                  </button>
                  <button type="submit" className="btn btn-primary">
                    Simpan
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* MODAL PEMBAYARAN TRANSFER (PAYOUT) */}
      {showPayoutModal && selectedItem && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content border-0 shadow">
              <div className="modal-header admin-modal-header text-white">
                <h5 className="modal-title">Data Pembayaran Afiliator</h5>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  onClick={() => setShowPayoutModal(false)}
                ></button>
              </div>
              <form onSubmit={handleSavePayout}>
                <div className="modal-body">
                  <div className="mb-3">
                    <label className="form-label fw-semibold">Jumlah Bayar *</label>
                    <div className="input-group">
                      <span className="input-group-text">Rp.</span>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="Jumlah Transfer"
                        value={payoutForm.jumlahbayar}
                        onChange={(e) =>
                          setPayoutForm({ ...payoutForm, jumlahbayar: e.target.value.replace(/[^0-9]/g, "") })
                        }
                        required
                      />
                    </div>
                  </div>

                  <div className="mb-3">
                    <label className="form-label fw-semibold">Bank Transfer *</label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="Nama Bank Transfer"
                      value={payoutForm.bank}
                      onChange={(e) => setPayoutForm({ ...payoutForm, bank: e.target.value })}
                      required
                    />
                  </div>

                  <div className="mb-3">
                    <label className="form-label fw-semibold">Tanggal Transfer *</label>
                    <input
                      type="date"
                      className="form-control"
                      value={payoutForm.tanggalbayar}
                      onChange={(e) => setPayoutForm({ ...payoutForm, tanggalbayar: e.target.value })}
                      required
                    />
                  </div>

                  <hr />
                  <h6 className="fw-bold mb-2">Riwayat Pembayaran:</h6>
                  <div style={{ maxHeight: "150px", overflowY: "auto" }}>
                    {bayarList.filter(b => b.tokenid === selectedItem.tokenid && b.jenisbayar === "B").length === 0 ? (
                      <span className="text-muted small">Belum ada riwayat pembayaran transfer.</span>
                    ) : (
                      bayarList
                        .filter(b => b.tokenid === selectedItem.tokenid && b.jenisbayar === "B")
                        .map((b, i) => (
                          <div key={i} className="border-bottom py-1 small">
                            <span className="fw-semibold">Rp. {Number(b.jumlahbayar).toLocaleString("id-ID")}</span>
                            <span className="text-muted"> ({b.bank || "Transfer"})</span>
                            <span className="text-muted d-block">{formatIndonesiaDate(b.tanggalbuat)} : {b.keterangan}</span>
                          </div>
                        ))
                    )}
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => setShowPayoutModal(false)}>
                    Tutup
                  </button>
                  <button type="submit" className="btn btn-primary btn-sm">
                    Simpan
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* TABLE DATA DISPLAY */}
      <div className="card shadow-sm border-0">
        <div className="card-body p-0">
          <div className="table-responsive">
            {viewMode === "periode" ? (
              // 1. MAIN LIST VIEW
              <table className="table table-bordered table-striped table-hover align-middle mb-0">
                <thead className="table-dark">
                  <tr>
                    <th>Kode Afiliasi</th>
                    <th>Potongan Daftar</th>
                    <th>ID/Nama Afiliator</th>
                    <th>Bank</th>
                    <th>Rekap</th>
                    <th width="100" className="text-center">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan="6" className="text-center py-4">
                        Memuat data afiliasi...
                      </td>
                    </tr>
                  ) : currentItems.length === 0 ? (
                    <tr>
                      <td colSpan="6" className="text-center py-4">
                        Tidak ada data afiliasi ditemukan
                      </td>
                    </tr>
                  ) : (
                    currentItems.map((item) => {
                      const isActive = (item.na || "N") !== "Y";
                      const countMhsw = getRekapMhswCount(item.tokenid);
                      const valSaldo = getRekapSaldo(item.tokenid);
                      const valTerbayar = getRekapTerbayar(item.tokenid);

                      return (
                        <tr key={item.tokenid}>
                          {/* Kode Afiliasi */}
                          <td>
                            <div className="d-flex align-items-center">
                              <button
                                className="btn btn-primary btn-xs me-2"
                                style={{ padding: "2px 6px", fontSize: "11px" }}
                                onClick={() => handleOpenEdit(item)}
                                title="Edit Afiliator"
                              >
                                <i className="fa fa-key"></i>
                              </button>
                              <span className="fw-semibold">{item.tokenid}</span>
                            </div>
                          </td>

                          {/* Potongan */}
                          <td className="fw-semibold text-success">
                            Rp. {Number(item.potongan || 0).toLocaleString("id-ID")}
                          </td>

                          {/* Identitas */}
                          <td>
                            <small className="text-muted fw-bold d-block">{item.id || "-"}</small>
                            <span className="fw-semibold">{item.nama}</span>
                            <small className="text-muted d-block mt-1">
                              {item.telepon || "-"} <br /> {item.email || "-"}
                            </small>
                          </td>

                          {/* Bank */}
                          <td>
                            <span className="fw-semibold">{item.norekening || "-"}</span>
                            <small className="text-muted d-block fw-bold mt-1">
                              {item.namabank || "-"}
                            </small>
                          </td>

                          {/* Rekap */}
                          <td>
                            <div className="small">
                              <div><strong>Jumlah:</strong> {countMhsw} Mahasiswa</div>
                              <div><strong>Saldo:</strong> Rp. {valSaldo.toLocaleString("id-ID")}</div>
                              <div className="mb-2"><strong>Terbayar:</strong> Rp. {valTerbayar.toLocaleString("id-ID")}</div>
                              <button
                                type="button"
                                className="btn btn-primary btn-xs"
                                style={{ padding: "2px 6px", fontSize: "10px" }}
                                onClick={() => handleOpenPayout(item)}
                                title="Bayar Afiliator"
                              >
                                <i className="fa fa-money-bill-alt me-1"></i> Bayar
                              </button>
                            </div>
                          </td>

                          {/* Status */}
                          <td className="text-center">
                            <button
                              className={`btn btn-sm ${isActive ? "btn-success" : "btn-danger"}`}
                              onClick={() => toggleActiveStatus(item)}
                              title={isActive ? "Klik untuk menonaktifkan" : "Klik untuk mengaktifkan"}
                            >
                              {isActive ? "Aktif" : "Tidak Aktif"}
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            ) : (
              // 2. ACTIVE AFILIATORS REPORT VIEW (daftarafiliator)
              <table className="table table-bordered table-striped table-hover align-middle mb-0">
                <thead className="table-dark">
                  <tr>
                    <th>Kode Afiliasi</th>
                    <th>ID/Nama Afiliator</th>
                    <th>Jumlah Afiliasi</th>
                    <th>Jumlah Saldo</th>
                    <th width="100" className="text-center">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan="5" className="text-center py-4">
                        Memuat data laporan...
                      </td>
                    </tr>
                  ) : currentItems.length === 0 ? (
                    <tr>
                      <td colSpan="5" className="text-center py-4">
                        Tidak ada data laporan ditemukan
                      </td>
                    </tr>
                  ) : (
                    currentItems.map((item) => {
                      const countMhsw = getRekapMhswCount(item.tokenid);
                      const valSaldo = getRekapSaldo(item.tokenid);

                      return (
                        <tr key={item.tokenid}>
                          {/* Kode Afiliasi */}
                          <td>
                            <div className="d-flex align-items-center">
                              <span className="badge bg-secondary me-2">
                                <i className="fa fa-key"></i>
                              </span>
                              <span className="fw-semibold">{item.tokenid}</span>
                            </div>
                          </td>

                          {/* Identitas */}
                          <td>
                            <small className="text-muted fw-bold d-block">{item.id || "-"}</small>
                            <span className="fw-semibold">{item.nama}</span>
                          </td>

                          {/* Jumlah */}
                          <td className="fw-semibold text-primary">{countMhsw} Mahasiswa</td>

                          {/* Saldo */}
                          <td className="fw-semibold text-success">
                            Rp. {valSaldo.toLocaleString("id-ID")}
                          </td>

                          {/* Status */}
                          <td className="text-center">
                            <span className="badge bg-success">
                              <i className="fa fa-eye me-1"></i> Aktif
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* PAGINATION FOOTER */}
        {totalPages > 1 && (
          <div className="card-footer bg-white d-flex justify-content-between align-items-center py-3">
            <span className="text-muted" style={{ fontSize: "13px" }}>
              Menampilkan {indexOfFirstItem + 1} - {Math.min(indexOfLastItem, currentList.length)} dari {currentList.length} data
            </span>
            <nav>
              <ul className="pagination pagination-sm mb-0">
                {/* First Page */}
                <li className={`page-item ${currentPage === 1 ? "disabled" : ""}`}>
                  <button type="button" className="page-link" onClick={() => handlePageChange(1)} title="Halaman Pertama">
                    « First
                  </button>
                </li>
                {/* Previous Page */}
                <li className={`page-item ${currentPage === 1 ? "disabled" : ""}`}>
                  <button type="button" className="page-link" onClick={() => handlePageChange(currentPage - 1)}>
                    ‹ Prev
                  </button>
                </li>
                
                {/* Page Numbers */}
                {getPageNumbers().map((page, i) => (
                  <li
                    key={i}
                    className={`page-item ${page === currentPage ? "active" : ""} ${page === "..." ? "disabled" : ""}`}
                  >
                    <button
                      type="button"
                      className="page-link"
                      onClick={() => typeof page === "number" && handlePageChange(page)}
                      disabled={page === "..."}
                    >
                      {page}
                    </button>
                  </li>
                ))}

                {/* Next Page */}
                <li className={`page-item ${currentPage === totalPages ? "disabled" : ""}`}>
                  <button type="button" className="page-link" onClick={() => handlePageChange(currentPage + 1)}>
                    Next ›
                  </button>
                </li>
                {/* Last Page */}
                <li className={`page-item ${currentPage === totalPages ? "disabled" : ""}`}>
                  <button type="button" className="page-link" onClick={() => handlePageChange(totalPages)} title="Halaman Terakhir">
                    Last »
                  </button>
                </li>
              </ul>
            </nav>
          </div>
        )}
      </div>
    </div>
  );
}
