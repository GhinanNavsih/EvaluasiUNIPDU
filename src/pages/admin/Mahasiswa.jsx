import { useEffect, useState } from "react";
import { collection, getDocs, setDoc, updateDoc, doc, query, where } from "firebase/firestore";
import { db } from "../../firebase/config";
import Swal from "sweetalert2";

export default function Mahasiswa() {
  const currentUser = JSON.parse(localStorage.getItem("adminUser")) || {};
  const [students, setStudents] = useState([]);
  const [periods, setPeriods] = useState([]);
  const [prodi, setProdi] = useState([]);
  const [fakultas, setFakultas] = useState([]);
  const [bayarHistory, setBayarHistory] = useState([]);
  const [statusLulusList, setStatusLulusList] = useState([]);
  const [loading, setLoading] = useState(false);

  // Pagination & Filtering
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 7;

  const [filters, setFilters] = useState({
    status: "", // N = Aktif, Y = Non Aktif, "" = Semua
    period: "", // pmbperiodid
    prodi: "", // prodiid
    search: "", // pmbid or nama
  });

  // Modal visibility & Selected items
  const [activeStudent, setActiveStudent] = useState(null);
  const [showPeriodeModal, setShowPeriodeModal] = useState(false);
  const [showPribadiModal, setShowPribadiModal] = useState(false);
  const [showRegistrasiModal, setShowRegistrasiModal] = useState(false);
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [showLulusModal, setShowLulusModal] = useState(false);
  const [showPindahModal, setShowPindahModal] = useState(false);

  // Form states for each modal
  const [periodeForm, setPeriodeForm] = useState({
    pmbperiodid: "",
    pilihan1: "",
    pilihan2: "",
    sudahbayar: "N",
    syarat: "N",
    syaratlengkap: "N",
    nomersurat: "N",
  });

  const [pribadiForm, setPribadiForm] = useState({
    nama: "",
    kelamin: "P",
    tempatlahir: "",
    tanggallahir: "",
    alamat: "",
    kota: "",
    propinsi: "",
    telepon: "",
    asalsekolah: "",
    namaayah: "",
    alamatortu: "",
    teleponortu: "",
  });

  const [registrasiForm, setRegistrasiForm] = useState({
    jumlahBayarBaru: "",
    kurangBayarBaru: "",
  });

  const [lulusForm, setLulusForm] = useState({
    statuslulusid: "",
  });

  const [pindahForm, setPindahForm] = useState({
    prodiIdTujuan: "",
  });

  // Fallback data if collections are empty
  const fallbackStatusLulus = [
    { statuslulusid: "L", nama: "Lulus" },
    { statuslulusid: "P", nama: "Lulus Pilihan 2" },
    { statuslulusid: "T", nama: "Tidak Lulus" },
  ];

  // Load all collections safely
  const loadData = async () => {
    try {
      setLoading(true);

      // Fetch PMB students (where kodeid === 'SISFO')
      const pmbSnap = await getDocs(collection(db, "pmb"));
      const pmbData = pmbSnap.docs
        .map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }))
        .filter((student) => student.kodeid === "SISFO");
      
      // Sort by tanggalbuat DESC
      pmbData.sort((a, b) => {
        const timeA = a.tanggalbuat?.seconds || 0;
        const timeB = b.tanggalbuat?.seconds || 0;
        return timeB - timeA;
      });
      setStudents(pmbData);

      // Fetch PMB periods (where laporan !== 'Y')
      const periodSnap = await getDocs(collection(db, "pmbperiod"));
      const periodData = periodSnap.docs
        .map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }))
        .filter((p) => p.laporan !== "Y");
      setPeriods(periodData);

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

      // Fetch Bayar history logs
      const bayarSnap = await getDocs(collection(db, "bayar"));
      const bayarData = bayarSnap.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));
      setBayarHistory(bayarData);

      // Fetch Status Lulus list
      try {
        const lulusSnap = await getDocs(collection(db, "statuslulus"));
        const lulusData = lulusSnap.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }));
        if (lulusData.length === 0) {
          setStatusLulusList(fallbackStatusLulus);
        } else {
          setStatusLulusList(lulusData);
        }
      } catch (err) {
        console.warn("Failed to load statuslulus from Firestore, using fallback.", err);
        setStatusLulusList(fallbackStatusLulus);
      }

    } catch (error) {
      console.error("Error loading student data:", error);
      Swal.fire("Error", "Gagal memuat data mahasiswa: " + error.message, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // --- FILTERS LOGIC ---
  const filteredStudents = students.filter((student) => {
    // 1. Status Filter (na)
    if (filters.status) {
      const studentNa = student.na || "N";
      if (studentNa !== filters.status) return false;
    }

    // 2. Period Filter
    if (filters.period) {
      const studentPeriod = String(student.pmbperiodid || "");
      if (studentPeriod !== String(filters.period)) return false;
    }

    // 3. Prodi Filter (pilihan1)
    if (filters.prodi) {
      const studentProdi = String(student.pilihan1 || "");
      if (studentProdi !== String(filters.prodi)) return false;
    }

    // 4. Search Filter (pmbid or nama)
    if (filters.search.trim()) {
      const queryStr = filters.search.toLowerCase();
      const pmbId = String(student.pmbid || "").toLowerCase();
      const nama = String(student.nama || "").toLowerCase();
      if (!pmbId.includes(queryStr) && !nama.includes(queryStr)) return false;
    }

    return true;
  });

  // Calculate stats dynamically on the currently filtered students
  const countActive = filteredStudents.filter(
    (s) => (s.na || "N") !== "Y"
  ).length;

  const countInactive = filteredStudents.filter(
    (s) => (s.na || "N") === "Y"
  ).length;

  const countAffiliator = filteredStudents.filter((s) => {
    const isMainActive = (s.na || "N") !== "Y";
    const token = s.tokenid || "";
    return isMainActive && token.toUpperCase().startsWith("TKNAFF");
  }).length;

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

  // Helper getters for references
  const getProdiName = (prodiId) => {
    const item = prodi.find((p) => String(p.prodiid) === String(prodiId) || String(p.id) === String(prodiId));
    return item ? item.nama : prodiId || "-";
  };

  const getPeriodText = (periodId) => {
    const item = periods.find((p) => String(p.pmbperiodid) === String(periodId) || String(p.id) === String(periodId));
    return item ? `${item.nama} (${item.tahun})` : periodId || "-";
  };

  const formatRupiah = (number) => {
    return "Rp. " + Number(number || 0).toLocaleString("id-ID");
  };

  // Safe date helper for input parsing (e.g. from String or Firebase Timestamp)
  const formatInputDate = (dateVal) => {
    if (!dateVal) return "";
    if (typeof dateVal === "object" && dateVal.seconds !== undefined) {
      const d = new Date(dateVal.seconds * 1000);
      return d.toISOString().split("T")[0];
    }
    return String(dateVal).split("T")[0];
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
      return String(timestamp).split("T")[0];
    }
  };

  // --- MODAL TRIGGER OPENERS ---

  const handleOpenPeriodeModal = (student) => {
    setActiveStudent(student);
    setPeriodeForm({
      pmbperiodid: student.pmbperiodid || "",
      pilihan1: student.pilihan1 || "",
      pilihan2: student.pilihan2 || "",
      sudahbayar: student.sudahbayar || "N",
      syarat: student.syarat || "N",
      syaratlengkap: student.syaratlengkap || "N",
      nomersurat: student.nomersurat || "N",
    });
    setShowPeriodeModal(true);
  };

  const handleOpenPribadiModal = (student) => {
    setActiveStudent(student);
    setPribadiForm({
      nama: student.nama || "",
      kelamin: student.kelamin || "P",
      tempatlahir: student.tempatlahir || "",
      tanggallahir: formatInputDate(student.tanggallahir),
      alamat: student.alamat || "",
      kota: student.kota || "",
      propinsi: student.propinsi || "",
      telepon: student.telepon || "",
      asalsekolah: student.asalsekolah || "",
      namaayah: student.namaayah || "",
      alamatortu: student.alamatortu || "",
      teleponortu: student.teleponortu || "",
    });
    setShowPribadiModal(true);
  };

  const handleOpenRegistrasiModal = (student) => {
    setActiveStudent(student);
    setRegistrasiForm({
      jumlahBayarBaru: "",
      kurangBayarBaru: "",
    });
    setShowRegistrasiModal(true);
  };

  const handleOpenStatusModal = (student) => {
    setActiveStudent(student);
    setShowStatusModal(true);
  };

  const handleOpenLulusModal = (student) => {
    setActiveStudent(student);
    setLulusForm({
      statuslulusid: student.lulusujian || "",
    });
    setShowLulusModal(true);
  };

  const handleOpenPindahModal = (student) => {
    setActiveStudent(student);
    setPindahForm({
      prodiIdTujuan: "",
    });
    setShowPindahModal(true);
  };

  // --- SAVE ACTIONS ---

  const handleSavePeriode = async (e) => {
    e.preventDefault();
    try {
      const studentRef = doc(db, "pmb", activeStudent.id);
      const updates = {
        pmbperiodid: periodeForm.pmbperiodid,
        pilihan1: periodeForm.pilihan1,
        pilihan2: periodeForm.pilihan2,
        sudahbayar: periodeForm.sudahbayar,
        syarat: periodeForm.syarat,
        syaratlengkap: periodeForm.syaratlengkap,
      };

      if (String(periodeForm.pilihan1).startsWith("7")) {
        updates.nomersurat = periodeForm.nomersurat;
      }

      await updateDoc(studentRef, updates);
      Swal.fire("Berhasil", "Data periode dan persyaratan berhasil disimpan", "success");
      setShowPeriodeModal(false);
      loadData();
    } catch (err) {
      console.error(err);
      Swal.fire("Error", "Gagal menyimpan: " + err.message, "error");
    }
  };

  const handleSavePribadi = async (e) => {
    e.preventDefault();
    try {
      const studentRef = doc(db, "pmb", activeStudent.id);
      const updates = {
        nama: pribadiForm.nama.trim(),
        kelamin: pribadiForm.kelamin,
        tempatlahir: pribadiForm.tempatlahir.trim(),
        tanggallahir: pribadiForm.tanggallahir,
        alamat: pribadiForm.alamat.trim(),
        kota: pribadiForm.kota.trim(),
        propinsi: pribadiForm.propinsi.trim(),
        telepon: pribadiForm.telepon.trim(),
        asalsekolah: pribadiForm.asalsekolah.trim(),
        namaayah: pribadiForm.namaayah.trim(),
        alamatortu: pribadiForm.alamatortu.trim(),
        teleponortu: pribadiForm.teleponortu.trim(),
      };

      await updateDoc(studentRef, updates);
      Swal.fire("Berhasil", "Data pribadi calon mahasiswa berhasil disimpan", "success");
      setShowPribadiModal(false);
      loadData();
    } catch (err) {
      console.error(err);
      Swal.fire("Error", "Gagal menyimpan: " + err.message, "error");
    }
  };

  const handleSaveRegistrasi = async (e) => {
    e.preventDefault();
    const addVal = Number(registrasiForm.jumlahBayarBaru || 0);
    const subVal = Number(registrasiForm.kurangBayarBaru || 0);

    if (addVal === 0 && subVal === 0) {
      Swal.fire("Peringatan", "Harap isi nominal penambahan atau pengurangan pembayaran", "warning");
      return;
    }

    try {
      const studentPmbId = activeStudent.pmbid || activeStudent.id;
      const currentTotal = Number(activeStudent.totalbayar || 0);
      const nextTotal = currentTotal + addVal - subVal;

      const editor = currentUser.username || "admin";

      // 1. Add Log to 'bayar' collection if positive or negative changes occurred
      if (addVal > 0) {
        const newBayarId = "BYR_" + Date.now() + "_" + Math.random().toString(36).substring(2, 9).toUpperCase();
        await setDoc(doc(db, "bayar", newBayarId), {
          bayarid: newBayarId,
          pmbid: studentPmbId,
          tokenid: activeStudent.tokenid || "",
          jenisbayar: "R",
          jumlah: addVal,
          keterangan: "Bayar",
          tanggalbuat: new Date(),
          na: "N",
          kodeid: "SISFO",
          loginbuat: editor,
        });
      }

      if (subVal > 0) {
        const newBayarId = "BYR_" + Date.now() + "_" + Math.random().toString(36).substring(2, 9).toUpperCase();
        await setDoc(doc(db, "bayar", newBayarId), {
          bayarid: newBayarId,
          pmbid: studentPmbId,
          tokenid: activeStudent.tokenid || "",
          jenisbayar: "R",
          jumlah: -subVal,
          keterangan: "Koreksi",
          tanggalbuat: new Date(),
          na: "N",
          kodeid: "SISFO",
          loginbuat: editor,
        });
      }

      // 2. Save to 'bayar_afiliasi' if student has a token ID starting with 'TKNAFF'
      const studentToken = activeStudent.tokenid || "";
      if (studentToken.trim() !== "" && studentToken.toUpperCase().startsWith("TKNAFF")) {
        const batasKomisi = 2000000;
        const persenKomisi = 0.1;
        const nettoBayarBaru = addVal - subVal;
        const totalLama = currentTotal;
        const totalBaru = Math.max(0, totalLama + nettoBayarBaru);

        const dasarKomisiLama = Math.min(totalLama, batasKomisi);
        const dasarKomisiBaru = Math.min(totalBaru, batasKomisi);

        const komisiLama = dasarKomisiLama * persenKomisi;
        const komisiBaru = dasarKomisiBaru * persenKomisi;

        const terhitung = komisiBaru - komisiLama;
        const ketKomisi = terhitung > 0 ? "Bayar" : "Koreksi";

        const newBayarAffId = "BYR" + Date.now() + "_" + Math.random().toString(36).substring(2, 9).toUpperCase();

        await setDoc(doc(db, "bayar_afiliasi", newBayarAffId), {
          bayarafiliasiid: newBayarAffId,
          pmbid: studentPmbId,
          tokenid: studentToken,
          jumlahsaldo: terhitung,
          jumlahbayar: 0,
          tanggalbuat: new Date(),
          jenisbayar: "S",
          keterangan: ketKomisi,
          na: "N",
          kodeid: "SISFO",
          loginbuat: editor,
        });
      }

      // 3. Update Student document in pmb
      const studentRef = doc(db, "pmb", activeStudent.id);
      await updateDoc(studentRef, {
        totalbayar: nextTotal,
      });

      Swal.fire("Berhasil", "Registrasi pembayaran berhasil diperbarui", "success");
      setShowRegistrasiModal(false);
      loadData();
    } catch (err) {
      console.error(err);
      Swal.fire("Error", "Gagal memperbarui registrasi: " + err.message, "error");
    }
  };

  const handleSaveStatus = async () => {
    try {
      const studentRef = doc(db, "pmb", activeStudent.id);
      const currentNa = activeStudent.na || "N";
      const nextNa = currentNa === "Y" ? "N" : "Y";

      await updateDoc(studentRef, {
        na: nextNa,
      });

      Swal.fire({
        title: "Berhasil",
        text: `Status mahasiswa diubah menjadi ${nextNa === "Y" ? "Non Aktif" : "Aktif"}`,
        icon: "success",
        timer: 1500,
        showConfirmButton: false,
      });
      setShowStatusModal(false);
      loadData();
    } catch (err) {
      console.error(err);
      Swal.fire("Error", "Gagal memperbarui status: " + err.message, "error");
    }
  };

  const handleSaveLulus = async (e) => {
    e.preventDefault();
    if (!lulusForm.statuslulusid) {
      Swal.fire("Peringatan", "Harap pilih status kelulusan", "warning");
      return;
    }

    try {
      const studentRef = doc(db, "pmb", activeStudent.id);
      await updateDoc(studentRef, {
        lulusujian: lulusForm.statuslulusid,
      });

      Swal.fire("Berhasil", "Status kelulusan berhasil diperbarui", "success");
      setShowLulusModal(false);
      loadData();
    } catch (err) {
      console.error(err);
      Swal.fire("Error", "Gagal menyimpan status lulus: " + err.message, "error");
    }
  };

  const handleSavePindah = async (e) => {
    e.preventDefault();
    if (!pindahForm.prodiIdTujuan) {
      Swal.fire("Peringatan", "Harap pilih Program Studi tujuan", "warning");
      return;
    }

    try {
      const oldStudentPmbId = activeStudent.pmbid || activeStudent.id;
      
      // Calculate new pmbid safely to prevent collision
      const existingIds = students.map((s) => s.pmbid || s.id);
      let newPmbId = `${oldStudentPmbId}_P`;
      let count = 1;
      while (existingIds.includes(newPmbId + count)) {
        count++;
      }
      newPmbId = newPmbId + count;

      // 1. Inactivate old student record
      const oldRef = doc(db, "pmb", activeStudent.id);
      await updateDoc(oldRef, {
        na: "Y",
      });

      // 2. Create duplicated record with new pilihan1 & active status
      const cleanStudent = { ...activeStudent };
      delete cleanStudent.id; // remove Firestore document reference ID

      const newPayload = {
        ...cleanStudent,
        pmbid: newPmbId,
        pilihan1: pindahForm.prodiIdTujuan,
        na: "N",
        tanggalbuat: new Date().toISOString().split("T")[0],
        kodeid: "SISFO",
      };

      await setDoc(doc(db, "pmb", newPmbId), newPayload);

      // 3. Duplicate credentials in 'students' collection if it exists
      try {
        const studentsSnap = await getDocs(query(collection(db, "students"), where("pmbid", "==", oldStudentPmbId)));
        if (!studentsSnap.empty) {
          const studentDoc = studentsSnap.docs[0];
          const studentData = studentDoc.data();
          const newStudentDocId = "std_" + Date.now();
          await setDoc(doc(db, "students", newStudentDocId), {
            ...studentData,
            pmbid: newPmbId,
            username: newPmbId,
            aktif: true,
          });
        }
      } catch (err) {
        console.warn("Could not copy student login credential:", err);
      }

      Swal.fire("Berhasil", "Prosedur pindah program studi berhasil diselesaikan", "success");
      setShowPindahModal(false);
      loadData();
    } catch (err) {
      console.error(err);
      Swal.fire("Error", "Gagal memproses pindah prodi: " + err.message, "error");
    }
  };

  return (
    <div className="container-fluid">
      <h1 className="mb-4 fs-3">
        <i className="fa fa-home"></i> Data Calon Mahasiswa Baru <b><i>PMB Unipdu</i></b>
      </h1>

      {/* FILTER PANEL */}
      <div className="card shadow-sm border-0 mb-4">
        <div className="card-header bg-white py-3 fw-bold border-bottom">
          Filter Pencarian Berdasarkan Kategori
        </div>
        <div className="card-body">
          <div className="row g-2 align-items-center">
            {/* Filter Status */}
            <div className="col-lg-2">
              <select
                className="form-select form-select-sm"
                value={filters.status}
                onChange={(e) => {
                  setFilters({ ...filters, status: e.target.value });
                  setCurrentPage(1);
                }}
              >
                <option value="">Status</option>
                <option value="N">Aktif</option>
                <option value="Y">Non Aktif</option>
              </select>
            </div>

            {/* Filter Periode */}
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

            {/* Filter Prodi */}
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
            <div className="col-lg-2">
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
            <div className="col-lg-1">
              <button
                className="btn btn-outline-secondary btn-sm w-100"
                onClick={() => {
                  setFilters({ status: "", period: "", prodi: "", search: "" });
                  setCurrentPage(1);
                }}
              >
                Reset
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* STATS COUNT PANEL */}
      <div className="card shadow-sm border-0 mb-4">
        <div className="card-header bg-light d-flex flex-wrap gap-2 py-3 border-0">
          <button type="button" className="btn btn-primary btn-sm rounded-pill">
            <i className="fa fa-user me-1"></i> {countActive} Mahasiswa Aktif
          </button>
          <button type="button" className="btn btn-danger btn-sm rounded-pill">
            <i className="fa fa-user me-1"></i> {countInactive} Mahasiswa Non Aktif
          </button>
          <button type="button" className="btn btn-warning btn-sm rounded-pill">
            <i className="fa fa-user me-1"></i> {countAffiliator} Mahasiswa Afiliator
          </button>
        </div>

        {/* MAIN DATA TABLE */}
        <div className="card-body p-0">
          <div className="table-responsive">
            <table className="table table-bordered table-striped table-hover align-middle mb-0">
              <thead className="table-dark">
                <tr>
                  <th>PMBID</th>
                  <th>Status Lulus/Identitas</th>
                  <th>Program Studi</th>
                  <th>Syarat</th>
                  <th>Heregistrasi</th>
                  <th width="100" className="text-center">Status</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="6" className="text-center py-5 text-muted">
                      Memproses data mahasiswa... Mohon tunggu.
                    </td>
                  </tr>
                ) : currentStudents.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="text-center py-5 text-muted">
                      Tidak ada data calon mahasiswa ditemukan.
                    </td>
                  </tr>
                ) : (
                  currentStudents.map((item) => {
                    const studentPmbId = item.pmbid || item.id;
                    const periodId = item.pmbperiodid || "";
                    const prodiUtama = item.pilihan1 || "";
                    const prodiKedua = item.pilihan2 || "";
                    const isActive = (item.na || "N") !== "Y";

                    // Determine Sudah Lulus icon color
                    let lulusBtnClass = "btn-danger";
                    let lulusIcon = "fa-ban";
                    if (item.lulusujian === "L") {
                      lulusBtnClass = "btn-success";
                      lulusIcon = "fa-check-circle";
                    } else if (item.lulusujian === "P") {
                      lulusBtnClass = "btn-warning";
                      lulusIcon = "fa-check-circle";
                    }

                    return (
                      <tr key={item.id}>
                        {/* PMBID */}
                        <td>
                          <button
                            type="button"
                            className="btn btn-link p-0 text-decoration-none fw-semibold text-start"
                            style={{ fontSize: "13px" }}
                            onClick={() => handleOpenPeriodeModal(item)}
                          >
                            <i className="fa fa-check-circle me-1 text-primary"></i> {studentPmbId}
                          </button>
                          <small className="text-muted d-block mt-1">
                            {getPeriodText(periodId)}
                          </small>
                        </td>

                        {/* Status Lulus / Identitas */}
                        <td>
                          <div className="d-flex align-items-center gap-1 mb-1">
                            {/* Graduation status */}
                            <button
                              type="button"
                              className={`btn ${lulusBtnClass} btn-xs`}
                              style={{ padding: "2px 6px", fontSize: "10px" }}
                              onClick={() => handleOpenLulusModal(item)}
                              title="Ubah Kelulusan"
                            >
                              <i className={`fa ${lulusIcon}`}></i>
                            </button>

                            {/* Gender badge */}
                            {item.kelamin === "P" ? (
                              <span className="badge bg-success" title="Laki-Laki">
                                <i className="fa fa-male"></i>
                              </span>
                            ) : (
                              <span className="badge bg-danger" title="Wanita">
                                <i className="fa fa-female"></i>
                              </span>
                            )}

                            {/* Name link to edit biodata */}
                            <button
                              type="button"
                              className="btn btn-link p-0 text-decoration-none fw-bold text-dark text-start"
                              style={{ fontSize: "13px" }}
                              onClick={() => handleOpenPribadiModal(item)}
                            >
                              {item.nama || "-"}
                            </button>
                          </div>
                          {item.tokenid && (
                            <small className="text-muted d-block fw-bold">
                              {item.tokenid}
                            </small>
                          )}
                        </td>

                        {/* Program Studi */}
                        <td>
                          <div className="small">
                            <div>
                              <i className="fa fa-check-circle text-muted me-1"></i>
                              {getProdiName(prodiUtama)}
                              <button
                                type="button"
                                className="btn btn-info btn-xs ms-2 text-white"
                                style={{ padding: "1px 5px", fontSize: "10px" }}
                                onClick={() => handleOpenPindahModal(item)}
                              >
                                <i className="fa fa-tasks me-1"></i> Pindah Prodi
                              </button>
                            </div>
                            {prodiKedua && (
                              <div className="mt-1">
                                <i className="fa fa-check-circle text-muted me-1"></i>
                                {getProdiName(prodiKedua)}
                              </div>
                            )}
                          </div>
                        </td>

                        {/* Syarat */}
                        <td>
                          <div className="d-flex gap-1">
                            {/* Sudah Bayar */}
                            <span
                              className={`badge ${item.sudahbayar === "Y" ? "bg-success" : "bg-danger"}`}
                              style={{ fontSize: "10px" }}
                              title="Biaya Pendaftaran"
                            >
                              PB
                            </span>
                            {/* Syarat Ijazah */}
                            <span
                              className={`badge ${item.syarat === "Y" ? "bg-success" : "bg-danger"}`}
                              style={{ fontSize: "10px" }}
                              title="Fotocopy Ijazah"
                            >
                              FI
                            </span>
                            {/* Syarat Lengkap / Pas Foto */}
                            <span
                              className={`badge ${item.syaratlengkap === "Y" ? "bg-success" : "bg-danger"}`}
                              style={{ fontSize: "10px" }}
                              title="Pas Foto"
                            >
                              FT
                            </span>
                            {/* Ujian Kesehatan (only if prodi code starts with 7) */}
                            {String(prodiUtama).startsWith("7") && (
                              <span
                                className={`badge ${item.nomersurat === "Y" ? "bg-success" : "bg-danger"}`}
                                style={{ fontSize: "10px" }}
                                title="Ujian Kesehatan"
                              >
                                UKES
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Heregistrasi */}
                        <td>
                          <button
                            type="button"
                            className="btn btn-primary btn-xs mb-1"
                            style={{ padding: "2px 6px", fontSize: "11px" }}
                            onClick={() => handleOpenRegistrasiModal(item)}
                            title="Di sini untuk mencatat Heregistrasi"
                          >
                            <i className="fa fa-money-bill-alt me-1"></i> Registrasi
                          </button>
                          <small className="d-block fw-bold text-success">
                            {formatRupiah(item.totalbayar || 0)}
                          </small>
                        </td>

                        {/* Status */}
                        <td className="text-center">
                          <button
                            type="button"
                            className={`btn btn-xs ${isActive ? "btn-success" : "btn-danger"}`}
                            style={{ fontSize: "13px" }}
                            onClick={() => handleOpenStatusModal(item)}
                            title={isActive ? "Klik untuk Menonaktifkan" : "Klik untuk Mengaktifkan"}
                          >
                            {isActive ? (
                              <i className="fa fa-check-circle me-1"></i>
                            ) : (
                              <i className="fa fa-ban me-1"></i>
                            )}
                            {isActive ? "Aktif" : "Non Aktif"}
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

        {/* PAGINATION */}
        <div className="card-footer bg-white py-3 border-top d-flex justify-content-between align-items-center">
          <small className="text-muted">
            Menampilkan {currentStudents.length} dari {filteredStudents.length} calon mahasiswa
          </small>
          {totalPages > 1 && (
            <nav>
              <ul className="pagination pagination-sm mb-0">
                {/* First page link */}
                <li className={`page-item ${currentPage === 1 ? "disabled" : ""}`}>
                  <button className="page-link" onClick={() => handlePageChange(1)}>
                    « First
                  </button>
                </li>
                {/* Previous page link */}
                <li className={`page-item ${currentPage === 1 ? "disabled" : ""}`}>
                  <button className="page-link" onClick={() => handlePageChange(currentPage - 1)}>
                    ‹ Prev
                  </button>
                </li>
                {/* Numbered page links */}
                {getPageNumbers().map((num, i) => (
                  <li
                    key={i}
                    className={`page-item ${num === currentPage ? "active" : ""} ${num === "..." ? "disabled" : ""}`}
                  >
                    {num === "..." ? (
                      <span className="page-link">...</span>
                    ) : (
                      <button className="page-link" onClick={() => handlePageChange(num)}>
                        {num}
                      </button>
                    )}
                  </li>
                ))}
                {/* Next page link */}
                <li className={`page-item ${currentPage === totalPages ? "disabled" : ""}`}>
                  <button className="page-link" onClick={() => handlePageChange(currentPage + 1)}>
                    Next ›
                  </button>
                </li>
                {/* Last page link */}
                <li className={`page-item ${currentPage === totalPages ? "disabled" : ""}`}>
                  <button className="page-link" onClick={() => handlePageChange(totalPages)}>
                    Last »
                  </button>
                </li>
              </ul>
            </nav>
          )}
        </div>
      </div>

      {/* 1. MODAL DATA PERIODE / PRODI & PERSYARATAN */}
      {showPeriodeModal && activeStudent && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-lg modal-dialog-centered">
            <div className="modal-content border-0 shadow">
              <div className="modal-header bg-dark text-white">
                <h5 className="modal-title">Data Periode / Prodi dan Syarat Pendaftaran</h5>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  onClick={() => setShowPeriodeModal(false)}
                ></button>
              </div>
              <form onSubmit={handleSavePeriode}>
                <div className="modal-body">
                  <div className="row">
                    {/* Left Column: Prodi Choices */}
                    <div className="col-md-6 mb-3">
                      <h6 className="fw-bold mb-3 border-bottom pb-2 text-primary">Pilihan Jurusan/Program Studi *</h6>
                      
                      <div className="mb-3">
                        <label className="form-label fw-semibold small">Pilihan Jalur *</label>
                        <select
                          className="form-select form-select-sm"
                          value={periodeForm.pmbperiodid}
                          onChange={(e) => setPeriodeForm({ ...periodeForm, pmbperiodid: e.target.value })}
                          required
                        >
                          <option value="">Pilih Jalur Periode</option>
                          {periods.map((p) => (
                            <option key={p.id} value={p.pmbperiodid || p.id}>
                              {p.nama} ({p.tahun})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="mb-3">
                        <label className="form-label fw-semibold small">Pilihan Prodi Pertama *</label>
                        <select
                          className="form-select form-select-sm"
                          value={periodeForm.pilihan1}
                          onChange={(e) => setPeriodeForm({ ...periodeForm, pilihan1: e.target.value })}
                          required
                        >
                          <option value="">Pilih Prodi Pertama</option>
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

                      <div className="mb-3">
                        <label className="form-label fw-semibold small">Pilihan Prodi Kedua</label>
                        <select
                          className="form-select form-select-sm"
                          value={periodeForm.pilihan2}
                          onChange={(e) => setPeriodeForm({ ...periodeForm, pilihan2: e.target.value })}
                        >
                          <option value="">Pilih Prodi Kedua</option>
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
                    </div>

                    {/* Right Column: Requirements Checklist */}
                    <div className="col-md-6 mb-3">
                      <h6 className="fw-bold mb-3 border-bottom pb-2 text-primary">Kelengkapan Persyaratan</h6>

                      {/* Biaya Pendaftaran */}
                      <div className="mb-3 border-bottom pb-2">
                        <label className="form-label fw-semibold small d-block">Biaya Pendaftaran</label>
                        <div className="form-check form-check-inline">
                          <input
                            className="form-check-input"
                            type="radio"
                            name="radioBayar"
                            id="bayarY"
                            value="Y"
                            checked={periodeForm.sudahbayar === "Y"}
                            onChange={(e) => setPeriodeForm({ ...periodeForm, sudahbayar: e.target.value })}
                          />
                          <label className="form-check-label small" htmlFor="bayarY">Lengkap (Sudah)</label>
                        </div>
                        <div className="form-check form-check-inline">
                          <input
                            className="form-check-input"
                            type="radio"
                            name="radioBayar"
                            id="bayarN"
                            value="N"
                            checked={periodeForm.sudahbayar !== "Y"}
                            onChange={(e) => setPeriodeForm({ ...periodeForm, sudahbayar: e.target.value })}
                          />
                          <label className="form-check-label small" htmlFor="bayarN">Belum Lengkap</label>
                        </div>
                      </div>

                      {/* Fotocopy Ijazah */}
                      <div className="mb-3 border-bottom pb-2">
                        <label className="form-label fw-semibold small d-block">Fotocopy Ijazah</label>
                        <div className="form-check form-check-inline">
                          <input
                            className="form-check-input"
                            type="radio"
                            name="radioSyarat"
                            id="syaratY"
                            value="Y"
                            checked={periodeForm.syarat === "Y"}
                            onChange={(e) => setPeriodeForm({ ...periodeForm, syarat: e.target.value })}
                          />
                          <label className="form-check-label small" htmlFor="syaratY">Lengkap (Sudah)</label>
                        </div>
                        <div className="form-check form-check-inline">
                          <input
                            className="form-check-input"
                            type="radio"
                            name="radioSyarat"
                            id="syaratN"
                            value="N"
                            checked={periodeForm.syarat !== "Y"}
                            onChange={(e) => setPeriodeForm({ ...periodeForm, syarat: e.target.value })}
                          />
                          <label className="form-check-label small" htmlFor="syaratN">Belum Lengkap</label>
                        </div>
                      </div>

                      {/* Pas Foto */}
                      <div className="mb-3 border-bottom pb-2">
                        <label className="form-label fw-semibold small d-block">Pas Foto</label>
                        <div className="form-check form-check-inline">
                          <input
                            className="form-check-input"
                            type="radio"
                            name="radioFoto"
                            id="fotoY"
                            value="Y"
                            checked={periodeForm.syaratlengkap === "Y"}
                            onChange={(e) => setPeriodeForm({ ...periodeForm, syaratlengkap: e.target.value })}
                          />
                          <label className="form-check-label small" htmlFor="fotoY">Lengkap (Sudah)</label>
                        </div>
                        <div className="form-check form-check-inline">
                          <input
                            className="form-check-input"
                            type="radio"
                            name="radioFoto"
                            id="fotoN"
                            value="N"
                            checked={periodeForm.syaratlengkap !== "Y"}
                            onChange={(e) => setPeriodeForm({ ...periodeForm, syaratlengkap: e.target.value })}
                          />
                          <label className="form-check-label small" htmlFor="fotoN">Belum Lengkap</label>
                        </div>
                      </div>

                      {/* Conditionally: Ujian Kesehatan */}
                      {String(periodeForm.pilihan1).startsWith("7") && (
                        <div className="mb-3">
                          <label className="form-label fw-semibold small d-block text-danger">Ujian Kesehatan</label>
                          <div className="form-check form-check-inline">
                            <input
                              className="form-check-input"
                              type="radio"
                              name="radioUkes"
                              id="ukesY"
                              value="Y"
                              checked={periodeForm.nomersurat === "Y"}
                              onChange={(e) => setPeriodeForm({ ...periodeForm, nomersurat: e.target.value })}
                            />
                            <label className="form-check-label small" htmlFor="ukesY">Lengkap (Sudah)</label>
                          </div>
                          <div className="form-check form-check-inline">
                            <input
                              className="form-check-input"
                              type="radio"
                              name="radioUkes"
                              id="ukesN"
                              value="N"
                              checked={periodeForm.nomersurat !== "Y"}
                              onChange={(e) => setPeriodeForm({ ...periodeForm, nomersurat: e.target.value })}
                            />
                            <label className="form-check-label small" htmlFor="ukesN">Belum Lengkap</label>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowPeriodeModal(false)}>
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

      {/* 2. MODAL DATA PRIBADI */}
      {showPribadiModal && activeStudent && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-xl modal-dialog-centered">
            <div className="modal-content border-0 shadow">
              <div className="modal-header bg-dark text-white">
                <h5 className="modal-title">Data Pribadi Mahasiswa Baru</h5>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  onClick={() => setShowPribadiModal(false)}
                ></button>
              </div>
              <form onSubmit={handleSavePribadi}>
                <div className="modal-body">
                  <div className="row">
                    {/* Column 1: Student Personal Details */}
                    <div className="col-lg-6 mb-3">
                      <h6 className="fw-bold mb-3 border-bottom pb-2 text-primary">Data Pribadi Calon Mahasiswa Baru (* wajib)</h6>
                      
                      <div className="row g-2 mb-3">
                        <div className="col-md-8">
                          <label className="form-label fw-semibold small">Nama Lengkap *</label>
                          <input
                            type="text"
                            className="form-control form-control-sm"
                            value={pribadiForm.nama}
                            onChange={(e) => setPribadiForm({ ...pribadiForm, nama: e.target.value })}
                            required
                          />
                        </div>
                        <div className="col-md-4">
                          <label className="form-label fw-semibold small">Jenis Kelamin *</label>
                          <select
                            className="form-select form-select-sm"
                            value={pribadiForm.kelamin}
                            onChange={(e) => setPribadiForm({ ...pribadiForm, kelamin: e.target.value })}
                            required
                          >
                            <option value="P">Laki-Laki</option>
                            <option value="W">Wanita</option>
                          </select>
                        </div>
                      </div>

                      <div className="row g-2 mb-3">
                        <div className="col-md-6">
                          <label className="form-label fw-semibold small">Tempat Lahir *</label>
                          <input
                            type="text"
                            className="form-control form-control-sm"
                            value={pribadiForm.tempatlahir}
                            onChange={(e) => setPribadiForm({ ...pribadiForm, tempatlahir: e.target.value })}
                            required
                          />
                        </div>
                        <div className="col-md-6">
                          <label className="form-label fw-semibold small">Tgl Lahir *</label>
                          <input
                            type="date"
                            className="form-control form-control-sm"
                            value={pribadiForm.tanggallahir}
                            onChange={(e) => setPribadiForm({ ...pribadiForm, tanggallahir: e.target.value })}
                            required
                          />
                        </div>
                      </div>

                      <div className="mb-3">
                        <label className="form-label fw-semibold small">Alamat Lengkap *</label>
                        <textarea
                          className="form-control form-control-sm"
                          rows="3"
                          value={pribadiForm.alamat}
                          onChange={(e) => setPribadiForm({ ...pribadiForm, alamat: e.target.value })}
                          required
                        ></textarea>
                      </div>

                      <div className="row g-2 mb-3">
                        <div className="col-md-6">
                          <label className="form-label fw-semibold small">Kabupaten/Kota *</label>
                          <input
                            type="text"
                            className="form-control form-control-sm"
                            value={pribadiForm.kota}
                            onChange={(e) => setPribadiForm({ ...pribadiForm, kota: e.target.value })}
                            required
                          />
                        </div>
                        <div className="col-md-6">
                          <label className="form-label fw-semibold small">Provinsi *</label>
                          <input
                            type="text"
                            className="form-control form-control-sm"
                            value={pribadiForm.propinsi}
                            onChange={(e) => setPribadiForm({ ...pribadiForm, propinsi: e.target.value })}
                            required
                          />
                        </div>
                      </div>

                      <div className="mb-3">
                        <label className="form-label fw-semibold small">No Telepon/HP *</label>
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          value={pribadiForm.telepon}
                          onChange={(e) =>
                            setPribadiForm({ ...pribadiForm, telepon: e.target.value.replace(/[^0-9-]/g, "") })
                          }
                          required
                        />
                      </div>

                      <div className="mb-3">
                        <label className="form-label fw-semibold small">Asal Sekolah *</label>
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          value={pribadiForm.asalsekolah}
                          onChange={(e) => setPribadiForm({ ...pribadiForm, asalsekolah: e.target.value })}
                          required
                        />
                      </div>
                    </div>

                    {/* Column 2: Parent / Guardian Details */}
                    <div className="col-lg-6 mb-3">
                      <h6 className="fw-bold mb-3 border-bottom pb-2 text-primary">Data Orang Tua Calon Mahasiswa Baru (* wajib)</h6>

                      <div className="mb-3">
                        <label className="form-label fw-semibold small">Nama Ayah/Wali *</label>
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          value={pribadiForm.namaayah}
                          onChange={(e) => setPribadiForm({ ...pribadiForm, namaayah: e.target.value })}
                          required
                        />
                      </div>

                      <div className="mb-3">
                        <label className="form-label fw-semibold small">Alamat Ayah/Wali *</label>
                        <textarea
                          className="form-control form-control-sm"
                          rows="3"
                          value={pribadiForm.alamatortu}
                          onChange={(e) => setPribadiForm({ ...pribadiForm, alamatortu: e.target.value })}
                          required
                        ></textarea>
                      </div>

                      <div className="mb-3">
                        <label className="form-label fw-semibold small">No Telepon/HP Ayah/Wali *</label>
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          value={pribadiForm.teleponortu}
                          onChange={(e) =>
                            setPribadiForm({ ...pribadiForm, teleponortu: e.target.value.replace(/[^0-9-]/g, "") })
                          }
                          required
                        />
                      </div>
                    </div>
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowPribadiModal(false)}>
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

      {/* 3. MODAL HEREGISTRASI */}
      {showRegistrasiModal && activeStudent && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content border-0 shadow">
              <div className="modal-header bg-dark text-white">
                <h5 className="modal-title">Data Registrasi Mahasiswa</h5>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  onClick={() => setShowRegistrasiModal(false)}
                ></button>
              </div>
              <form onSubmit={handleSaveRegistrasi}>
                <div className="modal-body">
                  <div className="mb-3">
                    <label className="form-label fw-semibold small">Pembayaran Yang Sudah Dilakukan *</label>
                    <input
                      type="text"
                      className="form-control form-control-sm bg-light"
                      value={formatRupiah(activeStudent.totalbayar || 0)}
                      readOnly
                    />
                  </div>

                  <div className="mb-3">
                    <label className="form-label fw-semibold small">Penambahan Pembayaran *</label>
                    <input
                      type="text"
                      className="form-control form-control-sm text-success fw-bold"
                      placeholder="Nominal Penambahan (misal: 100000)"
                      value={registrasiForm.jumlahBayarBaru}
                      onChange={(e) =>
                        setRegistrasiForm({
                          ...registrasiForm,
                          jumlahBayarBaru: e.target.value.replace(/[^0-9]/g, ""),
                        })
                      }
                    />
                  </div>

                  <div className="mb-3">
                    <label className="form-label fw-semibold small">Pengurangan Pembayaran *</label>
                    <input
                      type="text"
                      className="form-control form-control-sm text-danger fw-bold"
                      placeholder="Nominal Pengurangan (misal: 50000)"
                      value={registrasiForm.kurangBayarBaru}
                      onChange={(e) =>
                        setRegistrasiForm({
                          ...registrasiForm,
                          kurangBayarBaru: e.target.value.replace(/[^0-9]/g, ""),
                        })
                      }
                    />
                  </div>

                  <hr />
                  <h6 className="fw-bold mb-2">Riwayat Pembayaran Registrasi:</h6>
                  <div style={{ maxHeight: "150px", overflowY: "auto" }}>
                    {bayarHistory.filter(
                      (b) => String(b.pmbid) === String(activeStudent.pmbid || activeStudent.id)
                    ).length === 0 ? (
                      <span className="text-muted small">Belum ada riwayat pembayaran.</span>
                    ) : (
                      bayarHistory
                        .filter(
                          (b) => String(b.pmbid) === String(activeStudent.pmbid || activeStudent.id)
                        )
                        .map((b, i) => (
                          <div key={i} className="border-bottom py-1 small">
                            <span className={Number(b.jumlah || 0) < 0 ? "text-danger fw-semibold" : "text-success fw-semibold"}>
                              {formatRupiah(b.jumlah || 0)}
                            </span>
                            <span className="text-muted"> ({b.keterangan || "-"})</span>
                            <span className="text-muted d-block small">{formatIndonesiaDate(b.tanggalbuat)}</span>
                          </div>
                        ))
                    )}
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowRegistrasiModal(false)}>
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

      {/* 4. MODAL STATUS MAHASISWA (AKTIF / NON-AKTIF TOGGLE) */}
      {showStatusModal && activeStudent && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content border-0 shadow text-center">
              <div className="modal-header bg-dark text-white text-start">
                <h5 className="modal-title">Perubahan Status Mahasiswa (Aktif/ Non Aktif)</h5>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  onClick={() => setShowStatusModal(false)}
                ></button>
              </div>
              <div className="modal-body py-4">
                <p className="fs-5 mb-1 text-muted">Status Mahasiswa Akan Diubah Menjadi:</p>
                <h2 className={`fw-bold mb-3 ${(activeStudent.na || "N") === "Y" ? "text-success" : "text-danger"}`}>
                  {(activeStudent.na || "N") === "Y" ? "AKTIF" : "NON AKTIF"}
                </h2>
                <p className="small text-muted">Apakah Anda yakin ingin memproses tindakan ini?</p>
              </div>
              <div className="modal-footer justify-content-center">
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowStatusModal(false)}>
                  Tutup
                </button>
                <button type="button" className="btn btn-primary btn-sm px-4" onClick={handleSaveStatus}>
                  Ya, Ubah Status
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. MODAL STATUS KELULUSAN */}
      {showLulusModal && activeStudent && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content border-0 shadow">
              <div className="modal-header bg-dark text-white">
                <h5 className="modal-title">Status Kelulusan Mahasiswa</h5>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  onClick={() => setShowLulusModal(false)}
                ></button>
              </div>
              <form onSubmit={handleSaveLulus}>
                <div className="modal-body">
                  <div className="mb-3">
                    <label className="form-label fw-semibold small">Status Kelulusan *</label>
                    <select
                      className="form-select form-select-sm"
                      value={lulusForm.statuslulusid}
                      onChange={(e) => setLulusForm({ statuslulusid: e.target.value })}
                      required
                    >
                      <option value="">-- Pilih Status Kelulusan --</option>
                      {statusLulusList.map((val) => (
                        <option key={val.id || val.statuslulusid} value={val.statuslulusid}>
                          {val.nama}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowLulusModal(false)}>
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

      {/* 6. MODAL PINDAH PRODI (JURUSAN) */}
      {showPindahModal && activeStudent && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content border-0 shadow">
              <div className="modal-header bg-dark text-white">
                <h5 className="modal-title">Pindah Prodi Mahasiswa</h5>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  onClick={() => setShowPindahModal(false)}
                ></button>
              </div>
              <form onSubmit={handleSavePindah}>
                <div className="modal-body">
                  <div className="mb-3">
                    <label className="form-label fw-semibold small">Prodi Tujuan *</label>
                    <select
                      className="form-select form-select-sm"
                      value={pindahForm.prodiIdTujuan}
                      onChange={(e) => setPindahForm({ prodiIdTujuan: e.target.value })}
                      required
                    >
                      <option value="">Pilih Program Studi Tujuan</option>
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
                  <div className="alert alert-warning py-2 mb-0" style={{ fontSize: "11px" }}>
                    <i className="fa fa-info-circle me-1"></i>
                    <strong>Catatan:</strong> Jika mahasiswa pindah prodi, maka data lama akan dinonaktifkan (Non Aktif), dan duplikat data baru dengan PMBID baru serta program studi pilihan pertama yang baru akan diterbitkan.
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowPindahModal(false)}>
                    Tutup
                  </button>
                  <button type="submit" className="btn btn-primary btn-sm">
                    Simpan Pindah Prodi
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
