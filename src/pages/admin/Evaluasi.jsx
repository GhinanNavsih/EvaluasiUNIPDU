import { useEffect, useState } from "react";
import { collection, getDocs, setDoc, updateDoc, doc } from "firebase/firestore";
import { db } from "../../firebase/config";
import Swal from "sweetalert2";

export default function Evaluasi() {
  const currentUser = JSON.parse(localStorage.getItem("adminUser")) || {};
  const username = currentUser.username || "admin";

  // Navigation / View states
  // 'evaluasi-daftar-asesor', 'evaluasi-daftar-jadwal', 'evaluasi-daftar-kuisioner', 'evaluasi-rincian-nilai'
  const [view, setView] = useState("evaluasi-daftar-asesor");

  // Assessor Evaluation Flow States
  const [evaluasiActivePenugasan, setEvaluasiActivePenugasan] = useState(null);
  const [evaluasiAsesorList, setEvaluasiAsesorList] = useState([]);
  const [evaluasiJadwalAsesorList, setEvaluasiJadwalAsesorList] = useState([]);
  const [evaluasiAllJadwal, setEvaluasiAllJadwal] = useState([]);
  const [evaluasiAllPenugasanJadwal, setEvaluasiAllPenugasanJadwal] = useState([]);
  const [evaluasiPilihNamaHari, setEvaluasiPilihNamaHari] = useState("");
  const [evaluasiSelectedAsesor, setEvaluasiSelectedAsesor] = useState(null);
  const [evaluasiIsPendamping, setEvaluasiIsPendamping] = useState(1); // 1 = Utama, 0 = Pendamping
  const [evaluasiSelectedJadwal, setEvaluasiSelectedJadwal] = useState(null);
  const [evaluasiKuisionerList, setEvaluasiKuisionerList] = useState([]);
  const [evaluasiRincianNilaiMap, setEvaluasiRincianNilaiMap] = useState({});
  const [evaluasiSelectedKuisioner, setEvaluasiSelectedKuisioner] = useState(null);
  const [evaluasiRincianList, setEvaluasiRincianList] = useState([]);
  const [evaluasiNewRincianNilai, setEvaluasiNewRincianNilai] = useState("");
  const [evaluasiNewRincianTanggal, setEvaluasiNewRincianTanggal] = useState("");

  const [showKelengkapanModal, setShowKelengkapanModal] = useState(false);
  const [kelengkapanModalTitle, setKelengkapanModalTitle] = useState("");
  const [kelengkapanJenisId, setKelengkapanJenisId] = useState(null);
  const [kelDataList, setKelDataList] = useState([]);
  const [kelPresensiList, setKelPresensiList] = useState([]);
  const [kesesuaianPercentage, setKesesuaianPercentage] = useState(0);

  // Static Data
  const [allUsers, setAllUsers] = useState([]);
  const [allDosen, setAllDosen] = useState([]);
  const [allProdi, setAllProdi] = useState([]);

  // Loading
  const [loading, setLoading] = useState(false);

  // Pagination & Search
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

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

  const namaHari = (hariId) => {
    const days = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
    return days[Number(hariId)] || "";
  };

  const formatTanggal = (tgl) => {
    if (!tgl) return "-";
    if (typeof tgl.toDate === "function") {
      return tgl.toDate().toLocaleDateString("id-ID");
    }
    if (tgl.seconds !== undefined) {
      return new Date(tgl.seconds * 1000).toLocaleDateString("id-ID");
    }
    if (typeof tgl === "string") {
      return tgl;
    }
    return String(tgl);
  };

  const namaHariTanggal = (dateVal) => {
    if (!dateVal) return "";
    let d;
    if (dateVal.seconds !== undefined) {
      d = new Date(dateVal.seconds * 1000);
    } else {
      d = new Date(dateVal);
    }
    const dayIndex = d.getDay();
    const days = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
    return days[dayIndex] || "";
  };

  const loadKelengkapanData = async (jadwalItem, jenisKelengkapanId) => {
    setLoading(true);
    try {
      const targetJadwalId = Number(jadwalItem.jadwalid);
      const targetDosenId = Number(jadwalItem.dosenid);
      const targetHariId = Number(jadwalItem.hariid);

      setKelengkapanJenisId(Number(jenisKelengkapanId));

      if (Number(jenisKelengkapanId) === 1 || Number(jenisKelengkapanId) === 2 || Number(jenisKelengkapanId) === 3) {
        setKelengkapanModalTitle("Data Kelengkapan Perkuliahan");
        const [jkSnap, jkNameSnap] = await Promise.all([
          getDocs(collection(db, "jadwal_kelengkapan")),
          getDocs(collection(db, "jenis_kelengkapan")),
        ]);

        const jkData = jkSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
        const jkNames = jkNameSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));

        const filtered = jkData.filter(jk => 
          Number(jk.jadwalid) === targetJadwalId && 
          Number(jk.jeniskelengkapanid) === Number(jenisKelengkapanId)
        );

        const mapped = filtered.map(jk => {
          const matchName = jkNames.find(n => Number(n.jeniskelengkapanid) === Number(jk.jeniskelengkapanid)) || {};
          return {
            ...jk,
            NamaJenis: matchName.nama || `Kelengkapan ${jk.jeniskelengkapanid}`
          };
        });

        setKelDataList(mapped);
        setShowKelengkapanModal(true);
      } else if (Number(jenisKelengkapanId) === 4) {
        setKelengkapanModalTitle("Data Jurnal Perkuliahan");
        const presSnap = await getDocs(collection(db, "presensi"));
        const presData = presSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));

        const filtered = presData.filter(p => 
          Number(p.jadwalid) === targetJadwalId && 
          Number(p.dosenid) === targetDosenId
        );

        filtered.sort((a, b) => Number(a.pertemuan || 0) - Number(b.pertemuan || 0));

        let sCount = 0;
        const mapped = filtered.map(p => {
          const hariJadwalName = namaHari(targetHariId);
          const dateStr = p.tanggalbuat;
          const hariPresensiName = namaHariTanggal(dateStr);
          const isSesuai = hariJadwalName === hariPresensiName;
          if (isSesuai) sCount++;

          let formattedDate = "-";
          if (dateStr) {
            if (typeof dateStr.toDate === "function") {
              formattedDate = dateStr.toDate().toLocaleDateString("id-ID");
            } else if (dateStr.seconds !== undefined) {
              formattedDate = new Date(dateStr.seconds * 1000).toLocaleDateString("id-ID");
            } else {
              formattedDate = String(dateStr).split("T")[0];
            }
          }

          return {
            ...p,
            HariJadwal: hariJadwalName,
            HariPresensi: hariPresensiName,
            FormattedTanggal: formattedDate,
            IsSesuai: isSesuai
          };
        });

        const total = filtered.length;
        const percentage = total > 0 ? ((sCount / total) * 100).toFixed(2) : 0;
        setKesesuaianPercentage(percentage);
        setKelPresensiList(mapped);
        setShowKelengkapanModal(true);
      }
    } catch (err) {
      console.error(err);
      Swal.fire("Error", "Gagal memuat data kelengkapan: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const getUserName = (userId) => {
    const found = allUsers.find(u => Number(u.userid) === Number(userId));
    return found ? found.nama : `User ${userId}`;
  };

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
    loadEvaluasiDaftarAsesor();
  }, []);

  const loadEvaluasiDaftarAsesor = async () => {
    setLoading(true);
    try {
      const pSnap = await getDocs(collection(db, "penugasan"));
      const pData = pSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      const activeP = pData.find(p => p.na === "N");
      
      if (!activeP) {
        setEvaluasiActivePenugasan(null);
        setEvaluasiAsesorList([]);
        return;
      }
      setEvaluasiActivePenugasan(activeP);
      const activePenugasanId = getPenugasanId(activeP);

      const [uSnap, paSnap, pjSnap] = await Promise.all([
        getDocs(collection(db, "users")),
        getDocs(collection(db, "penugasan_asesor")),
        getDocs(collection(db, "penugasan_jadwal")),
      ]);

      const users = uSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      const paData = paSnap.docs
        .map(doc => ({ ...doc.data(), id: doc.id }))
        .filter(item => getPenugasanId(item) === activePenugasanId && item.na === "N");
      const pjData = pjSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      setEvaluasiAllPenugasanJadwal(pjData);

      const currentUserId = Number(currentUser.userid || 0);
      let isAnyCompanion = false;
      paData.forEach(item => {
        const companionsVal = String(item.useridpendamping || "");
        if (companionsVal && companionsVal !== "NULL") {
          const arr = companionsVal.split(",").map(s => Number(s.trim()));
          if (arr.includes(currentUserId)) {
            isAnyCompanion = true;
          }
        }
      });

      let filteredAsesors = [];
      const userLevel = Number(currentUser.levelid);
      if (userLevel === 0 || userLevel === 1) {
        filteredAsesors = paData;
      } else {
        if (isAnyCompanion) {
          filteredAsesors = paData.filter(item => {
            const isMain = Number(item.userid) === currentUserId;
            const companionsVal = String(item.useridpendamping || "");
            const isComp = companionsVal && companionsVal !== "NULL" && companionsVal.split(",").map(s => Number(s.trim())).includes(currentUserId);
            return isMain || isComp;
          });
        } else {
          filteredAsesors = paData.filter(item => Number(item.userid) === currentUserId);
        }
      }

      filteredAsesors.sort((a, b) => getAsesorId(a) - getAsesorId(b));
      
      const mapped = filteredAsesors.map(item => {
        const foundUser = users.find(u => Number(u.userid) === Number(item.userid));
        return {
          ...item,
          NamaAsesor: foundUser ? foundUser.nama : `User ${item.userid}`
        };
      });

      setEvaluasiAsesorList(mapped);
    } catch (err) {
      console.error(err);
      Swal.fire("Error", "Gagal memuat daftar evaluasi asesor: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const loadEvaluasiJadwalAsesor = async (asesorRecord, pendampingMode) => {
    setLoading(true);
    try {
      const activePenugasanId = getPenugasanId(evaluasiActivePenugasan);
      const assessorId = getAsesorId(asesorRecord);

      const [pjSnap, jSnap, dSnap, pSnap] = await Promise.all([
        getDocs(collection(db, "penugasan_jadwal")),
        getDocs(collection(db, "jadwal")),
        getDocs(collection(db, "dosen")),
        getDocs(collection(db, "prodi")),
      ]);

      const pjData = pjSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      const jData = jSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      const dData = dSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      const pData = pSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));

      setEvaluasiAllJadwal(jData);

      let filtered = pjData.filter(item => getAsesorId(item) === assessorId);

      if (pendampingMode === 0) {
        filtered = filtered.filter(item => {
          const compVal = String(item.useridpendamping || "");
          const comps = compVal.split(",").map(s => Number(s.trim()));
          return comps.includes(Number(currentUser.userid));
        });
      }

      const mappedSchedules = filtered.map(item => {
        const matchJ = jData.find(j => getJadwalEvaluasiId(j) === getJadwalEvaluasiId(item)) || {};
        const matchD = dData.find(d => Number(d.login) === Number(matchJ.dosenid)) || {};
        const matchP = pData.find(p => Number(p.prodiid) === Number(matchJ.prodiid)) || {};
        return {
          ...item,
          ...matchJ,
          NamaDosen: matchD.nama || "-",
          NamaProdi: matchP.nama || "-",
        };
      });

      mappedSchedules.sort((a, b) => getPenugasanJadwalId(a) - getPenugasanJadwalId(b));

      setEvaluasiJadwalAsesorList(mappedSchedules);
    } catch (err) {
      console.error(err);
      Swal.fire("Error", "Gagal memuat jadwal evaluasi asesor: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const loadEvaluasiKuisioner = async (jadwalItem) => {
    setLoading(true);
    try {
      const activeTahunId = getTahunId(evaluasiActivePenugasan);

      const [dkSnap, kSnap, pjrSnap] = await Promise.all([
        getDocs(collection(db, "daftar_kuisioner")),
        getDocs(collection(db, "kuisioner")),
        getDocs(collection(db, "penugasan_jadwal_rincian")),
      ]);

      const dkData = dkSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      const kData = kSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      const pjrData = pjrSnap.docs.map(doc => ({ ...doc.data(), id: doc.id }));

      const matchedKuisionerDoc = kData.find(k => getTahunId(k) === activeTahunId && k.na === "N");
      if (!matchedKuisionerDoc) {
        Swal.fire("Peringatan", "Kuisioner aktif untuk tahun akademik ini tidak ditemukan.", "warning");
        setEvaluasiKuisionerList([]);
        return;
      }
      const targetKuisionerId = matchedKuisionerDoc.kuisionerid;

      let filteredDk = dkData.filter(dk => Number(dk.kuisionerid) === Number(targetKuisionerId) && dk.na === "N");

      if (evaluasiIsPendamping === 0) {
        filteredDk = filteredDk.filter(dk => String(dk.periode) === "2");
      }

      filteredDk.sort((a, b) => Number(a.daftarkuisionerid) - Number(b.daftarkuisionerid));

      setEvaluasiKuisionerList(filteredDk);

      let initialNilaiMap = {};
      if (jadwalItem.nilai && jadwalItem.nilai !== "NULL") {
        try {
          let parsed = {};
          if (typeof jadwalItem.nilai === "string") {
            const cleaned = jadwalItem.nilai.replace(/'/g, '"');
            parsed = JSON.parse(cleaned);
          } else {
            parsed = jadwalItem.nilai || {};
          }
          initialNilaiMap = parsed || {};
        } catch (e) {
          console.error("Gagal parse nilai:", e);
        }
      }

      const rincianAverages = {};
      filteredDk.forEach(dk => {
        if (String(dk.periode) === "2") {
          const matchPjrs = pjrData.filter(pjr => 
            Number(pjr.jadwalevaluasiid) === Number(getJadwalEvaluasiId(jadwalItem)) &&
            Number(pjr.daftarkuisionerid) === Number(dk.daftarkuisionerid)
          );
          if (matchPjrs.length > 0) {
            const sum = matchPjrs.reduce((acc, curr) => acc + Number(curr.nilai || 0), 0);
            const avg = Math.round(sum / matchPjrs.length);
            rincianAverages[dk.daftarkuisionerid] = avg;
          } else {
            rincianAverages[dk.daftarkuisionerid] = 0;
          }
        }
      });

      const finalNilaiMap = { ...initialNilaiMap };
      Object.keys(rincianAverages).forEach(key => {
        finalNilaiMap[key] = rincianAverages[key];
      });
      setEvaluasiRincianNilaiMap(finalNilaiMap);

    } catch (err) {
      console.error(err);
      Swal.fire("Error", "Gagal memuat kuisioner: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const loadEvaluasiRincian = async (jadwalItem, kuisionerItem) => {
    setLoading(true);
    try {
      const pjrSnap = await getDocs(collection(db, "penugasan_jadwal_rincian"));
      const pjrData = pjrSnap.docs
        .map(doc => ({ ...doc.data(), id: doc.id }))
        .filter(item => 
          Number(item.jadwalevaluasiid) === Number(getJadwalEvaluasiId(jadwalItem)) &&
          Number(item.daftarkuisionerid) === Number(kuisionerItem.daftarkuisionerid)
        );
      
      pjrData.sort((a, b) => Number(a.tahapan || 0) - Number(b.tahapan || 0));
      setEvaluasiRincianList(pjrData);
      setEvaluasiNewRincianNilai("");
      setEvaluasiNewRincianTanggal("");
    } catch (err) {
      console.error(err);
      Swal.fire("Error", "Gagal memuat rincian nilai: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const saveEvaluasiNilai = async (statusVal) => {
    setLoading(true);
    try {
      const activeJadwalId = getPenugasanJadwalId(evaluasiSelectedJadwal);
      const docRef = doc(db, "penugasan_jadwal", String(activeJadwalId));

      const countItems = evaluasiKuisionerList.length;
      let sumScores = 0;
      const nilaiToSave = {};

      evaluasiKuisionerList.forEach(dk => {
        const val = evaluasiRincianNilaiMap[dk.daftarkuisionerid];
        nilaiToSave[dk.daftarkuisionerid] = val !== undefined ? Number(val) : 0;
        sumScores += Number(val || 0);
      });

      const totalNilai = countItems === 0 ? 0 : (sumScores * 10) / countItems;

      await updateDoc(docRef, {
        nilai: JSON.stringify(nilaiToSave),
        totalnilai: totalNilai,
        loginedit: username,
        tanggaledit: new Date(),
        status: statusVal
      });

      await loadEvaluasiJadwalAsesor(evaluasiSelectedAsesor, evaluasiIsPendamping);
      setView("evaluasi-daftar-jadwal");
      Swal.fire("Berhasil", "Penilaian berhasil disimpan", "success");
    } catch (err) {
      console.error(err);
      Swal.fire("Error", "Gagal menyimpan penilaian: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const saveEvaluasiRincianNilai = async (e) => {
    e.preventDefault();
    if (!evaluasiNewRincianNilai || !evaluasiNewRincianTanggal) {
      Swal.fire("Peringatan", "Nilai dan Tanggal wajib diisi", "warning");
      return;
    }

    setLoading(true);
    try {
      const pjrSnap = await getDocs(collection(db, "penugasan_jadwal_rincian"));
      const pjrData = pjrSnap.docs.map(doc => doc.data());
      const nextId = pjrData.reduce((max, item) => {
        const idVal = item.penugasanjadwalrincianid;
        return Math.max(max, Number(idVal || 0));
      }, 0) + 1;

      const currentTahapan = evaluasiRincianList.length;
      const nextTahapan = currentTahapan + 1;

      const payload = {
        penugasanjadwalrincianid: nextId,
        jadwalevaluasiid: Number(getJadwalEvaluasiId(evaluasiSelectedJadwal)),
        daftarkuisionerid: Number(evaluasiSelectedKuisioner.daftarkuisionerid),
        jenisid: Number(evaluasiSelectedKuisioner.jenisid || 1),
        tahapan: nextTahapan,
        nilai: Number(evaluasiNewRincianNilai),
        loginedit: username,
        tanggaledit: evaluasiNewRincianTanggal
      };

      await setDoc(doc(db, "penugasan_jadwal_rincian", String(nextId)), payload);

      const updatedList = [...evaluasiRincianList, payload];
      const sum = updatedList.reduce((acc, curr) => acc + Number(curr.nilai || 0), 0);
      const avg = Math.round(sum / updatedList.length);

      setEvaluasiRincianNilaiMap(prev => ({
        ...prev,
        [evaluasiSelectedKuisioner.daftarkuisionerid]: avg
      }));

      await loadEvaluasiRincian(evaluasiSelectedJadwal, evaluasiSelectedKuisioner);
      Swal.fire("Berhasil", "Tahapan penilaian berhasil disimpan", "success");
    } catch (err) {
      console.error(err);
      Swal.fire("Error", "Gagal menyimpan tahapan penilaian: " + err.message, "error");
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

  return (
    <div className="container-fluid">
      {/* Custom styles override for button sizing */}
       <style>{`
        .container-fluid .btn {
          padding: 0.2rem 0.4rem !important;
          font-size: 0.75rem !important;
          line-height: 1.5 !important;
          border-radius: 0.25rem !important;
        }
        .container-fluid .card-header.bg-warning {
          background-color: #fef3c7 !important;
          color: #d97706 !important;
          border-bottom: 1px solid #fcd34d !important;
        }
        .container-fluid .btn-danger {
          background-color: #fee2e2 !important;
          border-color: #fecaca !important;
          color: #ef4444 !important;
          background-image: none !important;
        }
        .container-fluid .btn-danger:hover {
          background-color: #fca5a5 !important;
          color: #b91c1c !important;
        }
      `}</style>

      <div className="content-header mb-4">
        <h1 className="fs-3 mb-0 text-dark">
          <i className="fa fa-home me-2"></i> Penilaian oleh Asesor <b><i>Evaluasi Unipdu</i></b>
        </h1>
      </div>

      {loading && (
        <div className="alert alert-info py-2" role="status">
          Memproses data... Mohon tunggu.
        </div>
      )}

      {/* VIEW: EVALUASI - DAFTAR ASESOR */}
      {view === "evaluasi-daftar-asesor" && (
        <div className="card shadow-sm border-0">
          <div className="card-header bg-warning py-3 text-white">
            <h5 className="mb-0">
              <i className="fa fa-home me-2"></i> Evaluasi Kinerja {evaluasiActivePenugasan?.tahunid || ""}
            </h5>
          </div>
          <div className="card-body">
            <h3 className="mb-3 text-dark">{evaluasiActivePenugasan?.nama || "Tidak ada penugasan aktif"}</h3>
            {evaluasiActivePenugasan ? (
              <div className="table-responsive">
                <table className="table table-bordered table-striped table-hover align-middle">
                  <thead className="table-dark">
                    <tr>
                      <th width="60">No</th>
                      <th>Asesor Utama</th>
                      <th>Daftar Jadwal/Dosen</th>
                      <th>Asesor Pendamping</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(() => {
                      const totalItems = evaluasiAsesorList.length;
                      const usePagination = totalItems > 6;
                      const items = usePagination
                        ? evaluasiAsesorList.slice((currentPage - 1) * 10, currentPage * 10)
                        : evaluasiAsesorList;

                      if (items.length === 0) {
                        return (
                          <tr>
                            <td colSpan="4" className="text-center">Belum ada data asesor</td>
                          </tr>
                        );
                      }

                      return (
                        <>
                          {items.map((item, index) => {
                            const globalNo = usePagination ? (currentPage - 1) * 10 + index + 1 : index + 1;
                            const currentAsesorId = getAsesorId(item);
                            
                            // Count schedules for Asesor Utama
                            const countUtama = evaluasiAllPenugasanJadwal.filter(
                              pj => getAsesorId(pj) === currentAsesorId
                            ).length;

                            // Count schedules where current user is companion for this assessor
                            const countPendamping = evaluasiAllPenugasanJadwal.filter(
                              pj => {
                                const pjAsesorId = getAsesorId(pj);
                                const compVal = String(pj.useridpendamping || "");
                                const comps = compVal.split(",").map(s => Number(s.trim()));
                                return pjAsesorId === currentAsesorId && comps.includes(Number(currentUser.userid || 0));
                              }
                            ).length;

                            const companionVal = String(item.useridpendamping || "");
                            const companions = companionVal.split(",").map(s => Number(s.trim())).filter(Boolean);
                            const userLevel = Number(currentUser.levelid);
                            
                            // Asesor Utama button visibility
                            const showUtamaButton = userLevel === 0 || userLevel === 1 || Number(item.userid) === Number(currentUser.userid);
                            
                            // Asesor Pendamping button visibility
                            const showPendampingButton = userLevel === 0 || userLevel === 1 || companions.includes(Number(currentUser.userid));

                            return (
                              <tr key={item.id}>
                                <td>{globalNo}</td>
                                <td>{item.NamaAsesor}</td>
                                <td>
                                  {showUtamaButton ? (
                                    <button
                                      type="button"
                                      className="btn btn-danger text-white"
                                      onClick={() => {
                                        setEvaluasiSelectedAsesor(item);
                                        setEvaluasiIsPendamping(1);
                                        loadEvaluasiJadwalAsesor(item, 1);
                                        setView("evaluasi-daftar-jadwal");
                                        setCurrentPage(1);
                                      }}
                                    >
                                      <i className="fa fa-paper-plane me-1"></i> {userLevel === 1 ? "Proses" : "Lihat"} ({countUtama} Jadwal)
                                    </button>
                                  ) : (
                                    <button type="button" className="btn btn-danger text-white" disabled>
                                      <i className="fa fa-paper-plane me-1"></i> Lihat ({countUtama} Jadwal)
                                    </button>
                                  )}
                                </td>
                                <td>
                                  {showPendampingButton ? (
                                    <button
                                      type="button"
                                      className="btn btn-danger text-white"
                                      onClick={() => {
                                        setEvaluasiSelectedAsesor(item);
                                        setEvaluasiIsPendamping(0);
                                        loadEvaluasiJadwalAsesor(item, 0);
                                        setView("evaluasi-daftar-jadwal");
                                        setCurrentPage(1);
                                      }}
                                    >
                                      <i className="fa fa-paper-plane me-1"></i> {userLevel === 1 ? "Proses" : "Lihat"} ({countPendamping} Jadwal)
                                    </button>
                                  ) : (
                                    <button type="button" className="btn btn-danger text-white" disabled>
                                      <i className="fa fa-paper-plane me-1"></i> Lihat ({countPendamping} Jadwal)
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
            ) : (
              <div className="text-center py-4 text-muted">Belum ada penugasan evaluasi aktif.</div>
            )}
          </div>
          {(() => {
            const totalItems = evaluasiAsesorList.length;
            if (totalItems > 6) {
              const totalPages = Math.ceil(totalItems / 10);
              return renderPaginationFooter(totalPages);
            }
            return null;
          })()}
        </div>
      )}

      {/* VIEW: EVALUASI - DAFTAR JADWAL */}
      {view === "evaluasi-daftar-jadwal" && (
        <div className="card shadow-sm border-0">
          <div className="card-header bg-white py-3">
            <div className="row align-items-center">
              <div className="col-lg-6 col-md-6 col-sm-6">
                <button
                  type="button"
                  className="btn btn-warning text-white"
                  onClick={() => {
                    setView("evaluasi-daftar-asesor");
                    loadEvaluasiDaftarAsesor();
                    setCurrentPage(1);
                  }}
                >
                  <i className="fa fa-arrow-left me-1"></i> Kembali
                </button>
              </div>
              <div className="col-lg-6 col-md-6 col-sm-6 d-flex justify-content-end">
                <div style={{ width: "200px" }}>
                  <select
                    className="form-select form-select-sm"
                    value={evaluasiPilihNamaHari}
                    onChange={(e) => {
                      setEvaluasiPilihNamaHari(e.target.value);
                      setCurrentPage(1);
                    }}
                  >
                    <option value="">- Semua Hari -</option>
                    <option value="0">Minggu</option>
                    <option value="1">Senin</option>
                    <option value="2">Selasa</option>
                    <option value="3">Rabu</option>
                    <option value="4">Kamis</option>
                    <option value="5">Jumat</option>
                    <option value="6">Sabtu</option>
                  </select>
                </div>
              </div>
            </div>
          </div>
          <div className="card-body">
            <h3 className="mb-3 text-dark">
              {evaluasiIsPendamping === 0
                ? `Nama Asesor Pendamping: ${getUserName(currentUser.userid)}`
                : `Nama Asesor: ${getUserName(evaluasiSelectedAsesor?.userid)}`}
            </h3>
            <div className="table-responsive">
              <table className="table table-bordered table-striped table-hover align-middle">
                <thead className="table-dark">
                  <tr>
                    <th width="60">No</th>
                    <th>Nama Dosen/Prodi</th>
                    <th>Mata Kuliah</th>
                    <th>Jadwal/Ruang</th>
                    <th width="150">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {(() => {
                    const filtered = evaluasiJadwalAsesorList.filter(item => {
                      if (evaluasiPilihNamaHari !== "") {
                        return Number(item.hariid) === Number(evaluasiPilihNamaHari);
                      }
                      return true;
                    });
                    const totalItems = filtered.length;
                    const usePagination = totalItems > 6;
                    const items = usePagination
                      ? filtered.slice((currentPage - 1) * 10, currentPage * 10)
                      : filtered;

                    if (items.length === 0) {
                      return (
                        <tr>
                          <td colSpan="5" className="text-center">Tidak ada jadwal ditemukan</td>
                        </tr>
                      );
                    }

                    return items.map((item, index) => {
                      const globalNo = usePagination ? (currentPage - 1) * 10 + index + 1 : index + 1;
                      
                      let statusBtn = null;
                      if (item.status === "B" || !item.status) {
                        statusBtn = (
                          <button
                            type="button"
                            className="btn btn-danger text-white"
                            onClick={() => {
                              setEvaluasiSelectedJadwal(item);
                              loadEvaluasiKuisioner(item);
                              setView("evaluasi-daftar-kuisioner");
                              setCurrentPage(1);
                            }}
                          >
                            <i className="fa fa-paper-plane me-1"></i> Beri Nilai
                          </button>
                        );
                      } else if (item.status === "D") {
                        statusBtn = (
                          <button
                            type="button"
                            className="btn btn-warning text-white"
                            onClick={() => {
                              setEvaluasiSelectedJadwal(item);
                              loadEvaluasiKuisioner(item);
                              setView("evaluasi-daftar-kuisioner");
                              setCurrentPage(1);
                            }}
                          >
                            <i className="fa fa-edit me-1"></i> Draft
                          </button>
                        );
                      } else {
                        statusBtn = (
                          <button
                            type="button"
                            className="btn btn-success text-white"
                            onClick={() => {
                              setEvaluasiSelectedJadwal(item);
                              loadEvaluasiKuisioner(item);
                              setView("evaluasi-daftar-kuisioner");
                              setCurrentPage(1);
                            }}
                          >
                            <i className="fa fa-check me-1"></i> Sudah Dinilai
                          </button>
                        );
                      }

                      return (
                        <tr key={item.id}>
                          <td>{globalNo}</td>
                          <td>
                            <b>{item.NamaDosen}</b>
                            <br />
                            <span className="text-muted" style={{ fontSize: "0.75rem" }}>{item.NamaProdi}</span>
                          </td>
                          <td>
                            <span className="badge bg-primary me-1">{item.mkkode}</span>
                            <span className="badge bg-warning text-dark me-2">Kelas: {item.namakelas}</span>
                            <br />
                            <span className="fw-medium text-dark">{item.nama}</span> <span className="text-muted">({item.sks} SKS)</span>
                          </td>
                          <td>
                            <span className="badge bg-danger me-1">{item.ruangid}</span>
                            <b>{namaHari(item.hariid)}</b>
                            <br />
                            <span className="text-muted" style={{ fontSize: "0.75rem" }}>
                              {String(item.jammulai || "").substring(0, 5)} s.d {String(item.jamselesai || "").substring(0, 5)}
                            </span>
                          </td>
                          <td>{statusBtn}</td>
                        </tr>
                      );
                    });
                  })()}
                </tbody>
              </table>
            </div>
          </div>
          {(() => {
            const filtered = evaluasiJadwalAsesorList.filter(item => {
              if (evaluasiPilihNamaHari !== "") {
                return Number(item.hariid) === Number(evaluasiPilihNamaHari);
              }
              return true;
            });
            if (filtered.length > 6) {
              const totalPages = Math.ceil(filtered.length / 10);
              return renderPaginationFooter(totalPages);
            }
            return null;
          })()}
        </div>
      )}

      {/* VIEW: EVALUASI - DAFTAR KUISIONER */}
      {view === "evaluasi-daftar-kuisioner" && (
        <div className="card shadow-sm border-0">
          <div className="card-header bg-white py-3">
            <button
              type="button"
              className="btn btn-light border text-secondary"
              onClick={() => {
                setView("evaluasi-daftar-jadwal");
                loadEvaluasiJadwalAsesor(evaluasiSelectedAsesor, evaluasiIsPendamping);
                setCurrentPage(1);
              }}
            >
              <i className="fa fa-arrow-left me-1"></i> Kembali
            </button>
          </div>
          <div className="card-body">
            <div className="mb-3 d-flex flex-wrap gap-2">
              <span className="badge text-start lh-base" style={{ maxWidth: "100%", display: "inline-block", fontSize: "0.75rem", fontWeight: "500", backgroundColor: "#fff5f5", color: "#c53030", border: "1px solid #feb2b2" }}>
                <i className="fa fa-paper-plane me-2"></i><strong>{evaluasiSelectedJadwal?.NamaDosen}</strong> | {evaluasiSelectedJadwal?.mkkode} - {evaluasiSelectedJadwal?.nama} ({evaluasiSelectedJadwal?.sks} SKS)
              </span>
            </div>
            <div className="table-responsive">
              <table className="table table-bordered table-striped table-hover align-middle">
                <thead className="table-dark">
                  <tr>
                    <th width="60">No</th>
                    <th>Penilaian</th>
                    <th width="200">Nilai Akhir</th>
                    <th width="150">Rincian Nilai</th>
                  </tr>
                </thead>
                <tbody>
                  {evaluasiKuisionerList.length === 0 ? (
                    <tr>
                      <td colSpan="4" className="text-center">Tidak ada kuisioner yang aktif</td>
                    </tr>
                  ) : (
                    evaluasiKuisionerList.map((item, index) => {
                      const curVal = evaluasiRincianNilaiMap[item.daftarkuisionerid] !== undefined 
                        ? String(evaluasiRincianNilaiMap[item.daftarkuisionerid]) 
                        : "";

                      const isRincianMode = String(item.periode) === "2";

                      return (
                        <tr key={item.id}>
                          <td>{index + 1}</td>
                          <td>
                            {item.nama}{" "}
                            {Number(item.jeniskelengkapanid) !== 0 && (
                              <button
                                type="button"
                                className="btn btn-success text-white ms-2"
                                onClick={() => loadKelengkapanData(evaluasiSelectedJadwal, item.jeniskelengkapanid)}
                              >
                                <i className="fa fa-eye me-1"></i> Lihat
                              </button>
                            )}
                          </td>
                          <td>
                            {isRincianMode ? (
                              <select
                                className="form-select form-select-sm bg-light"
                                disabled
                                value={curVal}
                              >
                                <option value={curVal}>{curVal || "0"}</option>
                              </select>
                            ) : (
                              <select
                                className="form-select form-select-sm"
                                value={curVal}
                                onChange={(e) => {
                                  const newVal = e.target.value;
                                  setEvaluasiRincianNilaiMap(prev => ({
                                    ...prev,
                                    [item.daftarkuisionerid]: newVal === "-" ? "" : Number(newVal)
                                  }));
                                }}
                              >
                                <option value="-">-</option>
                                <option value="10">10</option>
                                {Number(item.jenisid) === 2 && <option value="7">7</option>}
                                <option value="5">5</option>
                                {Number(item.jenisid) === 2 && <option value="2">2</option>}
                                <option value="0">0</option>
                              </select>
                            )}
                          </td>
                          <td>
                            {isRincianMode && (
                              <button
                                type="button"
                                className="btn"
                                style={{ backgroundColor: "#eff6ff", color: "#2563eb", border: "1px solid #bfdbfe" }}
                                onClick={() => {
                                  setEvaluasiSelectedKuisioner(item);
                                  loadEvaluasiRincian(evaluasiSelectedJadwal, item);
                                  setView("evaluasi-rincian-nilai");
                                  setCurrentPage(1);
                                }}
                              >
                                <i className="fa fa-tasks me-1"></i> Rincian Nilai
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
            {evaluasiKuisionerList.length > 0 && (
              <div className="d-flex gap-2 mt-3">
                <button
                  type="button"
                  className="btn"
                  style={{ backgroundColor: "#fef3c7", color: "#d97706", border: "1px solid #fcd34d" }}
                  onClick={() => saveEvaluasiNilai("D")}
                >
                  <i className="fa fa-edit me-1"></i> Simpan Draft
                </button>
                <button
                  type="button"
                  className="btn"
                  style={{ backgroundColor: "#dcfce7", color: "#16a34a", border: "1px solid #bbf7d0" }}
                  onClick={() => saveEvaluasiNilai("S")}
                >
                  <i className="fa fa-save me-1"></i> Simpan Penilaian
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* VIEW: EVALUASI - RINCIAN NILAI */}
      {view === "evaluasi-rincian-nilai" && (
        <div className="card shadow-sm border-0">
          <div className="card-header bg-white py-3">
            <button
              type="button"
              className="btn btn-light border text-secondary"
              onClick={() => {
                setView("evaluasi-daftar-kuisioner");
                loadEvaluasiKuisioner(evaluasiSelectedJadwal);
                setCurrentPage(1);
              }}
            >
              <i className="fa fa-arrow-left me-1"></i> Kembali
            </button>
          </div>
          <div className="card-body">
            <div className="mb-3 d-flex flex-wrap gap-2">
              <span className="badge text-start lh-base" style={{ maxWidth: "100%", display: "inline-block", fontSize: "0.75rem", fontWeight: "500", backgroundColor: "#fff5f5", color: "#c53030", border: "1px solid #feb2b2" }}>
                <i className="fa fa-paper-plane me-2"></i><strong>{evaluasiSelectedJadwal?.NamaDosen}</strong> | {evaluasiSelectedJadwal?.mkkode} - {evaluasiSelectedJadwal?.nama} ({evaluasiSelectedJadwal?.sks} SKS)
              </span>
              <span className="badge text-start lh-base" style={{ maxWidth: "100%", display: "inline-block", fontSize: "0.75rem", fontWeight: "500", backgroundColor: "#eff6ff", color: "#1d4ed8", border: "1px solid #bfdbfe" }}>
                <i className="fa fa-tasks me-2"></i>{String(evaluasiSelectedKuisioner?.nama || "").toUpperCase()}
              </span>
            </div>
            <div className="table-responsive">
              <table className="table table-bordered table-striped table-hover align-middle">
                <thead className="table-dark">
                  <tr>
                    <th>Tahapan</th>
                    <th>Nilai</th>
                    <th>Tanggal Inspeksi</th>
                  </tr>
                </thead>
                <tbody>
                  {evaluasiRincianList.length === 0 ? (
                    <tr>
                      <td colSpan="3" className="text-center text-muted">Belum ada riwayat tahapan penilaian</td>
                    </tr>
                  ) : (
                    evaluasiRincianList.map((item) => (
                      <tr key={item.id}>
                        <td>{item.tahapan}</td>
                        <td>{item.nilai}</td>
                        <td>{formatTanggal(item.tanggaledit)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {(() => {
              const currentTahapan = evaluasiRincianList.length;
              const maxTahapan = Number(evaluasiSelectedKuisioner?.tahapan || 0);
              const tahapanBaru = currentTahapan + 1;

              if (tahapanBaru <= maxTahapan) {
                return (
                  <div className="card border-0 bg-light p-3 mt-4">
                    <h5 className="text-dark mb-3">Input Penilaian Tahap {tahapanBaru}</h5>
                    <form onSubmit={saveEvaluasiRincianNilai}>
                      <div className="row g-3">
                        <div className="col-md-4">
                          <label className="form-label fw-medium">Nilai</label>
                          <select
                            className="form-select form-select-sm"
                            value={evaluasiNewRincianNilai}
                            onChange={(e) => setEvaluasiNewRincianNilai(e.target.value)}
                            required
                          >
                            <option value="">- Pilih Nilai -</option>
                            <option value="10">10</option>
                            {Number(evaluasiSelectedKuisioner?.jenisid) === 2 && <option value="7">7</option>}
                            <option value="5">5</option>
                            {Number(evaluasiSelectedKuisioner?.jenisid) === 2 && <option value="2">2</option>}
                            <option value="0">0</option>
                          </select>
                        </div>
                        <div className="col-md-4">
                          <label className="form-label fw-medium">Tanggal Inspeksi</label>
                          <input
                            type="date"
                            className="form-control form-control-sm"
                            value={evaluasiNewRincianTanggal}
                            onChange={(e) => setEvaluasiNewRincianTanggal(e.target.value)}
                            required
                          />
                        </div>
                        <div className="col-md-4 d-flex align-items-end">
                          <button type="submit" className="btn btn-success text-white w-100 py-2">
                            <i className="fa fa-save me-1"></i> Simpan Tahapan
                          </button>
                        </div>
                      </div>
                    </form>
                  </div>
                );
              }
              return (
                <div className="alert alert-info mt-3 py-2 text-center">
                  Semua tahapan penilaian ({maxTahapan}) telah diselesaikan.
                </div>
              );
            })()}
          </div>
        </div>
      )}
      {/* MODAL KELENGKAPAN */}
      {showKelengkapanModal && (
        <div className="modal show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-lg modal-dialog-centered">
            <div className="modal-content border-0 shadow-sm">
              <div className="modal-header bg-light border-bottom py-2 px-3">
                <h6 className="modal-title mb-0 text-dark">
                  <i className="fa fa-home me-2 text-secondary"></i> {kelengkapanModalTitle}
                </h6>
                <button type="button" className="btn-close" onClick={() => setShowKelengkapanModal(false)} aria-label="Close"></button>
              </div>
              <div className="modal-body p-3">
                {(kelengkapanJenisId === 1 || kelengkapanJenisId === 2 || kelengkapanJenisId === 3) && (
                  <div className="table-responsive">
                    <table className="table table-bordered table-striped table-hover align-middle mb-0" style={{ fontSize: "0.75rem" }}>
                      <thead style={{ backgroundColor: "#f8fafc", color: "#475569" }}>
                        <tr>
                          <th width="50">No</th>
                          <th>Jenis</th>
                          <th>Link/Tautan</th>
                          <th>Username</th>
                          <th>Password</th>
                          <th>Kode</th>
                        </tr>
                      </thead>
                      <tbody>
                        {kelDataList.length === 0 ? (
                          <tr>
                            <td colSpan="6" className="text-center">Belum ada data kelengkapan</td>
                          </tr>
                        ) : (
                          kelDataList.map((item, index) => (
                            <tr key={item.id || index}>
                              <td>{index + 1}</td>
                              <td>{item.NamaJenis || "-"}</td>
                              <td>
                                {item.link && item.link !== "NULL" ? (
                                  <a
                                    href={item.link}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="btn py-1 px-2"
                                    style={{ fontSize: "0.70rem", backgroundColor: "#eff6ff", color: "#2563eb", border: "1px solid #bfdbfe" }}
                                  >
                                    Cek Kelengkapan
                                  </a>
                                ) : (
                                  "-"
                                )}
                              </td>
                              <td>{item.username || "-"}</td>
                              <td>{item.password || "-"}</td>
                              <td>{item.kode || "-"}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                {kelengkapanJenisId === 4 && (
                  <>
                    <div className="table-responsive">
                      <table className="table table-bordered table-striped table-hover align-middle mb-0" style={{ fontSize: "0.75rem" }}>
                        <thead style={{ backgroundColor: "#f8fafc", color: "#475569" }}>
                          <tr>
                            <th width="100">Pertemuan Ke</th>
                            <th>Hari Jadwal</th>
                            <th>Tanggal Presensi</th>
                            <th>Hari Presensi</th>
                            <th width="100">Kesesuaian</th>
                          </tr>
                        </thead>
                        <tbody>
                          {kelPresensiList.length === 0 ? (
                            <tr>
                              <td colSpan="5" className="text-center">Belum ada data jurnal presensi</td>
                            </tr>
                          ) : (
                            kelPresensiList.map((item, index) => (
                              <tr key={item.id || index}>
                                <td>{item.pertemuan}</td>
                                <td>{item.HariJadwal}</td>
                                <td>{item.FormattedTanggal}</td>
                                <td>{item.HariPresensi}</td>
                                <td>
                                  {item.IsSesuai ? (
                                    <span style={{ backgroundColor: "#dcfce7", color: "#16a34a", fontSize: "0.65rem", padding: "0.2rem 0.4rem", borderRadius: "0.25rem", fontWeight: "500", display: "inline-block" }}>Sesuai</span>
                                  ) : (
                                    <span style={{ backgroundColor: "#fee2e2", color: "#ef4444", fontSize: "0.65rem", padding: "0.2rem 0.4rem", borderRadius: "0.25rem", fontWeight: "500", display: "inline-block" }}>Tidak</span>
                                  )}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                    <div className="mt-3 d-flex justify-content-end">
                      <span className="badge py-2 px-3 text-wrap fs-7 lh-sm text-start" style={{ fontSize: "0.75rem", backgroundColor: "#fff5f5", color: "#c53030", border: "1px solid #feb2b2", fontWeight: "normal" }}>
                        Tingkat Kesesuaian Jurnal Mengajar antara jadwal dan pengisian = <strong>{kesesuaianPercentage}%</strong>
                      </span>
                    </div>
                  </>
                )}
              </div>
              <div className="modal-footer py-2 px-3">
                <button
                  type="button"
                  className="btn py-1 px-2"
                  style={{ fontSize: "0.75rem", backgroundColor: "#f1f5f9", color: "#475569", border: "1px solid #cbd5e1" }}
                  onClick={() => setShowKelengkapanModal(false)}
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
