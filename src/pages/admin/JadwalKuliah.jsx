import { useEffect, useState } from "react";
import { collection, getDocs, doc, writeBatch } from "firebase/firestore";
import { db } from "../../firebase/config";
import Swal from "sweetalert2";

export default function JadwalKuliah() {
  const currentUser = JSON.parse(localStorage.getItem("adminUser")) || {};
  const username = currentUser.username || "admin";

  const [jadwalData, setJadwalData] = useState([]);
  const [dosenList, setDosenList] = useState([]);
  const [prodiList, setProdiList] = useState([]);
  const [kelengkapanData, setKelengkapanData] = useState([]);
  const [presensiData, setPresensiData] = useState([]);
  const [loading, setLoading] = useState(false);

  // Search and Pagination states
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  // Import Jadwal states
  const [showImportModal, setShowImportModal] = useState(false);
  const [jsonInput, setJsonInput] = useState("");
  const [importProgress, setImportProgress] = useState(0);
  const [importStatus, setImportStatus] = useState("Menunggu proses...");
  const [importRunning, setImportRunning] = useState(false);

  // Import Kelengkapan states
  const [showKelModal, setShowKelModal] = useState(false);
  const [jsonKelInput, setJsonKelInput] = useState("");
  const [kelProgress, setKelProgress] = useState(0);
  const [kelStatus, setKelStatus] = useState("Menunggu proses...");
  const [kelRunning, setKelRunning] = useState(false);

  // Import Presensi states
  const [showPresModal, setShowPresModal] = useState(false);
  const [jsonPresInput, setJsonPresInput] = useState("");
  const [presProgress, setPresProgress] = useState(0);
  const [presStatus, setPresStatus] = useState("Menunggu proses...");
  const [presRunning, setPresRunning] = useState(false);

  const loadData = async () => {
    try {
      setLoading(true);
      // Fetch Dosen, Prodi, Jadwal, Kelengkapan, and Presensi concurrently
      const [dSnap, pSnap, jSnap, kSnap, prSnap] = await Promise.all([
        getDocs(collection(db, "dosen")),
        getDocs(collection(db, "prodi")),
        getDocs(collection(db, "jadwal")),
        getDocs(collection(db, "jadwal_kelengkapan")),
        getDocs(collection(db, "presensi"))
      ]);

      const dData = dSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      const pData = pSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      const jData = jSnap.docs
        .map(doc => ({ ...doc.data(), id: doc.id }))
        .filter(j => j.kodeid === "SISFO");
      const kData = kSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      const prData = prSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));

      setDosenList(dData);
      setProdiList(pData);
      setKelengkapanData(kData);
      setPresensiData(prData);

      // Helper function for sorting by Dosen Name ASC
      const resolveDosenName = (dosenId) => {
        const found = dData.find(d => Number(d.login) === Number(dosenId));
        return found ? found.nama : "";
      };

      // Sort by: TahunID DESC, ProdiID ASC, Dosen Name ASC
      jData.sort((a, b) => {
        // 1. TahunID DESC
        const tA = Number(a.tahunid || 0);
        const tB = Number(b.tahunid || 0);
        if (tB !== tA) return tB - tA;

        // 2. ProdiID ASC
        const pA = Number(a.prodiid || 0);
        const pB = Number(b.prodiid || 0);
        if (pA !== pB) return pA - pB;

        // 3. Dosen Name ASC
        const nameA = resolveDosenName(a.dosenid).toLowerCase();
        const nameB = resolveDosenName(b.dosenid).toLowerCase();
        return nameA.localeCompare(nameB);
      });

      setJadwalData(jData);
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

  const getProdiName = (prodiId) => {
    const found = prodiList.find(p => Number(p.prodiid) === Number(prodiId));
    return found ? found.nama : `Prodi ID ${prodiId}`;
  };

  const getDosenName = (dosenId) => {
    const found = dosenList.find(d => Number(d.login) === Number(dosenId));
    return found ? found.nama : `Dosen ID ${dosenId}`;
  };

  // --- IMPORT JADWAL HANDLERS ---
  const resetImportState = () => {
    setJsonInput("");
    setImportProgress(0);
    setImportStatus("Menunggu proses...");
    setImportRunning(false);
  };

  const startImport = async () => {
    if (!jsonInput.trim()) {
      return Swal.fire("Peringatan", "Data JSON jadwal kosong!", "warning");
    }

    let dataImport = [];
    try {
      dataImport = JSON.parse(jsonInput);
      if (!Array.isArray(dataImport)) {
        throw new Error("Data JSON harus berupa Array.");
      }
    } catch (e) {
      return Swal.fire("Error", "JSON tidak valid! " + e.message, "error");
    }

    setImportRunning(true);
    setImportStatus("Memulai import...");

    let currentIndex = 0;
    const total = dataImport.length;

    // Track active/existing records locally to handle auto-increment
    let currentSchedules = [...jadwalData];
    let maxEvaluasiId = currentSchedules.length > 0
      ? Math.max(...currentSchedules.map(j => Number(j.jadwalevaluasiid || 0)))
      : 0;

    const processNextBatch = async () => {
      if (currentIndex >= total) {
        setImportRunning(false);
        setImportProgress(100);
        setImportStatus("Import selesai!");
        Swal.fire("Berhasil", `Berhasil mengimpor ${total} data jadwal kuliah`, "success");
        return;
      }

      const batchSlice = dataImport.slice(currentIndex, currentIndex + 10);

      try {
        const batch = writeBatch(db);

        batchSlice.forEach((item) => {
          // Normalize keys to lowercase to match notes
          const normalized = {};
          Object.keys(item).forEach((key) => {
            normalized[key.toLowerCase()] = item[key];
          });

          const targetJadwalId = Number(normalized.jadwalid || 0);
          const targetDosenId = Number(normalized.dosenid || 0);

          if (!targetJadwalId) return; // Skip invalid records

          // Look up if a record with same jadwalid and dosenid combination already exists
          const existing = currentSchedules.find(
            j => Number(j.jadwalid) === targetJadwalId && Number(j.dosenid) === targetDosenId
          );

          let finalEvaluasiId;
          let isNew = false;
          let hasChanges = true;

          if (existing) {
            finalEvaluasiId = Number(existing.jadwalevaluasiid);
            
            // Check if all fields are identical to avoid wasting daily write quota
            const isSame = 
              existing.programid === (normalized.programid || "R") &&
              existing.nama === (normalized.nama || "") &&
              existing.ruangid === (normalized.ruangid || "") &&
              Number(existing.hariid) === Number(normalized.hariid || 0) &&
              Number(existing.rencanakehadiran) === Number(normalized.rencanakehadiran || 0) &&
              Number(existing.sks) === Number(normalized.sks || 0) &&
              existing.namakelas === (normalized.namakelas || "") &&
              Number(existing.prodiid) === Number(normalized.prodiid || 0) &&
              existing.lintasprodi === (normalized.lintasprodi || "N") &&
              Number(existing.tahunid) === Number(normalized.tahunid || 0) &&
              Number(existing.jumlahmhsw) === Number(normalized.jumlahmhsw || 0) &&
              existing.jammulai === (normalized.jammulai || "") &&
              existing.jamselesai === (normalized.jamselesai || "") &&
              Number(existing.kehadiran) === Number(normalized.kehadiran || 0) &&
              Number(existing.mkid) === Number(normalized.mkid || 0) &&
              existing.mkkode === (normalized.mkkode || "") &&
              existing.na === (normalized.na || "N") &&
              existing.daftarprodi === (normalized.daftarprodi || "") &&
              Number(existing.kapasitas) === Number(normalized.kapasitas || 0) &&
              existing.kodeid === (normalized.kodeid || "SISFO");

            if (isSame) {
              hasChanges = false;
            }
          } else {
            isNew = true;
            maxEvaluasiId++;
            finalEvaluasiId = maxEvaluasiId;
          }

          if (!hasChanges) {
            return; // Skip batch write for this record to conserve Firestore quota
          }

          const docRef = doc(db, "jadwal", String(finalEvaluasiId));

          const payload = {
            jadwalid: targetJadwalId,
            jadwalevaluasiid: finalEvaluasiId,
            programid: normalized.programid || "R",
            nama: normalized.nama || "",
            ruangid: normalized.ruangid || "",
            dosenid: targetDosenId,
            hariid: Number(normalized.hariid || 0),
            rencanakehadiran: Number(normalized.rencanakehadiran || 0),
            sks: Number(normalized.sks || 0),
            namakelas: normalized.namakelas || "",
            prodiid: Number(normalized.prodiid || 0),
            lintasprodi: normalized.lintasprodi || "N",
            tahunid: Number(normalized.tahunid || 0),
            jumlahmhsw: Number(normalized.jumlahmhsw || 0),
            jammulai: normalized.jammulai || "",
            jamselesai: normalized.jamselesai || "",
            kehadiran: Number(normalized.kehadiran || 0),
            mkid: Number(normalized.mkid || 0),
            mkkode: normalized.mkkode || "",
            na: normalized.na || "N",
            daftarprodi: normalized.daftarprodi || "",
            kapasitas: Number(normalized.kapasitas || 0),
            kodeid: normalized.kodeid || "SISFO",
            loginedit: username,
            tanggaledit: new Date(),
          };

          if (isNew) {
            payload.loginbuat = username;
            payload.tanggalbuat = new Date();
            
            // Add to local list to track auto-increment index for subsequent loops
            currentSchedules.push(payload);
          }

          batch.set(docRef, payload, { merge: true });
        });

        await batch.commit();

        currentIndex += batchSlice.length;
        const percent = Math.round((currentIndex / total) * 100);
        setImportProgress(percent);
        setImportStatus(`Processed ${currentIndex} dari ${total}`);

        // Wait 100ms before next batch (equivalent to setTimeout in PHP)
        setTimeout(processNextBatch, 100);
      } catch (err) {
        console.error(err);
        setImportRunning(false);
        Swal.fire("Error", "Terjadi kegagalan saat impor data: " + err.message, "error");
      }
    };

    processNextBatch();
  };

  // --- IMPORT KELENGKAPAN HANDLERS ---
  const resetKelState = () => {
    setJsonKelInput("");
    setKelProgress(0);
    setKelStatus("Menunggu proses...");
    setKelRunning(false);
  };

  const startKelImport = async () => {
    if (!jsonKelInput.trim()) {
      return Swal.fire("Peringatan", "Data JSON kelengkapan kosong!", "warning");
    }

    let dataImport = [];
    try {
      dataImport = JSON.parse(jsonKelInput);
      if (!Array.isArray(dataImport)) {
        throw new Error("Data JSON harus berupa Array.");
      }
    } catch (e) {
      return Swal.fire("Error", "JSON tidak valid! " + e.message, "error");
    }

    setKelRunning(true);
    setKelStatus("Memulai import...");

    let currentIndex = 0;
    const total = dataImport.length;

    let currentKel = [...kelengkapanData];
    let maxKelId = currentKel.length > 0
      ? Math.max(...currentKel.map(k => Number(k.jadwalkelengkapanid || 0)))
      : 0;

    const processNextBatch = async () => {
      if (currentIndex >= total) {
        setKelRunning(false);
        setKelProgress(100);
        setKelStatus("Import selesai!");
        Swal.fire("Berhasil", `Berhasil mengimpor ${total} data kelengkapan perkuliahan`, "success");
        return;
      }

      const batchSlice = dataImport.slice(currentIndex, currentIndex + 10);

      try {
        const batch = writeBatch(db);

        batchSlice.forEach((item) => {
          const normalized = {};
          Object.keys(item).forEach((key) => {
            normalized[key.toLowerCase()] = item[key];
          });

          const targetJadwalId = Number(normalized.jadwalid || 0);
          const targetDosenId = Number(normalized.dosenid || 0);
          const targetJenisId = Number(normalized.jeniskelengkapanid || 0);

          if (!targetJadwalId) return;

          // Look up if same combination exists in current local state
          const existing = currentKel.find(
            k => 
              Number(k.jadwalid) === targetJadwalId && 
              Number(k.dosenid) === targetDosenId && 
              Number(k.jeniskelengkapanid) === targetJenisId
          );

          let finalKelId;
          let isNew = false;
          let hasChanges = true;

          if (existing) {
            finalKelId = Number(existing.jadwalkelengkapanid);
            
            // Check if identical to avoid unnecessary writes
            const isSame = 
              existing.link === (normalized.link || "") &&
              existing.username === (normalized.username || "") &&
              existing.password === (normalized.password || "") &&
              existing.kode === (normalized.kode || "") &&
              existing.na === (normalized.na || "N") &&
              Number(existing.tahunid) === Number(normalized.tahunid || 0) &&
              existing.kodeid === (normalized.kodeid || "SISFO");

            if (isSame) {
              hasChanges = false;
            }
          } else {
            isNew = true;
            maxKelId++;
            finalKelId = maxKelId;
          }

          if (!hasChanges) {
            return; // Skip batch write
          }

          const docRef = doc(db, "jadwal_kelengkapan", String(finalKelId));

          const payload = {
            jadwalid: targetJadwalId,
            dosenid: targetDosenId,
            jeniskelengkapanid: targetJenisId,
            jadwalkelengkapanid: finalKelId,
            link: normalized.link || "",
            username: normalized.username || "",
            password: normalized.password || "",
            kode: normalized.kode || "",
            na: normalized.na || "N",
            tahunid: Number(normalized.tahunid || 0),
            kodeid: normalized.kodeid || "SISFO",
            loginedit: username,
            tanggaledit: new Date(),
          };

          if (isNew) {
            payload.loginbuat = username;
            payload.tanggalbuat = new Date();
            currentKel.push(payload);
          }

          batch.set(docRef, payload, { merge: true });
        });

        await batch.commit();

        currentIndex += batchSlice.length;
        const percent = Math.round((currentIndex / total) * 100);
        setKelProgress(percent);
        setKelStatus(`Processed ${currentIndex} dari ${total}`);

        setTimeout(processNextBatch, 100);
      } catch (err) {
        console.error(err);
        setKelRunning(false);
        Swal.fire("Error", "Terjadi kegagalan saat impor data: " + err.message, "error");
      }
    };

    processNextBatch();
  };

  // --- IMPORT PRESENSI HANDLERS ---
  const resetPresState = () => {
    setJsonPresInput("");
    setPresProgress(0);
    setPresStatus("Menunggu proses...");
    setPresRunning(false);
  };

  const startPresImport = async () => {
    if (!jsonPresInput.trim()) {
      return Swal.fire("Peringatan", "Data JSON jurnal presensi kosong!", "warning");
    }

    let dataImport = [];
    try {
      dataImport = JSON.parse(jsonPresInput);
      if (!Array.isArray(dataImport)) {
        throw new Error("Data JSON harus berupa Array.");
      }
    } catch (e) {
      return Swal.fire("Error", "JSON tidak valid! " + e.message, "error");
    }

    setPresRunning(true);
    setPresStatus("Memulai import...");

    let currentIndex = 0;
    const total = dataImport.length;

    let currentPres = [...presensiData];
    let maxPresId = currentPres.length > 0
      ? Math.max(...currentPres.map(p => Number(p.presensiid || 0)))
      : 0;

    const processNextBatch = async () => {
      if (currentIndex >= total) {
        setPresRunning(false);
        setPresProgress(100);
        setPresStatus("Import selesai!");
        Swal.fire("Berhasil", `Berhasil mengimpor ${total} data jurnal presensi`, "success");
        return;
      }

      const batchSlice = dataImport.slice(currentIndex, currentIndex + 10);

      try {
        const batch = writeBatch(db);

        batchSlice.forEach((item) => {
          const normalized = {};
          Object.keys(item).forEach((key) => {
            normalized[key.toLowerCase()] = item[key];
          });

          const targetJadwalId = Number(normalized.jadwalid || 0);
          const targetDosenId = Number(normalized.dosenid || 0);
          const targetPertemuan = Number(normalized.pertemuan || 0);

          if (!targetJadwalId) return;

          // Look up if same combination exists in current local state
          const existing = currentPres.find(
            p => 
              Number(p.jadwalid) === targetJadwalId && 
              Number(p.dosenid) === targetDosenId && 
              Number(p.pertemuan) === targetPertemuan
          );

          let finalPresId;
          let isNew = false;
          let hasChanges = true;

          // Convert date safely
          let importDate = new Date();
          if (normalized.tanggal && normalized.tanggal !== "0000-00-00") {
            const parsedDate = new Date(normalized.tanggal);
            if (!isNaN(parsedDate.getTime())) {
              importDate = parsedDate;
            }
          }

          if (existing) {
            finalPresId = Number(existing.presensiid);
            
            // Format existing date to timestamp representation or JS date comparison
            let existingSec = 0;
            if (existing.tanggal) {
              if (existing.tanggal.seconds !== undefined) {
                existingSec = existing.tanggal.seconds;
              } else if (existing.tanggal instanceof Date) {
                existingSec = Math.floor(existing.tanggal.getTime() / 1000);
              }
            }
            const importSec = Math.floor(importDate.getTime() / 1000);

            // Check if identical to avoid unnecessary writes
            const isSame = 
              existing.jamselesai === (normalized.jamselesai || "") &&
              existing.jammulai === (normalized.jammulai || "") &&
              Number(existing.tahunid) === Number(normalized.tahunid || 0) &&
              existingSec === importSec;

            if (isSame) {
              hasChanges = false;
            }
          } else {
            isNew = true;
            maxPresId++;
            finalPresId = maxPresId;
          }

          if (!hasChanges) {
            return; // Skip write
          }

          const docRef = doc(db, "presensi", String(finalPresId));

          const payload = {
            jadwalid: targetJadwalId,
            dosenid: targetDosenId,
            pertemuan: targetPertemuan,
            presensiid: finalPresId,
            jamselesai: normalized.jamselesai || "",
            jammulai: normalized.jammulai || "",
            tahunid: Number(normalized.tahunid || 0),
            tanggal: importDate,
            loginedit: username,
            tanggaledit: new Date(),
          };

          if (isNew) {
            payload.loginbuat = username;
            payload.tanggalbuat = new Date();
            currentPres.push(payload);
          }

          batch.set(docRef, payload, { merge: true });
        });

        await batch.commit();

        currentIndex += batchSlice.length;
        const percent = Math.round((currentIndex / total) * 100);
        setPresProgress(percent);
        setPresStatus(`Processed ${currentIndex} dari ${total}`);

        setTimeout(processNextBatch, 100);
      } catch (err) {
        console.error(err);
        setPresRunning(false);
        Swal.fire("Error", "Terjadi kegagalan saat impor data: " + err.message, "error");
      }
    };

    processNextBatch();
  };

  // --- FILTER & PAGINATION ---
  const filteredJadwal = jadwalData.filter(j => {
    const mkName = String(j.nama || "").toLowerCase();
    const mkKode = String(j.mkkode || "").toLowerCase();
    const tahunId = String(j.tahunid || "").toLowerCase();
    const kelasName = String(j.namakelas || "").toLowerCase();
    const prodiName = getProdiName(j.prodiid).toLowerCase();
    const dosenName = getDosenName(j.dosenid).toLowerCase();
    const query = search.toLowerCase();

    return (
      mkName.includes(query) ||
      mkKode.includes(query) ||
      tahunId.includes(query) ||
      kelasName.includes(query) ||
      prodiName.includes(query) ||
      dosenName.includes(query)
    );
  });

  const totalPages = Math.ceil(filteredJadwal.length / itemsPerPage);
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = filteredJadwal.slice(indexOfFirstItem, indexOfLastItem);

  const handlePageChange = (pageNumber) => {
    if (pageNumber >= 1 && pageNumber <= totalPages) {
      setCurrentPage(pageNumber);
      window.scrollTo({
        top: 0,
        behavior: "smooth",
      });
    }
  };

  const handleSearchChange = (e) => {
    setSearch(e.target.value);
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

  return (
    <div className="container-fluid">
      <h1 className="mb-4 fs-3">
        <i className="fa fa-home me-2"></i> Data Jadwal Kuliah <b><i>Evaluasi Unipdu</i></b>
      </h1>

      {loading && (
        <div className="alert alert-info py-2" role="status">
          Memproses data... Mohon tunggu.
        </div>
      )}

      <div className="card shadow-sm border-0">
        <div className="card-header bg-white py-3 d-flex flex-wrap gap-2 justify-content-between align-items-center">
          <div className="d-flex flex-wrap gap-2">
            <button type="button" className="btn btn-info btn-sm text-white fw-semibold">
              Jadwal Mata Kuliah
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm fw-semibold"
              onClick={() => {
                resetImportState();
                setShowImportModal(true);
              }}
            >
              Import Jadwal
            </button>
            <button
              type="button"
              className="btn btn-danger btn-sm fw-semibold"
              onClick={() => {
                resetKelState();
                setShowKelModal(true);
              }}
            >
              Import Kelengkapan Perkuliahan
            </button>
            <button
              type="button"
              className="btn btn-warning btn-sm text-white fw-semibold"
              onClick={() => {
                resetPresState();
                setShowPresModal(true);
              }}
            >
              Import Jurnal Perkuliahan
            </button>
          </div>
          <div className="w-25" style={{ minWidth: "200px" }}>
            <input
              type="text"
              className="form-control form-control-sm"
              placeholder="Cari jadwal kuliah..."
              value={search}
              onChange={handleSearchChange}
            />
          </div>
        </div>

        <div className="card-body">
          <div className="table-responsive">
            <table className="table table-bordered table-striped table-hover align-middle">
              <thead className="table-dark">
                <tr>
                  <th width="50">No</th>
                  <th>TahunID</th>
                  <th>ProdiID</th>
                  <th>Nama Dosen</th>
                  <th>Mata Kuliah</th>
                  <th>Kelas</th>
                </tr>
              </thead>
              <tbody>
                {currentItems.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="text-center">
                      Belum ada data jadwal kuliah
                    </td>
                  </tr>
                ) : (
                  currentItems.map((jadwalVal, index) => {
                    const globalIndex = indexOfFirstItem + index + 1;
                    return (
                      <tr key={jadwalVal.id}>
                        <td>{globalIndex}</td>
                        <td>{jadwalVal.tahunid}</td>
                        <td>{getProdiName(jadwalVal.prodiid)}</td>
                        <td>{getDosenName(jadwalVal.dosenid)}</td>
                        <td>
                          <span className="fw-medium">{jadwalVal.nama}</span>{" "}
                          <sub className="text-muted font-monospace"><b>{jadwalVal.mkkode}</b></sub>
                        </td>
                        <td>{jadwalVal.namakelas}</td>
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
          <div className="card-footer bg-white d-flex justify-content-center py-3">
            <nav aria-label="Page navigation">
              <ul className="pagination pagination-sm mb-0">
                {/* First Page */}
                <li className={`page-item ${currentPage === 1 ? "disabled" : ""}`}>
                  <button className="page-link" onClick={() => handlePageChange(1)}>
                    First
                  </button>
                </li>
                {/* Prev Page */}
                <li className={`page-item ${currentPage === 1 ? "disabled" : ""}`}>
                  <button className="page-link" onClick={() => handlePageChange(currentPage - 1)}>
                    Prev
                  </button>
                </li>

                {/* Page Number Items */}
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

                {/* Next Page */}
                <li className={`page-item ${currentPage === totalPages ? "disabled" : ""}`}>
                  <button className="page-link" onClick={() => handlePageChange(currentPage + 1)}>
                    Next
                  </button>
                </li>
                {/* Last Page */}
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

      {/* MODAL IMPORT JADWAL */}
      {showImportModal && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-lg modal-dialog-centered">
            <div className="modal-content border-0 shadow">
              <div className="modal-header bg-primary text-white">
                <h5 className="modal-title fw-bold">
                  <i className="fa fa-upload me-2"></i> Ambil Data Jadwal dari Siakad
                </h5>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  onClick={() => {
                    if (!importRunning) {
                      setShowImportModal(false);
                      resetImportState();
                    }
                  }}
                  disabled={importRunning}
                ></button>
              </div>
              <div className="modal-body">
                {/* Progress Bar & Status */}
                {(importRunning || importProgress > 0) && (
                  <div className="mb-4">
                    <div className="progress" style={{ height: "30px", borderRadius: "8px", overflow: "hidden" }}>
                      <div
                        className="progress-bar bg-success progress-bar-striped progress-bar-animated fs-6 fw-bold text-center"
                        role="progressbar"
                        style={{ width: `${importProgress}%`, lineHeight: "30px" }}
                        aria-valuenow={importProgress}
                        aria-valuemin="0"
                        aria-valuemax="100"
                      >
                        {importProgress}%
                      </div>
                    </div>
                    <div className="mt-2 text-center fw-bold text-secondary" id="statusImport" style={{ fontSize: "0.95rem" }}>
                      {importStatus}
                    </div>
                  </div>
                )}

                {/* Success Alert */}
                {!importRunning && importProgress === 100 && (
                  <div className="alert alert-success text-center py-3 mb-4 fw-semibold shadow-sm" style={{ borderRadius: "8px" }}>
                    <i className="fa fa-check-circle me-2 fs-5 align-middle"></i> 
                    Proses Import Selesai 100%! Data berhasil diselaraskan ke database.
                  </div>
                )}

                {/* Textarea Input Form */}
                {!importRunning && importProgress === 0 && (
                  <div id="formImport">
                    <div className="mb-3">
                      <label className="form-label fw-bold text-dark fs-6 mb-2">Data Jadwal (Format JSON)</label>
                      <textarea
                        className="form-control font-monospace border-2"
                        rows="11"
                        placeholder='Paste data JSON jadwal kuliah di sini... Contoh: [{"jadwalid": 20238, "nama": "MATAKULIAH", ...}]'
                        value={jsonInput}
                        onChange={(e) => setJsonInput(e.target.value)}
                        style={{ fontSize: "0.82rem", borderRadius: "8px", resize: "none" }}
                      ></textarea>
                    </div>
                  </div>
                )}
              </div>
              <div className="modal-footer bg-light py-3 border-top-0 d-flex justify-content-end gap-2" style={{ borderBottomLeftRadius: "8px", borderBottomRightRadius: "8px" }}>
                {!importRunning && importProgress === 0 && (
                  <>
                    <button
                      type="button"
                      className="btn btn-danger fw-semibold px-4"
                      onClick={() => setShowImportModal(false)}
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      className="btn btn-success fw-semibold px-4"
                      onClick={startImport}
                    >
                      Start Import
                    </button>
                  </>
                )}
                {importProgress === 100 && !importRunning && (
                  <button
                    type="button"
                    className="btn btn-primary fw-semibold px-4"
                    onClick={() => {
                      setShowImportModal(false);
                      resetImportState();
                      loadData();
                    }}
                  >
                    Tutup
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL IMPORT KELENGKAPAN PERKULIAHAN */}
      {showKelModal && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-lg modal-dialog-centered">
            <div className="modal-content border-0 shadow">
              <div className="modal-header bg-danger text-white">
                <h5 className="modal-title fw-bold">
                  <i className="fa fa-folder-open me-2"></i> Import Kelengkapan Perkuliahan dari Siakad
                </h5>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  onClick={() => {
                    if (!kelRunning) {
                      setShowKelModal(false);
                      resetKelState();
                    }
                  }}
                  disabled={kelRunning}
                ></button>
              </div>
              <div className="modal-body">
                {/* Progress Bar & Status */}
                {(kelRunning || kelProgress > 0) && (
                  <div className="mb-4">
                    <div className="progress" style={{ height: "30px", borderRadius: "8px", overflow: "hidden" }}>
                      <div
                        className="progress-bar bg-success progress-bar-striped progress-bar-animated fs-6 fw-bold text-center"
                        role="progressbar"
                        style={{ width: `${kelProgress}%`, lineHeight: "30px" }}
                        aria-valuenow={kelProgress}
                        aria-valuemin="0"
                        aria-valuemax="100"
                      >
                        {kelProgress}%
                      </div>
                    </div>
                    <div className="mt-2 text-center fw-bold text-secondary" id="statusKelImport" style={{ fontSize: "0.95rem" }}>
                      {kelStatus}
                    </div>
                  </div>
                )}

                {/* Success Alert */}
                {!kelRunning && kelProgress === 100 && (
                  <div className="alert alert-success text-center py-3 mb-4 fw-semibold shadow-sm" style={{ borderRadius: "8px" }}>
                    <i className="fa fa-check-circle me-2 fs-5 align-middle"></i> 
                    Proses Import Kelengkapan Selesai 100%! Data berhasil diselaraskan ke database.
                  </div>
                )}

                {/* Textarea Input Form */}
                {!kelRunning && kelProgress === 0 && (
                  <div id="formKelImport">
                    <div className="mb-3">
                      <label className="form-label fw-bold text-dark fs-6 mb-2">Data Kelengkapan (Format JSON)</label>
                      <textarea
                        className="form-control font-monospace border-2"
                        rows="11"
                        placeholder='Paste data JSON kelengkapan perkuliahan di sini... Contoh: [{"jadwalid": 20334, "dosenid": 12010212210, "jeniskelengkapanid": 3, "link": "...", ...}]'
                        value={jsonKelInput}
                        onChange={(e) => setJsonKelInput(e.target.value)}
                        style={{ fontSize: "0.82rem", borderRadius: "8px", resize: "none" }}
                      ></textarea>
                    </div>
                  </div>
                )}
              </div>
              <div className="modal-footer bg-light py-3 border-top-0 d-flex justify-content-end gap-2" style={{ borderBottomLeftRadius: "8px", borderBottomRightRadius: "8px" }}>
                {!kelRunning && kelProgress === 0 && (
                  <>
                    <button
                      type="button"
                      className="btn btn-secondary fw-semibold px-4"
                      onClick={() => setShowKelModal(false)}
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger fw-semibold px-4"
                      onClick={startKelImport}
                    >
                      Start Import
                    </button>
                  </>
                )}
                {kelProgress === 100 && !kelRunning && (
                  <button
                    type="button"
                    className="btn btn-primary fw-semibold px-4"
                    onClick={() => {
                      setShowKelModal(false);
                      resetKelState();
                      loadData();
                    }}
                  >
                    Tutup
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL IMPORT JURNAL PERKULIAHAN */}
      {showPresModal && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-lg modal-dialog-centered">
            <div className="modal-content border-0 shadow">
              <div className="modal-header bg-warning text-white">
                <h5 className="modal-title fw-bold">
                  <i className="fa fa-book me-2"></i> Import Jurnal Perkuliahan dari Siakad
                </h5>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  onClick={() => {
                    if (!presRunning) {
                      setShowPresModal(false);
                      resetPresState();
                    }
                  }}
                  disabled={presRunning}
                ></button>
              </div>
              <div className="modal-body">
                {/* Progress Bar & Status */}
                {(presRunning || presProgress > 0) && (
                  <div className="mb-4">
                    <div className="progress" style={{ height: "30px", borderRadius: "8px", overflow: "hidden" }}>
                      <div
                        className="progress-bar bg-success progress-bar-striped progress-bar-animated fs-6 fw-bold text-center"
                        role="progressbar"
                        style={{ width: `${presProgress}%`, lineHeight: "30px" }}
                        aria-valuenow={presProgress}
                        aria-valuemin="0"
                        aria-valuemax="100"
                      >
                        {presProgress}%
                      </div>
                    </div>
                    <div className="mt-2 text-center fw-bold text-secondary" id="statusPresImport" style={{ fontSize: "0.95rem" }}>
                      {presStatus}
                    </div>
                  </div>
                )}

                {/* Success Alert */}
                {!presRunning && presProgress === 100 && (
                  <div className="alert alert-success text-center py-3 mb-4 fw-semibold shadow-sm" style={{ borderRadius: "8px" }}>
                    <i className="fa fa-check-circle me-2 fs-5 align-middle"></i> 
                    Proses Import Jurnal Selesai 100%! Data berhasil diselaraskan ke database.
                  </div>
                )}

                {/* Textarea Input Form */}
                {!presRunning && presProgress === 0 && (
                  <div id="formPresImport">
                    <div className="mb-3">
                      <label className="form-label fw-bold text-dark fs-6 mb-2">Data Jurnal Presensi (Format JSON)</label>
                      <textarea
                        className="form-control font-monospace border-2"
                        rows="11"
                        placeholder='Paste data JSON jurnal presensi di sini... Contoh: [{"jadwalid": 20242, "dosenid": 11011013250, "pertemuan": 1, "jammulai": "10:00:00", ...}]'
                        value={jsonPresInput}
                        onChange={(e) => setJsonPresInput(e.target.value)}
                        style={{ fontSize: "0.82rem", borderRadius: "8px", resize: "none" }}
                      ></textarea>
                    </div>
                  </div>
                )}
              </div>
              <div className="modal-footer bg-light py-3 border-top-0 d-flex justify-content-end gap-2" style={{ borderBottomLeftRadius: "8px", borderBottomRightRadius: "8px" }}>
                {!presRunning && presProgress === 0 && (
                  <>
                    <button
                      type="button"
                      className="btn btn-secondary fw-semibold px-4"
                      onClick={() => setShowPresModal(false)}
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      className="btn btn-warning text-white fw-semibold px-4"
                      onClick={startPresImport}
                    >
                      Start Import
                    </button>
                  </>
                )}
                {presProgress === 100 && !presRunning && (
                  <button
                    type="button"
                    className="btn btn-primary fw-semibold px-4"
                    onClick={() => {
                      setShowPresModal(false);
                      resetPresState();
                      loadData();
                    }}
                  >
                    Tutup
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
