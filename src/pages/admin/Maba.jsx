import { useEffect, useState } from "react";
import { collection, getDocs, updateDoc, doc } from "firebase/firestore";
import { db } from "../../firebase/config";
import axios from "axios";
import Swal from "sweetalert2";

export default function Maba() {
  const [students, setStudents] = useState([]);
  const [periods, setPeriods] = useState([]);
  const [prodi, setProdi] = useState([]);
  const [fakultas, setFakultas] = useState([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(null); // stores mhswid of student currently being sent

  // Pagination & Filtering (6 items per page as requested)
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 6;

  const [filters, setFilters] = useState({
    period: "", // pmbperiodid
    prodi: "", // prodiid
    search: "", // pmbid or nama
  });

  // Load all collections safely
  const loadData = async () => {
    try {
      setLoading(true);

      // Fetch PMB periods (where laporan !== 'Y')
      const periodSnap = await getDocs(collection(db, "pmbperiod"));
      const periodData = periodSnap.docs
        .map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }))
        .filter((p) => p.laporan !== "Y");
      setPeriods(periodData);

      const activePeriodIds = periodData.map((p) => String(p.pmbperiodid || p.id));

      // Fetch PMB students to match outer joins
      const pmbSnap = await getDocs(collection(db, "pmb"));
      const pmbData = pmbSnap.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));

      // Fetch 'mhsw' collection where KodeID === 'SISFO' and NA === 'N'
      const mhswSnap = await getDocs(collection(db, "mhsw"));
      const mhswData = mhswSnap.docs
        .map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }))
        .filter((student) => {
          const isSisfo = student.kodeid === "SISFO";
          const isActive = (student.na || "N") === "N";
          
          // Match joined period constraint pp.Laporan = 'N' via pmb
          const matchedPmb = pmbData.find((p) => String(p.pmbid || p.id) === String(student.pmbid));
          if (!matchedPmb) return false;
          
          const hasActivePeriod = activePeriodIds.includes(String(matchedPmb.pmbperiodid || ""));
          return isSisfo && isActive && hasActivePeriod;
        });

      // Sort by m.TanggalBuat DESC
      mhswData.sort((a, b) => {
        const timeA = a.tanggalbuat?.seconds || 0;
        const timeB = b.tanggalbuat?.seconds || 0;
        return timeB - timeA;
      });
      setStudents(mhswData);

      // Fetch Prodi
      const prodiSnap = await getDocs(collection(db, "prodi"));
      const prodiData = prodiSnap.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));
      setProdi(prodiData);

      // Fetch Fakultas
      const fakSnap = await getDocs(collection(db, "fakultas"));
      const fakData = fakSnap.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));
      setFakultas(fakData);

    } catch (error) {
      console.error("Error loading data:", error);
      Swal.fire("Error", "Gagal memuat data: " + error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // --- FILTERS LOGIC ---
  const filteredStudents = students.filter((student) => {
    // 1. Period Filter (filters by joined pmb's pmbperiodid)
    if (filters.period) {
      // Find matching pmb record
      const studentPmb = student.pmbid || "";
      if (studentPmb) {
        // Find pmb record in our database if we need to filter
        // Actually, we can get it from student's own period if available, or just check student.pmbid period
        // Let's assume the student document contains pmbperiodid or matches by prefix/etc.
        // Wait, does the mhsw document have pmbperiodid?
        // Yes! In the printed doc of mhsw, we saw: pmbperiodid: '26P1'.
        const studentPeriod = String(student.pmbperiodid || "");
        if (studentPeriod !== String(filters.period)) return false;
      }
    }

    // 2. Prodi Filter (prodiid)
    if (filters.prodi) {
      const studentProdi = String(student.prodiid || "");
      if (studentProdi !== String(filters.prodi)) return false;
    }

    // 3. Search Filter (pmbid or nama)
    if (filters.search.trim()) {
      const queryStr = filters.search.toLowerCase();
      const pmbId = String(student.pmbid || "").toLowerCase();
      const nama = String(student.nama || "").toLowerCase();
      if (!pmbId.includes(queryStr) && !nama.includes(queryStr)) return false;
    }

    return true;
  });

  // Pagination calculation
  const totalPages = Math.ceil(filteredStudents.length / ITEMS_PER_PAGE);
  const indexOfLastItem = currentPage * ITEMS_PER_PAGE;
  const indexOfFirstItem = indexOfLastItem - ITEMS_PER_PAGE;
  const currentStudents = filteredStudents.slice(indexOfFirstItem, indexOfLastItem);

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

  // Helper getters
  const getProdiName = (prodiId) => {
    const item = prodi.find((p) => String(p.prodiid) === String(prodiId) || String(p.id) === String(prodiId));
    return item ? item.nama : prodiId || "-";
  };

  // cURL post helper
  const handleKirimSiakad = async (student) => {
    try {
      setSending(student.mhswid);
      
      Swal.fire({
        title: "Mengirim Data...",
        text: "Sedang mengirim data mahasiswa baru ke SIAKAD",
        allowOutsideClick: false,
        didOpen: () => {
          Swal.showLoading();
        },
      });

      // Format Timestamp fields to string before sending
      const formatDate = (val) => {
        if (!val) return "0000-00-00";
        if (typeof val === "object" && val.seconds !== undefined) {
          const d = new Date(val.seconds * 1000);
          return d.toISOString().split("T")[0];
        }
        if (val instanceof Date) {
          return val.toISOString().split("T")[0];
        }
        return String(val).split("T")[0];
      };

      const serializedStudent = {
        ...student,
        tanggallahir: formatDate(student.tanggallahir),
        txttgllahir: formatDate(student.txttgllahir),
        tanggalbuat: formatDate(student.tanggalbuat),
        tanggaledit: formatDate(student.tanggaledit),
        tgllulusasalpt: formatDate(student.tgllulusasalpt),
      };

      const payload = {
        auth_key: "UNIPDU_SECRET_2024",
        data_mahasiswa: serializedStudent,
      };

      // POST to target Siakad URL
      const response = await axios.post(
        "https://supersisfo.siakad.unipdu.ac.id/apimabapmb/terimamaba.php",
        payload,
        {
          headers: {
            "Content-Type": "application/json",
          },
          timeout: 30000,
        }
      );

      Swal.close();

      const response_data = response.data;
      if (response_data && response_data.status === "success") {
        // Update Firestore student document statuskirimsiakad = "Y"
        const studentRef = doc(db, "mhsw", String(student.id || student.mhswid));
        await updateDoc(studentRef, {
          statuskirimsiakad: "Y",
        });

        await Swal.fire({
          icon: "success",
          title: "Berhasil Kirim Ke SIAKAD",
          html: `
            <div class="text-start small">
              <p className="mb-1"><strong>Status:</strong> Data Berhasil Dikirim ke SIAKAD</p>
              <p className="mb-1"><strong>PMBID:</strong> ${response_data.pmb_id || "-"}</p>
              <p className="mb-1"><strong>NIM:</strong> ${response_data.mhsw_id || "-"}</p>
              <p className="mb-1"><strong>Aksi Kirim PMB:</strong> ${response_data.action_pmb || "-"}</p>
              <p className="mb-1"><strong>Aksi Kirim Mhsw:</strong> ${response_data.action_mhsw || "-"}</p>
              <p className="mb-0"><strong>Keterangan:</strong> ${response_data.message || "-"}</p>
            </div>
          `,
        });

        loadData();
      } else {
        await Swal.fire({
          icon: "error",
          title: "Gagal Kirim Ke SIAKAD",
          text: response_data?.message || "Data GAGAL Dikirim ke SIAKAD",
        });
      }
    } catch (error) {
      Swal.close();
      console.error(error);
      Swal.fire({
        icon: "error",
        title: "Gagal Kirim Ke SIAKAD",
        text: "Terjadi kesalahan saat memposting data: " + error.message,
      });
    } finally {
      setSending(null);
    }
  };

  return (
    <div className="container-fluid">
      <h1 className="mb-4 fs-3">
        <i className="fa fa-home"></i> Data Mahasiswa Baru <b><i>PMB Unipdu</i></b>
      </h1>

      {/* FILTER PANEL */}
      <div className="card shadow-sm border-0 mb-4">
        <div className="card-header bg-white py-3 fw-bold border-bottom">
          Filter Pencarian Berdasarkan Kategori
        </div>
        <div className="card-body">
          <div className="row g-2 align-items-center">
            {/* Filter Jalur */}
            <div className="col-lg-3">
              <select
                className="form-select form-select-sm"
                value={filters.period}
                onChange={(e) => {
                  setFilters({ ...filters, period: e.target.value });
                  setCurrentPage(1);
                }}
              >
                <option value="">Semua Jalur</option>
                {periods.map((p) => (
                  <option key={p.id} value={p.pmbperiodid || p.id}>
                    {p.nama} ({p.tahun})
                  </option>
                ))}
              </select>
            </div>

            {/* Filter Prodi Utama */}
            <div className="col-lg-4">
              <select
                className="form-select form-select-sm"
                value={filters.prodi}
                onChange={(e) => {
                  setFilters({ ...filters, prodi: e.target.value });
                  setCurrentPage(1);
                }}
              >
                <option value="">Semua Prodi Utama</option>
                {fakultas.filter(f => (f.na || "N") !== "Y").map((fak) => (
                  <optgroup key={fak.id} label={fak.nama}>
                    {prodi
                      .filter((p) => String(p.fakultasid) === String(fak.fakultasid || fak.id) && (p.na || "N") !== "Y")
                      .map((prod) => (
                        <option key={prod.id} value={prod.prodiid || prod.id}>
                          {prod.nama}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            </div>

            {/* Search Input */}
            <div className="col-lg-3">
              <input
                type="text"
                className="form-control form-control-sm"
                placeholder="PMBID / Nama"
                value={filters.search}
                onChange={(e) => {
                  setFilters({ ...filters, search: e.target.value });
                  setCurrentPage(1);
                }}
              />
            </div>

            {/* Reset Button */}
            <div className="col-lg-2">
              <button
                className="btn btn-outline-secondary btn-sm w-100"
                onClick={() => {
                  setFilters({ period: "", prodi: "", search: "" });
                  setCurrentPage(1);
                }}
              >
                Reset
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* MAIN DATA TABLE CARD */}
      <div className="card shadow-sm border-0 mb-4">
        <div className="card-header bg-white py-3 border-bottom">
          <button type="button" className="btn btn-primary btn-sm rounded-pill">
            <i className="fa fa-user me-1"></i> {filteredStudents.length} Mahasiswa Aktif
          </button>
        </div>

        <div className="card-body p-0">
          <div className="table-responsive">
            <table className="table align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th style={{ width: "80px", paddingLeft: "1.5rem" }}>No</th>
                  <th>NIM/PMBID/Nama</th>
                  <th>Program Studi</th>
                  <th style={{ paddingRight: "1.5rem" }}>Kirim Siakad</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="4" className="text-center py-5 text-muted">
                      Memproses data mahasiswa... Mohon tunggu.
                    </td>
                  </tr>
                ) : currentStudents.length === 0 ? (
                  <tr>
                    <td colSpan="4" className="text-center py-5 text-muted">
                      Tidak ada data mahasiswa baru ditemukan.
                    </td>
                  </tr>
                ) : (
                  currentStudents.map((item, index) => {
                    const rowNo = indexOfFirstItem + index + 1;
                    const studentPmbId = item.pmbid || "-";
                    const studentNim = item.mhswid || "-";
                    const prodiUtama = item.prodiid || "";
                    const isSent = item.statuskirimsiakad === "Y";

                    return (
                      <tr key={item.id}>
                        {/* No */}
                        <td style={{ paddingLeft: "1.5rem" }}>{rowNo}</td>

                        {/* NIM/PMBID/Nama */}
                        <td>
                          <div className="d-flex align-items-center gap-1">
                            <i className="fa fa-check-circle text-dark" style={{ fontSize: "14px" }}></i>
                            <span className="fw-semibold text-dark" style={{ fontSize: "13px" }}>
                              {studentNim} / {studentPmbId}
                            </span>
                          </div>
                          <div className="d-flex align-items-center gap-2 mt-1">
                            {item.kelamin === "P" ? (
                              <span className="badge bg-success" style={{ padding: "3px 6px", fontSize: "10px" }} title="Laki-Laki">
                                <i className="fa fa-male"></i>
                              </span>
                            ) : (
                              <span className="badge bg-danger" style={{ padding: "3px 6px", fontSize: "10px" }} title="Wanita">
                                <i className="fa fa-female"></i>
                              </span>
                            )}
                            <span className="fw-bold text-dark text-uppercase" style={{ fontSize: "13px" }}>{item.nama || "-"}</span>
                          </div>
                        </td>

                        {/* Program Studi */}
                        <td>
                          <div style={{ fontSize: "13px" }}>
                            <i className="fa fa-check-circle text-dark me-1" style={{ fontSize: "12px" }}></i>
                            {getProdiName(prodiUtama)}
                          </div>
                        </td>

                        {/* Kirim Siakad */}
                        <td style={{ paddingRight: "1.5rem" }}>
                          {isSent ? (
                            <button type="button" className="btn btn-danger btn-xs py-1 px-2" style={{ fontSize: "11px" }} disabled>
                              <i className="fa fa-power-off me-1"></i> Sudah Terkirim
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-primary btn-xs py-1 px-3"
                              style={{ fontSize: "11px" }}
                              onClick={() => handleKirimSiakad(item)}
                              disabled={sending === item.mhswid}
                            >
                              <i className="fa fa-paper-plane me-1"></i> Kirim
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* PAGINATION */}
        <div className="card-footer bg-white py-3 border-top d-flex justify-content-between align-items-center">
          <small className="text-muted">
            Menampilkan {currentStudents.length} dari {filteredStudents.length} calon mahasiswa
          </small>
          {totalPages > 1 && (
            <nav>
              <ul className="pagination pagination-sm mb-0">
                <li className={`page-item ${currentPage === 1 ? "disabled" : ""}`}>
                  <button type="button" className="page-link" onClick={() => handlePageChange(1)}>
                    « First
                  </button>
                </li>
                <li className={`page-item ${currentPage === 1 ? "disabled" : ""}`}>
                  <button type="button" className="page-link" onClick={() => handlePageChange(currentPage - 1)}>
                    ‹ Prev
                  </button>
                </li>
                {getPageNumbers().map((num, i) => (
                  <li
                    key={i}
                    className={`page-item ${num === currentPage ? "active" : ""} ${num === "..." ? "disabled" : ""}`}
                  >
                    {num === "..." ? (
                      <span className="page-link">...</span>
                    ) : (
                      <button type="button" className="page-link" onClick={() => handlePageChange(num)}>
                        {num}
                      </button>
                    )}
                  </li>
                ))}
                <li className={`page-item ${currentPage === totalPages ? "disabled" : ""}`}>
                  <button type="button" className="page-link" onClick={() => handlePageChange(currentPage + 1)}>
                    Next ›
                  </button>
                </li>
                <li className={`page-item ${currentPage === totalPages ? "disabled" : ""}`}>
                  <button type="button" className="page-link" onClick={() => handlePageChange(totalPages)}>
                    Last »
                  </button>
                </li>
              </ul>
            </nav>
          )}
        </div>
      </div>
    </div>
  );
}
