import { useEffect, useState } from "react";
import { collection, getDocs, addDoc, updateDoc, doc, setDoc, query, where } from "firebase/firestore";
import { db } from "../../firebase/config";
import Swal from "sweetalert2";
import axios from "axios";

export default function Periode() {
  const [periods, setPeriods] = useState([]);
  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [editId, setEditId] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 6;
  const [form, setForm] = useState({
    pmbperiodid: "",
    statusperiode: "1",
    tahun: "",
    nama: "",
    hargatoken: 0,
    totalpendaftaran: 0,
    tglmulai: "",
    tglselesai: "",
    skkelulusan: "",
  });

  const loadPeriods = async () => {
    try {
      const snapshot = await getDocs(collection(db, "pmbperiod"));
      const result = snapshot.docs.map((item) => ({
        id: item.id,
        ...item.data(),
      }));
      // Sort by pmbperiodid DESC
      result.sort((a, b) => {
        const valA = String(a.pmbperiodid || a.id || "");
        const valB = String(b.pmbperiodid || b.id || "");
        return valB.localeCompare(valA);
      });
      setPeriods(result);
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal memuat data periode: " + error.message, "error");
    }
  };

  useEffect(() => {
    loadPeriods();
  }, []);

  const resetForm = () => {
    setForm({
      pmbperiodid: "",
      statusperiode: "1",
      tahun: "",
      nama: "",
      hargatoken: 0,
      totalpendaftaran: 0,
      tglmulai: "",
      tglselesai: "",
      skkelulusan: "",
    });
    setEditId(null);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: name === "hargatoken" || name === "totalpendaftaran" || name === "tahun" || name === "statusperiode"
        ? Number(value)
        : value,
    }));
  };

  const handleAdd = async () => {
    try {
      if (!form.pmbperiodid || !form.nama || !form.tahun) {
        Swal.fire("Peringatan", "Kode, Nama, dan Tahun Periode wajib diisi", "warning");
        return;
      }

      // Check if ID already exists
      const snap = await getDocs(query(collection(db, "pmbperiod"), where("pmbperiodid", "==", form.pmbperiodid)));
      
      if (!snap.empty) {
        Swal.fire("Peringatan", "Kode Periode sudah digunakan", "warning");
        return;
      }

      const currentUser = JSON.parse(localStorage.getItem("adminUser")) || {};
      const username = currentUser.username || "admin";

      const payload = {
        pmbperiodid: form.pmbperiodid,
        statusperiode: Number(form.statusperiode),
        tahun: Number(form.tahun),
        nama: form.nama,
        hargatoken: Number(form.hargatoken),
        totalpendaftaran: Number(form.totalpendaftaran),
        tglmulai: form.tglmulai ? new Date(form.tglmulai) : null,
        tglselesai: form.tglselesai ? new Date(form.tglselesai) : null,
        skkelulusan: form.skkelulusan || "NULL",
        na: "N",
        laporan: "N",
        biayapendaftaran: "N",
        ujian: "N",
        loginbuat: username,
        tanggalbuat: new Date().toISOString().split("T")[0],
      };

      await setDoc(doc(db, "pmbperiod", form.pmbperiodid), payload);

      Swal.fire("Berhasil", "Periode berhasil ditambahkan", "success");
      setShowModal(false);
      resetForm();
      loadPeriods();
    } catch (error) {
      console.error(error);
      Swal.fire("Error", error.message, "error");
    }
  };

  const parseDateToInputValue = (fieldVal) => {
    if (!fieldVal || fieldVal === "0000-00-00" || fieldVal === "NULL") return "";
    if (typeof fieldVal === "object" && fieldVal.seconds !== undefined) {
      const d = new Date(fieldVal.seconds * 1000);
      return d.toISOString().split("T")[0];
    }
    return String(fieldVal).split("T")[0];
  };

  const handleEdit = (period) => {
    setEditId(period.id);
    setForm({
      pmbperiodid: period.pmbperiodid || "",
      statusperiode: period.statusperiode !== undefined ? String(period.statusperiode) : "1",
      tahun: period.tahun !== undefined ? String(period.tahun) : "",
      nama: period.nama || "",
      hargatoken: period.hargatoken || 0,
      totalpendaftaran: period.totalpendaftaran || 0,
      tglmulai: parseDateToInputValue(period.tglmulai),
      tglselesai: parseDateToInputValue(period.tglselesai),
      skkelulusan: period.skkelulusan === "NULL" ? "" : (period.skkelulusan || ""),
    });
    setShowModal(true);
  };

  const handleUpdate = async () => {
    try {
      const currentUser = JSON.parse(localStorage.getItem("adminUser")) || {};
      const username = currentUser.username || "admin";

      const payload = {
        statusperiode: Number(form.statusperiode),
        tahun: Number(form.tahun),
        nama: form.nama,
        hargatoken: Number(form.hargatoken),
        totalpendaftaran: Number(form.totalpendaftaran),
        tglmulai: form.tglmulai ? new Date(form.tglmulai) : null,
        tglselesai: form.tglselesai ? new Date(form.tglselesai) : null,
        skkelulusan: form.skkelulusan || "NULL",
        loginedit: username,
        tanggaledit: new Date().toISOString().split("T")[0],
      };

      await updateDoc(doc(db, "pmbperiod", editId), payload);

      Swal.fire("Berhasil", "Periode berhasil diupdate", "success");
      setShowModal(false);
      resetForm();
      loadPeriods();
    } catch (error) {
      console.error(error);
      Swal.fire("Error", error.message, "error");
    }
  };

  const toggleDaftar = async (pmbperiodid, currentNa) => {
    const newNa = currentNa === "Y" ? "N" : "Y";
    try {
      await updateDoc(doc(db, "pmbperiod", pmbperiodid), {
        na: newNa
      });
      loadPeriods();
      Swal.fire({
        title: "Berhasil",
        text: `Status Pendaftaran berhasil diubah`,
        icon: "success",
        timer: 1500,
        showConfirmButton: false,
      });
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal memperbarui status pendaftaran: " + error.message, "error");
    }
  };

  const toggleLaporan = async (pmbperiodid, currentLaporan) => {
    const newLaporan = currentLaporan === "Y" ? "N" : "Y";
    try {
      await updateDoc(doc(db, "pmbperiod", pmbperiodid), {
        laporan: newLaporan
      });
      loadPeriods();
      Swal.fire({
        title: "Berhasil",
        text: `Status Laporan berhasil diubah`,
        icon: "success",
        timer: 1500,
        showConfirmButton: false,
      });
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal memperbarui status laporan: " + error.message, "error");
    }
  };

  const toggleUjian = async (pmbperiodid, currentUjian) => {
    const newUjian = currentUjian === "Y" ? "N" : "Y";
    try {
      await updateDoc(doc(db, "pmbperiod", pmbperiodid), {
        ujian: newUjian
      });
      loadPeriods();
      Swal.fire({
        title: "Berhasil",
        text: `Status Ujian berhasil diubah`,
        icon: "success",
        timer: 1500,
        showConfirmButton: false,
      });
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal memperbarui status ujian: " + error.message, "error");
    }
  };

  const handleKirimSiakad = async (period) => {
    try {
      const payload = {
        auth_key: "UNIPDU_SECRET_2024",
        data_mahasiswa: {
          PMBPeriodID: period.pmbperiodid || period.id,
          Nama: period.nama || "",
          TanggalBuat: period.tanggalbuat || new Date().toISOString().split("T")[0]
        }
      };

      Swal.fire({
        title: "Mengirim Data...",
        text: "Mohon tunggu sebentar",
        allowOutsideClick: false,
        didOpen: () => {
          Swal.showLoading();
        }
      });

      const response = await axios.post("https://supersisfo.siakad.unipdu.ac.id/apimabapmb/terimaperiode.php", payload, {
        headers: {
          "Content-Type": "application/json"
        }
      });

      if (response.data && response.data.status === "success") {
        Swal.fire({
          title: "Berhasil!",
          html: `
            <div class="text-start p-2">
              <p class="mb-1"><strong>Status:</strong> Data Berhasil Dikirim ke SIAKAD</p>
              <p class="mb-1"><strong>PMBPeriodID:</strong> ${response.data.periode_id || "-"}</p>
              <p class="mb-1"><strong>Aksi Kirim Periode:</strong> ${response.data.action_periode || "-"}</p>
              <p class="mb-0"><strong>Keterangan:</strong> ${response.data.message || "-"}</p>
            </div>
          `,
          icon: "success"
        });
      } else {
        Swal.fire({
          title: "Data GAGAL Dikirim ke SIAKAD",
          text: response.data.message || "Terdapat kegagalan saat mengirim data.",
          icon: "error"
        });
      }
    } catch (error) {
      console.error(error);
      Swal.fire({
        title: "Data GAGAL Dikirim ke SIAKAD",
        text: "Error: " + error.message,
        icon: "error"
      });
    }
  };

  const displayDate = (fieldVal) => {
    if (!fieldVal || fieldVal === "0000-00-00" || fieldVal === "NULL") return "-";
    let dateObj;
    if (typeof fieldVal === "object" && fieldVal.seconds !== undefined) {
      dateObj = new Date(fieldVal.seconds * 1000);
    } else {
      dateObj = new Date(fieldVal);
    }
    if (isNaN(dateObj.getTime())) return String(fieldVal);
    
    const day = String(dateObj.getDate()).padStart(2, '0');
    const month = String(dateObj.getMonth() + 1).padStart(2, '0');
    const year = dateObj.getFullYear();
    return `${day}-${month}-${year}`;
  };

  const filteredPeriods = periods.filter((item) => {
    const nama = String(item.nama || "").toLowerCase();
    const periodId = String(item.pmbperiodid || item.id || "").toLowerCase();
    const query = search.toLowerCase();
    return nama.includes(query) || periodId.includes(query);
  });

  const totalPages = Math.ceil(filteredPeriods.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedPeriods = filteredPeriods.slice(startIndex, startIndex + itemsPerPage);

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

  return (
    <div className="container-fluid">
      <h1 className="mb-4 fs-3">Periode PMB Unipdu</h1>

      {showModal && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog modal-lg modal-dialog-centered">
            <div className="modal-content border-0 shadow">
              <div className="modal-header admin-modal-header text-white">
                <h5 className="modal-title">{editId ? "Edit Periode" : "Tambah Periode"}</h5>
                <button type="button" className="btn-close btn-close-white" onClick={() => { setShowModal(false); resetForm(); }}></button>
              </div>
              <div className="modal-body">
                <div className="row">
                  <div className="col-md-6 mb-3">
                    <label className="form-label">Kode Periode</label>
                    <input
                      type="text"
                      name="pmbperiodid"
                      className="form-control"
                      value={form.pmbperiodid}
                      onChange={handleChange}
                      disabled={editId !== null}
                      placeholder="Contoh: 20241"
                    />
                  </div>
                  <div className="col-md-6 mb-3">
                    <label className="form-label">Status Periode</label>
                    <select
                      name="statusperiode"
                      className="form-select"
                      value={form.statusperiode}
                      onChange={handleChange}
                    >
                      <option value="1">PMDK</option>
                      <option value="2">REGULER</option>
                    </select>
                  </div>
                  <div className="col-md-6 mb-3">
                    <label className="form-label">Tahun Periode</label>
                    <input
                      type="text"
                      name="tahun"
                      className="form-control"
                      value={form.tahun}
                      onChange={handleChange}
                      placeholder="Contoh: 2024"
                    />
                  </div>
                  <div className="col-md-6 mb-3">
                    <label className="form-label">Nama Periode</label>
                    <input
                      type="text"
                      name="nama"
                      className="form-control"
                      value={form.nama}
                      onChange={handleChange}
                      placeholder="Contoh: GELOMBANG 1"
                    />
                  </div>
                  <div className="col-md-6 mb-3">
                    <label className="form-label">Harga Token</label>
                    <input
                      type="number"
                      name="hargatoken"
                      className="form-control"
                      value={form.hargatoken}
                      onChange={handleChange}
                    />
                  </div>
                  <div className="col-md-6 mb-3">
                    <label className="form-label">Biaya Pendaftaran</label>
                    <input
                      type="number"
                      name="totalpendaftaran"
                      className="form-control"
                      value={form.totalpendaftaran}
                      onChange={handleChange}
                    />
                  </div>
                  <div className="col-md-6 mb-3">
                    <label className="form-label">Tanggal Mulai</label>
                    <input
                      type="date"
                      name="tglmulai"
                      className="form-control"
                      value={form.tglmulai}
                      onChange={handleChange}
                    />
                  </div>
                  <div className="col-md-6 mb-3">
                    <label className="form-label">Tanggal Selesai</label>
                    <input
                      type="date"
                      name="tglselesai"
                      className="form-control"
                      value={form.tglselesai}
                      onChange={handleChange}
                    />
                  </div>
                  <div className="col-md-12 mb-3">
                    <label className="form-label">Nomor SK Kelulusan</label>
                    <input
                      type="text"
                      name="skkelulusan"
                      className="form-control"
                      value={form.skkelulusan}
                      onChange={handleChange}
                      placeholder="Masukkan Nomor SK"
                    />
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button className="btn btn-secondary" onClick={() => { setShowModal(false); resetForm(); }}>Batal</button>
                <button className="btn btn-success" onClick={editId ? handleUpdate : handleAdd}>Simpan</button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="card shadow-sm border-0">
        <div className="card-header bg-white d-flex justify-content-between align-items-center py-3">
          <h5 className="mb-0">Daftar Periode</h5>
          <button
            className="btn btn-primary btn-sm"
            onClick={() => {
              resetForm();
              setShowModal(true);
            }}
          >
            Tambah Periode
          </button>
        </div>

        <div className="card-body">
          <div className="mb-3 w-25" style={{ minWidth: "200px" }}>
            <input
              type="text"
              className="form-control form-control-sm"
              placeholder="Cari kode atau nama..."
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
                  <th width="50">No</th>
                  <th>Kode</th>
                  <th>Status (Tahun)/Nama Periode/SK Kelulusan</th>
                  <th>Harga Token</th>
                  <th>Biaya Pendaftaran</th>
                  <th>Laporan</th>
                  <th>Daftar</th>
                  <th>Ujian</th>
                  <th>Kirim Siakad</th>
                </tr>
              </thead>
              <tbody>
                {paginatedPeriods.length === 0 ? (
                  <tr>
                    <td colSpan="9" className="text-center">
                      Data tidak ditemukan
                    </td>
                  </tr>
                ) : (
                  paginatedPeriods.map((period, index) => {
                    const statusText = period.statusperiode === 1 ? "PMDK" : "REGULER";
                    const isLaporan = period.laporan !== "Y";
                    const isDaftar = period.na !== "Y";
                    const isUjian = period.ujian !== "Y";
                    const globalIndex = startIndex + index + 1;

                    return (
                      <tr key={period.id}>
                        <td>{globalIndex}</td>
                        <td>
                          <button
                            className="btn btn-warning btn-sm me-2"
                            onClick={() => handleEdit(period)}
                          >
                            Edit
                          </button>
                          {period.pmbperiodid}
                        </td>
                        <td>
                          <span className="fw-medium">{period.nama}</span>
                          <br />
                          <small className="text-muted">
                            {statusText} ({period.tahun})
                          </small>
                          <br />
                          <small className="text-muted">
                            <b>{displayDate(period.tglmulai)}</b> s.d <b>{displayDate(period.tglselesai)}</b>
                          </small>
                          {period.skkelulusan && period.skkelulusan !== "NULL" && (
                            <>
                              <br />
                              <small className="text-info">{period.skkelulusan}</small>
                            </>
                          )}
                        </td>
                        <td>Rp. {(period.hargatoken || 0).toLocaleString("id-ID")}</td>
                        <td>Rp. {(period.totalpendaftaran || 0).toLocaleString("id-ID")}</td>
                        <td>
                          <button
                            className={`btn btn-sm ${isLaporan ? "btn-success" : "btn-danger"}`}
                            onClick={() => toggleLaporan(period.pmbperiodid || period.id, period.laporan)}
                            title={isLaporan ? "Klik untuk menonaktifkan laporan" : "Klik untuk mengaktifkan laporan"}
                          >
                            {isLaporan ? "Aktif" : "Tidak Aktif"}
                          </button>
                        </td>
                        <td>
                          <button
                            className={`btn btn-sm ${isDaftar ? "btn-success" : "btn-danger"}`}
                            onClick={() => toggleDaftar(period.pmbperiodid || period.id, period.na)}
                            title={isDaftar ? "Klik untuk menonaktifkan pendaftaran" : "Klik untuk mengaktifkan pendaftaran"}
                          >
                            {isDaftar ? "Aktif" : "Tidak Aktif"}
                          </button>
                        </td>
                        <td>
                          <button
                            className={`btn btn-sm ${isUjian ? "btn-success" : "btn-danger"}`}
                            onClick={() => toggleUjian(period.pmbperiodid || period.id, period.ujian)}
                            title={isUjian ? "Klik untuk menonaktifkan ujian" : "Klik untuk mengaktifkan ujian"}
                          >
                            {isUjian ? "Aktif" : "Tidak Aktif"}
                          </button>
                        </td>
                        <td>
                          <button
                            className="btn btn-primary btn-sm"
                            onClick={() => handleKirimSiakad(period)}
                          >
                            Kirim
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

        {totalPages > 1 && (
          <div className="card-footer bg-white d-flex justify-content-between align-items-center py-3">
            <div className="text-muted small">
              Menampilkan {startIndex + 1} - {Math.min(startIndex + itemsPerPage, filteredPeriods.length)} dari {filteredPeriods.length} data
            </div>
            <nav>
              <ul className="pagination pagination-sm mb-0">
                {/* First Page */}
                <li className={`page-item ${currentPage === 1 ? "disabled" : ""}`}>
                  <button type="button" className="page-link" onClick={() => setCurrentPage(1)} title="Halaman Pertama">
                    « First
                  </button>
                </li>
                {/* Previous Page */}
                <li className={`page-item ${currentPage === 1 ? "disabled" : ""}`}>
                  <button type="button" className="page-link" onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}>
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
                      onClick={() => typeof page === "number" && setCurrentPage(page)}
                      disabled={page === "..."}
                    >
                      {page}
                    </button>
                  </li>
                ))}

                {/* Next Page */}
                <li className={`page-item ${currentPage === totalPages ? "disabled" : ""}`}>
                  <button type="button" className="page-link" onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}>
                    Next ›
                  </button>
                </li>
                {/* Last Page */}
                <li className={`page-item ${currentPage === totalPages ? "disabled" : ""}`}>
                  <button type="button" className="page-link" onClick={() => setCurrentPage(totalPages)} title="Halaman Terakhir">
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
