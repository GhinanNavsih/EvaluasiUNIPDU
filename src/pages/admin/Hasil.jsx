import { useEffect, useState } from "react";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../../firebase/config";
import Swal from "sweetalert2";
import * as XLSX from "xlsx";

export default function Hasil() {
  const currentUser = JSON.parse(localStorage.getItem("adminUser")) || {};
  
  // Data lists
  const [penugasanList, setPenugasanList] = useState([]);
  const [fakultasList, setFakultasList] = useState([]);
  const [prodiList, setProdiList] = useState([]);
  const [dosenList, setDosenList] = useState([]);
  const [jadwalList, setJadwalList] = useState([]);
  const [penugasanJadwalList, setPenugasanJadwalList] = useState([]);
  const [daftarKuisionerList, setDaftarKuisionerList] = useState([]);

  // States
  const [loading, setLoading] = useState(false);
  const [tahunAktif, setTahunAktif] = useState(null);
  const [pilihanUtama, setPilihanUtama] = useState("");
  
  // Pagination & Modal states
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;
  
  const [selectedDetail, setSelectedDetail] = useState(null);
  const [showModal, setShowModal] = useState(false);

  // Button style requested: padding: 0.2rem 0.4rem and font-size: 0.75rem
  const buttonStyle = {
    padding: "0.2rem 0.4rem",
    fontSize: "0.75rem",
    borderRadius: "0.25rem",
  };

  const loadData = async () => {
    try {
      setLoading(true);
      const [penSnap, fakSnap, prodSnap, dosSnap, jadSnap, pjSnap, kSnap] = await Promise.all([
        getDocs(collection(db, "penugasan")),
        getDocs(collection(db, "fakultas")),
        getDocs(collection(db, "prodi")),
        getDocs(collection(db, "dosen")),
        getDocs(collection(db, "jadwal")),
        getDocs(collection(db, "penugasan_jadwal")),
        getDocs(collection(db, "daftar_kuisioner")),
      ]);

      const penData = penSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      const fakData = fakSnap.docs.map(doc => ({ ...doc.data(), id: doc.id })).filter(f => f.na === "N");
      const prodData = prodSnap.docs.map(doc => ({ ...doc.data(), id: doc.id })).filter(p => p.na === "N");
      const dosData = dosSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      const jadData = jadSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      const pjData = pjSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      const kData = kSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));

      setPenugasanList(penData);
      setFakultasList(fakData);
      setProdiList(prodData);
      setDosenList(dosData);
      setJadwalList(jadData);
      setPenugasanJadwalList(pjData);
      setDaftarKuisionerList(kData);

      // Determine active academic year: penugasan where na = 'N'
      const activePen = penData.find(p => p.na === "N" || p.na === "n");
      if (activePen) {
        const tId = activePen.tahunid !== undefined ? activePen.tahunid : activePen.TahunID;
        setTahunAktif(tId);
      }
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

  // Filtered & mapped items
  const processedItems = penugasanJadwalList
    .filter(pj => {
      const pjTahunId = pj.tahunid !== undefined ? pj.tahunid : pj.TahunID;
      return Number(pjTahunId) === Number(tahunAktif);
    })
    .map(pj => {
      const jId = pj.jadwalevaluasiid !== undefined ? pj.jadwalevaluasiid : pj.JadwalEvaluasiID;
      const jadwal = jadwalList.find(j => {
        const curJId = j.jadwalevaluasiid !== undefined ? j.jadwalevaluasiid : j.id;
        return Number(curJId) === Number(jId);
      });
      
      const prodi = prodiList.find(p => {
        const pId = p.prodiid !== undefined ? p.prodiid : p.id;
        return String(pId) === String(jadwal?.prodiid || "");
      });

      const dosen = dosenList.find(d => {
        const dId = d.login !== undefined ? d.login : d.Login;
        return String(dId) === String(jadwal?.dosenid || "");
      });

      return {
        ...pj,
        jadwal,
        prodiName: prodi ? prodi.nama : "-",
        prodiId: prodi ? (prodi.prodiid || prodi.id) : "",
        dosenName: dosen ? dosen.nama : "-",
        mkkode: jadwal ? jadwal.mkkode : "",
        namakelas: jadwal ? jadwal.namakelas : "",
        nama: jadwal ? jadwal.nama : "",
        sks: jadwal ? jadwal.sks : 0,
      };
    })
    // Filter by PilihanUtama if selected
    .filter(item => {
      if (!pilihanUtama) return true;
      return String(item.prodiId) === String(pilihanUtama);
    });

  // Sort by Dosen Name ASC
  processedItems.sort((a, b) => {
    return String(a.dosenName || "").localeCompare(String(b.dosenName || ""));
  });

  // Pagination calculations
  const totalItems = processedItems.length;
  const showPagination = totalItems > 6;
  const totalPages = Math.ceil(totalItems / itemsPerPage);
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = processedItems.slice(indexOfFirstItem, indexOfLastItem);

  const handlePageChange = (page) => {
    if (page >= 1 && page <= totalPages) {
      setCurrentPage(page);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleResetFilter = () => {
    setPilihanUtama("");
    setCurrentPage(1);
  };

  const renderPagination = () => {
    const pageRange = [];
    const delta = 2;

    for (let i = 1; i <= totalPages; i++) {
      if (
        i === 1 ||
        i === totalPages ||
        (i >= currentPage - delta && i <= currentPage + delta)
      ) {
        pageRange.push(i);
      } else if (
        (i === currentPage - delta - 1 && i > 1) ||
        (i === currentPage + delta + 1 && i < totalPages)
      ) {
        pageRange.push("...");
      }
    }
    return pageRange;
  };

  const getStatusBadge = (status) => {
    if (status === "B") {
      return "btn-danger";
    } else if (status === "D") {
      return "btn-warning";
    } else {
      return "btn-success";
    }
  };

  const openDetailModal = (item) => {
    let parsedScores = {};
    try {
      if (item.nilai) {
        parsedScores = JSON.parse(item.nilai);
      }
    } catch (e) {
      console.error("Error parsing nilai:", e);
    }
    
    // Map scores to daftarKuisioner details
    const details = daftarKuisionerList.map(q => {
      const qId = q.daftarkuisionerid;
      return {
        id: qId,
        nama: q.nama,
        sumber: q.sumber,
        score: parsedScores[qId] !== undefined ? parsedScores[qId] : "-"
      };
    });

    setSelectedDetail({
      ...item,
      details
    });
    setShowModal(true);
  };

  const handleExportExcel = () => {
    if (!tahunAktif) {
      Swal.fire("Warning", "Tahun Akademik aktif tidak ditemukan", "warning");
      return;
    }

    try {
      // 1. Prepare sheet headers and data
      const headers = ["No", "Prodi", "NIPY", "Nama Dosen", "Mata Kuliah", "Total Nilai"];
      
      const rows = processedItems.map((item, index) => {
        const no = index + 1;
        const prodi = item.prodiName || "-";
        
        const jId = item.jadwalevaluasiid !== undefined ? item.jadwalevaluasiid : item.JadwalEvaluasiID;
        const jadwal = item.jadwal;
        const dosenID = jadwal?.dosenid || "-";
        
        const namaDosen = item.dosenName || "-";
        
        const mkFormatted = `${item.mkkode || ""}-${item.nama || ""}-${item.sks || 0}/ Kelas${item.namakelas || ""}`;
        
        const totalNilai = item.totalnilai !== undefined ? item.totalnilai : (item.TotalNilai !== undefined ? item.TotalNilai : "-");

        return [
          no,
          { v: String(prodi), t: "s" },
          { v: String(dosenID), t: "s" },
          { v: String(namaDosen), t: "s" },
          { v: String(mkFormatted), t: "s" },
          totalNilai
        ];
      });

      // Combine headers and rows
      const worksheetData = [headers, ...rows];

      // 2. Create worksheet and workbook
      const worksheet = XLSX.utils.aoa_to_sheet(worksheetData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Data Penilaian Jadwal");

      // 3. Write and download file
      XLSX.writeFile(workbook, "Data-Penilaian-Per-MK.xlsx");
    } catch (error) {
      console.error("Export Excel Error:", error);
      Swal.fire("Error", "Gagal melakukan export excel: " + error.message, "error");
    }
  };

  return (
    <div className="container-fluid">
      <h1 className="mb-4 fs-3">
        <i className="fa fa-home me-2"></i> Hasil Penilaian <b><i>Evaluasi Unipdu</i></b>
      </h1>

      {loading && (
        <div className="alert alert-info py-2" role="status">
          Memproses data... Mohon tunggu.
        </div>
      )}

      <div className="card shadow-sm border-0">
        <div className="card-header bg-white py-3">
          <div className="row align-items-center">
            <div className="col-lg-6 mb-2 mb-lg-0">
              <button
                type="button"
                className="btn btn-warning btn-sm me-2"
                style={buttonStyle}
                onClick={handleResetFilter}
              >
                <i className="fa fa-home me-1"></i> Kembali
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                style={buttonStyle}
                onClick={handleExportExcel}
              >
                <i className="fa fa-cloud-download-alt me-1"></i> Export Data
              </button>
            </div>
            
            <div className="col-lg-6">
              <select
                name="PilihanUtama"
                id="PilihanUtama"
                className="form-select form-select-sm"
                value={pilihanUtama}
                onChange={(e) => {
                  setPilihanUtama(e.target.value);
                  setCurrentPage(1);
                }}
              >
                <option value="">Semua Prodi Utama</option>
                {fakultasList.map((fak) => {
                  const fakId = fak.fakultasid || fak.id;
                  const childProdis = prodiList.filter(
                    (p) => String(p.fakultasid) === String(fakId)
                  );
                  if (childProdis.length === 0) return null;
                  return (
                    <optgroup key={fakId} label={fak.nama}>
                      {childProdis.map((prod) => {
                        const prodId = prod.prodiid || prod.id;
                        return (
                          <option key={prodId} value={prodId}>
                            {prodId} - {prod.nama}
                          </option>
                        );
                      })}
                    </optgroup>
                  );
                })}
              </select>
            </div>
          </div>
        </div>

        <div className="card-body">
          <h4 className="fs-5 mb-3 text-secondary">Tahun Akademik : {tahunAktif || "-"}</h4>
          
          <div className="table-responsive">
            <table className="table table-bordered table-striped table-hover align-middle">
              <thead className="table-dark">
                <tr>
                  <th width="50">No</th>
                  <th>Prodi</th>
                  <th>Mata Kuliah</th>
                  <th>Nama Dosen</th>
                  <th width="100">Nilai</th>
                </tr>
              </thead>
              <tbody>
                {currentItems.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center text-muted">
                      Tidak ada data hasil penilaian
                    </td>
                  </tr>
                ) : (
                  currentItems.map((item, index) => {
                    const statusClass = getStatusBadge(item.status);
                    const globalIndex = indexOfFirstItem + index + 1;
                    return (
                      <tr
                        key={item.id}
                        onClick={() => openDetailModal(item)}
                        style={{ cursor: "pointer" }}
                        title="Klik untuk detail"
                      >
                        <td>{globalIndex}</td>
                        <td>{item.prodiName}</td>
                        <td>
                          <div>
                            <button
                              type="button"
                              className={`btn ${statusClass} btn-xs me-1`}
                              style={{ ...buttonStyle, cursor: "default" }}
                              onClick={(e) => e.stopPropagation()}
                            >
                              {item.mkkode || "-"}
                            </button>
                            <button
                              type="button"
                              className="btn btn-warning btn-xs"
                              style={{ ...buttonStyle, cursor: "default" }}
                              onClick={(e) => e.stopPropagation()}
                            >
                              Kelas: {item.namakelas || "-"}
                            </button>
                          </div>
                          <div className="mt-1">
                            <button
                              type="button"
                              className="btn btn-primary btn-xs text-start"
                              style={{ ...buttonStyle, cursor: "default" }}
                              onClick={(e) => e.stopPropagation()}
                            >
                              {item.nama || "-"} ({item.sks || 0} SKS)
                            </button>
                          </div>
                        </td>
                        <td>{item.dosenName}</td>
                        <td>
                          <span className="badge bg-secondary fs-6 py-2 px-3 fw-bold">
                            {item.totalnilai !== undefined ? item.totalnilai : (item.TotalNilai !== undefined ? item.TotalNilai : "-")}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {showPagination && totalPages > 1 && (
          <div className="card-footer bg-white d-flex justify-content-center py-3">
            <nav aria-label="Page navigation">
              <ul className="pagination pagination-sm mb-0">
                {/* First Page */}
                <li className={`page-item ${currentPage === 1 ? "disabled" : ""}`}>
                  <button className="page-link" onClick={() => handlePageChange(1)} style={buttonStyle}>
                    First
                  </button>
                </li>
                {/* Prev Page */}
                <li className={`page-item ${currentPage === 1 ? "disabled" : ""}`}>
                  <button className="page-link" onClick={() => handlePageChange(currentPage - 1)} style={buttonStyle}>
                    Prev
                  </button>
                </li>
                
                {/* Page Number Items */}
                {renderPagination().map((page, index) => {
                  if (page === "...") {
                    return (
                      <li key={`ellipsis-${index}`} className="page-item disabled">
                        <span className="page-link" style={buttonStyle}>...</span>
                      </li>
                    );
                  }
                  return (
                    <li key={page} className={`page-item ${currentPage === page ? "active" : ""}`}>
                      <button className="page-link" onClick={() => handlePageChange(page)} style={buttonStyle}>
                        {page}
                      </button>
                    </li>
                  );
                })}

                {/* Next Page */}
                <li className={`page-item ${currentPage === totalPages ? "disabled" : ""}`}>
                  <button className="page-link" onClick={() => handlePageChange(currentPage + 1)} style={buttonStyle}>
                    Next
                  </button>
                </li>
                {/* Last Page */}
                <li className={`page-item ${currentPage === totalPages ? "disabled" : ""}`}>
                  <button className="page-link" onClick={() => handlePageChange(totalPages)} style={buttonStyle}>
                    Last
                  </button>
                </li>
              </ul>
            </nav>
          </div>
        )}
      </div>

      {/* DETAIL MODAL POPUP */}
      {showModal && selectedDetail && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-lg modal-dialog-centered">
            <div className="modal-content border-0 shadow-lg">
              <div className="modal-header bg-dark text-white">
                <h5 className="modal-title">
                  <i className="fa fa-info-circle me-2"></i> Rincian Penilaian Evaluasi
                </h5>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  onClick={() => setShowModal(false)}
                  aria-label="Close"
                ></button>
              </div>
              <div className="modal-body">
                <div className="row mb-3 bg-light p-3 rounded mx-1">
                  <div className="col-md-6">
                    <p className="mb-1 text-muted">Mata Kuliah</p>
                    <h6 className="fw-bold">{selectedDetail.nama} ({selectedDetail.mkkode})</h6>
                    <p className="mb-1 text-muted mt-2">Dosen</p>
                    <h6 className="fw-bold">{selectedDetail.dosenName}</h6>
                  </div>
                  <div className="col-md-6">
                    <p className="mb-1 text-muted">Program Studi / SKS</p>
                    <h6 className="fw-bold">{selectedDetail.prodiName} ({selectedDetail.sks} SKS)</h6>
                    <p className="mb-1 text-muted mt-2">Total Nilai Akhir</p>
                    <h5 className="text-primary fw-bold">
                      {selectedDetail.totalnilai !== undefined ? selectedDetail.totalnilai : "-"}
                    </h5>
                  </div>
                </div>

                <h6 className="fw-bold mb-3 border-bottom pb-2">Skor Per Indikator Kuisioner</h6>
                <div className="table-responsive" style={{ maxHeight: "300px" }}>
                  <table className="table table-bordered table-striped align-middle">
                    <thead className="table-secondary">
                      <tr>
                        <th width="50">No</th>
                        <th>Indikator Pertanyaan</th>
                        <th width="120" className="text-center">Aspek</th>
                        <th width="80" className="text-center">Skor</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedDetail.details && selectedDetail.details.length > 0 ? (
                        selectedDetail.details.map((det, index) => (
                          <tr key={det.id || index}>
                            <td>{index + 1}</td>
                            <td>{det.nama || "-"}</td>
                            <td className="text-center">
                              <span className="badge bg-info text-dark text-uppercase">{det.sumber || "-"}</span>
                            </td>
                            <td className="text-center fw-bold text-primary">{det.score}</td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={4} className="text-center text-muted">
                            Tidak ada rincian nilai indikator
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
              <div className="modal-footer bg-light">
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={buttonStyle}
                  onClick={() => setShowModal(false)}
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
