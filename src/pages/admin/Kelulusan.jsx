import { useEffect, useState } from "react";
import { collection, getDocs, setDoc, updateDoc, doc } from "firebase/firestore";
import { db } from "../../firebase/config";
import Swal from "sweetalert2";

const generateUUID = () => {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return "lulus_" + Date.now() + "_" + Math.random().toString(36).substring(2, 11);
};

export default function Kelulusan() {
  const [kelulusanList, setKelulusanList] = useState([]);
  const [periodeList, setPeriodeList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 6;

  // Modal Visibility State
  const [showModal, setShowModal] = useState(false);
  const [editId, setEditId] = useState(null);

  // Form States using exact lowercase database schema keys
  const [form, setForm] = useState({
    link: "", // pmbperiodid
    nama: "",
    tanggal: "",
    jam: "",
    headerkelulusan: "",
    footerkelulusan: "",
  });

  const currentUser = JSON.parse(localStorage.getItem("adminUser")) || {};

  // Generic WYSIWYG selection helper
  const insertHTMLGeneric = (elementId, startTag, endTag, fieldName) => {
    const textarea = document.getElementById(elementId);
    if (!textarea) return;

    const startPos = textarea.selectionStart;
    const endPos = textarea.selectionEnd;
    const text = textarea.value;
    const selectedText = text.substring(startPos, endPos);
    
    const replacement = startTag + selectedText + endTag;
    const newValue = text.substring(0, startPos) + replacement + text.substring(endPos);
    
    setForm((prev) => ({
      ...prev,
      [fieldName]: newValue
    }));

    setTimeout(() => {
      textarea.focus();
      const newCursorPos = startPos + startTag.length + selectedText.length + endTag.length;
      textarea.setSelectionRange(newCursorPos, newCursorPos);
    }, 50);
  };

  const clearTagsGeneric = (elementId, fieldName) => {
    const textarea = document.getElementById(elementId);
    if (!textarea) return;

    const startPos = textarea.selectionStart;
    const endPos = textarea.selectionEnd;
    const text = textarea.value;
    const selectedText = text.substring(startPos, endPos);

    const cleanedText = selectedText.replace(/<\/?[^>]+(>|$)/g, "");
    const newValue = text.substring(0, startPos) + cleanedText + text.substring(endPos);

    setForm((prev) => ({
      ...prev,
      [fieldName]: newValue
    }));

    setTimeout(() => {
      textarea.focus();
      const newCursorPos = startPos + cleanedText.length;
      textarea.setSelectionRange(newCursorPos, newCursorPos);
    }, 50);
  };

  const loadData = async () => {
    try {
      setLoading(true);
      // 1. Fetch Kelulusan Data
      const kelulusanSnap = await getDocs(collection(db, "kelulusan"));
      const kelulusanData = kelulusanSnap.docs.map((doc) => {
        const data = doc.data();
        
        // Parse Firestore Timestamp safely to YYYY-MM-DD string for date input
        let dateString = "";
        if (data.tanggal) {
          if (typeof data.tanggal.toDate === "function") {
            dateString = data.tanggal.toDate().toISOString().split("T")[0];
          } else if (data.tanggal.seconds) {
            dateString = new Date(data.tanggal.seconds * 1000).toISOString().split("T")[0];
          } else if (typeof data.tanggal === "string") {
            dateString = data.tanggal;
          }
        }

        return {
          ...data,
          id: doc.id,
          tanggal: dateString,
        };
      });

      // Sort by tanggal DESC
      kelulusanData.sort((a, b) => String(b.tanggal || "").localeCompare(String(a.tanggal || "")));
      setKelulusanList(kelulusanData);

      // 2. Fetch Periode Data (where laporan !== "Y")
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
      Swal.fire("Error", "Gagal memuat data kelulusan: " + error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const resetForm = () => {
    setForm({
      link: "",
      nama: "",
      tanggal: "",
      jam: "",
      headerkelulusan: "",
      footerkelulusan: "",
    });
    setEditId(null);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // --- SAVE HANDLER (ADD / UPDATE) ---
  const handleSave = async () => {
    if (!form.nama.trim() || !form.tanggal || !form.jam) {
      Swal.fire("Peringatan", "Nama Kelulusan, Tanggal, dan Jam wajib diisi", "warning");
      return;
    }

    try {
      const editor = currentUser.username || "admin";

      if (editId) {
        // Edit Mode
        const docRef = doc(db, "kelulusan", editId);
        await updateDoc(docRef, {
          link: form.link,
          nama: form.nama.trim(),
          tanggal: form.tanggal ? new Date(form.tanggal) : null,
          jam: form.jam,
          headerkelulusan: form.headerkelulusan,
          footerkelulusan: form.footerkelulusan,
          loginedit: editor,
          tanggaledit: new Date(),
        });
        Swal.fire("Berhasil", "Informasi kelulusan berhasil diperbarui", "success");
      } else {
        // Tambah Mode
        const newId = generateUUID();
        const payload = {
          id: newId,
          kelulusanid: newId,
          link: form.link,
          nama: form.nama.trim(),
          tanggal: form.tanggal ? new Date(form.tanggal) : null,
          jam: form.jam,
          headerkelulusan: form.headerkelulusan,
          footerkelulusan: form.footerkelulusan,
          na: "N", // Default active
          loginbuat: editor,
          tanggalbuat: new Date(),
        };
        await setDoc(doc(db, "kelulusan", newId), payload);
        Swal.fire("Berhasil", "Informasi kelulusan baru berhasil ditambahkan", "success");
      }

      setShowModal(false);
      resetForm();
      setCurrentPage(1);
      loadData();
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal menyimpan data: " + error.message, "error");
    }
  };

  // --- EDIT HANDLER ---
  const handleEdit = (item) => {
    setEditId(item.id);
    setForm({
      link: item.link || "",
      nama: item.nama || "",
      tanggal: item.tanggal || "", 
      jam: item.jam || "",
      headerkelulusan: item.headerkelulusan || "",
      footerkelulusan: item.footerkelulusan || "",
    });
    setShowModal(true);
  };

  // --- TOGGLE STATUS HANDLER ---
  const toggleActiveStatus = async (item) => {
    const currentNa = item.na || "N";
    const newNa = currentNa === "Y" ? "N" : "Y";

    try {
      const docRef = doc(db, "kelulusan", item.id);
      await updateDoc(docRef, {
        na: newNa,
      });

      Swal.fire({
        title: "Berhasil",
        text: `Status kelulusan diubah menjadi ${newNa === "Y" ? "Tidak Aktif" : "Aktif"}`,
        icon: "success",
        timer: 1500,
        showConfirmButton: false,
      });
      loadData();
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal mengubah status kelulusan: " + error.message, "error");
    }
  };

  // Filter list by search query
  const filteredData = kelulusanList.filter((item) => {
    const nama = item.nama || "";
    const link = item.link || "";
    return (
      nama.toLowerCase().includes(search.toLowerCase()) ||
      link.toLowerCase().includes(search.toLowerCase())
    );
  });

  // Pagination calculation
  const totalPages = Math.ceil(filteredData.length / ITEMS_PER_PAGE);
  const indexOfLastItem = currentPage * ITEMS_PER_PAGE;
  const indexOfFirstItem = indexOfLastItem - ITEMS_PER_PAGE;
  const currentItems = filteredData.slice(indexOfFirstItem, indexOfLastItem);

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

  const formatIndonesiaDate = (dateStr) => {
    if (!dateStr) return "-";
    try {
      const parts = dateStr.split("-");
      if (parts.length === 3) {
        return `${parts[2]}/${parts[1]}/${parts[0]}`; // DD/MM/YYYY
      }
      return dateStr;
    } catch (e) {
      return dateStr;
    }
  };

  return (
    <div className="container-fluid">
      <h1 className="mb-4 fs-3">Informasi Kelulusan PMB</h1>

      {/* MODAL TAMBAH / EDIT KELULUSAN */}
      {showModal && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-lg modal-dialog-centered">
            <div className="modal-content border-0 shadow">
              <div className="modal-header admin-modal-header text-white">
                <h5 className="modal-title">
                  {editId ? "Edit Informasi Kelulusan" : "Tambah Informasi Kelulusan"}
                </h5>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  onClick={() => {
                    setShowModal(false);
                    resetForm();
                  }}
                ></button>
              </div>
              <div className="modal-body">
                <div className="row">
                  {/* Tahun Periode */}
                  <div className="col-12 mb-3">
                    <label className="form-label fw-semibold">Tahun Periode</label>
                    <select
                      name="link"
                      className="form-select"
                      value={form.link}
                      onChange={handleChange}
                    >
                      <option value="">Semua Jalur</option>
                      {periodeList.map((p) => (
                        <option key={p.id} value={p.pmbperiodid || p.id}>
                          {p.pmbperiodid || p.id} : {p.nama}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Nama Kelulusan */}
                  <div className="col-12 mb-3">
                    <label className="form-label fw-semibold">Nama Kelulusan</label>
                    <input
                      type="text"
                      name="nama"
                      className="form-control"
                      placeholder="Masukkan nama informasi kelulusan..."
                      value={form.nama}
                      onChange={handleChange}
                    />
                  </div>

                  {/* Tanggal & Jam */}
                  <div className="col-md-6 mb-3">
                    <label className="form-label fw-semibold">Tanggal Kelulusan</label>
                    <input
                      type="date"
                      name="tanggal"
                      className="form-control"
                      value={form.tanggal}
                      onChange={handleChange}
                    />
                  </div>
                  <div className="col-md-6 mb-3">
                    <label className="form-label fw-semibold">Jam Kelulusan</label>
                    <input
                      type="time"
                      name="jam"
                      className="form-control"
                      value={form.jam}
                      onChange={handleChange}
                    />
                  </div>

                  {/* Header Kelulusan (WYSIWYG) */}
                  <div className="col-12 mb-3">
                    <label className="form-label fw-semibold">Header Kelulusan</label>
                    <div className="d-flex gap-1 mb-1 bg-light p-1 border rounded-top" style={{ borderBottom: "none" }}>
                      <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => insertHTMLGeneric("headerkelulusan", "<b>", "</b>", "headerkelulusan")} title="Teks Tebal"><strong>B</strong></button>
                      <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => insertHTMLGeneric("headerkelulusan", "<i>", "</i>", "headerkelulusan")} title="Teks Miring"><em>I</em></button>
                      <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => insertHTMLGeneric("headerkelulusan", "<u>", "</u>", "headerkelulusan")} title="Teks Garis Bawah"><u>U</u></button>
                      <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => insertHTMLGeneric("headerkelulusan", "<br>", "", "headerkelulusan")} title="Ganti Baris (Line Break)">↵ Break</button>
                      <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => insertHTMLGeneric("headerkelulusan", "<p>", "</p>", "headerkelulusan")} title="Paragraf">&para; Paragraph</button>
                      <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => clearTagsGeneric("headerkelulusan", "headerkelulusan")} title="Bersihkan Format">🧹 Clear</button>
                    </div>
                    <textarea
                      id="headerkelulusan"
                      name="headerkelulusan"
                      className="form-control"
                      rows="3"
                      style={{ borderTopLeftRadius: 0, borderTopRightRadius: 0 }}
                      placeholder="Masukkan konten header..."
                      value={form.headerkelulusan}
                      onChange={handleChange}
                    ></textarea>
                  </div>

                  {/* Footer Kelulusan (WYSIWYG) */}
                  <div className="col-12 mb-3">
                    <label className="form-label fw-semibold">Footer Kelulusan</label>
                    <div className="d-flex gap-1 mb-1 bg-light p-1 border rounded-top" style={{ borderBottom: "none" }}>
                      <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => insertHTMLGeneric("footerkelulusan", "<b>", "</b>", "footerkelulusan")} title="Teks Tebal"><strong>B</strong></button>
                      <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => insertHTMLGeneric("footerkelulusan", "<i>", "</i>", "footerkelulusan")} title="Teks Miring"><em>I</em></button>
                      <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => insertHTMLGeneric("footerkelulusan", "<u>", "</u>", "footerkelulusan")} title="Teks Garis Bawah"><u>U</u></button>
                      <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => insertHTMLGeneric("footerkelulusan", "<br>", "", "footerkelulusan")} title="Ganti Baris (Line Break)">↵ Break</button>
                      <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => insertHTMLGeneric("footerkelulusan", "<p>", "</p>", "footerkelulusan")} title="Paragraf">&para; Paragraph</button>
                      <button type="button" className="btn btn-sm btn-outline-secondary px-2 py-0" style={{ fontSize: "11px" }} onClick={() => clearTagsGeneric("footerkelulusan", "footerkelulusan")} title="Bersihkan Format">🧹 Clear</button>
                    </div>
                    <textarea
                      id="footerkelulusan"
                      name="footerkelulusan"
                      className="form-control"
                      rows="3"
                      style={{ borderTopLeftRadius: 0, borderTopRightRadius: 0 }}
                      placeholder="Masukkan konten footer..."
                      value={form.footerkelulusan}
                      onChange={handleChange}
                    ></textarea>
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button
                  className="btn btn-secondary"
                  onClick={() => {
                    setShowModal(false);
                    resetForm();
                  }}
                >
                  Batal
                </button>
                <button className="btn btn-success" onClick={handleSave}>
                  Simpan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TABLE DATA LIST */}
      <div className="card shadow-sm border-0">
        <div className="card-header bg-white d-flex justify-content-between align-items-center py-3">
          <h5 className="mb-0">Daftar Informasi Kelulusan</h5>
          <button className="btn btn-primary btn-sm" onClick={() => setShowModal(true)}>
            Tambah
          </button>
        </div>

        <div className="card-body">
          {/* Search box */}
          <div className="mb-3 w-25" style={{ minWidth: "250px" }}>
            <input
              type="text"
              className="form-control form-control-sm"
              placeholder="Cari kelulusan..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
            />
          </div>

          <div className="table-responsive">
            <table className="table table-bordered table-striped table-hover align-middle">
              <thead className="table-dark">
                <tr>
                  <th width="60">No</th>
                  <th>Periode</th>
                  <th>Nama Kelulusan</th>
                  <th>Tanggal</th>
                  <th>Jam</th>
                  <th width="100" className="text-center">Status</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="6" className="text-center py-4">
                      Memuat data kelulusan...
                    </td>
                  </tr>
                ) : filteredData.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="text-center py-4">
                      Tidak ada data kelulusan ditemukan
                    </td>
                  </tr>
                ) : (
                  currentItems.map((item, index) => {
                    const globalIndex = indexOfFirstItem + index + 1;
                    const isActive = (item.na || "N") !== "Y";

                    return (
                      <tr key={item.id}>
                        <td>{globalIndex}</td>
                        <td>
                          <div className="d-flex align-items-center">
                            <button
                              className="btn btn-primary btn-xs me-2"
                              style={{ padding: "2px 6px", fontSize: "11px" }}
                              onClick={() => handleEdit(item)}
                              title="Edit Kelulusan"
                            >
                              <i className="fa fa-edit me-1"></i> Edit
                            </button>
                            <span>{item.link || "Semua Jalur"}</span>
                          </div>
                        </td>
                        <td className="fw-semibold">{item.nama}</td>
                        <td>{formatIndonesiaDate(item.tanggal)}</td>
                        <td>{item.jam || "-"}</td>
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
          </div>
        </div>

        {/* PAGINATION FOOTER */}
        {totalPages > 1 && (
          <div className="card-footer bg-white d-flex justify-content-between align-items-center py-3">
            <span className="text-muted" style={{ fontSize: "13px" }}>
              Menampilkan {indexOfFirstItem + 1} - {Math.min(indexOfLastItem, filteredData.length)} dari {filteredData.length} data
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
