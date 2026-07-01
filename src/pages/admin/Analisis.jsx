import { useEffect, useState } from "react";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../../firebase/config";
import Swal from "sweetalert2";

export default function Analisis() {
  // Data lists
  const [penugasanList, setPenugasanList] = useState([]);
  const [fakultasList, setFakultasList] = useState([]);
  const [prodiList, setProdiList] = useState([]);
  const [dosenList, setDosenList] = useState([]);
  const [jadwalList, setJadwalList] = useState([]);
  const [penugasanJadwalList, setPenugasanJadwalList] = useState([]);
  const [kuisionerList, setKuisionerList] = useState([]);
  const [daftarKuisionerList, setDaftarKuisionerList] = useState([]);

  // States
  const [loading, setLoading] = useState(false);
  const [tahunAktif, setTahunAktif] = useState("");
  const [pilihanUtama, setPilihanUtama] = useState("");

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  // Detail Modal states
  const [selectedQuestion, setSelectedQuestion] = useState(null);
  const [showModal, setShowModal] = useState(false);

  // Button styles: padding: 0.2rem 0.4rem and font-size: 0.75rem
  const buttonStyle = {
    padding: "0.2rem 0.4rem",
    fontSize: "0.75rem",
    borderRadius: "0.25rem",
  };

  const loadData = async () => {
    try {
      setLoading(true);
      const [penSnap, fakSnap, prodSnap, dosSnap, jadSnap, pjSnap, kSnap, dkSnap] = await Promise.all([
        getDocs(collection(db, "penugasan")),
        getDocs(collection(db, "fakultas")),
        getDocs(collection(db, "prodi")),
        getDocs(collection(db, "dosen")),
        getDocs(collection(db, "jadwal")),
        getDocs(collection(db, "penugasan_jadwal")),
        getDocs(collection(db, "kuisioner")),
        getDocs(collection(db, "daftar_kuisioner")),
      ]);

      const penData = penSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      const fakData = fakSnap.docs.map(doc => ({ ...doc.data(), id: doc.id })).filter(f => f.na === "N" || f.na === "n" || !f.na);
      const prodData = prodSnap.docs.map(doc => ({ ...doc.data(), id: doc.id })).filter(p => p.na === "N" || p.na === "n" || !p.na);
      const dosData = dosSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      const jadData = jadSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      const pjData = pjSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      const kData = kSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      const dkData = dkSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));

      setPenugasanList(penData);
      setFakultasList(fakData);
      setProdiList(prodData);
      setDosenList(dosData);
      setJadwalList(jadData);
      setPenugasanJadwalList(pjData);
      setKuisionerList(kData);
      setDaftarKuisionerList(dkData);

      // Determine active academic year: penugasan where na = 'N' (case-insensitive)
      const activePen = penData.find(p => String(p.na).toUpperCase() === "N");
      if (activePen) {
        const tId = activePen.tahunid !== undefined ? activePen.tahunid : activePen.TahunID;
        setTahunAktif(tId ? String(tId) : "");
      } else if (penData.length > 0) {
        const tId = penData[0].tahunid !== undefined ? penData[0].tahunid : penData[0].TahunID;
        setTahunAktif(tId ? String(tId) : "");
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

  // 1. Find corresponding KuisionerID for active academic year
  const activeKuisioner = kuisionerList.find(k => {
    const kTahun = k.tahunid !== undefined ? k.tahunid : k.TahunID;
    return String(kTahun) === String(tahunAktif);
  });
  const activeKuisionerId = activeKuisioner ? (activeKuisioner.kuisionerid !== undefined ? activeKuisioner.kuisionerid : activeKuisioner.id) : null;

  // 2. Filter daftar_kuisioner matching this activeKuisionerId and NA !== 'Y'
  const activeQuestions = daftarKuisionerList.filter(q => {
    const qKuisId = q.kuisionerid !== undefined ? q.kuisionerid : q.KuisionerID;
    const isNa = q.na === "Y" || q.na === "y";
    return String(qKuisId) === String(activeKuisionerId) && !isNa;
  });

  // 3. Filter evaluations matching active year and status === 'S' and matches selected prodi
  const matchingEvaluations = penugasanJadwalList.filter(pj => {
    const pjTahun = pj.tahunid !== undefined ? pj.tahunid : pj.TahunID;
    const isSubmitted = pj.status === "S" || pj.status === "s";
    if (String(pjTahun) !== String(tahunAktif) || !isSubmitted) {
      return false;
    }

    const pjJadwalId = pj.jadwalevaluasiid !== undefined ? pj.jadwalevaluasiid : pj.JadwalEvaluasiID;
    const matchedJadwal = jadwalList.find(j => {
      const curJId = j.jadwalevaluasiid !== undefined ? j.jadwalevaluasiid : j.id;
      return String(curJId) === String(pjJadwalId);
    });

    if (pilihanUtama) {
      const jProdiId = matchedJadwal?.prodiid !== undefined ? matchedJadwal.prodiid : matchedJadwal?.ProdiID;
      return String(jProdiId) === String(pilihanUtama);
    }
    return true;
  });

  const jmlPenilaian = matchingEvaluations.length;

  // 4. Calculate score achievements for each question
  const processedQuestions = activeQuestions.map(q => {
    const qId = q.daftarkuisionerid !== undefined ? q.daftarkuisionerid : q.id;
    let totalNilai = 0;

    const evaluationDetails = matchingEvaluations.map(pj => {
      let parsedScores = {};
      try {
        if (pj.nilai) {
          const sanitizedNilai = typeof pj.nilai === "string" ? pj.nilai.replace(/'/g, '"') : pj.nilai;
          parsedScores = typeof sanitizedNilai === "string" ? JSON.parse(sanitizedNilai) : sanitizedNilai;
        }
      } catch (e) {
        console.error("Error parsing nilai:", e);
      }

      const score = Number(parsedScores[qId] || 0);
      totalNilai += score;

      // Find details for detail popup
      const pjJadwalId = pj.jadwalevaluasiid !== undefined ? pj.jadwalevaluasiid : pj.JadwalEvaluasiID;
      const matchedJadwal = jadwalList.find(j => {
        const curJId = j.jadwalevaluasiid !== undefined ? j.jadwalevaluasiid : j.id;
        return String(curJId) === String(pjJadwalId);
      });

      const matchedDosen = dosenList.find(d => {
        const dLogin = d.login !== undefined ? d.login : d.Login;
        return String(dLogin) === String(matchedJadwal?.dosenid || "");
      });

      return {
        id: pj.id,
        dosenName: matchedDosen ? matchedDosen.nama : "Dosen N/A",
        namaMk: matchedJadwal ? (matchedJadwal.nama || matchedJadwal.Nama || "") : "MK N/A",
        kelas: matchedJadwal ? (matchedJadwal.namakelas || matchedJadwal.NamaKelas || "") : "-",
        score: score
      };
    });

    // hitungMhsw = (value / JmlPenilaian) * 10
    const hitungMhsw = jmlPenilaian > 0 ? (totalNilai / jmlPenilaian) * 10 : 0;
    const roundedCapaian = Math.round(hitungMhsw);

    let warna = "bg-danger";
    if (roundedCapaian > 50 && roundedCapaian <= 75) {
      warna = "bg-warning";
    } else if (roundedCapaian > 75) {
      warna = "bg-success";
    }

    return {
      ...q,
      qId,
      totalNilai,
      capaian: roundedCapaian,
      warna,
      details: evaluationDetails
    };
  });

  // Sort by average score / capaian ASC (asort in PHP)
  processedQuestions.sort((a, b) => a.capaian - b.capaian);

  // Pagination calculations
  const totalItems = processedQuestions.length;
  const showPagination = totalItems > 6;
  const totalPages = Math.ceil(totalItems / itemsPerPage);
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = processedQuestions.slice(indexOfFirstItem, indexOfLastItem);

  const handlePageChange = (page) => {
    if (page >= 1 && page <= totalPages) {
      setCurrentPage(page);
    }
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

  const openDetailModal = (qItem) => {
    setSelectedQuestion(qItem);
    setShowModal(true);
  };

  return (
    <div className="container-fluid">
      {/* Header */}
      <div className="content-header mb-3">
        <div className="row">
          <div className="col-12">
            <h1 className="m-0 fs-3">
              Analisa Kuisioner Tahun : <b>{tahunAktif || "-"}</b>
            </h1>
          </div>
        </div>
      </div>

      {loading && (
        <div className="alert alert-info py-2" role="status">
          Memproses data... Mohon tunggu.
        </div>
      )}

      {/* Main card */}
      <div className="card shadow-sm border-0">
        <div className="card-header bg-white py-3">
          <div className="row align-items-center">
            <div className="col-lg-6">
              <h5 className="card-title mb-0 text-dark fw-bold">
                <i className="fa fa-chart-bar me-2 text-primary"></i>
                Analisa Representasi Hasil Kuisioner
              </h5>
            </div>
            <div className="col-lg-6 mt-2 mt-lg-0">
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
                            {prod.nama}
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
          {currentItems.length === 0 ? (
            <div className="text-center text-muted py-4">
              Tidak ada data kuisioner untuk ditampilkan
            </div>
          ) : (
            currentItems.map((qVal, index) => {
              return (
                <div 
                  key={qVal.qId} 
                  className="mb-4" 
                  style={{ cursor: "pointer" }}
                  onClick={() => openDetailModal(qVal)}
                  title="Klik untuk detail respons"
                >
                  <h6 className="fw-semibold text-dark mb-1">
                    {qVal.nama} <b className="text-muted">({qVal.sumber || ""})</b>{" "}
                    <span className="text-primary font-monospace ms-1">
                      (Capaian {qVal.capaian}% dari {jmlPenilaian} Penilaian)
                    </span>
                  </h6>
                  <div className="progress" style={{ height: "1.25rem" }}>
                    <div
                      className={`progress-bar ${qVal.warna} progress-bar-striped progress-bar-animated`}
                      role="progressbar"
                      aria-valuenow={qVal.capaian}
                      aria-valuemin="0"
                      aria-valuemax="100"
                      style={{ width: `${qVal.capaian}%` }}
                    >
                      {qVal.capaian}%
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* PAGINATION FOOTER */}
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

      {/* DETAIL MODAL (POPUP FORM/DETAIL style) */}
      {showModal && selectedQuestion && (
        <div className="modal fade show d-block" tabIndex="-1" role="dialog" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-lg modal-dialog-scrollable" role="document">
            <div className="modal-content border-0 shadow">
              <div className="modal-header bg-dark text-white">
                <h5 className="modal-title fs-6">Detail Capaian Respons</h5>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  aria-label="Close"
                  onClick={() => setShowModal(false)}
                ></button>
              </div>
              <div className="modal-body">
                <div className="mb-3">
                  <h6 className="fw-bold mb-1 text-primary">{selectedQuestion.nama}</h6>
                  <p className="text-muted small mb-0">Sumber: {selectedQuestion.sumber || "-"}</p>
                  <p className="fw-semibold mb-0 mt-2">
                    Capaian Rata-Rata: <span className="badge bg-secondary">{selectedQuestion.capaian}%</span>
                  </p>
                </div>
                
                <hr />

                <h6 className="fw-bold fs-6 mb-2">Rincian per Evaluasi Jadwal:</h6>
                <div className="table-responsive">
                  <table className="table table-bordered table-striped table-hover align-middle small">
                    <thead className="table-dark">
                      <tr>
                        <th width="40">No</th>
                        <th>Dosen</th>
                        <th>Mata Kuliah</th>
                        <th width="80">Kelas</th>
                        <th width="80" className="text-center">Skor (1-10)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedQuestion.details.length === 0 ? (
                        <tr>
                          <td colSpan="5" className="text-center text-muted">
                            Belum ada penilaian untuk butir kuisioner ini
                          </td>
                        </tr>
                      ) : (
                        selectedQuestion.details.map((det, dIdx) => (
                          <tr key={det.id || dIdx}>
                            <td>{dIdx + 1}</td>
                            <td>{det.dosenName}</td>
                            <td>{det.namaMk}</td>
                            <td>{det.kelas}</td>
                            <td className="text-center fw-bold text-success">{det.score}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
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
