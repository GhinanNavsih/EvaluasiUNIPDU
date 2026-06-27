import { useEffect, useState } from "react";
import { collection, getDocs, setDoc, updateDoc, doc } from "firebase/firestore";
import { db } from "../../firebase/config";
import Swal from "sweetalert2";

const generateTokenID = () => {
  return "TKN" + Math.random().toString(36).substring(2, 11).toUpperCase();
};

export default function Token() {
  const [tokenList, setTokenList] = useState([]);
  const [periodeList, setPeriodeList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 6;

  // Search and Filter States
  const [filterStatus, setFilterStatus] = useState("");
  const [filterPeriode, setFilterPeriode] = useState("");
  const [filterSearch, setFilterSearch] = useState("");

  // Modal States
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [activeToken, setActiveToken] = useState(null);

  // Form States using lowercase keys to match database schema
  const [addForm, setAddForm] = useState({
    tokenid: "",
    pmbperiodid: "",
    potongan: 0,
  });

  const [editForm, setEditForm] = useState({
    tokenid: "",
    potongan: 0,
  });

  const currentUser = JSON.parse(localStorage.getItem("adminUser")) || {};

  const loadData = async () => {
    try {
      setLoading(true);
      // 1. Fetch Tokens
      const tokenSnap = await getDocs(collection(db, "token"));
      const tokenData = tokenSnap.docs.map((doc) => {
        const data = doc.data();
        return {
          ...data,
          id: doc.id,
        };
      });
      // Sort by tanggalbuat DESC
      tokenData.sort((a, b) => {
        const timeA = a.tanggalbuat?.seconds || 0;
        const timeB = b.tanggalbuat?.seconds || 0;
        return timeB - timeA;
      });
      setTokenList(tokenData);

      // 2. Fetch Periode (where laporan !== "Y")
      const periodSnap = await getDocs(collection(db, "pmbperiod"));
      const periodData = periodSnap.docs
        .map((doc) => ({
          ...doc.data(),
          id: doc.id,
        }))
        .filter((p) => p.laporan !== "Y");
      setPeriodeList(periodData);
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal memuat data token: " + error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const openAdd = () => {
    setAddForm({
      tokenid: generateTokenID(),
      pmbperiodid: "",
      potongan: 0,
    });
    setShowAddModal(true);
  };

  // --- SAVE SINGLE TOKEN ---
  const handleSaveSingle = async (e) => {
    e.preventDefault();
    if (!addForm.pmbperiodid) {
      Swal.fire("Peringatan", "Periode Pendaftaran wajib dipilih", "warning");
      return;
    }

    try {
      const editor = currentUser.username || "admin";
      const payload = {
        tokenid: addForm.tokenid,
        potongan: Number(addForm.potongan || 0),
        pmbperiodid: addForm.pmbperiodid,
        sumber: "P", // Admin PMB
        status: "N", // Active by default
        loginbuat: editor,
        tanggalbuat: new Date(),
        beli: 0,
        nama: "",
        telepon: "",
        email: "",
        kodeid: "SISFO",
        trxid: 0,
      };

      await setDoc(doc(db, "token", addForm.tokenid), payload);
      Swal.fire("Berhasil", "Token pendaftaran berhasil dibuat", "success");
      setShowAddModal(false);
      loadData();
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal menyimpan token: " + error.message, "error");
    }
  };

  // --- SAVE 10 TOKENS ---
  const handleSaveTenTokens = async (e) => {
    e.preventDefault();
    if (!addForm.pmbperiodid) {
      Swal.fire("Peringatan", "Periode Pendaftaran wajib dipilih", "warning");
      return;
    }

    try {
      const editor = currentUser.username || "admin";
      const count = 10;

      for (let i = 0; i < count; i++) {
        const newTknId = generateTokenID();
        const payload = {
          tokenid: newTknId,
          potongan: Number(addForm.potongan || 0),
          pmbperiodid: addForm.pmbperiodid,
          sumber: "P",
          status: "N",
          loginbuat: editor,
          tanggalbuat: new Date(),
          beli: 0,
          nama: "",
          telepon: "",
          email: "",
          kodeid: "SISFO",
          trxid: 0,
        };
        await setDoc(doc(db, "token", newTknId), payload);
      }

      Swal.fire("Berhasil", "10 Token pendaftaran berhasil dibuat secara massal", "success");
      setShowAddModal(false);
      loadData();
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal menyimpan token massal: " + error.message, "error");
    }
  };

  // --- OPEN EDIT ---
  const openEdit = (item) => {
    setActiveToken(item);
    setEditForm({
      tokenid: item.tokenid || item.id,
      potongan: item.potongan || 0,
    });
    setShowEditModal(true);
  };

  // --- SAVE EDIT ---
  const handleUpdate = async (e) => {
    e.preventDefault();
    try {
      const editor = currentUser.username || "admin";
      const docRef = doc(db, "token", editForm.tokenid);
      await updateDoc(docRef, {
        potongan: Number(editForm.potongan || 0),
        loginedit: editor,
        tanggaledit: new Date(),
      });

      Swal.fire("Berhasil", "Potongan token berhasil diperbarui", "success");
      setShowEditModal(false);
      loadData();
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal memperbarui token: " + error.message, "error");
    }
  };

  // --- TOGGLE STATUS HANDLER ---
  const toggleActiveStatus = async (item) => {
    const currentStatus = item.status || "N";
    const newStatus = currentStatus === "Y" ? "N" : "Y";

    try {
      const docRef = doc(db, "token", item.id);
      await updateDoc(docRef, {
        status: newStatus,
      });

      Swal.fire({
        title: "Berhasil",
        text: `Status Token diubah menjadi ${newStatus === "Y" ? "Tertahan" : "Aktif"}`,
        icon: "success",
        timer: 1500,
        showConfirmButton: false,
      });
      loadData();
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal mengubah status token: " + error.message, "error");
    }
  };

  // Filter items
  const filteredTokens = tokenList.filter((item) => {
    // 1. Filter by KodeID === "SISFO"
    if (item.kodeid !== "SISFO") return false;

    // 2. Status filter
    if (filterStatus && item.status !== filterStatus) return false;

    // 3. Periode filter
    if (filterPeriode && item.pmbperiodid !== filterPeriode) return false;

    // 4. Search text filter (tokenid or nama)
    if (filterSearch.trim()) {
      const query = filterSearch.toLowerCase();
      const tknId = String(item.tokenid || "").toLowerCase();
      const tknNama = String(item.nama || "").toLowerCase();
      if (!tknId.includes(query) && !tknNama.includes(query)) return false;
    }

    return true;
  });

  // Pagination calculation
  const totalPages = Math.ceil(filteredTokens.length / ITEMS_PER_PAGE);
  const indexOfLastItem = currentPage * ITEMS_PER_PAGE;
  const indexOfFirstItem = indexOfLastItem - ITEMS_PER_PAGE;
  const currentItems = filteredTokens.slice(indexOfFirstItem, indexOfLastItem);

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
      <h1 className="mb-4 fs-3">Token Pendaftaran PMB</h1>

      {/* FILTER PANEL */}
      <div className="card shadow-sm border-0 mb-4">
        <div className="card-body">
          <div className="row g-2 align-items-center">
            {/* Tambah Button */}
            <div className="col-md-3">
              <button className="btn btn-primary btn-sm me-2" onClick={openAdd}>
                <i className="fa fa-plus"></i> Tambah Token
              </button>
            </div>

            {/* Filter Status */}
            <div className="col-md-2">
              <select
                className="form-select form-select-sm"
                value={filterStatus}
                onChange={(e) => {
                  setFilterStatus(e.target.value);
                  setCurrentPage(1);
                }}
              >
                <option value="">Status</option>
                <option value="N">Aktif</option>
                <option value="Y">Tertahan</option>
              </select>
            </div>

            {/* Filter Periode */}
            <div className="col-md-3">
              <select
                className="form-select form-select-sm"
                value={filterPeriode}
                onChange={(e) => {
                  setFilterPeriode(e.target.value);
                  setCurrentPage(1);
                }}
              >
                <option value="">Semua Jalur</option>
                {periodeList.map((p) => (
                  <option key={p.id} value={p.pmbperiodid || p.id}>
                    {p.nama}
                  </option>
                ))}
              </select>
            </div>

            {/* Search Input */}
            <div className="col-md-3">
              <input
                type="text"
                className="form-control form-control-sm"
                placeholder="TOKEN / NAMA"
                value={filterSearch}
                onChange={(e) => {
                  setFilterSearch(e.target.value);
                  setCurrentPage(1);
                }}
              />
            </div>

            {/* Clear Filter */}
            <div className="col-md-1">
              <button
                className="btn btn-outline-secondary btn-sm w-100"
                onClick={() => {
                  setFilterStatus("");
                  setFilterPeriode("");
                  setFilterSearch("");
                  setCurrentPage(1);
                }}
              >
                Clear
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* MODAL TAMBAH TOKEN */}
      {showAddModal && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content border-0 shadow">
              <div className="modal-header admin-modal-header text-white">
                <h5 className="modal-title">Tambah Token Pendaftaran</h5>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  onClick={() => setShowAddModal(false)}
                ></button>
              </div>
              <form onSubmit={handleSaveSingle}>
                <div className="modal-body">
                  {/* Kode Token */}
                  <div className="mb-3">
                    <label className="form-label fw-semibold">Kode Token</label>
                    <input
                      type="text"
                      className="form-control bg-light"
                      value={addForm.tokenid}
                      readOnly
                    />
                  </div>

                  {/* Periode Pendaftaran */}
                  <div className="mb-3">
                    <label className="form-label fw-semibold">Periode Pendaftaran</label>
                    <select
                      className="form-select"
                      value={addForm.pmbperiodid}
                      onChange={(e) => setAddForm({ ...addForm, pmbperiodid: e.target.value })}
                      required
                    >
                      <option value="">-- Pilih Periode --</option>
                      {periodeList.map((p) => (
                        <option key={p.id} value={p.pmbperiodid || p.id}>
                          {p.pmbperiodid || p.id} : {p.nama}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Potongan Pendaftaran */}
                  <div className="mb-3">
                    <label className="form-label fw-semibold">Potongan Pendaftaran</label>
                    <div className="input-group">
                      <span className="input-group-text">Rp.</span>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="Potongan Biaya"
                        value={addForm.potongan}
                        onChange={(e) =>
                          setAddForm({ ...addForm, potongan: e.target.value.replace(/[^0-9]/g, "") })
                        }
                      />
                    </div>
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-secondary" onClick={() => setShowAddModal(false)}>
                    Batal
                  </button>
                  <button type="submit" className="btn btn-primary">
                    Simpan
                  </button>
                  <button type="button" className="btn btn-danger" onClick={handleSaveTenTokens}>
                    Simpan 10 Token
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* MODAL EDIT TOKEN */}
      {showEditModal && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content border-0 shadow">
              <div className="modal-header admin-modal-header text-white">
                <h5 className="modal-title">Edit Potongan Token</h5>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  onClick={() => setShowEditModal(false)}
                ></button>
              </div>
              <form onSubmit={handleUpdate}>
                <div className="modal-body">
                  {/* Kode Token */}
                  <div className="mb-3">
                    <label className="form-label fw-semibold">Kode Token</label>
                    <input
                      type="text"
                      className="form-control bg-light"
                      value={editForm.tokenid}
                      readOnly
                    />
                  </div>

                  {/* Potongan Pendaftaran */}
                  <div className="mb-3">
                    <label className="form-label fw-semibold">Potongan Pendaftaran</label>
                    <div className="input-group">
                      <span className="input-group-text">Rp.</span>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="Potongan Biaya"
                        value={editForm.potongan}
                        onChange={(e) =>
                          setEditForm({ ...editForm, potongan: e.target.value.replace(/[^0-9]/g, "") })
                        }
                      />
                    </div>
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-secondary" onClick={() => setShowEditModal(false)}>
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

      {/* TABLE DATA LIST */}
      <div className="card shadow-sm border-0">
        <div className="card-body p-0">
          <div className="table-responsive">
            <table className="table table-bordered table-striped table-hover align-middle mb-0">
              <thead className="table-dark">
                <tr>
                  <th>Token</th>
                  <th>Potongan Pendaftaran</th>
                  <th>Sumber/Status/Dibuat</th>
                  <th>Pembelian MABA</th>
                  <th>Identitas MABA</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="5" className="text-center py-4">
                      Memuat data token...
                    </td>
                  </tr>
                ) : filteredTokens.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="text-center py-4">
                      Tidak ada data token ditemukan
                    </td>
                  </tr>
                ) : (
                  currentItems.map((item) => {
                    const isFromAdmin = item.sumber === "P";
                    const isActive = (item.status || "N") !== "Y";
                    const formattedDate = formatIndonesiaDate(item.tanggalbuat);
                    const formattedPotongan = Number(item.potongan || 0).toLocaleString("id-ID");
                    const formattedBeli = Number(item.beli || 0).toLocaleString("id-ID");

                    return (
                      <tr key={item.id}>
                        {/* 1. Token & Periode */}
                        <td>
                          <div className="d-flex align-items-center">
                            <button
                              className="btn btn-primary btn-xs me-2"
                              style={{ padding: "2px 6px", fontSize: "11px" }}
                              onClick={() => openEdit(item)}
                              title="Ubah Potongan"
                            >
                              <i className="fa fa-key"></i>
                            </button>
                            <span className="fw-semibold">{item.tokenid}</span>
                          </div>
                          <small className="text-muted d-block mt-1">{item.pmbperiodid}</small>
                        </td>

                        {/* 2. Potongan */}
                        <td className="fw-semibold text-success">Rp. {formattedPotongan}</td>

                        {/* 3. Sumber, Status & Tanggal Buat */}
                        <td>
                          <div className="d-flex flex-wrap gap-1 align-items-center mb-1">
                            {/* Sumber Badge */}
                            {isFromAdmin ? (
                              <span className="badge bg-primary" style={{ fontSize: "10px" }}>
                                <i className="fa fa-user me-1"></i> Admin PMB
                              </span>
                            ) : (
                              <span className="badge bg-success" style={{ fontSize: "10px" }}>
                                <i className="fa fa-user me-1"></i> Pengguna Aktif
                              </span>
                            )}

                            {/* Status Toggler / Indicator */}
                            {isFromAdmin ? (
                              <button
                                className={`btn btn-xs ${isActive ? "btn-outline-success" : "btn-outline-danger"}`}
                                style={{ fontSize: "10px", padding: "1px 6px" }}
                                onClick={() => toggleActiveStatus(item)}
                                title={isActive ? "Klik untuk menonaktifkan" : "Klik untuk mengaktifkan"}
                              >
                                <i className={`fa ${isActive ? "fa-eye" : "fa-eye-slash"} me-1`}></i>
                                {isActive ? "Aktif" : "Tertahan"}
                              </button>
                            ) : (
                              <span className={`badge ${isActive ? "bg-success" : "bg-danger"}`} style={{ fontSize: "10px" }}>
                                <i className={`fa ${isActive ? "fa-eye" : "fa-eye-slash"} me-1`}></i>
                                {isActive ? "Aktif" : "Tertahan"}
                              </span>
                            )}
                          </div>
                          <small className="text-muted d-block fw-semibold">{formattedDate}</small>
                        </td>

                        {/* 4. Pembelian */}
                        <td className="fw-semibold text-primary">
                          {item.sumber === "P" ? "Rp. 0" : `Rp. ${formattedBeli}`}
                        </td>

                        {/* 5. Identitas */}
                        <td>
                          <div className="fw-semibold">{item.nama || "-"}</div>
                          <small className="text-muted">{item.telepon || "-"}</small>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* PAGINATION FOOTER */}
        {totalPages > 1 && (
          <div className="card-footer bg-white d-flex justify-content-between align-items-center py-3">
            <span className="text-muted" style={{ fontSize: "13px" }}>
              Menampilkan {indexOfFirstItem + 1} - {Math.min(indexOfLastItem, filteredTokens.length)} dari {filteredTokens.length} data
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
