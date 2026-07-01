import { useEffect, useState } from "react";
import { collection, getDocs, setDoc, updateDoc, doc, writeBatch, deleteDoc } from "firebase/firestore";
import { db } from "../../firebase/config";
import Swal from "sweetalert2";

export default function Penugasan() {
  const currentUser = JSON.parse(localStorage.getItem("adminUser")) || {};
  const username = currentUser.username || "admin";

  // Navigation / View states
  // 'main', 'daftar-asesor', 'daftar-jadwal-asesor', 'tambah-jadwal-asesor', 
  // 'daftar-asesor-pendamping', 'daftar-jadwal-asesor-pendamping', 'tambah-jadwal-asesor-pendamping'
  const [view, setView] = useState("main");

  // Modal show/hide states
  const [showPenugasanModal, setShowPenugasanModal] = useState(false);
  const [showAsesorModal, setShowAsesorModal] = useState(false);
  const [showCompanionModal, setShowCompanionModal] = useState(false);

  // Selection state
  const [selectedPenugasan, setSelectedPenugasan] = useState(null);
  const [selectedAsesor, setSelectedAsesor] = useState(null); // penugasan_asesor record
  const [selectedCompanionId, setSelectedCompanionId] = useState(null); // userid of companion

  // Data lists
  const [penugasanList, setPenugasanList] = useState([]);
  const [asesorList, setAsesorList] = useState([]);
  const [jadwalAsesorList, setJadwalAsesorList] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [allJadwal, setAllJadwal] = useState([]);
  const [allDosen, setAllDosen] = useState([]);
  const [allProdi, setAllProdi] = useState([]);
  const [allPenugasanJadwal, setAllPenugasanJadwal] = useState([]);

  // Loading
  const [loading, setLoading] = useState(false);

  // Pagination & Search
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  // Forms
  const [formPenugasan, setFormPenugasan] = useState({ nama: "", tahunid: "" });
  const [isEditPenugasan, setIsEditPenugasan] = useState(false);
  const [formAsesorUserId, setFormAsesorUserId] = useState("");
  const [formCompanionUserId, setFormCompanionUserId] = useState("");
  const [checkedSchedules, setCheckedSchedules] = useState([]);

  // Safe ID resolution helpers
  const getPenugasanId = (item) => {
    if (!item) return null;
    const val = item.penugasanid !== undefined ? item.penugasanid : (item.PenugasanID !== undefined ? item.PenugasanID : item.id);
    return val !== undefined ? Number(val) : null;
  };

  const getAsesorId = (item) => {
    if (!item) return null;
    const val = item.penugasanasesorid !== undefined ? item.penugasanasesorid : (item.PenugasanAsesorID !== undefined ? item.PenugasanAsesorID : item.id);
    return val !== undefined ? Number(val) : null;
  };

  const getPenugasanJadwalId = (item) => {
    if (!item) return null;
    const val = item.penugasanjadwalid !== undefined ? item.penugasanjadwalid : (item.PenugasanjadwalID !== undefined ? item.PenugasanjadwalID : item.id);
    return val !== undefined ? Number(val) : null;
  };

  const getJadwalEvaluasiId = (item) => {
    if (!item) return null;
    const val = item.jadwalevaluasiid !== undefined ? item.jadwalevaluasiid : (item.JadwalEvaluasiID !== undefined ? item.JadwalEvaluasiID : item.id);
    return val !== undefined ? Number(val) : null;
  };

  const getTahunId = (item) => {
    if (!item) return null;
    const val = item.tahunid !== undefined ? item.tahunid : item.TahunID;
    return val !== undefined ? Number(val) : null;
  };

  // Fetch static lists (dosen, prodi, users) once
  const fetchStaticLists = async () => {
    try {
      const [uSnap, dSnap, pSnap] = await Promise.all([
        getDocs(collection(db, "users")),
        getDocs(collection(db, "dosen")),
        getDocs(collection(db, "prodi")),
      ]);
      setAllUsers(uSnap.docs.map(doc => ({ ...doc.data(), id: doc.id })));
      setAllDosen(dSnap.docs.map(doc => ({ ...doc.data(), id: doc.id })));
      setAllProdi(pSnap.docs.map(doc => ({ ...doc.data(), id: doc.id })));
    } catch (err) {
      console.error("Gagal memuat data statis:", err);
    }
  };

  useEffect(() => {
    fetchStaticLists();
    loadPenugasan();
  }, []);

  const loadPenugasan = async () => {
    setLoading(true);
    try {
      const snap = await getDocs(collection(db, "penugasan"));
      const data = snap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      // Sort by tahunid DESC
      data.sort((a, b) => {
        const tA = getTahunId(a);
        const tB = getTahunId(b);
        return Number(tB || 0) - Number(tA || 0);
      });
      setPenugasanList(data);
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal memuat penugasan: " + error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const loadAsesor = async (penugasanId) => {
    setLoading(true);
    try {
      const [asesorSnap, pjSnap] = await Promise.all([
        getDocs(collection(db, "penugasan_asesor")),
        getDocs(collection(db, "penugasan_jadwal")),
      ]);

      const pjData = pjSnap.docs.map(doc => doc.data());
      setAllPenugasanJadwal(pjData);

      const data = asesorSnap.docs
        .map(doc => ({ ...doc.data(), id: doc.id }))
        .filter(item => {
          const itemPenugasanId = getPenugasanId(item);
          return Number(itemPenugasanId) === Number(penugasanId);
        });

      data.sort((a, b) => {
        const idA = getAsesorId(a);
        const idB = getAsesorId(b);
        return Number(idA || 0) - Number(idB || 0);
      });

      setAsesorList(data);
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal memuat asesor: " + error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const loadJadwalAsesor = async (asesorId) => {
    setLoading(true);
    try {
      const [pjSnap, jSnap] = await Promise.all([
        getDocs(collection(db, "penugasan_jadwal")),
        getDocs(collection(db, "jadwal")),
      ]);

      const pjData = pjSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      const jData = jSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));

      setAllJadwal(jData);

      const filtered = pjData.filter(item => {
        const itemAsesorId = getAsesorId(item);
        return Number(itemAsesorId) === Number(asesorId);
      });

      filtered.sort((a, b) => {
        const idA = getPenugasanJadwalId(a);
        const idB = getPenugasanJadwalId(b);
        return Number(idA || 0) - Number(idB || 0);
      });

      setJadwalAsesorList(filtered);
    } catch (error) {
      console.error(error);
      Swal.fire("Error", "Gagal memuat jadwal: " + error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const handlePageChange = (pageNumber) => {
    setCurrentPage(pageNumber);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const renderPagination = (totalPages) => {
    const pageRange = [];
    const delta = 2;
    for (let i = 1; i <= totalPages; i++) {
      if (i === 1 || i === totalPages || (i >= currentPage - delta && i <= currentPage + delta)) {
        pageRange.push(i);
      } else if ((i === currentPage - delta - 1 && i > 1) || (i === currentPage + delta + 1 && i < totalPages)) {
        pageRange.push("...");
      }
    }
    return pageRange;
  };

  const getUserName = (userId) => {
    const found = allUsers.find(u => Number(u.userid) === Number(userId));
    return found ? found.nama : `User ${userId}`;
  };

  const getDosenName = (dosenId) => {
    const found = allDosen.find(d => Number(d.login) === Number(dosenId));
    return found ? found.nama : "-";
  };

  const getProdiName = (prodiId) => {
    const found = allProdi.find(p => Number(p.prodiid) === Number(prodiId));
    return found ? found.nama : "-";
  };

  // --- ACTIONS ---

  // Main penugasan CRUD
  const savePenugasan = async (e) => {
    e.preventDefault();
    if (!formPenugasan.nama || !formPenugasan.tahunid) {
      Swal.fire("Peringatan", "Nama dan Tahun Akademik wajib diisi", "warning");
      return;
    }

    try {
      setLoading(true);
      const selectedId = getPenugasanId(selectedPenugasan);
      if (!isEditPenugasan) {
        const nextId = penugasanList.reduce((max, item) => {
          const itemId = getPenugasanId(item);
          return Math.max(max, Number(itemId || 0));
        }, 0) + 1;
        const newRef = doc(db, "penugasan", String(nextId));
        await setDoc(newRef, {
          penugasanid: nextId,
          nama: formPenugasan.nama,
          tahunid: Number(formPenugasan.tahunid),
          na: "Y",
          kodeid: "SISFO",
          loginbuat: username,
          tanggalbuat: new Date(),
          loginedit: "NULL",
          tanggaledit: "NULL"
        });
      } else {
        await updateDoc(doc(db, "penugasan", String(selectedId)), {
          nama: formPenugasan.nama,
          tahunid: Number(formPenugasan.tahunid),
          loginedit: username,
          tanggaledit: new Date()
        });
      }

      await loadPenugasan();
      setShowPenugasanModal(false);
      setFormPenugasan({ nama: "", tahunid: "" });
      Swal.fire("Berhasil", "Data berhasil disimpan", "success");
    } catch (err) {
      console.error(err);
      Swal.fire("Error", "Gagal menyimpan penugasan: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const togglePenugasanStatus = async (item) => {
    try {
      setLoading(true);
      const batch = writeBatch(db);
      
      // Deactivate all first
      penugasanList.forEach(p => {
        const pId = getPenugasanId(p);
        batch.update(doc(db, "penugasan", String(pId)), { na: "Y" });
      });

      // Activate the selected one
      const selectedId = getPenugasanId(item);
      batch.update(doc(db, "penugasan", String(selectedId)), { na: "N" });

      await batch.commit();
      await loadPenugasan();
      Swal.fire("Berhasil", "Status penugasan diupdate", "success");
    } catch (err) {
      console.error(err);
      Swal.fire("Error", "Gagal mengubah status: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  // Asesor CRUD
  const saveAsesor = async (e) => {
    e.preventDefault();
    if (!formAsesorUserId) {
      Swal.fire("Peringatan", "Silakan pilih Asesor", "warning");
      return;
    }

    try {
      setLoading(true);
      const snap = await getDocs(collection(db, "penugasan_asesor"));
      const allAsesor = snap.docs.map(doc => doc.data());
      const nextId = allAsesor.reduce((max, item) => {
        const idVal = getAsesorId(item);
        return Math.max(max, Number(idVal || 0));
      }, 0) + 1;

      const currentPenugasanId = getPenugasanId(selectedPenugasan);

      await setDoc(doc(db, "penugasan_asesor", String(nextId)), {
        penugasanasesorid: nextId,
        penugasanid: currentPenugasanId,
        userid: Number(formAsesorUserId),
        useridpendamping: "NULL",
        na: "N",
        kodeid: "SISFO",
        loginbuat: username,
        tanggalbuat: new Date(),
        loginedit: "NULL",
        tanggaledit: "NULL"
      });

      await loadAsesor(currentPenugasanId);
      setShowAsesorModal(false);
      setFormAsesorUserId("");
      Swal.fire("Berhasil", "Asesor berhasil ditugaskan", "success");
    } catch (err) {
      console.error(err);
      Swal.fire("Error", "Gagal menyimpan asesor: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const toggleAsesorStatus = async (item) => {
    const nextNa = item.na === "Y" ? "N" : "Y";
    const itemId = getAsesorId(item);
    const currentPenugasanId = getPenugasanId(selectedPenugasan);
    try {
      setLoading(true);
      await updateDoc(doc(db, "penugasan_asesor", String(itemId)), {
        na: nextNa,
        loginedit: username,
        tanggaledit: new Date()
      });
      await loadAsesor(currentPenugasanId);
      Swal.fire("Berhasil", "Status asesor berhasil diubah", "success");
    } catch (err) {
      console.error(err);
      Swal.fire("Error", "Gagal mengubah status: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  // Companion Asesor CRUD
  const saveCompanion = async (e) => {
    e.preventDefault();
    if (!formCompanionUserId) {
      Swal.fire("Peringatan", "Silakan pilih Asesor Pendamping", "warning");
      return;
    }

    const currentPenugasanId = getPenugasanId(selectedPenugasan);
    const currentAsesorId = getAsesorId(selectedAsesor);

    try {
      setLoading(true);
      let currentVal = String(selectedAsesor.useridpendamping || "");
      let nextVal = "";
      if (currentVal === "" || currentVal === "NULL") {
        nextVal = String(formCompanionUserId);
      } else {
        const split = currentVal.split(",").map(s => s.trim()).filter(Boolean);
        if (!split.includes(String(formCompanionUserId))) {
          split.push(String(formCompanionUserId));
        }
        nextVal = split.join(",");
      }

      await updateDoc(doc(db, "penugasan_asesor", String(currentAsesorId)), {
        useridpendamping: nextVal,
        loginedit: username,
        tanggaledit: new Date()
      });

      setSelectedAsesor(prev => ({ ...prev, useridpendamping: nextVal }));
      await loadAsesor(currentPenugasanId);

      setShowCompanionModal(false);
      setFormCompanionUserId("");
      Swal.fire("Berhasil", "Asesor pendamping berhasil ditambahkan", "success");
    } catch (err) {
      console.error(err);
      Swal.fire("Error", "Gagal menyimpan asesor pendamping: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  // Jadwal Utama CRUD
  const deleteJadwalUtama = async (item) => {
    if (item.status === "S" || item.status === "D") {
      Swal.fire("Peringatan", "Jadwal sudah ternilai tidak dapat dihapus", "warning");
      return;
    }

    const currentJadwalId = getPenugasanJadwalId(item);
    const currentAsesorId = getAsesorId(selectedAsesor);

    Swal.fire({
      title: "Apakah anda yakin?",
      text: "Data jadwal penugasan akan dihapus!",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Ya, Hapus!",
      cancelButtonText: "Batal"
    }).then(async (result) => {
      if (result.isConfirmed) {
        try {
          setLoading(true);
          await deleteDoc(doc(db, "penugasan_jadwal", String(currentJadwalId)));
          await loadJadwalAsesor(currentAsesorId);
          Swal.fire("Dihapus!", "Jadwal berhasil dihapus dari penugasan", "success");
        } catch (err) {
          console.error(err);
          Swal.fire("Error", "Gagal menghapus jadwal: " + err.message, "error");
        } finally {
          setLoading(false);
        }
      }
    });
  };

  const saveJadwalUtama = async (e) => {
    e.preventDefault();
    if (checkedSchedules.length === 0) {
      Swal.fire("Peringatan", "Pilih setidaknya satu jadwal", "warning");
      return;
    }

    const currentAsesorId = getAsesorId(selectedAsesor);
    const currentTahunId = getTahunId(selectedPenugasan);

    try {
      setLoading(true);
      const snap = await getDocs(collection(db, "penugasan_jadwal"));
      const allPj = snap.docs.map(doc => doc.data());
      let nextId = allPj.reduce((max, item) => {
        const idVal = getPenugasanJadwalId(item);
        return Math.max(max, Number(idVal || 0));
      }, 0) + 1;

      const batch = writeBatch(db);
      for (const jadwalEvaluasiId of checkedSchedules) {
        const ref = doc(db, "penugasan_jadwal", String(nextId));
        batch.set(ref, {
          penugasanjadwalid: nextId,
          penugasanasesorid: Number(currentAsesorId),
          jadwalevaluasiid: Number(jadwalEvaluasiId),
          tahunid: Number(currentTahunId),
          useridpendamping: "NULL",
          na: "N",
          status: "N",
          loginbuat: username,
          tanggalbuat: new Date(),
          loginedit: "NULL",
          tanggaledit: "NULL"
        });
        nextId++;
      }

      await batch.commit();
      await loadJadwalAsesor(currentAsesorId);
      setView("daftar-jadwal-asesor");
      setCheckedSchedules([]);
      Swal.fire("Berhasil", "Jadwal berhasil ditambahkan", "success");
    } catch (err) {
      console.error(err);
      Swal.fire("Error", "Gagal menyimpan jadwal: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  // Companion Schedule CRUD
  const deleteJadwalCompanion = async (item) => {
    if (item.status === "S" || item.status === "D") {
      Swal.fire("Peringatan", "Jadwal sudah ternilai tidak dapat dihapus", "warning");
      return;
    }

    const currentJadwalId = getPenugasanJadwalId(item);
    const currentAsesorId = getAsesorId(selectedAsesor);

    Swal.fire({
      title: "Apakah anda yakin?",
      text: "Hapus penugasan pendamping pada jadwal ini?",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Ya, Hapus!",
      cancelButtonText: "Batal"
    }).then(async (result) => {
      if (result.isConfirmed) {
        try {
          setLoading(true);
          await updateDoc(doc(db, "penugasan_jadwal", String(currentJadwalId)), {
            useridpendamping: "NULL",
            loginedit: username,
            tanggaledit: new Date()
          });
          await loadJadwalAsesor(currentAsesorId);
          Swal.fire("Dihapus!", "Penugasan pendamping berhasil dihapus", "success");
        } catch (err) {
          console.error(err);
          Swal.fire("Error", "Gagal menghapus penugasan pendamping: " + err.message, "error");
        } finally {
          setLoading(false);
        }
      }
    });
  };

  const saveJadwalCompanion = async (e) => {
    e.preventDefault();
    if (checkedSchedules.length === 0) {
      Swal.fire("Peringatan", "Pilih setidaknya satu jadwal", "warning");
      return;
    }

    const currentAsesorId = getAsesorId(selectedAsesor);

    try {
      setLoading(true);
      const batch = writeBatch(db);
      for (const penugasanJadwalId of checkedSchedules) {
        const ref = doc(db, "penugasan_jadwal", String(penugasanJadwalId));
        batch.update(ref, {
          useridpendamping: String(selectedCompanionId),
          loginedit: username,
          tanggaledit: new Date()
        });
      }

      await batch.commit();
      await loadJadwalAsesor(currentAsesorId);
      setView("daftar-jadwal-asesor-pendamping");
      setCheckedSchedules([]);
      Swal.fire("Berhasil", "Jadwal pendamping berhasil ditambahkan", "success");
    } catch (err) {
      console.error(err);
      Swal.fire("Error", "Gagal menyimpan jadwal pendamping: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  // Checkbox helpers
  const handleCheckboxChange = (id, checked) => {
    if (checked) {
      setCheckedSchedules(prev => [...prev, id]);
    } else {
      setCheckedSchedules(prev => prev.filter(x => x !== id));
    }
  };

  // Helpers for filtering dropdown candidates
  const getAsesorDropdownOptions = () => {
    const assignedUserIds = asesorList.map(a => Number(a.userid !== undefined ? a.userid : a.UserID));
    return allUsers.filter(u => Number(u.levelid) === 2 && !assignedUserIds.includes(Number(u.userid)));
  };

  const getCompanionDropdownOptions = () => {
    const currentCompanionVal = String(selectedAsesor?.useridpendamping || "");
    const existingCompanions = currentCompanionVal
      .split(",")
      .map(s => Number(s.trim()))
      .filter(Boolean);
    const mainAssessorUserId = Number(selectedAsesor?.userid !== undefined ? selectedAsesor?.userid : selectedAsesor?.UserID);

    return allUsers.filter(
      u =>
        Number(u.levelid) === 2 &&
        Number(u.userid) !== mainAssessorUserId &&
        !existingCompanions.includes(Number(u.userid))
    );
  };

  // Helper render for standard pagination footer
  const renderPaginationFooter = (totalPages) => {
    if (totalPages <= 1) return null;
    return (
      <div className="card-footer bg-white d-flex justify-content-center py-3">
        <nav aria-label="Page navigation">
          <ul className="pagination pagination-sm mb-0">
            <li className={`page-item ${currentPage === 1 ? "disabled" : ""}`}>
              <button className="page-link" onClick={() => handlePageChange(1)}>First</button>
            </li>
            <li className={`page-item ${currentPage === 1 ? "disabled" : ""}`}>
              <button className="page-link" onClick={() => handlePageChange(currentPage - 1)}>Prev</button>
            </li>
            {renderPagination(totalPages).map((page, index) => {
              if (page === "...") {
                return (
                  <li key={`ellipsis-${index}`} className="page-item disabled">
                    <span className="page-link">...</span>
                  </li>
                );
              }
              return (
                <li key={page} className={`page-item ${currentPage === page ? "active" : ""}`}>
                  <button className="page-link" onClick={() => handlePageChange(page)}>{page}</button>
                </li>
              );
            })}
            <li className={`page-item ${currentPage === totalPages ? "disabled" : ""}`}>
              <button className="page-link" onClick={() => handlePageChange(currentPage + 1)}>Next</button>
            </li>
            <li className={`page-item ${currentPage === totalPages ? "disabled" : ""}`}>
              <button className="page-link" onClick={() => handlePageChange(totalPages)}>Last</button>
            </li>
          </ul>
        </nav>
      </div>
    );
  };

  // --- RENDERS ---

  return (
    <div className="container-fluid">
      {/* Custom styles override for button sizing matching Kuisioner.jsx style */}
      <style>{`
        .container-fluid .btn {
          padding: 0.2rem 0.4rem !important;
          font-size: 0.75rem !important;
          line-height: 1.5 !important;
          border-radius: 0.25rem !important;
        }
      `}</style>

      <div className="content-header mb-4">
        <h1 className="fs-3">
          <i className="fa fa-home me-2"></i> Penugasan Asesor <b><i>Evaluasi Unipdu</i></b>
        </h1>
      </div>

      {loading && (
        <div className="alert alert-info py-2" role="status">
          Memproses data... Mohon tunggu.
        </div>
      )}

      {/* VIEW: MAIN (DAFTAR PENUGASAN) */}
      {view === "main" && (
        <div className="card shadow-sm border-0">
          <div className="card-header bg-white py-3 d-flex justify-content-between align-items-center">
            <button
              className="btn btn-info text-white"
              onClick={() => {
                setIsEditPenugasan(false);
                setFormPenugasan({ nama: "", tahunid: "" });
                setShowPenugasanModal(true);
              }}
            >
              <i className="fa fa-plus me-1"></i> Tambah
            </button>
            <div className="w-25" style={{ minWidth: "200px" }}>
              <input
                type="text"
                className="form-control form-control-sm"
                placeholder="Cari penugasan..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }}
              />
            </div>
          </div>
          <div className="card-body">
            <div className="table-responsive">
              <table className="table table-bordered table-striped table-hover align-middle">
                <thead className="table-dark">
                  <tr>
                    <th width="60">No</th>
                    <th>Nama Penugasan</th>
                    <th>Tahun Akademik</th>
                    <th width="180">Asesor/Penugasan</th>
                    <th width="120">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(() => {
                    const filtered = penugasanList.filter(p =>
                      String(p.nama || "").toLowerCase().includes(search.toLowerCase())
                    );
                    const totalPages = Math.ceil(filtered.length / itemsPerPage);
                    const items = filtered.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

                    if (items.length === 0) {
                      return (
                        <tr>
                          <td colSpan="5" className="text-center">Belum ada data penugasan</td>
                        </tr>
                      );
                    }

                    return (
                      <>
                        {items.map((item, index) => {
                          const globalNo = (currentPage - 1) * itemsPerPage + index + 1;
                          const currentId = getPenugasanId(item);
                          const currentTahunId = getTahunId(item);
                          return (
                            <tr key={item.id}>
                              <td>{globalNo}</td>
                              <td>
                                <button
                                  className="btn btn-primary me-2"
                                  onClick={() => {
                                    setSelectedPenugasan(item);
                                    setIsEditPenugasan(true);
                                    setFormPenugasan({ nama: item.nama, tahunid: String(currentTahunId) });
                                    setShowPenugasanModal(true);
                                  }}
                                >
                                  <i className="fa fa-edit"></i>
                                </button>
                                {item.nama}
                              </td>
                              <td>{currentTahunId}</td>
                              <td>
                                <button
                                  className="btn btn-danger text-white"
                                  onClick={async () => {
                                    setSelectedPenugasan(item);
                                    await loadAsesor(currentId);
                                    setView("daftar-asesor");
                                    setCurrentPage(1);
                                    setSearch("");
                                  }}
                                >
                                  <i className="fa fa-paper-plane me-1"></i> Lihat Asesor
                                </button>
                              </td>
                              <td>
                                {item.na === "N" ? (
                                  <span className="badge bg-success" style={{ padding: "0.2rem 0.4rem", fontSize: "0.75rem" }}>
                                    <i className="fa fa-eye me-1"></i> Aktif
                                  </span>
                                ) : (
                                  <button
                                    className="btn btn-danger text-white"
                                    onClick={() => togglePenugasanStatus(item)}
                                  >
                                    <i className="fa fa-eye-slash me-1"></i> Tidak
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </>
                    );
                  })()}
                </tbody>
              </table>
            </div>
          </div>
          {(() => {
            const filtered = penugasanList.filter(p =>
              String(p.nama || "").toLowerCase().includes(search.toLowerCase())
            );
            const totalPages = Math.ceil(filtered.length / itemsPerPage);
            return renderPaginationFooter(totalPages);
          })()}
        </div>
      )}

      {/* VIEW: DAFTAR ASESOR */}
      {view === "daftar-asesor" && (
        <div className="card shadow-sm border-0">
          <div className="card-header bg-white py-3 d-flex justify-content-between align-items-center">
            <div>
              <button className="btn btn-warning text-white me-2" onClick={() => setView("main")}>
                <i className="fa fa-arrow-left me-1"></i> Kembali
              </button>
              <button
                className="btn btn-info text-white"
                onClick={() => {
                  setFormAsesorUserId("");
                  setShowAsesorModal(true);
                  setShowAsesorModal(true);
                }}
              >
                <i className="fa fa-plus me-1"></i> Tambah
              </button>
            </div>
            <h5 className="mb-0 text-dark">{selectedPenugasan?.nama}</h5>
          </div>
          <div className="card-body">
            <div className="table-responsive">
              <table className="table table-bordered table-striped table-hover align-middle">
                <thead className="table-dark">
                  <tr>
                    <th width="60">No</th>
                    <th>Nama Asesor</th>
                    <th>Asesor Utama</th>
                    <th>Asesor Lapangan</th>
                    <th width="120">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {asesorList.length === 0 ? (
                    <tr>
                      <td colSpan="5" className="text-center">Belum ada data asesor untuk penugasan ini</td>
                    </tr>
                  ) : (
                    asesorList.map((item, index) => {
                      const companionVal = String(item.useridpendamping !== undefined ? item.useridpendamping : (item.UserIDPendamping !== undefined ? item.UserIDPendamping : ""));
                      const listCompanions = companionVal
                        .split(",")
                        .map(s => s.trim())
                        .filter(Boolean)
                        .filter(s => s !== "NULL");

                      const currentAsesorId = getAsesorId(item);
                      const currentUserId = item.userid !== undefined ? item.userid : item.UserID;

                      const countJadwal = allPenugasanJadwal.filter(
                        pj => {
                          const pjAsesorId = getAsesorId(pj);
                          return Number(pjAsesorId) === Number(currentAsesorId);
                        }
                      ).length;
                      
                      return (
                        <tr key={item.id}>
                          <td>{index + 1}</td>
                          <td className="fw-medium">{getUserName(currentUserId)}</td>
                          <td>
                            <button
                              className="btn btn-danger text-white me-2"
                              onClick={async () => {
                                setSelectedAsesor(item);
                                await loadJadwalAsesor(currentAsesorId);
                                setView("daftar-jadwal-asesor");
                                setCurrentPage(1);
                              }}
                            >
                              <i className="fa fa-paper-plane me-1"></i> Lihat
                            </button>
                            <span className="badge bg-primary" style={{ padding: "0.2rem 0.4rem", fontSize: "0.75rem" }}>
                              {countJadwal} Jadwal
                            </span>
                          </td>
                          <td>
                            <button
                              className="btn btn-danger text-white me-2"
                              onClick={() => {
                                setSelectedAsesor(item);
                                setView("daftar-asesor-pendamping");
                                setCurrentPage(1);
                              }}
                            >
                              <i className="fa fa-paper-plane me-1"></i> Tugaskan
                            </button>
                            <span className="badge bg-primary" style={{ padding: "0.2rem 0.4rem", fontSize: "0.75rem" }}>
                              {listCompanions.length} Asesor
                            </span>
                          </td>
                          <td>
                            <button
                              className={`btn ${item.na === "Y" ? "btn-danger text-white" : "btn-success text-white"}`}
                              onClick={() => toggleAsesorStatus(item)}
                            >
                              <i className={`fa ${item.na === "Y" ? "fa-eye-slash" : "fa-eye"} me-1`}></i>
                              {item.na === "Y" ? "Tidak" : "Aktif"}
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
        </div>
      )}

      {/* VIEW: DAFTAR JADWAL ASESOR UTAMA */}
      {view === "daftar-jadwal-asesor" && (
        <div className="card shadow-sm border-0">
          <div className="card-header bg-white py-3 d-flex justify-content-between align-items-center">
            <div>
              <button className="btn btn-warning text-white me-2" onClick={() => setView("daftar-asesor")}>
                <i className="fa fa-arrow-left me-1"></i> Kembali
              </button>
              <button
                className="btn btn-info text-white"
                onClick={() => {
                  setView("tambah-jadwal-asesor");
                  setCheckedSchedules([]);
                  setCurrentPage(1);
                }}
              >
                <i className="fa fa-plus me-1"></i> Tambah
              </button>
            </div>
            <h5 className="mb-0 text-dark">Nama Asesor : {getUserName(selectedAsesor?.userid !== undefined ? selectedAsesor?.userid : selectedAsesor?.UserID)}</h5>
          </div>
          <div className="card-body">
            <div className="table-responsive">
              <table className="table table-bordered table-striped table-hover align-middle">
                <thead className="table-dark">
                  <tr>
                    <th width="60">No</th>
                    <th>Prodi</th>
                    <th>Mata Kuliah / Kelas</th>
                    <th>Nama Dosen</th>
                    <th width="120">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(() => {
                    const totalPages = Math.ceil(jadwalAsesorList.length / itemsPerPage);
                    const items = jadwalAsesorList.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

                    if (items.length === 0) {
                      return (
                        <tr>
                          <td colSpan="5" className="text-center">Belum ada jadwal yang ditugaskan</td>
                        </tr>
                      );
                    }

                    return items.map((item, index) => {
                      const itemJadwalId = getJadwalEvaluasiId(item);
                      const globalNo = (currentPage - 1) * itemsPerPage + index + 1;
                      const matchJadwal = allJadwal.find(j => {
                        const jEvalId = getJadwalEvaluasiId(j);
                        return Number(jEvalId) === Number(itemJadwalId);
                      }) || {};
                      return (
                        <tr key={item.id}>
                          <td>{globalNo}</td>
                          <td>{getProdiName(matchJadwal.prodiid)}</td>
                          <td>
                            <span className="badge bg-danger me-1">{matchJadwal.mkkode}</span>
                            <span className="badge bg-warning text-dark me-2">Kelas: {matchJadwal.namakelas}</span>
                            <br />
                            <span className="fw-medium text-primary">{matchJadwal.nama}</span>{" "}
                            <span className="text-muted">({matchJadwal.sks} SKS)</span>
                          </td>
                          <td>{getDosenName(matchJadwal.dosenid)}</td>
                          <td>
                            {item.status === "S" || item.status === "D" ? (
                              <span className="badge bg-success" style={{ padding: "0.2rem 0.4rem", fontSize: "0.75rem" }}>Ternilai</span>
                            ) : (
                              <button
                                className="btn btn-danger text-white"
                                onClick={() => deleteJadwalUtama(item)}
                              >
                                <i className="fa fa-trash me-1"></i> Hapus
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    });
                  })()}
                </tbody>
              </table>
            </div>
          </div>
          {(() => {
            const totalPages = Math.ceil(jadwalAsesorList.length / itemsPerPage);
            return renderPaginationFooter(totalPages);
          })()}
        </div>
      )}

      {/* VIEW: TAMBAH JADWAL ASESOR UTAMA */}
      {view === "tambah-jadwal-asesor" && (
        <div className="card shadow-sm border-0">
          <div className="card-header bg-white py-3 d-flex justify-content-between align-items-center">
            <div>
              <button className="btn btn-warning text-white me-2" onClick={() => { setView("daftar-jadwal-asesor"); setCurrentPage(1); }}>
                <i className="fa fa-arrow-left me-1"></i> Kembali
              </button>
              <button className="btn btn-info text-white" onClick={saveJadwalUtama}>
                <i className="fa fa-plus me-1"></i> Tambah Tercentang
              </button>
            </div>
            <h5 className="mb-0 text-dark">Nama Asesor : {getUserName(selectedAsesor?.userid !== undefined ? selectedAsesor?.userid : selectedAsesor?.UserID)}</h5>
          </div>
          <div className="card-body">
            <div className="table-responsive">
              <table className="table table-bordered table-striped table-hover align-middle">
                <thead className="table-dark">
                  <tr>
                    <th width="50">Cek</th>
                    <th>Prodi</th>
                    <th>Mata Kuliah</th>
                    <th>Nama Dosen</th>
                  </tr>
                </thead>
                <tbody>
                  {(() => {
                    const assignedJadwalIds = jadwalAsesorList.map(j => Number(getJadwalEvaluasiId(j)));
                    const currentTahunId = getTahunId(selectedPenugasan);
                    
                    const candidateJadwals = allJadwal.filter(
                      j => {
                        const jTahunId = getTahunId(j);
                        const jEvalId = getJadwalEvaluasiId(j);
                        return Number(jTahunId) === Number(currentTahunId) && !assignedJadwalIds.includes(Number(jEvalId));
                      }
                    );

                    const totalPages = Math.ceil(candidateJadwals.length / itemsPerPage);
                    const items = candidateJadwals.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

                    if (items.length === 0) {
                      return (
                        <tr>
                          <td colSpan="4" className="text-center">Tidak ada jadwal kuliah yang tersedia untuk ditambahkan</td>
                        </tr>
                      );
                    }

                    return items.map((j) => {
                      const currentJadwalId = getJadwalEvaluasiId(j);
                      return (
                        <tr key={j.id}>
                          <td>
                            <input
                              type="checkbox"
                              checked={checkedSchedules.includes(String(currentJadwalId))}
                              onChange={(e) => handleCheckboxChange(String(currentJadwalId), e.target.checked)}
                            />
                          </td>
                          <td>{getProdiName(j.prodiid)}</td>
                          <td>
                            <span className="badge bg-danger me-1">{j.mkkode}</span>
                            <span className="badge bg-warning text-dark me-2">Kelas: {j.namakelas}</span>
                            <br />
                            <span className="fw-medium text-primary">{j.nama}</span>{" "}
                            <span className="text-muted">({j.sks} SKS)</span>
                          </td>
                          <td>{getDosenName(j.dosenid)}</td>
                        </tr>
                      );
                    });
                  })()}
                </tbody>
              </table>
            </div>
          </div>
          {(() => {
            const assignedJadwalIds = jadwalAsesorList.map(j => Number(getJadwalEvaluasiId(j)));
            const currentTahunId = getTahunId(selectedPenugasan);
            const candidateJadwals = allJadwal.filter(
              j => {
                const jTahunId = getTahunId(j);
                const jEvalId = getJadwalEvaluasiId(j);
                return Number(jTahunId) === Number(currentTahunId) && !assignedJadwalIds.includes(Number(jEvalId));
              }
            );
            const totalPages = Math.ceil(candidateJadwals.length / itemsPerPage);
            return renderPaginationFooter(totalPages);
          })()}
        </div>
      )}

      {/* VIEW: DAFTAR ASESOR PENDAMPING */}
      {view === "daftar-asesor-pendamping" && (
        <div className="card shadow-sm border-0">
          <div className="card-header bg-white py-3 d-flex justify-content-between align-items-center">
            <div>
              <button className="btn btn-warning text-white me-2" onClick={() => setView("daftar-asesor")}>
                <i className="fa fa-arrow-left me-1"></i> Kembali
              </button>
              <button
                className="btn btn-info text-white"
                onClick={() => {
                  setFormCompanionUserId("");
                  setShowCompanionModal(true);
                }}
              >
                <i className="fa fa-plus me-1"></i> Tambah
              </button>
            </div>
            <h5 className="mb-0 text-dark">Asesor Utama : {getUserName(selectedAsesor?.userid !== undefined ? selectedAsesor?.userid : selectedAsesor?.UserID)}</h5>
          </div>
          <div className="card-body">
            <div className="table-responsive">
              <table className="table table-bordered table-striped table-hover align-middle">
                <thead className="table-dark">
                  <tr>
                    <th width="60">No</th>
                    <th>Nama Asesor Pendamping</th>
                    <th>Penugasan</th>
                  </tr>
                </thead>
                <tbody>
                  {(() => {
                    const companionVal = String(selectedAsesor?.useridpendamping !== undefined ? selectedAsesor?.useridpendamping : (selectedAsesor?.UserIDPendamping !== undefined ? selectedAsesor?.UserIDPendamping : ""));
                    const listCompanions = companionVal
                      .split(",")
                      .map(s => s.trim())
                      .filter(Boolean)
                      .filter(s => s !== "NULL");

                    if (listCompanions.length === 0) {
                      return (
                        <tr>
                          <td colSpan="3" className="text-center">Belum ada Asesor Pendamping ditugaskan</td>
                        </tr>
                      );
                    }

                    return listCompanions.map((companionUserId, index) => {
                      const compJadwalCount = jadwalAsesorList.filter(
                        pj => {
                          const pjCompanionId = pj.useridpendamping !== undefined ? pj.useridpendamping : pj.UserIDPendamping;
                          return String(pjCompanionId) === String(companionUserId);
                        }
                      ).length;

                      return (
                        <tr key={companionUserId}>
                          <td>{index + 1}</td>
                          <td className="fw-medium">{getUserName(companionUserId)}</td>
                          <td>
                            <button
                              className="btn btn-danger text-white me-2"
                              onClick={() => {
                                setSelectedCompanionId(companionUserId);
                                setView("daftar-jadwal-asesor-pendamping");
                                setCurrentPage(1);
                              }}
                            >
                              <i className="fa fa-paper-plane me-1"></i> Tugaskan
                            </button>
                            <span className="badge bg-primary" style={{ padding: "0.2rem 0.4rem", fontSize: "0.75rem" }}>{compJadwalCount} Jadwal</span>
                          </td>
                        </tr>
                      );
                    });
                  })()}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* VIEW: DAFTAR JADWAL ASESOR PENDAMPING */}
      {view === "daftar-jadwal-asesor-pendamping" && (
        <div className="card shadow-sm border-0">
          <div className="card-header bg-white py-3 d-flex justify-content-between align-items-center">
            <div>
              <button className="btn btn-warning text-white me-2" onClick={() => setView("daftar-asesor-pendamping")}>
                <i className="fa fa-arrow-left me-1"></i> Kembali
              </button>
              <button
                className="btn btn-info text-white"
                onClick={() => {
                  setView("tambah-jadwal-asesor-pendamping");
                  setCheckedSchedules([]);
                  setCurrentPage(1);
                }}
              >
                <i className="fa fa-plus me-1"></i> Tambah
              </button>
            </div>
            <h5 className="mb-0 text-dark">Nama Asesor Pendamping : {getUserName(selectedCompanionId)}</h5>
          </div>
          <div className="card-body">
            <div className="table-responsive">
              <table className="table table-bordered table-striped table-hover align-middle">
                <thead className="table-dark">
                  <tr>
                    <th width="60">No</th>
                    <th>Prodi</th>
                    <th>Mata Kuliah / Kelas</th>
                    <th>Nama Dosen</th>
                    <th width="120">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(() => {
                    const compJadwalList = jadwalAsesorList.filter(
                      pj => {
                        const pjCompanionId = pj.useridpendamping !== undefined ? pj.useridpendamping : pj.UserIDPendamping;
                        return String(pjCompanionId) === String(selectedCompanionId);
                      }
                    );

                    const totalPages = Math.ceil(compJadwalList.length / itemsPerPage);
                    const items = compJadwalList.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

                    if (items.length === 0) {
                      return (
                        <tr>
                          <td colSpan="5" className="text-center">Belum ada jadwal yang ditugaskan untuk pendamping ini</td>
                        </tr>
                      );
                    }

                    return items.map((item, index) => {
                      const itemJadwalId = getJadwalEvaluasiId(item);
                      const globalNo = (currentPage - 1) * itemsPerPage + index + 1;
                      const matchJadwal = allJadwal.find(j => {
                        const jEvalId = getJadwalEvaluasiId(j);
                        return Number(jEvalId) === Number(itemJadwalId);
                      }) || {};
                      return (
                        <tr key={item.id}>
                          <td>{globalNo}</td>
                          <td>{getProdiName(matchJadwal.prodiid)}</td>
                          <td>
                            <span className="badge bg-danger me-1">{matchJadwal.mkkode}</span>
                            <span className="badge bg-warning text-dark me-2">Kelas: {matchJadwal.namakelas}</span>
                            <br />
                            <span className="fw-medium text-primary">{matchJadwal.nama}</span>{" "}
                            <span className="text-muted">({matchJadwal.sks} SKS)</span>
                          </td>
                          <td>{getDosenName(matchJadwal.dosenid)}</td>
                          <td>
                            {item.status === "S" || item.status === "D" ? (
                              <span className="badge bg-success" style={{ padding: "0.2rem 0.4rem", fontSize: "0.75rem" }}>Ternilai</span>
                            ) : (
                              <button
                                className="btn btn-danger text-white"
                                onClick={() => deleteJadwalCompanion(item)}
                              >
                                <i className="fa fa-trash me-1"></i> Hapus
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    });
                  })()}
                </tbody>
              </table>
            </div>
          </div>
          {(() => {
            const compJadwalList = jadwalAsesorList.filter(
              pj => {
                const pjCompanionId = pj.useridpendamping !== undefined ? pj.useridpendamping : pj.UserIDPendamping;
                return String(pjCompanionId) === String(selectedCompanionId);
              }
            );
            const totalPages = Math.ceil(compJadwalList.length / itemsPerPage);
            return renderPaginationFooter(totalPages);
          })()}
        </div>
      )}

      {/* VIEW: TAMBAH JADWAL ASESOR PENDAMPING */}
      {view === "tambah-jadwal-asesor-pendamping" && (
        <div className="card shadow-sm border-0">
          <div className="card-header bg-white py-3 d-flex justify-content-between align-items-center">
            <div>
              <button className="btn btn-warning text-white me-2" onClick={() => { setView("daftar-jadwal-asesor-pendamping"); setCurrentPage(1); }}>
                <i className="fa fa-arrow-left me-1"></i> Kembali
              </button>
              <button className="btn btn-info text-white" onClick={saveJadwalCompanion}>
                <i className="fa fa-plus me-1"></i> Tambah Tercentang
              </button>
            </div>
            <h5 className="mb-0 text-dark">Nama Asesor Pendamping : {getUserName(selectedCompanionId)}</h5>
          </div>
          <div className="card-body">
            <div className="table-responsive">
              <table className="table table-bordered table-striped table-hover align-middle">
                <thead className="table-dark">
                  <tr>
                    <th width="50">Cek</th>
                    <th>Prodi</th>
                    <th>Mata Kuliah</th>
                    <th>Nama Dosen</th>
                  </tr>
                </thead>
                <tbody>
                  {(() => {
                    const candidateJadwals = jadwalAsesorList.filter(
                      pj => {
                        const pjCompanionId = pj.useridpendamping !== undefined ? pj.useridpendamping : pj.UserIDPendamping;
                        return String(pjCompanionId) !== String(selectedCompanionId) && (pjCompanionId === "NULL" || !pjCompanionId);
                      }
                    );

                    const totalPages = Math.ceil(candidateJadwals.length / itemsPerPage);
                    const items = candidateJadwals.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

                    if (items.length === 0) {
                      return (
                        <tr>
                          <td colSpan="4" className="text-center">Tidak ada jadwal utama yang tersedia untuk didelegasikan</td>
                        </tr>
                      );
                    }

                    return items.map((pj) => {
                      const pjJadwalId = getJadwalEvaluasiId(pj);
                      const pjId = getPenugasanJadwalId(pj);
                      const matchJadwal = allJadwal.find(j => {
                        const jEvalId = getJadwalEvaluasiId(j);
                        return Number(jEvalId) === Number(pjJadwalId);
                      }) || {};
                      return (
                        <tr key={pj.id}>
                          <td>
                            <input
                              type="checkbox"
                              checked={checkedSchedules.includes(String(pjId))}
                              onChange={(e) => handleCheckboxChange(String(pjId), e.target.checked)}
                            />
                          </td>
                          <td>{getProdiName(matchJadwal.prodiid)}</td>
                          <td>
                            <span className="badge bg-danger me-1">{matchJadwal.mkkode}</span>
                            <span className="badge bg-warning text-dark me-2">Kelas: {matchJadwal.namakelas}</span>
                            <br />
                            <span className="fw-medium text-primary">{matchJadwal.nama}</span>{" "}
                            <span className="text-muted">({matchJadwal.sks} SKS)</span>
                          </td>
                          <td>{getDosenName(matchJadwal.dosenid)}</td>
                        </tr>
                      );
                    });
                  })()}
                </tbody>
              </table>
            </div>
          </div>
          {(() => {
            const candidateJadwals = jadwalAsesorList.filter(
              pj => {
                const pjCompanionId = pj.useridpendamping !== undefined ? pj.useridpendamping : pj.UserIDPendamping;
                return String(pjCompanionId) !== String(selectedCompanionId) && (pjCompanionId === "NULL" || !pjCompanionId);
              }
            );
            const totalPages = Math.ceil(candidateJadwals.length / itemsPerPage);
            return renderPaginationFooter(totalPages);
          })()}
        </div>
      )}

      {/* POPUP MODAL: ADD/EDIT PENUGASAN */}
      {showPenugasanModal && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog">
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title">{isEditPenugasan ? "Edit Penugasan" : "Tambah Penugasan"}</h5>
                <button type="button" className="btn-close" onClick={() => setShowPenugasanModal(false)}></button>
              </div>
              <form onSubmit={savePenugasan}>
                <div className="modal-body">
                  <div className="mb-3">
                    <label className="form-label fw-medium">Nama Penugasan</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={formPenugasan.nama}
                      onChange={(e) => setFormPenugasan({ ...formPenugasan, nama: e.target.value })}
                      required
                    />
                  </div>
                  <div className="mb-3">
                    <label className="form-label fw-medium">Tahun Akademik</label>
                    <input
                      type="number"
                      className="form-control form-control-sm"
                      value={formPenugasan.tahunid}
                      onChange={(e) => setFormPenugasan({ ...formPenugasan, tahunid: e.target.value })}
                      required
                    />
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="submit" className="btn btn-primary">
                    <i className="fa fa-save me-1"></i> Simpan
                  </button>
                  <button type="button" className="btn btn-warning text-white" onClick={() => setShowPenugasanModal(false)}>
                    Batal
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* POPUP MODAL: ADD ASESOR */}
      {showAsesorModal && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog">
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title">Tugaskan Asesor</h5>
                <button type="button" className="btn-close" onClick={() => setShowAsesorModal(false)}></button>
              </div>
              <form onSubmit={saveAsesor}>
                <div className="modal-body">
                  <div className="mb-3">
                    <label className="form-label fw-medium">Nama Asesor</label>
                    <select
                      className="form-select form-select-sm"
                      value={formAsesorUserId}
                      onChange={(e) => setFormAsesorUserId(e.target.value)}
                      required
                    >
                      <option value="">-- Pilih Asesor --</option>
                      {getAsesorDropdownOptions().map((u) => (
                        <option key={u.id} value={u.userid}>
                          {u.nama}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="submit" className="btn btn-primary">
                    <i className="fa fa-save me-1"></i> Simpan
                  </button>
                  <button type="button" className="btn btn-warning text-white" onClick={() => setShowAsesorModal(false)}>
                    Batal
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* POPUP MODAL: ADD COMPANION ASESOR */}
      {showCompanionModal && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog">
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title">Tambah Asesor Pendamping</h5>
                <button type="button" className="btn-close" onClick={() => setShowCompanionModal(false)}></button>
              </div>
              <form onSubmit={saveCompanion}>
                <div className="modal-body">
                  <div className="mb-3">
                    <label className="form-label fw-medium">Nama Asesor Pendamping</label>
                    <select
                      className="form-select form-select-sm"
                      value={formCompanionUserId}
                      onChange={(e) => setFormCompanionUserId(e.target.value)}
                      required
                    >
                      <option value="">-- Pilih Asesor Pendamping --</option>
                      {getCompanionDropdownOptions().map((u) => (
                        <option key={u.id} value={u.userid}>
                          {u.nama}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="submit" className="btn btn-primary">
                    <i className="fa fa-save me-1"></i> Simpan
                  </button>
                  <button type="button" className="btn btn-warning text-white" onClick={() => setShowCompanionModal(false)}>
                    Batal
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
