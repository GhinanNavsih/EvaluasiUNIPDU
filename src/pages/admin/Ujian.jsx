import { useEffect, useState } from "react";
import { collection, getDocs, updateDoc, doc, setDoc } from "firebase/firestore";
import { db } from "../../firebase/config";
import Swal from "sweetalert2";

export default function Ujian() {
  const [students, setStudents] = useState([]);
  const [periods, setPeriods] = useState([]);
  const [prodi, setProdi] = useState([]);
  const [fakultas, setFakultas] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Pagination & Filtering (10 items per page as in PHP: $batas = 10)
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 10;

  const [filters, setFilters] = useState({
    period: "", // pmbperiodid
    prodi: "", // prodiid (pilihan1)
    search: "", // pmbid or nama
  });

  // Navigation states: 'periode' or 'updateKelulusan'
  const [view, setView] = useState("periode");
  const [selectedStudent, setSelectedStudent] = useState(null);

  const currentUser = JSON.parse(localStorage.getItem("adminUser")) || {};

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

      // Fetch PMB students (where kodeid === 'SISFO', na === 'N', and period has laporan !== 'Y' and mhswid is null)
      const pmbSnap = await getDocs(collection(db, "pmb"));
      const pmbData = pmbSnap.docs
        .map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }))
        .filter((student) => {
          const isSisfo = student.kodeid === "SISFO";
          const isActive = (student.na || "N") === "N";
          const hasActivePeriod = activePeriodIds.includes(String(student.pmbperiodid || ""));
          const isNotStudentYet = !student.mhswid || student.mhswid === "NULL";
          return isSisfo && isActive && hasActivePeriod && isNotStudentYet;
        });
      
      // Sort by tanggaledit DESC as in PHP: $order = "p.TanggalEdit DESC"
      pmbData.sort((a, b) => {
        const timeA = a.tanggaledit?.seconds || 0;
        const timeB = b.tanggaledit?.seconds || 0;
        return timeB - timeA;
      });
      setStudents(pmbData);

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
    // 1. Period Filter (tampilkan semua data jika tidak memilih jalur)
    if (filters.period) {
      const studentPeriod = String(student.pmbperiodid || "");
      if (studentPeriod !== String(filters.period)) return false;
    }

    // 2. Prodi Filter (pilihan1)
    if (filters.prodi) {
      const studentProdi = String(student.pilihan1 || "");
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

  const getPeriodObj = (periodId) => {
    return periods.find((p) => String(p.pmbperiodid) === String(periodId) || String(p.id) === String(periodId)) || {};
  };

  // --- NIM & Batas Studi Helpers matching PHP logic ---

  const getNextNIMMhsw = async (tahunNIM, student) => {
    const prodiIdVal = Number(student.prodiid || student.pilihan1);
    const targetProdi = prodi.find((p) => Number(p.prodiid) === prodiIdVal);
    const formatNIM = targetProdi ? targetProdi.formatnim : "";
    
    if (!formatNIM) {
      return String(prodiIdVal) + String(tahunNIM).substring(2, 4) + "001";
    }

    const yyyy = String(tahunNIM).substring(0, 4);
    const yy = String(tahunNIM).substring(2, 4);
    const prg = student.programid || "R";
    const stawal = student.statusawalid || "A";

    let tmp = formatNIM;
    tmp = tmp.replace(/~YY~/g, yy);
    tmp = tmp.replace(/~YYYY~/g, yyyy);
    tmp = tmp.replace(/~PRG~/g, prg);
    tmp = tmp.replace(/~STAWAL~/g, stawal);

    let numDigits = 3;
    let placeholder = "~NMR3~";
    if (tmp.includes("~NMR4~")) {
      numDigits = 4;
      placeholder = "~NMR4~";
    } else if (tmp.includes("~NMR5~")) {
      numDigits = 5;
      placeholder = "~NMR5~";
    }

    const parts = tmp.split(placeholder);
    const prefix = parts[0];

    const mhswSnap = await getDocs(collection(db, "mhsw"));
    const allNims = mhswSnap.docs.map((doc) => String(doc.id || doc.data().mhswid || ""));

    const matchingNims = allNims.filter((nim) => nim.startsWith(prefix));

    let nextNumber = 1;
    if (matchingNims.length > 0) {
      const suffixNumbers = matchingNims.map((nim) => {
        const suffix = nim.substring(prefix.length, prefix.length + numDigits);
        const parsed = parseInt(suffix, 10);
        return isNaN(parsed) ? 0 : parsed;
      });
      const maxNumber = Math.max(...suffixNumbers);
      nextNumber = maxNumber + 1;
    }

    const paddedNumber = String(nextNumber).padStart(numDigits, "0");
    const nextNim = prefix + paddedNumber;
    return nextNim;
  };

  const hitungBatasStudiMhsw = (tahunID, prodiId) => {
    const prodiIdVal = Number(prodiId);
    const prd = prodi.find((p) => Number(p.prodiid) === prodiIdVal) || {};
    
    const defJumlahTahun = 3;
    const thn = parseInt(String(tahunID).substring(0, 4), 10);
    const ses = parseInt(String(tahunID).substring(4, 5), 10) || 1;
    
    const jumlahSesi = parseInt(prd.jumlahsesi || 0, 10);
    const batasStudi = parseInt(prd.batasstudi || 0, 10);
    
    let jmlthn = 0;
    let sisa = 0;
    
    if (jumlahSesi === 0) {
      jmlthn = defJumlahTahun;
      sisa = 0;
    } else {
      jmlthn = Math.floor(batasStudi / jumlahSesi);
      sisa = batasStudi % jumlahSesi;
    }
    
    let batasTahun = thn + jmlthn;
    let batasSemes = ses + sisa;
    
    if (jumlahSesi > 0 && batasSemes > jumlahSesi) {
      batasTahun += Math.floor(batasSemes / jumlahSesi);
      batasSemes = batasSemes % jumlahSesi;
    }
    
    return String(batasTahun) + String(batasSemes);
  };

  // --- ACTIONS ---

  // Phase 1: Open Update Kelulusan details screen (runs background PMB updates first)
  const handleOpenUpdate = async (student) => {
    try {
      setSaving(true);
      Swal.fire({
        title: "Memproses...",
        text: "Mempersiapkan data kelulusan mahasiswa",
        allowOutsideClick: false,
        didOpen: () => {
          Swal.showLoading();
        },
      });

      const prodiId = String(student.pilihan1).substring(0, 2);
      const studentRef = doc(db, "pmb", student.id);
      
      // Update pmb document temporarily
      await updateDoc(studentRef, {
        prodiid: Number(prodiId),
        statusawalid: "A",
        programid: "R",
        loginedit: currentUser.username || "admin",
        tanggaledit: new Date(),
      });

      // Prepare updated local student object
      const updatedStudent = {
        ...student,
        prodiid: Number(prodiId),
        statusawalid: "A",
        programid: "R",
      };

      setSelectedStudent(updatedStudent);
      setView("updateKelulusan");
      Swal.close();
    } catch (err) {
      Swal.close();
      console.error(err);
      Swal.fire("Error", "Gagal memperbarui status awal prodi: " + err.message, "error");
    } finally {
      setSaving(false);
    }
  };

  // Phase 2: Save Kelulusan & NIM
  const handleProcessKelulusan = async (e) => {
    e.preventDefault();
    if (!selectedStudent) return;

    try {
      setSaving(true);
      Swal.fire({
        title: "Memproses...",
        text: "Menyalin data mahasiswa dan menerbitkan NIM baru",
        allowOutsideClick: false,
        didOpen: () => {
          Swal.showLoading();
        },
      });

      const periodObj = getPeriodObj(selectedStudent.pmbperiodid);
      const tahunAkd = periodObj.tahun || new Date().getFullYear();

      // 1. Generate NIM Mhsw & Hitung Batas studi
      const nextNIM = await getNextNIMMhsw(tahunAkd, selectedStudent);
      const batasStudi = hitungBatasStudiMhsw(tahunAkd + "1", selectedStudent.prodiid);

      // 2. Copy data PMB ke Mhsw collection
      const nimVal = isNaN(Number(nextNIM)) ? nextNIM : Number(nextNIM);
      const editor = currentUser.username || "admin";

      const mhswPayload = {
        mhswid: nimVal,
        login: nimVal,
        levelid: 120,
        kodeid: selectedStudent.kodeid || "SISFO",
        password: nimVal,
        pmbid: selectedStudent.pmbid || selectedStudent.id,
        pssbid: selectedStudent.pssbid || "",
        tahunid: Number(tahunAkd + "1"),
        bipotid: 0,
        nama: selectedStudent.nama || "",
        statusawalid: "B", // Default StatusAwalID for new student copy is 'B'
        statusmhswid: "A", // Default StatusMhswID is 'A'
        programid: selectedStudent.programid || "R",
        prodiid: Number(selectedStudent.prodiid || selectedStudent.pilihan1),
        kelamin: selectedStudent.kelamin || "P",
        warganegara: selectedStudent.warganegara || "",
        kebangsaan: selectedStudent.kebangsaan || "",
        tempatlahir: selectedStudent.tempatlahir || "",
        tanggallahir: selectedStudent.tanggallahir || null,
        txttgllahir: selectedStudent.tanggallahir || null,
        agama: selectedStudent.agama || "",
        statussipil: selectedStudent.statussipil || "",
        tinggibadan: selectedStudent.tinggibadan || "",
        beratbadan: selectedStudent.beratbadan || "",
        alamat: selectedStudent.alamat || "",
        kota: selectedStudent.kota || "",
        rt: selectedStudent.rt || "",
        rw: selectedStudent.rw || "",
        kodepos: selectedStudent.kodepos || "",
        propinsi: selectedStudent.propinsi || "",
        negara: selectedStudent.negara || "",
        telepon: selectedStudent.telepon || "",
        handphone: selectedStudent.handphone || "",
        email: selectedStudent.email || "",
        alamatasal: selectedStudent.alamatasal || "",
        kotaasal: selectedStudent.kotaasal || "",
        rtasal: selectedStudent.rtasal || "",
        rwasal: selectedStudent.rwasal || "",
        kodeposasal: selectedStudent.kodeposasal || "",
        propinsiasal: selectedStudent.propinsiasal || "",
        negaraasal: selectedStudent.negaraasal || "",
        teleponasal: selectedStudent.teleponasal || "",
        namaayah: selectedStudent.namaayah || "",
        agamaayah: selectedStudent.agamaayah || "",
        pendidikanayah: selectedStudent.pendidikanayah || "",
        pekerjaanayah: selectedStudent.pekerjaanayah || "",
        hidupayah: selectedStudent.hidupayah || "",
        namaibu: selectedStudent.namaibu || "",
        agamaibu: selectedStudent.agamaibu || "",
        pendidikanibu: selectedStudent.pendidikanibu || "",
        pekerjaanibu: selectedStudent.pekerjaanibu || "",
        hidupibu: selectedStudent.hidupibu || "",
        alamatortu: selectedStudent.alamatortu || "",
        kotaortu: selectedStudent.kotaortu || "",
        rtortu: selectedStudent.rtortu || "",
        rwortu: selectedStudent.rwortu || "",
        kodeposortu: selectedStudent.kodeposortu || "",
        propinsiortu: selectedStudent.propinsiortu || "",
        negaraortu: selectedStudent.negaraortu || "",
        teleponortu: selectedStudent.teleponortu || "",
        handphoneortu: selectedStudent.handphoneortu || "",
        emailortu: selectedStudent.emailortu || "",
        pendidikanterakhir: selectedStudent.pendidikanterakhir || "",
        asalsekolah: selectedStudent.asalsekolah || "",
        jenissekolahid: selectedStudent.jenissekolahid || "",
        alamatsekolah: selectedStudent.alamatsekolah || "",
        kotasekolah: selectedStudent.kotasekolah || "",
        jurusansekolah: selectedStudent.jurusansekolah || "",
        nilaisekolah: selectedStudent.nilaisekolah || "",
        tahunlulus: selectedStudent.tahunlulus || "",
        ijazahsekolah: "",
        asalpt: selectedStudent.asalpt || "",
        mhswidasalpt: "",
        prodiasalpt: "",
        lulusasalpt: "N",
        tgllulusasalpt: "0000-00-00",
        ipkasalpt: 0,
        pilihan1: Number(selectedStudent.pilihan1 || 0),
        pilihan2: Number(selectedStudent.pilihan2 || 0),
        pilihan3: selectedStudent.pilihan3 || "",
        batasstudi: Number(batasStudi),
        lulusujian: "Y",
        nilaiujian: Number(selectedStudent.nilaiujian || 0),
        gradenilai: selectedStudent.gradenilai || "",
        syarat: selectedStudent.syarat || "",
        syaratlengkap: selectedStudent.syaratlengkap || "",
        totalbiaya: Number(selectedStudent.totalbiaya || 0),
        totalbayar: Number(selectedStudent.totalbayar || 0),
        loginbuat: selectedStudent.loginbuat || "",
        tanggalbuat: new Date(),
        noijazahnasional: 0,
        nosertprofesi: 0,
        notranskrip: 0,
        skyudisium: 0,
        jenispembayaranid: 0,
        biayamasuk: 0,
        biayapend: 0,
        tingkat: 0,
      };

      // Set to 'mhsw' collection
      await setDoc(doc(db, "mhsw", String(nextNIM)), mhswPayload);

      // 3. Update 'pmb' collection to set MhswID and LulusUjian = 'L'
      const studentRef = doc(db, "pmb", selectedStudent.id);
      await updateDoc(studentRef, {
        mhswid: String(nextNIM),
        lulusujian: "L",
        loginedit: editor,
        tanggaledit: new Date(),
      });

      Swal.close();
      await Swal.fire({
        icon: "success",
        title: "Proses Berhasil",
        text: `Mahasiswa dengan PMBID ${selectedStudent.pmbid} telah resmi lulus dan NIM diterbitkan: ${nextNIM}`,
      });

      setView("periode");
      loadData();
    } catch (err) {
      Swal.close();
      console.error(err);
      Swal.fire("Error", "Gagal memproses kelulusan & NIM: " + err.message, "error");
    } finally {
      setSaving(false);
    }
  };

  if (view === "updateKelulusan" && selectedStudent) {
    const periodObj = getPeriodObj(selectedStudent.pmbperiodid);
    const tahunAkd = periodObj.tahun || "";
    const prodiName = getProdiName(selectedStudent.prodiid);

    return (
      <div className="container-fluid">
        <h1 className="mb-4 fs-3">
          <i className="fa fa-home"></i> Data Kelulusan Mahasiswa Baru <b><i>PMB Unipdu</i></b>
        </h1>

        <div className="card shadow-sm border-0 mb-4">
          <div className="card-header bg-white py-3">
            <button
              type="button"
              onClick={() => setView("periode")}
              className="btn btn-warning btn-sm d-flex align-items-center gap-1"
            >
              <i className="fa fa-home"></i> Kembali
            </button>
          </div>
          <div className="card-body">
            <div className="p-3 bg-light rounded">
              <form onSubmit={handleProcessKelulusan}>
                <div className="row mb-3">
                  <label className="col-sm-2 col-form-label fw-bold text-muted">PMBID</label>
                  <div className="col-sm-10 col-form-label fw-bold">{selectedStudent.pmbid}</div>
                </div>
                <div className="row mb-3">
                  <label className="col-sm-2 col-form-label fw-bold text-muted">Nama</label>
                  <div className="col-sm-10 col-form-label text-uppercase fw-bold">{selectedStudent.nama}</div>
                </div>
                <div className="row mb-3">
                  <label className="col-sm-2 col-form-label fw-bold text-muted">Tahun</label>
                  <div className="col-sm-10 col-form-label fw-bold">{tahunAkd}</div>
                </div>
                <div className="row mb-3">
                  <label className="col-sm-2 col-form-label fw-bold text-muted">Pilihan Prodi</label>
                  <div className="col-sm-10 col-form-label fw-bold">{selectedStudent.prodiid} - {prodiName}</div>
                </div>
                <div className="row mb-3">
                  <label className="col-sm-2 col-form-label fw-bold text-muted">Nilai Ujian</label>
                  <div className="col-sm-10 col-form-label fw-bold">{selectedStudent.nilaiujian || 0}</div>
                </div>
                <div className="row mb-3">
                  <label className="col-sm-2 col-form-label fw-bold text-muted">Persyaratan</label>
                  <div className="col-sm-10 col-form-label">
                    <div className="d-flex flex-column gap-1">
                      {selectedStudent.sudahbayar === "Y" && (
                        <div className="text-success small fw-bold">
                          <i className="fa fa-check-square me-1"></i> Biaya Pendaftaran Lengkap
                        </div>
                      )}
                      {selectedStudent.syarat === "Y" && (
                        <div className="text-success small fw-bold">
                          <i className="fa fa-check-square me-1"></i> Dokumen Foto Lengkap
                        </div>
                      )}
                      {selectedStudent.syaratlengkap === "Y" && (
                        <div className="text-success small fw-bold">
                          <i className="fa fa-check-square me-1"></i> Ijazah Lengkap
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                <div className="row">
                  <div className="col-sm-10 offset-sm-2">
                    <button
                      type="submit"
                      className="btn btn-primary d-flex align-items-center gap-2"
                      disabled={saving}
                    >
                      <i className="fa fa-save"></i> Proses Kelulusan & NIM
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container-fluid">
      <h1 className="mb-4 fs-3">
        <i className="fa fa-home"></i> Data Kelulusan Mahasiswa Baru <b><i>PMB Unipdu</i></b>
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
        <div className="card-header bg-white d-flex justify-content-between align-items-center py-3 border-bottom">
          <button type="button" className="btn btn-primary btn-sm rounded-pill">
            <i className="fa fa-user me-1"></i> {filteredStudents.length} Mahasiswa Aktif
          </button>
          <span className="small text-muted">
            * Perubahan yang dilakukan akan menyebabkan Mahasiswa sudah UJIAN ONLINE
          </span>
        </div>

        <div className="card-body p-0">
          <div className="table-responsive">
            <table className="table align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th style={{ paddingLeft: "1.5rem" }}>PMBID/Identitas</th>
                  <th>Program Studi</th>
                  <th>Syarat</th>
                  <th>Nilai</th>
                  <th style={{ paddingRight: "1.5rem" }}>Kelulusan</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="5" className="text-center py-5 text-muted">
                      Memproses data mahasiswa... Mohon tunggu.
                    </td>
                  </tr>
                ) : currentStudents.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="text-center py-5 text-muted">
                      Tidak ada data calon mahasiswa ditemukan.
                    </td>
                  </tr>
                ) : (
                  currentStudents.map((item) => {
                    const studentPmbId = item.pmbid || item.id;
                    const prodiUtama = item.pilihan1 || "";
                    const prodiKedua = item.pilihan2 || "";
                    const periodObj = getPeriodObj(item.pmbperiodid);
                    const periodText = periodObj.nama ? `${periodObj.nama}-${periodObj.tahun}` : "";

                    return (
                      <tr key={item.id}>
                        {/* PMBID/Identitas */}
                        <td style={{ paddingLeft: "1.5rem" }}>
                          <div className="d-flex align-items-center gap-1">
                            <i className="fa fa-check-circle text-dark" style={{ fontSize: "14px" }}></i>
                            <span className="fw-semibold text-dark" style={{ fontSize: "13px" }}>{studentPmbId}</span>
                            {periodText && (
                              <span className="text-muted small" style={{ fontSize: "11px" }}> ({periodText})</span>
                            )}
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
                            <div>
                              <i className="fa fa-check-circle text-dark me-1" style={{ fontSize: "12px" }}></i>
                              {getProdiName(prodiUtama)}
                            </div>
                            {prodiKedua && (
                              <div className="mt-1">
                                <i className="fa fa-check-circle text-dark me-1" style={{ fontSize: "12px" }}></i>
                                {getProdiName(prodiKedua)}
                              </div>
                            )}
                          </div>
                        </td>

                        {/* Syarat */}
                        <td>
                          <span
                            className={`badge ${item.sudahbayar === "Y" ? "bg-success" : "bg-danger"}`}
                            style={{ padding: "4px 8px", fontSize: "11px" }}
                            title="Biaya Pendaftaran"
                          >
                            PB
                          </span>
                        </td>

                        {/* Nilai */}
                        <td>
                          <span
                            className="badge bg-danger"
                            style={{ padding: "4px 8px", fontSize: "11px" }}
                          >
                            <i className="fa fa-check-circle me-1"></i>
                            {item.nilaiujian || 0}
                          </span>
                        </td>

                        {/* Kelulusan */}
                        <td style={{ paddingRight: "1.5rem" }}>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm px-3 d-flex align-items-center gap-1"
                            onClick={() => handleOpenUpdate(item)}
                            style={{ fontSize: "12px" }}
                            disabled={saving}
                          >
                            <i className="fa fa-paper-plane"></i> Proses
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
