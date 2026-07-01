import { useEffect, useState } from "react";
import { collection, getDocs, doc, addDoc, updateDoc } from "firebase/firestore";
import { db } from "../../firebase/config";
import Swal from "sweetalert2";
import * as XLSX from "xlsx";

export default function Rekap() {
  const currentUser = JSON.parse(localStorage.getItem("adminUser")) || {};

  // Data lists
  const [penugasanList, setPenugasanList] = useState([]);
  const [fakultasList, setFakultasList] = useState([]);
  const [prodiList, setProdiList] = useState([]);
  const [dosenList, setDosenList] = useState([]);
  const [jadwalList, setJadwalList] = useState([]);
  const [penugasanLaporanList, setPenugasanLaporanList] = useState([]);

  // States
  const [loading, setLoading] = useState(false);
  const [tahunAktif, setTahunAktif] = useState("");
  const [pilihanUtama, setPilihanUtama] = useState("");

  // Pagination & Modal states
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  const [selectedDosenJadwal, setSelectedDosenJadwal] = useState(null);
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
      const [penSnap, fakSnap, prodSnap, dosSnap, jadSnap, plSnap] = await Promise.all([
        getDocs(collection(db, "penugasan")),
        getDocs(collection(db, "fakultas")),
        getDocs(collection(db, "prodi")),
        getDocs(collection(db, "dosen")),
        getDocs(collection(db, "jadwal")),
        getDocs(collection(db, "penugasan_laporan")),
      ]);

      const penData = penSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      const fakData = fakSnap.docs.map(doc => ({ ...doc.data(), id: doc.id })).filter(f => f.na === "N" || f.na === "n" || !f.na);
      const prodData = prodSnap.docs.map(doc => ({ ...doc.data(), id: doc.id })).filter(p => p.na === "N" || p.na === "n" || !p.na);
      const dosData = dosSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      const jadData = jadSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      const plData = plSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));

      setPenugasanList(penData);
      setFakultasList(fakData);
      setProdiList(prodData);
      setDosenList(dosData);
      setJadwalList(jadData);
      setPenugasanLaporanList(plData);

      // Determine active academic year: penugasan where na = 'N'
      const activePen = penData.find(p => String(p.na).toUpperCase() === "N");
      if (activePen) {
        const tId = activePen.tahunid !== undefined ? activePen.tahunid : activePen.TahunID;
        setTahunAktif(tId ? String(tId) : "");
      } else if (penData.length > 0) {
        // Fallback to the first penugasan if none is explicitly active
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

  // Process data: filter by TahunID and map dosen & prodi details
  const processedItems = penugasanLaporanList
    .filter(pl => {
      const plTahunId = pl.tahunid !== undefined ? pl.tahunid : pl.TahunID;
      return plTahunId && String(plTahunId) === String(tahunAktif);
    })
    .map(pl => {
      const dosen = dosenList.find(d => {
        const dLogin = d.login !== undefined ? d.login : d.Login;
        const plDosenId = pl.dosenid !== undefined ? pl.dosenid : pl.DosenID;
        return dLogin && String(dLogin) === String(plDosenId);
      });

      const prodi = prodiList.find(p => {
        const pId = p.prodiid !== undefined ? p.prodiid : p.id;
        return pId && String(pId) === String(dosen?.homebase || "");
      });

      const totalNilai = pl.totalnilai !== undefined ? pl.totalnilai : (pl.TotalNilai !== undefined ? pl.TotalNilai : 0);

      return {
        ...pl,
        dosenName: dosen ? dosen.nama : "Dosen N/A",
        gelarDosen: dosen ? (dosen.gelar || dosen.Gelar || "") : "",
        dosenLogin: dosen ? (dosen.login || dosen.Login) : "",
        dosenId: pl.dosenid !== undefined ? pl.dosenid : pl.DosenID,
        prodiName: prodi ? prodi.nama : "Prodi N/A",
        prodiId: prodi ? (prodi.prodiid || prodi.id) : "",
        totalNilai: totalNilai,
      };
    })
    // Filter by PilihanUtama (prodi filter) if selected
    .filter(item => {
      if (!pilihanUtama) return true;
      return String(item.prodiId) === String(pilihanUtama);
    });

  // Sort by Dosen Name ASC
  processedItems.sort((a, b) => {
    return String(a.dosenName).localeCompare(String(b.dosenName));
  });

  // Pagination
  const totalItems = processedItems.length;
  // If data is more than 6 rows, we add pagination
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

  const openDosenJadwalModal = (item) => {
    // Find all schedules for this dosen and academic year
    const matchedSchedules = jadwalList
      .filter(j => {
        const jTahunId = j.tahunid !== undefined ? j.tahunid : j.TahunID;
        const jDosenId = j.dosenid !== undefined ? j.dosenid : j.DosenID;
        return String(jTahunId) === String(tahunAktif) && String(jDosenId) === String(item.dosenLogin);
      })
      .map(j => {
        const prodi = prodiList.find(p => {
          const pId = p.prodiid !== undefined ? p.prodiid : p.id;
          const jProdiId = j.prodiid !== undefined ? j.prodiid : j.ProdiID;
          return pId && String(pId) === String(jProdiId);
        });

        return {
          ...j,
          prodiName: prodi ? prodi.nama : "Prodi N/A",
          mkkode: j.mkkode !== undefined ? j.mkkode : (j.MKKode || ""),
          namaMk: j.nama !== undefined ? j.nama : (j.Nama || ""),
          sks: j.sks !== undefined ? Number(j.sks) : (j.SKS ? Number(j.SKS) : 0),
        };
      });

    // Sort by ProdiID ASC
    matchedSchedules.sort((a, b) => {
      const pA = a.prodiid !== undefined ? a.prodiid : a.ProdiID;
      const pB = b.prodiid !== undefined ? b.prodiid : b.ProdiID;
      return String(pA || "").localeCompare(String(pB || ""));
    });

    setSelectedDosenJadwal({
      dosenName: item.dosenName,
      gelarDosen: item.gelarDosen,
      schedules: matchedSchedules
    });
    setShowModal(true);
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

  const handleExportExcel = () => {
    if (!tahunAktif) {
      Swal.fire("Warning", "Tahun Akademik aktif tidak ditemukan", "warning");
      return;
    }

    try {
      const headers = ["No", "Prodi", "Nama Dosen", "TotalNilai"];
      const rows = processedItems.map((item, index) => {
        const namaLengkapDosen = item.gelarDosen 
          ? `${item.dosenName}, ${item.gelarDosen}` 
          : item.dosenName;
        return [
          index + 1,
          { v: String(item.prodiName || ""), t: "s" },
          { v: String(namaLengkapDosen || ""), t: "s" },
          item.totalNilai
        ];
      });

      const worksheetData = [headers, ...rows];
      const worksheet = XLSX.utils.aoa_to_sheet(worksheetData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Data Penilaian Jadwal");
      XLSX.writeFile(workbook, "Data-Penilaian-Per-Dosen.xlsx");
    } catch (error) {
      console.error("Export Excel Error:", error);
      Swal.fire("Error", "Gagal melakukan export excel: " + error.message, "error");
    }
  };

  const handleGenerateRekap = async () => {
    if (!tahunAktif) {
      Swal.fire("Peringatan", "Tahun Akademik aktif tidak ditemukan", "warning");
      return;
    }

    const confirmResult = await Swal.fire({
      title: "Generate Rekap",
      text: "Apakah Anda yakin ingin men-generate rekap penilaian untuk tahun akademik aktif?",
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Ya, Generate",
      cancelButtonText: "Batal"
    });

    if (!confirmResult.isConfirmed) return;

    Swal.fire({
      title: "Generate Rekap",
      html: `
        <div style="width:100%; background:#ddd; margin-bottom:10px; border-radius: 4px; overflow: hidden;">
          <div id="swal-progress-bar" style="width:0%; height:30px; background:green; color:#fff; text-align:center; line-height:30px; font-weight:bold; transition: width 0.1s;">
            0%
          </div>
        </div>
        <div id="swal-status">Menghubungkan ke database...</div>
      `,
      allowOutsideClick: false,
      showConfirmButton: false,
      didOpen: () => {
        Swal.showLoading();
      }
    });

    try {
      const [pjSnap, plSnap] = await Promise.all([
        getDocs(collection(db, "penugasan_jadwal")),
        getDocs(collection(db, "penugasan_laporan"))
      ]);

      const pjData = pjSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      const currentPlData = plSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));

      const activeSchedules = jadwalList.filter(j => {
        const jTahunId = j.tahunid !== undefined ? j.tahunid : j.TahunID;
        return jTahunId && String(jTahunId) === String(tahunAktif);
      });

      const distinctDosenIds = Array.from(new Set(activeSchedules.map(j => {
        const dId = j.dosenid !== undefined ? j.dosenid : j.DosenID;
        return dId ? String(dId) : "";
      }).filter(Boolean)));

      if (distinctDosenIds.length === 0) {
        Swal.fire("Info", "Tidak ada data jadwal untuk tahun akademik aktif.", "info");
        return;
      }

      const batchSize = 5;
      for (let i = 0; i < distinctDosenIds.length; i += batchSize) {
        const batch = distinctDosenIds.slice(i, i + batchSize);

        await Promise.all(batch.map(async (dosenId) => {
          const dosenSchedules = activeSchedules.filter(j => {
            const jDosenId = j.dosenid !== undefined ? j.dosenid : j.DosenID;
            return String(jDosenId) === String(dosenId);
          });

          const dosenScheduleIds = dosenSchedules.map(j => {
            const jId = j.jadwalevaluasiid !== undefined ? j.jadwalevaluasiid : j.id;
            return String(jId);
          });

          const matchedPjs = pjData.filter(pj => {
            const pjTahunId = pj.tahunid !== undefined ? pj.tahunid : pj.TahunID;
            const pjStatus = pj.status !== undefined ? pj.status : (pj.Status !== undefined ? pj.Status : "");
            const pjJadwalId = pj.jadwalevaluasiid !== undefined ? pj.jadwalevaluasiid : pj.JadwalEvaluasiID;

            return String(pjTahunId) === String(tahunAktif) && 
                   String(pjStatus).toUpperCase() !== "B" && 
                   dosenScheduleIds.includes(String(pjJadwalId));
          });

          let totalNilai = 0;
          const jmlMK = matchedPjs.length;
          if (jmlMK > 0) {
            const sumNilai = matchedPjs.reduce((sum, pj) => {
              const val = pj.totalnilai !== undefined ? pj.totalnilai : (pj.TotalNilai !== undefined ? pj.TotalNilai : 0);
              return sum + Number(val);
            }, 0);
            totalNilai = Math.round(sumNilai / jmlMK);
          }

          const existingDoc = currentPlData.find(pl => {
            const plDosenId = pl.dosenid !== undefined ? pl.dosenid : pl.DosenID;
            const plTahunId = pl.tahunid !== undefined ? pl.tahunid : pl.TahunID;
            return String(plDosenId) === String(dosenId) && String(plTahunId) === String(tahunAktif);
          });

          const dataToSave = {
            DosenID: dosenId,
            dosenid: dosenId,
            TahunID: tahunAktif,
            tahunid: tahunAktif,
            TotalNilai: totalNilai,
            totalnilai: totalNilai,
            LoginBuat: currentUser.username || currentUser.Login || "admin",
            loginbuat: currentUser.username || currentUser.Login || "admin",
            TanggalBuat: new Date().toISOString().split("T")[0],
            tanggalbuat: new Date().toISOString().split("T")[0]
          };

          if (existingDoc) {
            await updateDoc(doc(db, "penugasan_laporan", existingDoc.id), dataToSave);
            Object.assign(existingDoc, dataToSave);
          } else {
            const docRef = await addDoc(collection(db, "penugasan_laporan"), dataToSave);
            currentPlData.push({
              ...dataToSave,
              id: docRef.id
            });
          }
        }));

        const processedCount = Math.min(i + batchSize, distinctDosenIds.length);
        const percent = Math.round((processedCount / distinctDosenIds.length) * 100);

        const progressBar = document.getElementById("swal-progress-bar");
        const statusText = document.getElementById("swal-status");
        if (progressBar) {
          progressBar.style.width = `${percent}%`;
          progressBar.innerHTML = `${percent}%`;
        }
        if (statusText) {
          statusText.innerHTML = `Processed ${processedCount} dari ${distinctDosenIds.length} dosen...`;
        }

        await new Promise(resolve => setTimeout(resolve, 100));
      }

      await loadData();
      Swal.fire("Berhasil", "Generate rekap penilaian selesai!", "success");
    } catch (error) {
      console.error("Generate Rekap Error:", error);
      Swal.fire("Error", "Terjadi kesalahan saat generate rekap: " + error.message, "error");
    }
  };

  return (
    <div className="container-fluid">
      <h1 className="mb-4 fs-3">
        <i className="fa fa-home me-2"></i> Rekap Penilaian Per-Dosen <b><i>Evaluasi Unipdu</i></b>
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
                <i className="fa fa-home me-1"></i> Daftar Rekap Penilaian
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm me-2"
                style={buttonStyle}
                onClick={handleGenerateRekap}
              >
                <i className="fa fa-paper-plane me-1"></i> Generate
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
                  const fakId = fak.fakultasid !== undefined ? fak.fakultasid : fak.id;
                  const associatedProdi = prodiList.filter(
                    (p) => String(p.fakultasid) === String(fakId)
                  );

                  if (associatedProdi.length === 0) return null;

                  return (
                    <optgroup key={fak.id} label={fak.nama}>
                      {associatedProdi.map((prod) => {
                        const prodId = prod.prodiid !== undefined ? prod.prodiid : prod.id;
                        return (
                          <option key={prod.id} value={prodId}>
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
          <h5 className="mb-3 text-muted">Tahun Akademik : {tahunAktif || "-"}</h5>
          <div className="table-responsive">
            <table className="table table-bordered table-striped table-hover align-middle">
              <thead className="table-dark">
                <tr>
                  <th width="50">No</th>
                  <th>Nama Dosen</th>
                  <th>Prodi</th>
                  <th width="150">Nilai</th>
                </tr>
              </thead>
              <tbody>
                {currentItems.length === 0 ? (
                  <tr>
                    <td colSpan="4" className="text-center py-3 text-muted">
                      Belum ada data rekap penilaian untuk tahun akademik {tahunAktif || "-"}
                    </td>
                  </tr>
                ) : (
                  currentItems.map((item, index) => {
                    const globalIndex = indexOfFirstItem + index + 1;
                    return (
                      <tr key={item.id}>
                        <td>{globalIndex}</td>
                        <td>
                          <span className="fw-bold">{item.dosenName}</span>{" "}
                          <span className="fw-medium">{item.gelarDosen}</span>
                          <br />
                          <small className="text-muted">NIPY : {item.dosenId}</small>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-danger btn-xs"
                            style={buttonStyle}
                            onClick={() => openDosenJadwalModal(item)}
                          >
                            {item.prodiName}
                          </button>
                        </td>
                        <td>
                          <span className="badge bg-secondary fs-6 py-2 px-3">{item.totalNilai}</span>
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
        {showPagination && totalPages > 1 && (
          <div className="card-footer bg-white d-flex justify-content-center py-3">
            <nav aria-label="Page navigation">
              <ul className="pagination pagination-sm mb-0">
                <li className={`page-item ${currentPage === 1 ? "disabled" : ""}`}>
                  <button className="page-link" onClick={() => handlePageChange(1)}>
                    First
                  </button>
                </li>
                <li className={`page-item ${currentPage === 1 ? "disabled" : ""}`}>
                  <button className="page-link" onClick={() => handlePageChange(currentPage - 1)}>
                    Prev
                  </button>
                </li>
                
                {renderPagination().map((page, index) => {
                  if (page === "...") {
                    return (
                      <li key={`ellipsis-${index}`} className="page-item disabled">
                        <span className="page-link">...</span>
                      </li>
                    );
                  }
                  return (
                    <li key={page} className={`page-item ${currentPage === page ? "active" : ""}`}>
                      <button className="page-link" onClick={() => handlePageChange(page)}>
                        {page}
                      </button>
                    </li>
                  );
                })}

                <li className={`page-item ${currentPage === totalPages ? "disabled" : ""}`}>
                  <button className="page-link" onClick={() => handlePageChange(currentPage + 1)}>
                    Next
                  </button>
                </li>
                <li className={`page-item ${currentPage === totalPages ? "disabled" : ""}`}>
                  <button className="page-link" onClick={() => handlePageChange(totalPages)}>
                    Last
                  </button>
                </li>
              </ul>
            </nav>
          </div>
        )}
      </div>

      {/* DETAIL MODAL POPUP */}
      {showModal && selectedDosenJadwal && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-xl modal-dialog-centered">
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title">
                  Data Jadwal MK Dosen - <span className="fw-bold">{selectedDosenJadwal.dosenName} {selectedDosenJadwal.gelarDosen}</span>
                </h5>
                <button type="button" className="btn-close" onClick={() => setShowModal(false)} aria-label="Close"></button>
              </div>
              <div className="modal-body" style={{ maxHeight: "70vh", overflowY: "auto" }}>
                {selectedDosenJadwal.schedules.length === 0 ? (
                  <div className="alert alert-warning">Tidak ada jadwal mata kuliah pada tahun akademik ini.</div>
                ) : (
                  <div className="table-responsive">
                    <table className="table table-bordered table-striped align-middle">
                      <thead className="table-dark">
                        <tr>
                          <th width="50">No</th>
                          <th>Prodi</th>
                          <th width="120">Kode MK</th>
                          <th>Mata Kuliah</th>
                          <th width="100">SKS</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedDosenJadwal.schedules.map((sch, index) => (
                          <tr key={sch.id}>
                            <td>{index + 1}</td>
                            <td>{sch.prodiName}</td>
                            <td><code>{sch.mkkode}</code></td>
                            <td>{sch.namaMk}</td>
                            <td>{sch.sks} SKS</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-danger"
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
